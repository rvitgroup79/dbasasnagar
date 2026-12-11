// Turning push notifications on and off for the browser in use (lib/push.js).
//   NotificationsStrip  on the Home page of the e-Diary and the admin panel, until they are on or "Not now"
//   NotificationsCard   in My Profile and My Account: always there
// Neither is shown while the site has no Firebase keys.
import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { pushState, syncPush, turnOffPush, turnOnPush } from '../lib/push';
import { useToast } from './ui';

const LATER = 'dba:push-later';
const asked = () => { try { return Boolean(localStorage.getItem(LATER)); } catch { return false; } };
const dontAsk = () => { try { localStorage.setItem(LATER, '1'); } catch { /* asked again next time */ } };
const OFFICERS = ['PRESIDENT', 'SECRETARY', 'TREASURER'];
const whatFor = (user) => (OFFICERS.includes(user?.role) ? 'New member registrations and approvals, notices, news and events' : 'New notices, news and events');
const HELP = {
  install: 'On an iPhone or iPad: tap Share (□↑) and choose “Add to Home Screen”. Open the app from its new icon, sign in, and turn notifications on there.',
  blocked: 'Notifications from this website are blocked in this browser. Allow them in the site settings (the icon left of the web address), then open this page again.',
  unsupported: 'This browser can’t show notifications. Try the latest Chrome, Edge, Firefox or Safari.',
};

function usePush() {
  const toast = useToast();
  const { user } = useAuth();
  const [state, setState] = useState(null); // null: still checking
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let here = true;
    syncPush(user?.id).then(pushState).then((s) => { if (here) setState(s); }).catch(() => { if (here) setState('unsupported'); });
    return () => { here = false; };
  }, [user?.id]);
  const run = (action) => async () => {
    setBusy(true);
    try {
      const s = await action();
      setState(s);
      if (s === 'blocked') toast.error(HELP.blocked);
      else if (action === turnOffPush) { dontAsk(); toast('Notifications are off on this device.'); }
      else if (s === 'on') toast('Notifications are on for this device.');
    } catch (err) {
      console.error('[push]', err);
      toast.error(err?.status === undefined ? 'The browser could not turn notifications on. Check your internet connection and try again.' : err);
    } finally {
      setBusy(false);
    }
  };
  return { state, busy, what: whatFor(user), turnOn: run(turnOnPush), turnOff: run(turnOffPush) };
}

export function NotificationsStrip() {
  const { state, busy, what, turnOn } = usePush();
  const [later, setLater] = useState(asked);
  if (later || (state !== 'off' && state !== 'install')) return null;
  const hide = () => { setLater(true); dontAsk(); };
  return (
    <aside className="card push-strip" aria-label="Notifications">
      <span className="task__icon"><Bell /></span>
      <div className="push-strip__text">
        <strong>Get notifications on this device</strong>
        <p>{state === 'install' ? HELP.install : `${what}, even when this website is closed.`}</p>
      </div>
      <div className="push-strip__actions">
        <button type="button" className="btn btn--sm" onClick={hide} disabled={busy}>Not now</button>
        {state === 'off' && <button type="button" className="btn btn--sm btn--primary" onClick={turnOn} disabled={busy}>{busy ? 'Turning on…' : 'Turn on'}</button>}
      </div>
    </aside>
  );
}

export function NotificationsCard() {
  const { state, busy, what, turnOn, turnOff } = usePush();
  if (state === 'none') return null;
  return (
    <div className="card card__pad">
      <h4>Notifications {state === 'on' && <span className="badge badge--ok">On</span>}</h4>
      <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{HELP[state] ?? `${what}, on this device. Turn them on separately on each phone or computer you use.`}</p>
      {state === 'off' && <button type="button" className="btn" onClick={turnOn} disabled={busy}><BellRing /> {busy ? 'Turning on…' : 'Turn on notifications'}</button>}
      {state === 'on' && <button type="button" className="btn" onClick={turnOff} disabled={busy}><BellOff /> {busy ? 'Turning off…' : 'Turn off'}</button>}
    </div>
  );
}
