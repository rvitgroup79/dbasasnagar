// LIST OF JUDICIAL OFFICERS — taken from the official District Court website
// https://sasnagar.dcourts.gov.in/list-of-judges/ (fetched 2026-12-01).
// Photos are saved in public/images/judges/. Update after every transfer order
// (Admin → Judges, Leave & Lok Adalat).

import { GROUP } from '../../src/config/courtGroups.js';

export const officersSource = 'https://sasnagar.dcourts.gov.in/list-of-judges/';
export const officersUpdated = '2026-12-01';

// `group` is one of GROUP from src/config/courtGroups.js — the list the group seeder (npm run db:seed:court-groups)
// puts in the CourtGroup table. The demo seed links each officer to that group's row in the database.
export const judicialOfficers = [
  {
    "group": GROUP.DISTRICT_SESSIONS_JUDGE,
    "officers": [
      {
        "id": "atul-kasana",
        "name": "Sh. Atul Kasana",
        "designation": "District & Sessions Judge",
        "room": "1",
        "location": "Ground Floor (Block-A)",
        "photo": "/images/judges/atul-kasana.webp"
      }
    ]
  },
  {
    "group": GROUP.ADDL_DISTRICT_SESSIONS_JUDGES,
    "officers": [
      {
        "id": "hardip-singh",
        "name": "Sh. Hardip Singh",
        "designation": "Additional District and Sessions Judge",
        "room": "4",
        "location": "First Floor (Block-A), SAS Nagar",
        "photo": "/images/judges/hardip-singh.webp"
      },
      {
        "id": "neetika-verma",
        "name": "Ms. Neetika Verma",
        "designation": "Additional District and Sessions Judge",
        "room": "8",
        "location": "Second Floor (Block-A)",
        "photo": "/images/judges/neetika-verma.webp"
      },
      {
        "id": "tejpartap-singh-randhawa",
        "name": "Sh. Tejpartap Singh Randhawa",
        "designation": "Additional District and Sessions Judge",
        "room": "13",
        "location": "Fourth Floor (Block-A)",
        "photo": "/images/judges/tejpartap-singh-randhawa.webp"
      },
      {
        "id": "amanpreet-singh",
        "name": "Sh. Amanpreet Singh",
        "designation": "Additional District and Sessions Judge",
        "room": "10",
        "location": "Third Floor (Block-A), SAS Nagar",
        "photo": "/images/judges/amanpreet-singh.webp"
      },
      {
        "id": "rajesh-ahluwalia",
        "name": "Sh. Rajesh Ahluwalia",
        "designation": "Additional District and Sessions Judge",
        "room": "14",
        "location": "Fourth Floor (Block-A)",
        "photo": "/images/judges/rajesh-ahluwalia.webp"
      },
      {
        "id": "navdeep-kaur-gill",
        "name": "Ms. Navdeep Kaur Gill",
        "designation": "Additional District and Sessions Judge",
        "room": "5",
        "location": "First Floor (Block-A)",
        "photo": "/images/judges/navdeep-kaur-gill.webp"
      }
    ]
  },
  {
    "group": GROUP.NIA_COURT,
    "officers": [
      {
        "id": "dinesh-kumar-wadhwa",
        "name": "Sh. Dinesh Kumar Wadhwa",
        "designation": "Special Judge NIA",
        "room": "3",
        "location": "First Floor (Block-A), SAS Nagar",
        "photo": "/images/judges/dinesh-kumar-wadhwa.webp"
      }
    ]
  },
  {
    "group": GROUP.SPECIAL_COURT_PC_ACT,
    "officers": [
      {
        "id": "jagdeep-kaur-virk",
        "name": "Ms. Jagdeep Kaur Virk",
        "designation": "Special Judge (PC Act)",
        "room": "21",
        "location": "Third Floor (Block-B), SAS Nagar",
        "photo": "/images/judges/jagdeep-kaur-virk.webp"
      },
      {
        "id": "prashant-verma",
        "name": "Sh. Prashant Verma",
        "designation": "Special Judge (PC Act)",
        "room": "22",
        "location": "Third Floor (Block-A)",
        "photo": "/images/judges/prashant-verma.webp"
      }
    ]
  },
  {
    "group": GROUP.CBI_COURTS,
    "officers": [
      {
        "id": "baljinder-singh-sra",
        "name": "Sh. Baljinder Singh Sra",
        "designation": "Special Judge, CBI",
        "room": "17",
        "location": "First Floor (Block-B), SAS Nagar",
        "photo": "/images/judges/baljinder-singh-sra.webp"
      },
      {
        "id": "yukti-goyal",
        "name": "Sh. Yukti Goyal",
        "designation": "Special Judge, CBI",
        "room": "16",
        "location": "First Floor (Block-B), SAS Nagar",
        "photo": "/images/judges/yukti-goyal.webp"
      },
      {
        "id": "karanvir-singh-maju",
        "name": "Sh. Karanvir Singh Maju",
        "designation": "Special Judicial Magistrate, CBI",
        "room": "18",
        "location": "Second Floor (Block-B), SAS Nagar",
        "photo": "/images/judges/karanvir-singh-maju.webp"
      }
    ]
  },
  {
    "group": GROUP.FAST_TRACK_POCSO,
    "officers": [
      {
        "id": "vikrant-kumar",
        "name": "Sh. Vikrant Kumar",
        "designation": "Additional District and Sessions Judge",
        "room": "7",
        "location": "Second Floor (Block-A), SAS Nagar",
        "photo": "/images/judges/vikrant-kumar.webp"
      }
    ]
  },
  {
    "group": GROUP.FAMILY_COURT,
    "officers": [
      {
        "id": "balwinder-kumar-ii",
        "name": "Sh. Balwinder Kumar II",
        "designation": "Principal Judge, Family Court",
        "room": "15",
        "location": "Ground Floor (Block-B), SAS Nagar",
        "photo": "/images/judges/balwinder-kumar-ii.webp"
      },
      {
        "id": "randhir-verma",
        "name": "Sh. Randhir Verma",
        "designation": "Addl. Principal Judge, Family Court",
        "room": "11",
        "location": "Third Floor (Block-A), SAS Nagar",
        "photo": "/images/judges/randhir-verma.webp"
      }
    ]
  },
  {
    "group": GROUP.INDUSTRIAL_TRIBUNAL,
    "officers": [
      {
        "id": "kamal-varinder",
        "name": "Ms. Kamal Varinder",
        "designation": "Presiding Officer, Industrial Tribunal",
        "room": "",
        "location": "SAS Nagar",
        "photo": "/images/judges/kamal-varinder.webp"
      }
    ]
  },
  {
    "group": GROUP.CIVIL_JUDGE_SR_DIV,
    "officers": [
      {
        "id": "rupinder-singh",
        "name": "Sh. Rupinder Singh",
        "designation": "Civil Judge (Senior Division)",
        "room": "9",
        "location": "First Floor (Block-A), SAS Nagar",
        "photo": "/images/judges/rupinder-singh.webp"
      }
    ]
  },
  {
    "group": GROUP.CJM,
    "officers": [
      {
        "id": "ravneet-singh",
        "name": "Sh. Ravneet Singh",
        "designation": "Chief Judicial Magistrate",
        "room": "2",
        "location": "Ground Floor (Block-A), SAS Nagar",
        "photo": "/images/judges/ravneet-singh.webp"
      }
    ]
  },
  {
    "group": GROUP.DLSA_SECRETARY,
    "officers": [
      {
        "id": "megha-dhaliwal",
        "name": "Ms. Megha Dhaliwal",
        "designation": "Secretary, District Legal Services Authority, SAS Nagar",
        "room": "",
        "location": "Ground Floor (Block-C), SAS Nagar",
        "photo": "/images/judges/megha-dhaliwal.webp"
      }
    ]
  },
  {
    "group": GROUP.ADDL_CIVIL_JUDGE_SR_DIV,
    "officers": [
      {
        "id": "manpreet-kaur-ii",
        "name": "Ms. Manpreet Kaur – II",
        "designation": "Additional Civil Judge (Senior Division)",
        "room": "6",
        "location": "Second Floor (Block-A), SAS Nagar",
        "photo": "/images/judges/manpreet-kaur-ii.webp"
      }
    ]
  },
  {
    "group": GROUP.CIVIL_JUDGE_JR_DIV,
    "officers": [
      {
        "id": "abhay-rajan-shukla",
        "name": "Sh. Abhay Rajan Shukla",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "12",
        "location": "Fourth Floor (Block-A), SAS Nagar",
        "photo": "/images/judges/abhay-rajan-shukla.webp"
      },
      {
        "id": "poonam-kashyap",
        "name": "Ms. Poonam Kashyap",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "19",
        "location": "Second Floor (Block-B), SAS Nagar",
        "photo": "/images/judges/poonam-kashyap.webp"
      },
      {
        "id": "kirandeep-singh",
        "name": "Sh. Kirandeep Singh",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "21",
        "location": "Third Floor (Block-B), SAS Nagar",
        "photo": "/images/judges/kirandeep-singh.webp"
      },
      {
        "id": "sangam-kaushal",
        "name": "Sh. Sangam Kaushal",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "23",
        "location": "Fourth Floor (Block-B), SAS Nagar",
        "photo": "/images/judges/sangam-kaushal.webp"
      },
      {
        "id": "haramrit-kaur",
        "name": "Ms. Haramrit Kaur",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "23B",
        "location": "Fourth Floor (Block-C), SAS Nagar",
        "photo": "/images/judges/haramrit-kaur.webp"
      },
      {
        "id": "pallav-arora",
        "name": "Sh. Pallav Arora",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "23A",
        "location": "Fourth Floor (Block-C), SAS Nagar",
        "photo": "/images/judges/pallav-arora.webp"
      },
      {
        "id": "sarveesha-sharma",
        "name": "Ms. Sarveesha Sharma",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "17B",
        "location": "First Floor (Block-C), SAS Nagar",
        "photo": "/images/judges/sarveesha-sharma.webp"
      },
      {
        "id": "gurleen-kaur",
        "name": "Ms. Gurleen Kaur",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "17C",
        "location": "First Floor (Block-C), SAS Nagar",
        "photo": "/images/judges/gurleen-kaur.webp"
      },
      {
        "id": "anu-choudhary",
        "name": "Ms. Anu Choudhary",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "17A",
        "location": "First Floor (Block-C), SAS Nagar",
        "photo": "/images/judges/anu-choudhary.webp"
      }
    ]
  },
  {
    "group": GROUP.SUB_DIVISION_DERA_BASSI,
    "officers": [
      {
        "id": "navreet-kaur",
        "name": "Ms. Navreet Kaur",
        "designation": "Additional Civil Judge (Senior Division)",
        "room": "",
        "location": "Ground Floor (Block-A), Dera Bassi",
        "photo": "/images/judges/navreet-kaur.webp"
      },
      {
        "id": "sudipa-kaur",
        "name": "Ms. Sudipa Kaur",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "",
        "location": "Ground Floor (Block-C), Dera Bassi",
        "photo": "/images/judges/sudipa-kaur.webp"
      },
      {
        "id": "parneet-kaur",
        "name": "Ms. Parneet Kaur",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "",
        "location": "Ground Floor (Block-A), Dera Bassi",
        "photo": "/images/judges/parneet-kaur.webp"
      },
      {
        "id": "gurpreet-kaur-iv",
        "name": "Ms. Gurpreet Kaur-IV",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "",
        "location": "First Floor (Block-A), Dera Bassi",
        "photo": "/images/judges/gurpreet-kaur-iv.webp"
      },
      {
        "id": "nandita",
        "name": "Ms. Nandita",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "",
        "location": "First Floor (Block-A), Dera Bassi",
        "photo": "/images/judges/nandita.webp"
      },
      {
        "id": "dauphin-ghotra",
        "name": "Ms. Dauphin Ghotra",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "",
        "location": "First Floor (Block-A), Dera Bassi",
        "photo": "/images/judges/dauphin-ghotra.webp"
      },
      {
        "id": "yogita",
        "name": "Ms. Yogita",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "",
        "location": "First Floor (Block-A), Dera Bassi",
        "photo": "/images/judges/yogita.webp"
      },
      {
        "id": "jasmine",
        "name": "Ms. Jasmine",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "",
        "location": "Ground Floor (Block-B), Dera Bassi",
        "photo": "/images/judges/jasmine.webp"
      },
      {
        "id": "renika-gera",
        "name": "Ms. Renika Gera",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "",
        "location": "Ground Floor (Block-B), Dera Bassi",
        "photo": "/images/judges/renika-gera.webp"
      },
      {
        "id": "manmeet-kaur",
        "name": "Ms. Manmeet Kaur",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "",
        "location": "Ground Floor (Block-B), Dera Bassi",
        "photo": "/images/judges/manmeet-kaur.webp"
      }
    ]
  },
  {
    "group": GROUP.SUB_DIVISION_KHARAR,
    "officers": [
      {
        "id": "hasan-deep-singh-bajwa",
        "name": "Sh. Hasan Deep Singh Bajwa",
        "designation": "Additional Civil Judge (Senior Division)",
        "room": "",
        "location": "Kharar",
        "photo": "/images/judges/hasan-deep-singh-bajwa.webp"
      },
      {
        "id": "gurmehtab-singh",
        "name": "Sh. Gurmehtab Singh",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "",
        "location": "Kharar",
        "photo": "/images/judges/gurmehtab-singh.webp"
      },
      {
        "id": "tanveer-singh-madhav",
        "name": "Sh. Tanveer Singh Madhav",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "",
        "location": "Kharar",
        "photo": "/images/judges/tanveer-singh-madhav.webp"
      },
      {
        "id": "mandeep-singh-kainth",
        "name": "Sh. Mandeep Singh Kainth",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "2",
        "location": "Kharar",
        "photo": "/images/judges/mandeep-singh-kainth.webp"
      },
      {
        "id": "shweta-dass",
        "name": "Ms. Shweta Dass",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "5",
        "location": "Kharar",
        "photo": "/images/judges/shweta-dass.webp"
      },
      {
        "id": "ankita-gupta",
        "name": "Dr. Ankita Gupta",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "",
        "location": "Kharar",
        "photo": "/images/judges/ankita-gupta.webp"
      },
      {
        "id": "seema-agnihotri",
        "name": "Dr. Seema Agnihotri",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "",
        "location": "Kharar",
        "photo": "/images/judges/seema-agnihotri.webp"
      },
      {
        "id": "chahat-chhabra",
        "name": "Ms. Chahat Chhabra",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "1",
        "location": "Kharar",
        "photo": "/images/judges/chahat-chhabra.webp"
      },
      {
        "id": "maitri-kakkar",
        "name": "Ms. Maitri Kakkar",
        "designation": "Civil Judge (Junior Division)-cum-Judicial Magistrate First Class",
        "room": "6",
        "location": "Kharar",
        "photo": "/images/judges/maitri-kakkar.webp"
      }
    ]
  }
];

// Station of each group: SAS Nagar (Sector 76 complex), Dera Bassi or Kharar.
// These must be CourtStation names (src/config/courtStations.js): the demo seed links each officer to its row.
export const stationOf = (group) => (/Dera Bassi/i.test(group) ? 'Dera Bassi' : /Kharar/i.test(group) ? 'Kharar' : 'SAS Nagar');
export const allOfficers = judicialOfficers.flatMap((g) => g.officers.map((o) => ({ ...o, group: g.group, station: stationOf(g.group) })));
export const officerById = (id) => allOfficers.find((o) => o.id === id);
