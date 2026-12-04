// The Website policies page (/policies) the database starts with: Disclaimer, Privacy policy,
// Terms of use and the line above the photo credits table. `npm run db:seed:policies` copies it
// into the ContentBlock table (key "policies"); from then on the Bar office edits it in
// Admin → Website Content → Website policies. Until it is in the database, the website shows this.
//
// Each section: `id` is its link (/policies#privacy), `title` its heading, `body` its paragraphs.
// In the text, [office email] is shown as the Bar office's email address from Site Settings →
// Association contact (or a link to the Contact page when no email is saved there).
export const OFFICE_EMAIL_TOKEN = '[office email]';

export const DEFAULT_POLICIES = {
  sections: [
    {
      id: 'disclaimer',
      title: 'Disclaimer',
      body: [
        'This website is maintained by the District Bar Association, SAS Nagar for the information of its members and the public. Information about courts, holidays and Lok Adalats is given for convenience; the official notifications of the Hon’ble High Court, the District Court and the Legal Services Authorities prevail.',
        'Nothing on this website is legal advice or an advertisement or solicitation by any advocate. The members’ directory lists names, enrolment numbers and practice areas only so that colleagues and courts can reach members, in line with the Bar Council of India rules.',
      ],
    },
    {
      id: 'privacy',
      title: 'Privacy policy',
      body: [
        'We collect only what is needed to run the Association: members’ name, enrolment number, contact details and subscription payments. The e-Directory shows each member’s enrolment number, email, mobile and chamber address so that colleagues and the courts can reach them. A member can ask the Bar office to hide their mobile number or email.',
        'Other members cannot see an advocate’s e-Diary. Bar office administrators given permission can see an advocate’s cases (case number, title, court, dates, status and hearing history), but never the private notes, which only the advocate can see. Payment card details are handled by the payment gateway and never stored on this website.',
        `To correct or remove your details, write to ${OFFICE_EMAIL_TOKEN}.`,
      ],
    },
    {
      id: 'terms',
      title: 'Terms of use',
      body: [
        'Members are responsible for keeping their login details safe and for the accuracy of the entries in their own diary. Content on this website may be shared with credit to the District Bar Association, SAS Nagar.',
      ],
    },
  ],
  creditsIntro: 'Photographs used under Creative Commons licences from Wikimedia Commons. Sample event photographs will be replaced with the Association’s own pictures.',
};
