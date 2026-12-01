import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import {
  History, Ticket,
  Bell, BookOpen, HelpCircle, Image, CalendarDays, ChevronRight, CreditCard, ExternalLink, FileText, Globe, LayoutDashboard,
  LogOut, Megaphone, Menu, Settings, ShieldCheck, User, Users, Wallet, CalendarRange, BarChart3, PanelsTopLeft, Newspaper, Gavel, KeyRound,
} from 'lucide-react';
import Brand from './Brand';
import { initials } from '../data/members';
import { NoPhoto } from './PersonCard';

const NAV = {
  advocate: {
    label: 'Advocate',
    user: { name: 'Adv. Harleen Kaur Gill', meta: 'P/1337/2015 · Chamber 41' },
    groups: [
      {
        label: 'My work',
        items: [
          { to: '/diary', label: 'Home', icon: LayoutDashboard, end: true },
          { to: '/diary/cases', label: 'My Cases', icon: BookOpen, pill: '10' },
          { to: '/diary/calendar', label: 'My Calendar', icon: CalendarRange },
        ],
      },
      {
        label: 'My account',
        items: [
          { to: '/diary/payments', label: 'Pay Subscription', icon: CreditCard },
          { to: '/diary/profile', label: 'My Profile', icon: User },
        ],
      },
      {
        label: 'Association',
        items: [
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
    user: { name: 'Bar Office', meta: 'President · Super admin' },
    groups: [
      {
        label: 'Overview',
        items: [
          { to: '/admin', label: 'Home', icon: LayoutDashboard, end: true },
          { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
        ],
      },
      {
        label: 'Members',
        items: [
          { to: '/admin/members', label: 'Members', icon: Users, pill: '3' },
          { to: '/admin/announcements', label: 'Send WhatsApp / Notice', icon: Megaphone },
          { to: '/admin/subscriptions', label: 'Subscription Fees', icon: CreditCard },
        ],
      },
      {
        label: 'Website',
        items: [
          { to: '/admin/content', label: 'Website Content', icon: PanelsTopLeft },
          { to: '/admin/events', label: 'News & Events', icon: Newspaper },
          { to: '/admin/gallery', label: 'Photo Gallery', icon: Image },
          { to: '/admin/courts', label: 'Judicial Officers & Leave', icon: Gavel },
          { to: '/admin/holidays', label: 'Court Holidays', icon: CalendarDays },
          { to: '/admin/forms', label: 'Forms (PDF)', icon: FileText },
        ],
      },
      {
        label: 'Office',
        items: [
          { to: '/admin/accounts', label: 'Income & Expenses', icon: Wallet },
          { to: '/admin/etickets', label: 'E-Tickets', icon: Ticket },
          { to: '/admin/activity', label: 'Activity Log', icon: History },
          { to: '/admin/users', label: 'Admin Users', icon: KeyRound },
          { to: '/admin/settings', label: 'Site Settings', icon: Settings },
        ],
      },
    ],
  },
};

export default function AppLayout({ role }) {
  const cfg = NAV[role];
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); }, [pathname]);

  const current = cfg.groups.flatMap((g) => g.items).filter((i) => pathname === i.to || (!i.end && pathname.startsWith(i.to))).pop();

  return (
    <div className="app">
      <div className={`sidebar-scrim${open ? ' open' : ''}`} onClick={() => setOpen(false)} />
      <aside className={`sidebar${open ? ' open' : ''}`} aria-label={`${cfg.label} navigation`}>
        <Brand light product={role !== 'admin'} to={role === 'admin' ? '/admin' : '/diary'} />
        <div className="sidebar__role"><ShieldCheck /> Signed in as {cfg.label.toLowerCase()}</div>
        <nav>
          {cfg.groups.map((g) => (
            <div className="sidebar__group" key={g.label}>
              <div className="sidebar__label">{g.label}</div>
              {g.items.map(({ to, label, icon: Icon, end, pill }) => (
                <NavLink key={to} to={to} end={end}>
                  <Icon /> {label} {pill && <span className="pill">{pill}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar__foot">
          <nav>
            <Link to="/"><ExternalLink /> Public website</Link>
            <Link to="/login"><LogOut /> Sign out</Link>
          </nav>
          <div className="sidebar__user">
            {role === 'advocate'
              ? <NoPhoto name="Harleen Kaur Gill" className="sidebar__photo" />
              : <span className="avatar">{initials(cfg.user.name)}</span>}
            <div><strong>{cfg.user.name}</strong><span>{cfg.user.meta}</span></div>
          </div>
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
            <button className="btn btn--ghost btn--icon bell" aria-label="Notifications"><Bell /></button>
          </div>
        </header>
        <div className="app-content"><Outlet /></div>
      </div>
    </div>
  );
}
