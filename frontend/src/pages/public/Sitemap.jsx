import { Link } from 'react-router';
import {
  BarChart3, BookOpen, Building2, CalendarDays, CalendarRange, CreditCard, FileText, Gavel, Globe, HelpCircle, History,
  Home, Image, KeyRound, Landmark, LayoutDashboard, LogIn, Mail, Megaphone, MessageSquareQuote, Newspaper,
  IndianRupee, PanelsTopLeft, Scale, ScrollText, Settings, ShieldCheck, User, UserPlus, UserRound, Users, Wallet,
} from 'lucide-react';
import { PageHero } from '../../components/ui';

function Node({ to, icon: Icon, label, desc, root }) {
  return (
    <Link to={to} className={`tree-node${root ? ' tree-node--root' : ''}`}>
      <Icon />
      <span>{label}{desc && <small>{desc}</small>}</span>
      <span className="path">{to}</span>
    </Link>
  );
}

const JOURNEYS = [
  {
    title: 'A visitor looks up an advocate',
    text: 'No sign-in needed. Phone numbers stay masked until a member signs in.',
    steps: [['/', 'Homepage'], ['/directory', 'e-Directory'], ['/directory/m1', 'Member profile'], ['/contact', 'Contact the office']],
  },
  {
    title: 'An advocate joins and starts a diary',
    text: 'The Secretary and the President approve every registration, and the Treasurer confirms the membership fee, before the diary is switched on.',
    steps: [['/register', 'Register + reCAPTCHA'], ['/admin/members', 'Secretary and President approve'], ['/membership-fees', 'Pay by QR code'], ['/admin/members', 'Treasurer confirms'], ['/login', 'Sign in'], ['/diary/cases', 'Add first case']],
  },
  {
    title: 'A member renews an expired membership',
    text: 'No sign-in needed. The Treasurer confirms the payment before the membership is renewed.',
    steps: [['/online-payment', 'Search, select the months and pay'], ['/admin/subscriptions', 'Treasurer verifies'], ['/diary/payments', 'Receipt in the e-Diary']],
  },
  {
    title: 'A morning in court',
    text: "The advocate checks today's list, then writes the next date after each hearing.",
    steps: [['/diary', "Today's hearings"], ['/diary/cases/c1', 'Open case'], ['/diary/cases', 'Update next date'], ['/diary/calendar', 'Month calendar']],
  },
  {
    title: 'The Bar office issues a notice',
    text: 'One message goes on the numbered notice board, to members by email and on the WhatsApp Channel.',
    steps: [['/admin/announcements', 'Compose'], ['/admin/announcements', 'Preview on WhatsApp'], ['/admin/announcements', 'Send to members'], ['/notices', 'Notice board'], ['/notices/n1', 'Printable notice']],
  },
  {
    title: 'After an event',
    text: 'The office posts a report and photos; both appear on the homepage.',
    steps: [['/admin/events', 'Add news'], ['/admin/gallery', 'Upload album'], ['/events', 'News & Events'], ['/gallery', 'Gallery']],
  },
  {
    title: 'Monthly accounts',
    text: 'Income and expenditure sheets are uploaded from Excel and filtered by month or head.',
    steps: [['/admin/accounts', 'Upload income sheet'], ['/admin/accounts', 'Upload expenditure sheet'], ['/admin/reports', 'Download statement'], ['/admin', 'Dashboard totals']],
  },
];

export default function Sitemap() {
  return (
    <>
      <PageHero
        crumbs={[{ label: 'Site map' }]}
        eyebrow="Site map & page flow"
        title="How the website fits together"
        lede="Three parts: the Association's public website, each member's private e-Diary, and the Bar office's admin panel. Click any box to open that page."
      />

      <section className="section--tight">
        <div className="wrap">
          <div className="flow">
            <div className="flow-col flow-col--public">
              <div className="flow-col__head"><Globe /><h3>Public website</h3></div>
              <p>Open to everyone — the Association, its members, notices and courts.</p>
              <ul className="tree">
                <li>
                  <Node root to="/" icon={Home} label="Homepage" desc="President, notices, links, map" />
                  <ul>
                    <li><Node to="/about" icon={Landmark} label="About Us" desc="History and aims" />
                      <ul>
                        <li><Node to="/presidents-message" icon={MessageSquareQuote} label="President's Message" /></li>
                        <li><Node to="/office-bearers" icon={UserRound} label="Office Bearers" /></li>
                        <li><Node to="/executive-committee" icon={Users} label="Executive Committee" /></li>
                        <li><Node to="/past-office-bearers" icon={History} label="Past Office Bearers" /></li>
                        <li><Node to="/rules" icon={ScrollText} label="Rules & Bye-laws" /></li>
                        <li><Node to="/facilities" icon={Building2} label="Facilities" /></li>
                      </ul>
                    </li>
                    <li><Node to="/directory" icon={Users} label="e-Directory" desc="Search, A–Z, pages" />
                      <ul><li><Node to="/directory/m1" icon={User} label="Member profile" /></li></ul>
                    </li>
                    <li><Node to="/notices" icon={Megaphone} label="Notices & Circulars" desc="Numbered DBA notices" />
                      <ul><li><Node to="/notices/n1" icon={FileText} label="Notice (printable)" /></li></ul>
                    </li>
                    <li><Node to="/events" icon={Newspaper} label="News & Events" />
                      <ul><li><Node to="/events/agm-2026" icon={Newspaper} label="Event page" /></li></ul>
                    </li>
                    <li><Node to="/calendar" icon={CalendarDays} label="Holiday Calendar" /></li>
                    <li><Node to="/membership-fees" icon={IndianRupee} label="Online Membership Forms" /></li>
                    <li><Node to="/online-payment" icon={CreditCard} label="Online Subscription Fees" /></li>
                    <li><Node to="/forms" icon={FileText} label="Forms (PDF)" /></li>
                    <li><Node to="/resources" icon={Globe} label="Legal Resources" desc="Indian Kanoon, SCI, court fee" />
                      <ul>
                        <li><Node to="/judicial-officers" icon={Gavel} label="List of Judicial Officers" /></li>
                        <li><Node to="/lok-adalat" icon={Scale} label="National Lok Adalat" /></li>
                      </ul>
                    </li>
                    <li><Node to="/gallery" icon={Image} label="Gallery" desc="Albums" />
                      <ul><li><Node to="/gallery/courts-complex" icon={Image} label="Album" /></li></ul>
                    </li>
                    <li><Node to="/contact" icon={Mail} label="Contact" desc="Google Map + form + reCAPTCHA" /></li>
                    <li><Node to="/help" icon={HelpCircle} label="Help" desc="Step-by-step guides" /></li>
                    <li><Node to="/policies" icon={ShieldCheck} label="Disclaimer & privacy" /></li>
                    <li><Node to="/register" icon={UserPlus} label="Register" desc="reCAPTCHA" /></li>
                    <li><Node to="/login" icon={LogIn} label="e-Diary Login" desc="Advocate or admin" /></li>
                  </ul>
                </li>
              </ul>
            </div>

            <div className="flow-col flow-col--advocate">
              <div className="flow-col__head"><BookOpen /><h3>Advocate e-Diary</h3></div>
              <p>After sign-in. Private to each advocate.</p>
              <ul className="tree">
                <li>
                  <Node root to="/diary" icon={LayoutDashboard} label="Home" desc="Today, this week, subscription" />
                  <ul>
                    <li><Node to="/diary/cases" icon={BookOpen} label="My Cases" desc="Pr. date, court, title, status, next date" />
                      <ul><li><Node to="/diary/cases/c1" icon={FileText} label="Case history" desc="Hearing timeline" /></li></ul>
                    </li>
                    <li><Node to="/diary/calendar" icon={CalendarRange} label="My Calendar" desc="Month view of hearings" /></li>
                    <li><Node to="/diary/payments" icon={CreditCard} label="Subscription" desc="Active membership, dues, receipts" /></li>
                    <li><Node to="/diary/profile" icon={User} label="My Profile" /></li>
                    <li><Node to="/diary/accounts" icon={Wallet} label="Income & Expenses" desc="The Association’s accounts, view only" /></li>
                  </ul>
                </li>
              </ul>
            </div>

            <div className="flow-col flow-col--admin">
              <div className="flow-col__head"><ShieldCheck /><h3>Admin panel</h3></div>
              <p>Bar office only. Runs the Association's records and website.</p>
              <ul className="tree">
                <li>
                  <Node root to="/admin" icon={LayoutDashboard} label="Home" desc="Dashboard" />
                  <ul>
                    <li><Node to="/admin/reports" icon={BarChart3} label="Reports" /></li>
                    <li><Node to="/admin/members" icon={Users} label="Members" desc="Approve, edit, dues" />
                      <ul><li><Node to="/admin/members/m3" icon={User} label="Member record" /></li></ul>
                    </li>
                    <li><Node to="/admin/announcements" icon={Megaphone} label="Send WhatsApp / Notice" /></li>
                    <li><Node to="/admin/subscriptions" icon={CreditCard} label="Subscription Fees" /></li>
                    <li><Node to="/admin/content" icon={PanelsTopLeft} label="Website Content" desc="Office bearers, President, news strip" /></li>
                    <li><Node to="/admin/events" icon={Newspaper} label="News & Events" /></li>
                    <li><Node to="/admin/gallery" icon={Image} label="Photo Gallery" /></li>
                    <li><Node to="/admin/courts" icon={Gavel} label="Judges & Lok Adalat" /></li>
                    <li><Node to="/admin/holidays" icon={CalendarDays} label="Court Holidays" /></li>
                    <li><Node to="/admin/forms" icon={FileText} label="Forms (PDF)" /></li>
                    <li><Node to="/admin/messages" icon={Mail} label="Contact Messages" desc="From the Contact page" /></li>
                    <li><Node to="/admin/accounts" icon={Wallet} label="Income & Expenses" desc="Filters, Excel upload" /></li>
                    <li><Node to="/admin/users" icon={KeyRound} label="Admin Users" desc="Roles & permissions" /></li>
                    <li><Node to="/admin/settings" icon={Settings} label="Site Settings" /></li>
                  </ul>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="section--tight section--paper2">
        <div className="wrap">
          <div className="section-head"><div><div className="eyebrow">User journeys</div><h2>Common paths through the site</h2></div></div>
          <div className="journeys">
            {JOURNEYS.map((j) => (
              <div key={j.title} className="card journey">
                <h4>{j.title}</h4>
                <p>{j.text}</p>
                <ol className="steps">
                  {j.steps.map(([to, label], i) => <li key={i}><Link to={to}>{label}</Link></li>)}
                </ol>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
