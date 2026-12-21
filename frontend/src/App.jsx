import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { ConfirmProvider, ToastProvider } from './components/ui';
import { AuthProvider } from './lib/auth';
import PublicLayout from './components/PublicLayout';
import AppLayout from './components/AppLayout';

// Public website
import Home from './pages/public/Home';
import Directory from './pages/public/Directory';
import MemberProfile from './pages/public/MemberProfile';
import Calendar from './pages/public/Calendar';
import Notices, { NoticeDetail } from './pages/public/Notices';
import Forms from './pages/public/Forms';
import { MembershipFees, OnlinePayment } from './pages/public/PayOnline';
import Resources from './pages/public/Resources';
import Contact from './pages/public/Contact';
import Sitemap from './pages/public/Sitemap';
import DonationTickets, { OrderSlipPage } from './pages/public/DonationTickets';
import { GalleryAlbum, GalleryAlbums } from './pages/public/Gallery';
import { EventDetail, EventsList } from './pages/public/Events';
import { Judges, LokAdalat } from './pages/public/Courts';
import Help from './pages/public/Help';
import Policies from './pages/public/Policies';
import {
  About, ExecutiveCommittee, Facilities, OfficeBearers, PastOfficeBearers, PresidentsMessage, Rules,
} from './pages/public/About';
import NotFound from './pages/public/NotFound';
import { ApplicantLogin, ChooseOwnPassword, Login, Register } from './pages/public/Auth';
import Registration from './pages/public/Registration';

// Advocate area (Advocate e-Diary) and admin — loaded on demand to keep the public site fast
const DiaryOverview = lazy(() => import('./pages/advocate/Overview'));
const CaseDiary = lazy(() => import('./pages/advocate/CaseDiary'));
const CaseDetail = lazy(() => import('./pages/advocate/CaseDetail'));
const DiaryCalendar = lazy(() => import('./pages/advocate/DiaryCalendar'));
const Payments = lazy(() => import('./pages/advocate/Payments'));
const Profile = lazy(() => import('./pages/advocate/Profile'));

// Admin area
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const AdminMembers = lazy(() => import('./pages/admin/Members'));
const AdminMemberDetail = lazy(() => import('./pages/admin/MemberDetail'));
const AdminAccountEntry = lazy(() => import('./pages/admin/AccountEntry'));
const Announcements = lazy(() => import('./pages/admin/Announcements'));
const SendWhatsApp = lazy(() => import('./pages/admin/SendWhatsApp'));
const Subscriptions = lazy(() => import('./pages/admin/Subscriptions'));
const Accounts = lazy(() => import('./pages/admin/Accounts'));
const AdminHolidays = lazy(() => import('./pages/admin/Holidays'));
const AdminForms = lazy(() => import('./pages/admin/FormsAdmin'));
const AdminLegalLinks = lazy(() => import('./pages/admin/LegalLinks'));
const AdminPromotions = lazy(() => import('./pages/admin/PromotionsAdmin'));
const AdminEvents = lazy(() => import('./pages/admin/EventsAdmin'));
const AdminGallery = lazy(() => import('./pages/admin/GalleryAdmin'));
const AdminCourts = lazy(() => import('./pages/admin/CourtsAdmin'));
const AdminUsers = lazy(() => import('./pages/admin/Users'));
const MyAccount = lazy(() => import('./pages/admin/MyAccount'));
const Reports = lazy(() => import('./pages/admin/Reports'));
const Settings = lazy(() => import('./pages/admin/Settings'));
const Content = lazy(() => import('./pages/admin/Content'));
const ETickets = lazy(() => import('./pages/admin/ETickets'));
const OnlineOrders = lazy(() => import('./pages/admin/OnlineOrders'));
const ActivityLog = lazy(() => import('./pages/admin/ActivityLog'));
const Messages = lazy(() => import('./pages/admin/Messages'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function App() {
  return (
    <AuthProvider>
    <ToastProvider>
    <ConfirmProvider>
      <ScrollToTop />
      <Suspense fallback={<div className="page-loading" role="status">Loading…</div>}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          {/* About Us */}
          <Route path="about" element={<About />} />
          <Route path="presidents-message" element={<PresidentsMessage />} />
          <Route path="office-bearers" element={<OfficeBearers />} />
          <Route path="executive-committee" element={<ExecutiveCommittee />} />
          <Route path="past-office-bearers" element={<PastOfficeBearers />} />
          <Route path="rules" element={<Rules />} />
          <Route path="facilities" element={<Facilities />} />
          {/* Members & information */}
          <Route path="directory" element={<Directory />} />
          <Route path="directory/:id" element={<MemberProfile />} />
          <Route path="notices" element={<Notices />} />
          <Route path="notices/:id" element={<NoticeDetail />} />
          <Route path="events" element={<EventsList />} />
          <Route path="events/:id" element={<EventDetail />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="forms" element={<Forms />} />
          <Route path="membership-fees" element={<MembershipFees />} />
          <Route path="online-payment" element={<OnlinePayment />} />
          {/* Courts & legal */}
          <Route path="resources" element={<Resources />} />
          <Route path="judicial-officers" element={<Judges />} />
          <Route path="judges" element={<Navigate to="/judicial-officers" replace />} />
          <Route path="lok-adalat" element={<LokAdalat />} />
          {/* Other */}
          <Route path="gallery" element={<GalleryAlbums />} />
          <Route path="gallery/:id" element={<GalleryAlbum />} />
          <Route path="contact" element={<Contact />} />
          <Route path="help" element={<Help />} />
          <Route path="policies" element={<Policies />} />
          <Route path="sitemap" element={<Sitemap />} />
          <Route path="donation-tickets" element={<DonationTickets />} />
          <Route path="donation-tickets/slip/:token" element={<OrderSlipPage />} /> {/* the link in the "verified" email */}
          <Route path="registration/:token" element={<Registration />} /> {/* a new member's own page, from the link in their emails */}
          <Route path="*" element={<NotFound />} />
        </Route>

        <Route path="login" element={<Login />} />
        <Route path="change-password" element={<ChooseOwnPassword />} /> {/* first sign-in with a temporary password */}
        <Route path="applicant-login" element={<ApplicantLogin />} /> {/* new registrations: opens their own registration page */}
        <Route path="register" element={<Register />} />

        <Route path="diary" element={<AppLayout role="advocate" />}>
          <Route index element={<DiaryOverview />} />
          <Route path="cases" element={<CaseDiary />} />
          <Route path="cases/:id" element={<CaseDetail />} />
          <Route path="calendar" element={<DiaryCalendar />} />
          <Route path="payments" element={<Payments />} />
          <Route path="profile" element={<Profile />} />
          <Route path="accounts" element={<Accounts member />} /> {/* the Association's accounts, view only */}
        </Route>

        <Route path="admin" element={<AppLayout role="admin" />}>
          <Route index element={<AdminDashboard />} />
          <Route path="members" element={<AdminMembers />} />
          <Route path="members/:id" element={<AdminMemberDetail />} />
          <Route path="announcements" element={<Announcements />} />
          <Route path="subscriptions" element={<Subscriptions />} />
          <Route path="whatsapp" element={<SendWhatsApp />} />
          <Route path="accounts" element={<Accounts />} />
          <Route path="accounts/:id" element={<AdminAccountEntry />} />
          <Route path="events" element={<AdminEvents />} />
          <Route path="gallery" element={<AdminGallery />} />
          <Route path="courts" element={<AdminCourts />} />
          <Route path="holidays" element={<AdminHolidays />} />
          <Route path="forms" element={<AdminForms />} />
          <Route path="legal-links" element={<AdminLegalLinks />} />
          <Route path="promotions" element={<AdminPromotions />} />
          <Route path="content" element={<Content />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="etickets" element={<ETickets />} />
          <Route path="donations" element={<OnlineOrders />} />
          <Route path="activity" element={<ActivityLog />} />
          <Route path="messages" element={<Messages />} />
          <Route path="reports" element={<Reports />} />
          <Route path="settings" element={<Settings />} />
          <Route path="account" element={<MyAccount />} />
        </Route>
      </Routes>
      </Suspense>
    </ConfirmProvider>
    </ToastProvider>
    </AuthProvider>
  );
}
