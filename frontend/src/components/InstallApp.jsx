import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';

// Chrome / Edge / Android fire `beforeinstallprompt` when the site can be
// installed. We keep the event and show our own "Install app" button.
// (iPhone: Safari → Share → "Add to Home Screen" — explained on the Help page.)
let deferred = null;
const listeners = new Set();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; listeners.forEach((f) => f(true)); });
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach((f) => f(false)); });
}

export default function InstallApp({ className = 'btn btn--lg', label = 'Install app' }) {
  const [can, setCan] = useState(!!deferred);
  useEffect(() => { listeners.add(setCan); return () => { listeners.delete(setCan); }; }, []);
  if (!can) return null;
  const install = async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    setCan(false);
  };
  return <button type="button" className={className} onClick={install} title="Add an icon to your phone or desktop"><Download /> {label}</button>;
}
