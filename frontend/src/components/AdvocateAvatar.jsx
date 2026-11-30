// Illustrated advocate portraits used as sample "photos" until members upload
// their own. Every portrait wears the advocate's black coat and white bands.
// The look is derived from the person's name, so it never changes between visits.

const SKIN = ['#E8B992', '#D9A27A', '#C98E66', '#B97C55', '#A86B47', '#F0C8A4'];
const SKIN_SHADE = ['#D6A47C', '#C68E66', '#B57B54', '#A66B45', '#94593A', '#DDB38E'];
const HAIR = ['#1E1A17', '#2B211B', '#3A2A20', '#4A3426', '#141414'];
const GREY = ['#6E6A66', '#8D8985', '#B2AEA9'];
const TURBAN = ['#1F3A5F', '#E3A32B', '#F2EFE6', '#7A1F2B', '#D96C8C', '#2E6A4F', '#111418', '#5C8FB8', '#C0502E', '#EFE3A0'];
const BG = ['#EBE2D3', '#E3ECF3', '#F4EAD5', '#E2F0E8', '#F5E4DC', '#E6E8EB'];

export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const pick = (arr, n) => arr[n % arr.length];

/** Infer the illustration style from a typical Punjabi / North-Indian name. */
export function looksOf(name = '', opts = {}) {
  const n = name.toLowerCase();
  const female = opts.gender ? opts.gender === 'f' : / kaur\b/.test(n) || /^(adv\. )?(harleen|simran|pooja|neha|ritika|kamaljeet|meenakshi|sakshi|ankita|isha|sukhwinder kaur|gurpreet kaur|priya|anjali|nidhi|shalini|komal|ritu|sonia|divya|jasleen|manpreet kaur|navneet kaur|kiran|swati|aarti|deepika|payal|rupinder kaur|tanvi|mehak|ishita|shruti|nisha|rashmi|amrita|sunita|preeti|parul|vandana|jyoti|monika|ekta)/.test(n.replace(/^adv\. /, ''));
  const sikhMale = !female && / singh\b/.test(n);
  return { female, turban: opts.turban ?? sikhMale };
}

export default function AdvocateAvatar({ name = '', className = '', gender, turban: forceTurban, title, face = /mini-portrait|member-card__photo|sidebar__photo/.test(className) }) {
  const h = hash(name || 'x');
  const { female, turban } = looksOf(name, { gender, turban: forceTurban });
  const si = h % SKIN.length;
  const skin = SKIN[si];
  const shade = SKIN_SHADE[si];
  const senior = (h >>> 3) % 4 === 0;
  const hair = senior && !female ? pick(GREY, h >>> 5) : pick(HAIR, h >>> 5);
  const bg = pick(BG, h >>> 7);
  const glasses = (h >>> 9) % 4 === 0;
  const turbanColor = pick(TURBAN, h >>> 11);
  const beardColor = senior ? pick(GREY, h >>> 13) : pick(HAIR, h >>> 13);
  const maleStyle = (h >>> 15) % 3; // 0 clean, 1 stubble, 2 moustache
  const femaleStyle = (h >>> 17) % 3; // 0 long, 1 bun, 2 shoulder
  const eye = '#2A211C';

  return (
    <svg className={`portrait ${className}`} viewBox={face ? '22 20 76 76' : '0 0 120 140'} preserveAspectRatio="xMidYMid slice" role="img" aria-label={title || (name ? `${name} (illustration)` : 'Advocate illustration')}>
      <rect width="120" height="140" fill={bg} />

      {/* long hair sits behind the head and shoulders */}
      {female && femaleStyle !== 1 && (
        <path d={femaleStyle === 0
          ? 'M34 60 C32 30 88 30 86 60 C88 86 92 104 88 116 L32 116 C28 104 32 86 34 60 Z'
          : 'M35 60 C33 32 87 32 85 60 C86 76 88 90 84 98 L36 98 C32 90 34 76 35 60 Z'} fill={hair} />
      )}

      {/* coat, shirt and bands */}
      <path d="M6 140 C8 113 28 100 60 100 C92 100 112 113 114 140 Z" fill="#1C2229" />
      <path d="M45 100 L60 128 L75 100 Z" fill="#FFFFFF" />
      <path d="M45 100 L56 130 L49 140 L33 140 L38 105 Z" fill="#262D36" />
      <path d="M75 100 L64 130 L71 140 L87 140 L82 105 Z" fill="#262D36" />
      <path d="M55.6 107 L59.6 108 L59 123 L54.4 122 Z" fill="#FFFFFF" stroke="#C9CED4" strokeWidth="0.6" />
      <path d="M64.4 107 L60.4 108 L61 123 L65.6 122 Z" fill="#FFFFFF" stroke="#C9CED4" strokeWidth="0.6" />

      {/* neck and head */}
      <rect x="52" y="80" width="16" height="24" rx="7" fill={shade} />
      <ellipse cx="40.5" cy="64" rx="4" ry="6" fill={shade} />
      <ellipse cx="79.5" cy="64" rx="4" ry="6" fill={shade} />
      <ellipse cx="60" cy="61" rx="20" ry="24" fill={skin} />

      {/* hair / turban */}
      {turban ? (
        <g>
          <path d="M37 60 C33 33 49 23 60 23 C72 23 88 32 83 60 C78 50 70 45 60 45 C50 45 42 50 37 60 Z" fill={turbanColor} />
          <path d="M42 44 C52 36 66 34 80 42" stroke="rgba(0,0,0,0.16)" strokeWidth="1.6" fill="none" />
          <path d="M40 51 C52 42 68 40 82 50" stroke="rgba(0,0,0,0.16)" strokeWidth="1.6" fill="none" />
          <path d="M57 45 L60 37 L63 45 Z" fill="rgba(0,0,0,0.22)" />
        </g>
      ) : female ? (
        <g>
          <path d="M38 62 C35 26 85 26 82 62 C79 46 70 40 60 40 C50 40 41 46 38 62 Z" fill={hair} />
          <path d="M60 41 C52 43 46 50 44 58" stroke={hair} strokeWidth="5" fill="none" strokeLinecap="round" />
          {femaleStyle === 1 && <circle cx="60" cy="34" r="9" fill={hair} />}
        </g>
      ) : (
        <path d={senior
          ? 'M40 60 C39 42 47 36 60 36 C73 36 81 42 80 60 C78 52 76 49 72 48 C66 46 54 46 48 48 C44 49 42 52 40 60 Z'
          : 'M40 58 C38 38 50 33 61 33 C74 33 83 40 80 58 C78 49 72 45 60 45 C50 45 43 49 40 58 Z'} fill={hair} />
      )}

      {/* face */}
      <path d="M49 56.5 Q53 54.5 56.5 56.5" stroke={turban || !female ? beardColor : hair} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M63.5 56.5 Q67 54.5 71 56.5" stroke={turban || !female ? beardColor : hair} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <ellipse cx="53" cy="61.5" rx="2" ry="2.3" fill={eye} />
      <ellipse cx="67" cy="61.5" rx="2" ry="2.3" fill={eye} />
      <path d="M60 63 L58 71 Q60 72.5 62 71" stroke={shade} strokeWidth="1.4" fill="none" strokeLinecap="round" />
      {female && <><circle cx="49" cy="69" r="3" fill="#E89A8A" opacity="0.25" /><circle cx="71" cy="69" r="3" fill="#E89A8A" opacity="0.25" /></>}

      {/* beard & moustache */}
      {turban ? (
        <g fill={beardColor}>
          <path d="M40 64 C40 90 50 101 60 101 C70 101 80 90 80 64 C77 77 70 82 60 82 C50 82 43 77 40 64 Z" />
          <path d="M50 76 C54 72.5 58 73.5 60 75 C62 73.5 66 72.5 70 76 C66 77.5 62 77.5 60 76.6 C58 77.5 54 77.5 50 76 Z" />
        </g>
      ) : !female && maleStyle === 2 ? (
        <path d="M51 75.5 C55 72.5 58 73.5 60 74.6 C62 73.5 65 72.5 69 75.5 C65 76.8 62 76.6 60 75.8 C58 76.6 55 76.8 51 75.5 Z" fill={beardColor} />
      ) : !female && maleStyle === 1 ? (
        <path d="M41 66 C42 86 51 92 60 92 C69 92 78 86 79 66 C76 78 70 83 60 83 C50 83 44 78 41 66 Z" fill={beardColor} opacity="0.35" />
      ) : null}

      <path d={turban ? 'M55 79.5 Q60 81.5 65 79.5' : 'M54.5 78.5 Q60 82 65.5 78.5'} stroke={turban ? '#F5EDE6' : '#8A4B3B'} strokeWidth="1.6" fill="none" strokeLinecap="round" />

      {glasses && (
        <g stroke="#2A2E33" strokeWidth="1.3" fill="rgba(255,255,255,0.12)">
          <rect x="46.5" y="57" width="12" height="9" rx="3.5" />
          <rect x="61.5" y="57" width="12" height="9" rx="3.5" />
          <path d="M58.5 61 L61.5 61" />
        </g>
      )}
    </svg>
  );
}
