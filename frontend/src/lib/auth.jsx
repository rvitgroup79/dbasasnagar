// Signed-in user for the whole app. The server decides who you are (session
// cookie); this only mirrors /api/auth/me so screens can show the right menu.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { detachPush } from './push';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = still checking
  const refresh = useCallback(async () => {
    try {
      const { user: u } = await api.get('/auth/me');
      setUser(u);
      return u;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // Any 401 from the API means the session ended (expired, signed out elsewhere, suspended).
  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('dba:unauthorized', onUnauthorized);
    return () => window.removeEventListener('dba:unauthorized', onUnauthorized);
  }, []);

  const login = useCallback(async ({ identifier, password, recaptchaToken, as }) => {
    const res = await api.post('/auth/login', { identifier, password, recaptchaToken, as });
    setUser(res.user);
    return res;
  }, []);

  const logout = useCallback(async () => {
    await detachPush(); // needs the session
    try { await api.post('/auth/logout'); } finally { setUser(null); }
  }, []);

  const value = useMemo(() => ({
    user,
    loading: user === undefined,
    isAdmin: Boolean(user?.isAdmin),
    can: (permission) => Boolean(user?.permissions?.includes(permission)),
    login,
    logout,
    refresh,
    setUser,
  }), [user, login, logout, refresh]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
