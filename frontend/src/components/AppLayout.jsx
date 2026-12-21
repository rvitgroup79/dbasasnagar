import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import {
  History, Ticket, Lock, Inbox, HandHeart, BadgePercent,
  Bell, BookOpen, HelpCircle, Image, CalendarDays, ChevronRight, CreditCard, ExternalLink, FileText, Globe, LayoutDashboard,
  LogOut, Megaphone, Menu, MessageCircle, Settings, ShieldCheck, User, Users, Wallet, CalendarRange, BarChart3, PanelsTopLeft, Newspaper, Gavel, KeyRound,
} from 'lucide-react';
import Brand from './Brand';
import { initials, adv } from '../lib/format';
import { NoPhoto } from './PersonCard';
import { useAuth } from '../lib/auth';
import { useApi } from '../lib/api';
import { syncPush } from '../lib/push';
import { NotificationsStrip } from './Notifications';
import { Loading } from './ui';

// `perm` hides the item (and blocks the page) for roles without that permission.
const NAV = {
  advocate: {
    label: 'Advocate',
    groups: [
      {
        label: 'My work',
        items: [
          { to: '/diary', label: 'Home', icon: LayoutDashboard, end: true },
          { to: '/diary/cases', label: 'My Cases', icon: BookOpen, pill: 'today' },
          { to: '/diary/calendar', label: 'My Calendar', icon: CalendarRange },
        ],
      },
      {
        label: 'My account',
        items: [
          // `member`: only for Bar members (with an enrolment no.), not for an office login using the diary.
          { to: '/diary/payments', label: 'Subscription', icon: CreditCard, member: true },
          { to: '/diary/profile', label: 'My Profile', icon: User, member: true },
        ],
      },
      {
        label: 'Association',
        items: [
          { to: '/diary/accounts', label: 'Income & Expenses', icon: Wallet, member: true },
          { to: '/notices', label: 'Notices', icon: Megaphone },
          { to: '/calendar', label: 'Court Holidays', icon: CalendarDays },
          { to: '/resources', label: 'Legal Links', icon: Globe },
          { to: '/help', label: 'Help', icon: HelpCircle },
        ],
      },
    ],
  },
  admin: {
    label: 'Administrator',
    groups: [
      {
        label: 'Overview',
        items: [
          { to: '/admin', label: 'Home', icon: LayoutDashboard, end: true, perm: 'dashboard.view' },
          { to: '/admin/reports', label: 'Reports', icon: BarChart3, perm: 'members.view' },
        ],
      },
      {
        label: 'Members',
        items: [
          { to: '/admin/members', label: 'Members', icon: Users, pill: 'queue', perm: 'members.view' },
          { to: '/admin/announcements', label: 'Send Notice', icon: Megaphone, perm: 'notices.post' },
          { to: '/admin/subscriptions', label: 'Subscription Fees', icon: CreditCard, perm: ['subscriptions.view', 'subscriptions.record'] },
          { to: '/admin/whatsapp', label: 'Send to WhatsApp', icon: MessageCircle, perm: 'whatsapp.send' },
        ],
      },
      {
        label: 'Website',
        items: [
          { to: '/admin/content', label: 'Website Content', icon: PanelsTopLeft, perm: 'content.edit' },
          { to: '/admin/events', label: 'News & Events', icon: Newspaper, perm: 'calendar.edit' },
          { to: '/admin/gallery', label: 'Photo Gallery', icon: Image, perm: 'calendar.edit' },
          { to: '/admin/courts', label: 'Judicial Officers & Leave', icon: Gavel, perm: 'judges.edit' },
          { to: '/admin/holidays', label: 'Court Holidays', icon: CalendarDays, perm: 'calendar.edit' },
          { to: '/admin/forms', label: 'Forms (PDF)', icon: FileText, perm: 'calendar.edit' },
          { to: '/admin/legal-links', label: 'Legal Links', icon: Globe, perm: 'content.edit' },
          { to: '/admin/promotions', label: 'Ads & Promotions', icon: BadgePercent, perm: 'content.edit' },
        ],
      },
      {
        label: 'Office',
        items: [
          { to: '/admin/messages', label: 'Contact Messages', icon: Inbox, pill: 'messages', perm: 'contact.view' },
          { to: '/admin/accounts', label: 'Income & Expenses', icon: Wallet, perm: 'accounts.view' },
          { to: '/admin/etickets', label: 'E-Tickets', icon: Ticket, perm: 'etickets.view' },
          { to: '/admin/donations', label: 'Donations & Tickets', icon: HandHeart, perm: 'donations.view' },
          { to: '/admin/activity', label: 'Activity Log', icon: History, perm: 'activity.view' },
          { to: '/admin/users', label: 'Admin Users', icon: KeyRound, perm: 'users.manage' },
          { to: '/admin/settings', label: 'Site Settings', icon: Settings, perm: 'settings.edit' },
        ],
      },
      {
        label: 'My account',
        items: [
          // Every Bar office role: own contact details, photo and password.
          { to: '/admin/account', label: 'My Account', icon: User },
        ],
      },
    ],
  },
};

const allowed = (can, perm) => !perm || [].concat(perm).some((p) => can(p));

function NoAccess({ diary }) {
  return (
    <div className="empty" style={{ paddingTop: 96 }}>
      <Lock />
      <h2 style={{ margin: '0 0 8px', color: 'var(--ink)' }}>{diary ? 'Only for Bar members' : 'Not available for your role'}</h2>
      <p style={{ margin: '0 0 16px' }}>{diary
        ? 'This page is for advocates with an enrolment no. Your Bar office login has none.'
        : 'Ask the President if you need access to this page.'}</p>
      <Link className="btn btn--sm" to={diary ? '/diary' : '/admin'}>{diary ? 'Back to diary home' : 'Back to admin home'}</Link>
    </div>
  );
}

/** Small counters next to menu items: today's cases / registrations waiting for this role / new contact messages. */
function usePills(role, can) {
  const diary = useApi(role === 'advocate' ? '/diary/overview' : null);
  const queue = useApi(role === 'admin' && can('members.view') ? '/admin/members?status=todo&pageSize=1' : null);
  const messages = useApi(role === 'admin' && can('contact.view') ? '/contact?status=open&pageSize=1' : null);
  // The Contact Messages page fires this after marking a message handled.
  const reloadMessages = messages.reload;
  useEffect(() => {
    window.addEventListener('dba:messages-changed', reloadMessages);
    return () => window.removeEventListener('dba:messages-changed', reloadMessages);
  }, [reloadMessages]);
  // The Members pages fire this after a new registration moves on a step.
  const reloadQueue = queue.reload;
  useEffect(() => {
    window.addEventListener('dba:queue-changed', reloadQueue);
    return () => window.removeEventListener('dba:queue-changed', reloadQueue);
  }, [reloadQueue]);
  return {
    today: diary.data?.counts?.today || null,
    queue: queue.data?.total || null,
    messages: messages.data?.counts?.open || null,
  };
}

export default function AppLayout({ role }) {
  const cfg = NAV[role];
  const [open, setOpen] = useState(false);
  const { pathname, search } = useLocation();
  const nav = useNavigate();
  const { user, loading, can, logout } = useAuth();
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => { if (user?.id) syncPush(user.id); }, [user?.id]);
  const pills = usePills(user ? role : null, can);

  if (loading) return <div className="page-loading"><Loading label="Checking your sign-in…" /></div>;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}${role === 'admin' ? '&as=admin' : ''}`} replace />;
  if (user.mustChangePassword) return <Navigate to="/change-password" replace />; // a temporary password: their own first
  // The admin panel is only for Bar-office roles; advocates go to their diary.
  if (role === 'admin' && !user.isAdmin) return <Navigate to="/diary" replace />;

  // A Bar office login with no enrolment no. (e.g. the super admin) can keep a case diary,
  // but has no subscription or member profile.
  const officeOnly = user.isAdmin && !user.enrolment;
  const shown = (i) => allowed(can, i.perm) && !(i.member && officeOnly);
  const groups = cfg.groups
    .map((g) => ({ ...g, items: g.items.filter(shown) }))
    .filter((g) => g.items.length);
  const allItems = cfg.groups.flatMap((g) => g.items);
  const current = allItems.filter((i) => pathname === i.to || (!i.end && pathname.startsWith(`${i.to}/`))).pop();
  const blocked = current && !shown(current);

  const meta = role === 'admin' || officeOnly
    ? `${user.roleLabel}${user.role === 'PRESIDENT' ? ' · Super admin' : ''}`
    : [user.enrolment, user.chamber].filter(Boolean).join(' · ');

  const signOut = async () => {
    await logout();
    nav('/login', { replace: true });
  };
  // A tap on any link in the menu closes it — also a link to the page already open, where the
  // address does not change and the close-on-navigation effect alone would leave the menu open
  // (that page then goes back to its top).
  const closeOnLink = (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    setOpen(false);
    if (a.origin === window.location.origin && a.pathname === window.location.pathname) window.scrollTo(0, 0);
  };

  return (
    <div className="app">
      <div className={`sidebar-scrim${open ? ' open' : ''}`} onClick={() => setOpen(false)} />
      <aside className={`sidebar${open ? ' open' : ''}`} aria-label={`${cfg.label} navigation`} onClick={closeOnLink}>
        <Brand light product={role !== 'admin'} to={role === 'admin' ? '/admin' : '/diary'} />
        <div className="sidebar__role"><ShieldCheck /> Signed in as {role === 'admin' || officeOnly ? user.roleLabel.toLowerCase() : 'advocate'}</div>
        <nav>
          {groups.map((g) => (
            <div className="sidebar__group" key={g.label}>
              <div className="sidebar__label">{g.label}</div>
              {g.items.map(({ to, label, icon: Icon, end, pill }) => (
                <NavLink key={to} to={to} end={end}>
                  <Icon /> {label} {pill && pills[pill] && <span className="pill">{pills[pill]}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar__foot">
          <nav>
            <Link to="/"><ExternalLink /> Public website</Link>
            {role === 'admin' && <Link to="/diary"><BookOpen /> My e-Diary</Link>}
            {role === 'advocate' && user.isAdmin && <Link to="/admin"><ShieldCheck /> Admin panel</Link>}
            <button type="button" className="sidebar__signout" onClick={signOut}><LogOut /> Sign out</button>
          </nav>
          <Link to={role === 'admin' || officeOnly ? '/admin/account' : '/diary/profile'} className="sidebar__user" title="My account">
            {user.photo
              ? <img src={user.photo} alt="" className="sidebar__photo" />
              : role === 'advocate'
                ? <NoPhoto name={user.name} className="sidebar__photo" />
                : <span className="avatar">{initials(user.name)}</span>}
            <div><strong>{role === 'advocate' || user.enrolment ? adv(user.name) : user.name}</strong><span>{meta}</span></div>
          </Link>
        </div>
      </aside>

      <div className="app-main">
        <header className="app-top">
          <button className="btn btn--icon app-menu-btn" onClick={() => setOpen(true)} aria-label="Open navigation"><Menu /></button>
          <div className="app-top__title">
            <span className="hide-sm">{role === 'admin' ? 'Bar office admin' : 'Advocate e-Diary'}</span>
            <ChevronRight size={14} className="hide-sm" />
            <strong>{current?.label || 'Home'}</strong>
          </div>
          <div className="app-top__right">
            <Link to="/help" className="btn btn--ghost btn--sm hide-sm"><HelpCircle /> Help</Link>
            <Link to="/notices" className="btn btn--ghost btn--icon bell" aria-label="Notices"><Bell /></Link>
          </div>
        </header>
        <div className="app-content">
          {current?.end && !blocked && <NotificationsStrip />}
          {blocked ? <NoAccess diary={role === 'advocate'} /> : <Outlet />}
        </div>
      </div>
    </div>
  );
}
