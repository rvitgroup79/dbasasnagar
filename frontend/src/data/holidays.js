// INDICATIVE holiday list for design. The official list for district courts
// is notified by the Punjab & Haryana High Court; admin will publish it here.
// Lunar festivals can shift by a day once officially notified.

export const HOLIDAY_TYPES = {
  gazetted: { label: 'Gazetted holiday', tone: 'sandstone' },
  court: { label: 'Court holiday', tone: 'ink' },
  vacation: { label: 'Vacation', tone: 'gold' },
  association: { label: 'Association', tone: 'green' },
};

export const holidays = [
  { date: '2026-01-01', name: "New Year's Day", type: 'court' },
  { date: '2026-01-26', name: 'Republic Day', type: 'gazetted' },
  { date: '2026-02-01', name: 'Guru Ravidas Jayanti', type: 'gazetted' },
  { date: '2026-02-15', name: 'Maha Shivratri', type: 'gazetted' },
  { date: '2026-03-04', name: 'Holi', type: 'gazetted' },
  { date: '2026-03-21', name: 'Id-ul-Fitr', type: 'gazetted' },
  { date: '2026-03-26', name: 'Ram Navami', type: 'gazetted' },
  { date: '2026-03-31', name: 'Mahavir Jayanti', type: 'gazetted' },
  { date: '2026-04-03', name: 'Good Friday', type: 'gazetted' },
  { date: '2026-04-14', name: 'Baisakhi & Dr. B. R. Ambedkar Jayanti', type: 'gazetted' },
  { date: '2026-05-01', name: 'Buddha Purnima / May Day', type: 'gazetted' },
  { date: '2026-05-27', name: 'Id-ul-Zuha (Bakrid)', type: 'gazetted' },
  { date: '2026-06-01', end: '2026-06-30', name: 'Summer vacation (civil courts)', type: 'vacation' },
  { date: '2026-06-26', name: 'Muharram', type: 'gazetted' },
  { date: '2026-08-15', name: 'Independence Day', type: 'gazetted' },
  { date: '2026-09-04', name: 'Janmashtami', type: 'gazetted' },
  { date: '2026-10-02', name: 'Gandhi Jayanti', type: 'gazetted' },
  { date: '2026-10-20', name: 'Dussehra', type: 'gazetted' },
  { date: '2026-11-08', name: 'Diwali', type: 'gazetted' },
  { date: '2026-11-09', name: 'Vishwakarma Day', type: 'court' },
  { date: '2026-11-24', name: 'Guru Nanak Dev Ji Gurpurab', type: 'gazetted' },
  { date: '2026-12-12', name: 'National Lok Adalat (courts working)', type: 'association' },
  { date: '2026-12-19', name: 'Annual General Meeting, DBA', type: 'association' },
  { date: '2026-12-25', name: 'Christmas Day', type: 'gazetted' },
  { date: '2026-12-26', end: '2026-12-31', name: 'Winter break (civil courts)', type: 'vacation' },
  { date: '2027-01-01', name: "New Year's Day", type: 'court' },
  { date: '2027-01-13', name: 'Lohri', type: 'court' },
  { date: '2027-01-26', name: 'Republic Day', type: 'gazetted' },
];
