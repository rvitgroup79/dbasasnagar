// INDICATIVE holiday list for design. The official list for district courts
// is notified by the Punjab & Haryana High Court; admin will publish it here.
// Lunar festivals can shift by a day once officially notified.
import { AGM_DATE, nextLokAdalat } from './association.js';

export const HOLIDAY_TYPES = {
  gazetted: { label: 'Gazetted holiday', tone: 'sandstone' },
  court: { label: 'Court holiday', tone: 'ink' },
  vacation: { label: 'Vacation', tone: 'gold' },
  association: { label: 'Association', tone: 'green' },
};

// The 2027 list. The dates are saved as written, whatever day the seed is run.
const list = [
  { date: '2027-01-15', name: 'Parkash Gurpurab of Sri Guru Gobind Singh Ji', type: 'gazetted' },
  { date: '2027-01-26', name: 'Republic Day', type: 'gazetted' },

  { date: '2027-02-20', name: 'Guru Ravidas Jayanti', type: 'gazetted' },

  { date: '2027-03-06', name: 'Maha Shivratri', type: 'gazetted' },
  { date: '2027-03-10', name: 'Id-ul-Fitr', type: 'gazetted' },
  { date: '2027-03-23', name: 'Holi', type: 'gazetted' },
  { date: '2027-03-23', name: 'Shaheedi Diwas of Bhagat Singh, Sukhdev and Rajguru Ji', type: 'gazetted' },
  { date: '2027-03-26', name: 'Good Friday', type: 'gazetted' },

  { date: '2027-04-08', name: 'Guru Nabha Dass Ji Jayanti', type: 'gazetted' },
  { date: '2027-04-14', name: 'Baisakhi & Dr. B. R. Ambedkar Jayanti', type: 'gazetted' },
  { date: '2027-04-15', name: 'Ram Navami', type: 'gazetted' },
  { date: '2027-04-19', name: 'Mahavir Jayanti', type: 'gazetted' },

  { date: '2027-05-01', name: 'May Day', type: 'gazetted' },
  { date: '2027-05-08', name: 'Bhagwan Parshuram Jayanti', type: 'gazetted' },
  { date: '2027-05-17', name: 'Id-ul-Zuha (Bakrid)', type: 'gazetted' },

  { date: '2027-06-08', name: 'Martyrdom Day of Sri Guru Arjun Dev Ji', type: 'gazetted' },
  { date: '2027-06-18', name: 'Kabir Jayanti', type: 'gazetted' },

  { date: '2027-07-31', name: 'Martyrdom Day of Shaheed Udham Singh Ji', type: 'gazetted' },

  { date: '2027-08-15', name: 'Independence Day', type: 'gazetted' },
  { date: '2027-08-25', name: 'Janmashtami', type: 'gazetted' },

  { date: '2027-09-30', name: 'Birthday of Prophet Muhammad (Id-e-Milad)', type: 'gazetted' },

  { date: '2027-10-02', name: 'Gandhi Jayanti', type: 'gazetted' },
  { date: '2027-10-09', name: 'Dussehra', type: 'gazetted' },
  { date: '2027-10-15', name: 'Maharishi Valmiki Jayanti', type: 'gazetted' },
  { date: '2027-10-29', name: 'Diwali', type: 'gazetted' },
  { date: '2027-10-30', name: 'Vishwakarma Day', type: 'gazetted' },

  { date: '2027-11-14', name: 'Guru Nanak Dev Ji Gurpurab', type: 'gazetted' },
  { date: '2027-11-16', name: 'Martyrdom Day of Sardar Kartar Singh Sarabha', type: 'gazetted' },

  { date: '2027-12-03', name: 'Martyrdom Day of Sri Guru Tegh Bahadur Ji', type: 'gazetted' },
  { date: '2027-12-25', name: 'Christmas Day', type: 'gazetted' },
  { date: '2027-12-28', name: 'Shaheedi Sabha, Sri Fatehgarh Sahib', type: 'gazetted' },
];

export const holidays = [
  ...list,
  // Association days, from the demo calendar in association.js (December 2026)
  { date: nextLokAdalat.date, name: 'National Lok Adalat (courts working)', type: 'association' },
  { date: AGM_DATE, name: 'Annual General Meeting, DBA', type: 'association' },
].sort((a, b) => a.date.localeCompare(b.date));
