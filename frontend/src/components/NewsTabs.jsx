import { Link, useLocation } from 'react-router';

/** Tabs that join Notices (resolutions are one of its categories) and News & Events into one menu item. */
export default function NewsTabs() {
  const { pathname } = useLocation();
  const tabs = [
    ['/notices', 'Notices & Circulars', pathname === '/notices'],
    ['/events', 'News & Events', pathname.startsWith('/events')],
  ];
  return (
    <nav className="subnav subnav--fit" aria-label="Notices and news">
      <div className="wrap">
        {tabs.map(([to, label, on]) => <Link key={to} to={to} className={on ? 'active' : undefined} aria-current={on ? 'page' : undefined}>{label}</Link>)}
      </div>
    </nav>
  );
}
