import { Link } from 'react-router';
import { BookOpen, CalendarCheck, ChevronDown, CreditCard, Download, LogIn, Phone, RotateCcw, Search, Type, UserPlus, Smartphone } from 'lucide-react';
import { PageHero } from '../../components/ui';
import { useOffice } from '../../lib/office';

// Plain-language, step-by-step guides. Written for members who rarely use websites.
const TOPICS = [
  {
    icon: UserPlus, title: 'How to register as a member', sub: 'One time only. Takes about 5 minutes.',
    steps: [
      'Click the red button “Advocate e-Diary Login” at the top of any page, then click “Register as a member”.',
      'Fill in your name, enrolment number (choose P or PH in the list), mobile number and email.',
      'Upload a photo or scan of your enrolment certificate or Bar Council ID card. You can also add your own photo.',
      'Check the membership fee and click “Submit registration”. You get a reference number. You don’t pay yet.',
      'The Secretary and then the President approve your registration. After that you get an email with a UPI QR code: pay the membership fee, then open the link in the email and upload the payment receipt.',
      'The Treasurer confirms the payment, and you get your BAR ID, e.g. BAM/0157. We email you at every step. Then log in with your BAR ID, enrolment number or mobile number, and the password you chose. Your BAR membership form is in My Profile.',
    ],
    link: ['/register', 'Go to registration'],
  },
  {
    icon: Smartphone, title: 'How to put the app icon on your phone or computer', sub: 'Open the website like an app — no Play Store needed.',
    steps: [
      'Android (Chrome): open the website, tap the menu (⋮) and choose “Install app” or “Add to Home screen”. You can also tap the “Install app” button at the bottom of this website, when it is shown.',
      'iPhone (Safari): open the website, tap the Share button (□↑) and choose “Add to Home Screen”.',
      'Computer (Chrome or Edge): click the install icon at the right end of the address bar, or the “Install app” button at the bottom of this website.',
      'The DBA icon now sits with your other apps. It opens straight into the Advocate e-Diary.',
    ],
    link: ['/login', 'Go to login'],
  },
  {
    icon: LogIn, title: 'How to log in', sub: 'With your password or a one-time code (OTP) on your mobile.',
    steps: [
      'Click “Advocate e-Diary Login” at the top of the page.',
      'Type your enrolment number (for example P/1337/2015) or your mobile number.',
      'Type your password. Forgot it? Click “Sign in with mobile OTP instead” and we will send a code to your phone.',
      'Click “Sign in”.',
    ],
    link: ['/login', 'Go to login'],
  },
  {
    icon: BookOpen, title: 'How to add a case to my diary', sub: 'Do this once for every case you have.',
    steps: [
      'After logging in, click “My Cases” on the left (on a phone, tap the ☰ Menu button first).',
      'Click the red “Add case” button.',
      'Write the case title (Party A vs. Party B), the case number and choose the court.',
      'Enter the previous date (Pr. Date) and the next date, choose the status, and click “Save”.',
    ],
    link: ['/diary/cases', 'Open My Cases'],
  },
  {
    icon: CalendarCheck, title: 'How to write the next date after a hearing', sub: 'Takes 30 seconds after each hearing.',
    steps: [
      'Open “My Cases” and find the case.',
      'Click “Update next date” on that case.',
      'Write in one line what happened today, enter the next date and click “Save”.',
      'Today’s date automatically becomes the Pr. Date, and the case moves to its new date in your list.',
    ],
  },
  {
    icon: CreditCard, title: 'How to pay my subscription', sub: 'UPI, card or net banking. Download the receipt here.',
    steps: [
      'Log in and click “Subscription” on the left. If your membership is active, there is nothing to pay.',
      'If it has expired or dues are pending, select the months you want to pay for: months due are added, and you can pay ahead.',
      'Choose UPI, Card or Netbanking and click “Pay”.',
      'If you pay with the UPI QR code, enter the UTR / reference number and add your payment receipt. The Treasurer checks the payment.',
      'Once the payment is confirmed, download the receipt from the same page.',
    ],
    link: ['/diary/payments', 'Open Subscription'],
  },
  {
    icon: RotateCcw, title: 'How to renew my expired membership', sub: 'No login needed.',
    steps: [
      'Open “Online Subscription Fees” under Services in the menu.',
      'Search with your BAR ID, enrolment number or mobile number.',
      'Select the months you want to pay for: months due are added, and you can pay ahead. Pay with the QR code or the other way shown.',
      'Enter the UTR / reference number, upload your payment receipt and submit.',
      'The Treasurer checks the payment. Your membership is renewed once it is confirmed, and we email you the result.',
    ],
    link: ['/online-payment', 'Renew membership'],
  },
  {
    icon: Search, title: 'How to find another advocate', sub: 'No login needed.',
    steps: [
      'Click “e-Directory” in the menu.',
      'Type a name, enrolment number or chamber number in the search box.',
      'Click a name to see the advocate’s chamber and practice area.',
    ],
    link: ['/directory', 'Open e-Directory'],
  },
  {
    icon: Download, title: 'How to download a form', sub: 'Vakalatnama, bail bond, affidavit and others.',
    steps: [
      'In the menu, open “Services” and click “Forms”.',
      'Find the form and click the download arrow on its right.',
      'The PDF opens or saves on your phone or computer. Print it on A4 or legal paper.',
    ],
    link: ['/forms', 'Open Forms'],
  },
  {
    icon: Type, title: 'Text too small?', sub: 'Make every page bigger.',
    steps: [
      'On a phone: pinch the page with two fingers to zoom in.',
      'On a computer: hold Ctrl and press + (on a Mac, ⌘ and +). Ctrl and 0 goes back to normal size.',
      'Most browsers remember the zoom for this website on your device.',
    ],
  },
];

export default function Help() {
  const { phone, phoneHref } = useOffice();
  return (
    <>
      <PageHero crumbs={[{ label: 'Help' }]} eyebrow="Help" title="How to use this website"
        lede="Simple step-by-step guides. Click a topic to open it. If you are still stuck, call the Bar office — we are happy to help." />
      <section className="section--tight">
        <div className="wrap" style={{ maxWidth: 900 }}>
          <div className="help-steps">
            {TOPICS.map((t, i) => (
              <details key={t.title} className="card help-topic" open={i === 0}>
                <summary>
                  <span className="task__icon"><t.icon /></span>
                  <span><strong>{t.title}</strong><span>{t.sub}</span></span>
                  <ChevronDown />
                </summary>
                <ol>{t.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                {t.link && <div className="form-actions"><Link to={t.link[0]} className="btn btn--primary">{t.link[1]}</Link></div>}
              </details>
            ))}
          </div>
          <div className="help-call" style={{ marginTop: 32 }}>
            <div><h3>Still need help?</h3><p>Call or visit the Bar office, Monday to Saturday.</p></div>
            {phone
              ? <a href={phoneHref} className="btn btn--primary btn--lg"><Phone /> {phone}</a>
              : <Link to="/contact" className="btn btn--primary btn--lg"><Phone /> Contact the Bar office</Link>}
          </div>
        </div>
      </section>
    </>
  );
}
