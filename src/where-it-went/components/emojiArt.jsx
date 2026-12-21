import { NORA } from './NoraAvatar';

/**
 * What each emoji is drawn as, on 100 × 100. The keys are emoji because that is
 * what Notion stores as a category's or an account's page icon: the drawing is
 * only how it is shown. Keys carry no U+FE0F; Emoji.jsx strips it before
 * looking one up. Flat shapes, darker facet on the right, readable at 16px.
 */

const CORAL = ['#f09a7b', '#a33f36'];
const TEAL = ['#63b7a2', '#1a5555'];
const GOLD = ['#f5cb5f', '#b0661f'];
const VIOLET = ['#ab90e6', '#46318d'];
const BLUE = ['#6f82d6', '#232a63'];
const SKY = ['#8ccbea', '#2f63a5'];
const LEAF = ['#a9d28a', '#2f6b52'];
const ROSE = ['#dc7f99', '#6a2650'];

const CREAM = '#fff7e6';
const TAN = '#ecd9b4';
const INK = '#232a4b';
const SUN = '#f7c94f';
const AMBER = '#d8942c';
const RED = '#e0654f';
const DEEP = '#a83b3c';
const GREEN = '#4f9d6a';
const PINE = '#2f6b52';
const STEEL = '#8f9cc4';

const columns = (
  <>
    <path d="M26 45 H35 V70 H26Z M45.5 45 H54.5 V70 H45.5Z M65 45 H74 V70 H65Z" fill={CREAM} />
    <path d="M31 45 H35 V70 H31Z M50.5 45 H54.5 V70 H50.5Z M70 45 H74 V70 H70Z" fill={TAN} />
    <path d="M20 70 H80 V76 H20Z M15 76 H85 V83 H15Z" fill={CREAM} />
    <path d="M50 76 H85 V83 H50Z" fill={TAN} />
  </>
);

const banknote = (light, dark, mark) => (
  <>
    <g transform="rotate(-9 50 50)">
      <rect x="17" y="24" width="66" height="38" rx="5" fill={dark} />
    </g>
    <rect x="15" y="37" width="70" height="40" rx="5" fill={light} />
    <path d="M60 37 H80 Q85 37 85 42 V72 Q85 77 80 77 H46Z" fill={dark} opacity="0.35" />
    <rect x="21" y="43" width="58" height="28" rx="2" fill="none" stroke={CREAM} strokeWidth="2.5" opacity="0.7" />
    <circle cx="50" cy="57" r="12.5" fill={CREAM} />
    <path d={mark} fill="none" stroke={dark} strokeWidth="3.5" strokeLinecap="round" />
  </>
);
const DOLLAR = 'M54.5 52.5 Q50 49 46.5 52 Q45 56 50 57 Q55.5 58 53.5 62 Q50 65 45.5 61.5 M50 47.5 V66.5';
const EURO = 'M55 51.5 Q50 47.5 46.5 53 Q45 57 46.5 61 Q50 66.5 55 62.5 M42.5 55.3 H51 M42.5 59 H50';

const loop = [0, 180].map((a) => (
  <g key={a} transform={`rotate(${a} 50 50)`}>
    <path d="M24 53 V48 Q24 33 39 33 H64" fill="none" stroke={a ? SUN : CREAM} strokeWidth="8.5" strokeLinecap="round" />
    <path d="M61 19 L80 33 L61 47Z" fill={a ? SUN : CREAM} />
  </g>
));

const calendar = (
  <>
    <rect x="21" y="24" width="58" height="56" rx="7" fill={CREAM} />
    <path d="M21 41 V31 Q21 24 28 24 H72 Q79 24 79 31 V41Z" fill={RED} />
    <path d="M35 18 V29 M65 18 V29" stroke={INK} strokeWidth="5" strokeLinecap="round" />
    <path d="M30 49 h9 v8 h-9Z M45.5 49 h9 v8 h-9Z M61 49 h9 v8 h-9Z M30 63 h9 v8 h-9Z" fill={TAN} />
    <path d="M45.5 63 h9 v8 h-9Z" fill={RED} />
  </>
);

const star = (x, y, r) => {
  const q = r * 0.2;
  return `M${x} ${y - r} Q${x + q} ${y - q} ${x + r} ${y} Q${x + q} ${y + q} ${x} ${y + r} Q${x - q} ${y + q} ${x - r} ${y} Q${x - q} ${y - q} ${x} ${y - r}Z`;
};

export const EMOJI_ART = {
  // ── Income and money ────────────────────────────────────────────────────
  '💰': [LEAF, <>
    <path d="M39 31 Q14 52 20 72 Q24 86 50 86 Q76 86 80 72 Q86 52 61 31Z" fill={SUN} />
    <path d="M61 31 Q86 52 80 72 Q76 86 50 86 Q72 70 56 31Z" fill={AMBER} opacity="0.65" />
    <path d="M34 13 Q42 18 50 14 Q58 18 66 13 L60 29 H40Z" fill={SUN} />
    <path d="M36 27 H64 V34 H36Z" fill={DEEP} />
    <path d="M58 52 Q50 45 43.5 50.5 Q41 58 50 60 Q60 62 57 69.5 Q50 75.5 41.5 68.5 M50 43 V77" fill="none" stroke={CREAM} strokeWidth="5" strokeLinecap="round" />
  </>],
  '💼': [SKY, <>
    <path d="M37 34 V26 Q37 20 43 20 H57 Q63 20 63 26 V34" fill="none" stroke={INK} strokeWidth="6" />
    <rect x="15" y="32" width="70" height="48" rx="7" fill="#a5623a" />
    <path d="M15 54 H85 V73 Q85 80 78 80 H22 Q15 80 15 73Z" fill="#7d4229" />
    <path d="M15 39 Q15 32 22 32 H78 Q85 32 85 39 V50 Q50 64 15 50Z" fill="#c47c49" />
    <rect x="43" y="49" width="14" height="14" rx="3" fill={SUN} />
    <path d="M50 49 H54 Q57 49 57 52 V60 Q57 63 54 63 H50Z" fill={AMBER} />
  </>],
  '💻': [TEAL, <>
    <rect x="21" y="23" width="58" height="42" rx="5" fill={INK} />
    <rect x="26" y="28" width="48" height="32" rx="1.5" fill="#8ccbea" />
    <path d="M58 28 H74 V60 H38Z" fill="#5a9fd0" />
    <path d="M44 38 L37 44 L44 50 M56 38 L63 44 L56 50" fill="none" stroke={CREAM} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M10 66 H90 L85 76 Q84 78 81 78 H19 Q16 78 15 76Z" fill={CREAM} />
    <path d="M41 66 H59 L57 70 H43Z" fill={TAN} />
  </>],
  '📈': [BLUE, <>
    <rect x="17" y="19" width="66" height="62" rx="7" fill={CREAM} />
    <path d="M29 28 V69 H74" fill="none" stroke={TAN} strokeWidth="4" strokeLinecap="round" />
    <path d="M33 62 L45 49 L54 56 L72 33 V66 H33Z" fill={GREEN} opacity="0.25" />
    <path d="M33 62 L45 49 L54 56 L71 34" fill="none" stroke={GREEN} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M59 29 H76 V46Z" fill={GREEN} />
  </>],
  '📊': [BLUE, <>
    <rect x="17" y="19" width="66" height="62" rx="7" fill={CREAM} />
    <path d="M27 50 H39 V71 H27Z" fill="#4f86d1" />
    <path d="M44 30 H56 V71 H44Z" fill={RED} />
    <path d="M61 41 H73 V71 H61Z" fill={SUN} />
    <path d="M35 50 H39 V71 H35Z M52 30 H56 V71 H52Z M69 41 H73 V71 H69Z" fill={INK} opacity="0.16" />
    <path d="M24 72 H76" stroke={INK} strokeWidth="3" strokeLinecap="round" />
  </>],
  '🏦': [BLUE, <>
    <path d="M50 16 L86 37 V43 H14 V37Z" fill={CREAM} />
    <path d="M50 16 L86 37 V43 H50Z" fill={TAN} />
    {columns}
    <circle cx="50" cy="33" r="6" fill={AMBER} />
    <circle cx="49.3" cy="32.3" r="4" fill={SUN} />
  </>],
  '🏛': [GOLD, <>
    <path d="M50 16 L86 36 V43 H14 V36Z" fill={CREAM} />
    <path d="M50 16 L86 36 V43 H50Z" fill={TAN} />
    <path d="M50 23 L69 35 H31Z" fill={DEEP} opacity="0.75" />
    {columns}
  </>],
  '💳': [VIOLET, <>
    <g transform="rotate(-8 50 50)">
      <rect x="14" y="27" width="72" height="47" rx="7" fill={SUN} />
      <path d="M62 27 H79 Q86 27 86 34 V67 Q86 74 79 74 H42Z" fill={AMBER} opacity="0.6" />
      <path d="M14 36 H86 V46 H14Z" fill={INK} />
      <rect x="21" y="53" width="15" height="11" rx="2.5" fill={CREAM} />
      <path d="M57 62 H78" stroke={CREAM} strokeWidth="4.5" strokeLinecap="round" />
    </g>
  </>],
  '💵': [TEAL, banknote('#7cc48a', PINE, DOLLAR)],
  '💶': [SKY, banknote('#f0a36b', '#b3532f', EURO)],
  '💸': [ROSE, <>
    <path d="M30 40 Q14 40 9 26 Q20 30 27 27 Q19 23 17 14 Q33 17 42 33Z M70 40 Q86 40 91 26 Q80 30 73 27 Q81 23 83 14 Q67 17 58 33Z" fill={CREAM} />
    <g transform="translate(0 2)">
      <rect x="17" y="35" width="66" height="38" rx="5" fill="#7cc48a" />
      <path d="M58 35 H78 Q83 35 83 40 V68 Q83 73 78 73 H46Z" fill={PINE} opacity="0.4" />
      <rect x="23" y="41" width="54" height="26" rx="2" fill="none" stroke={CREAM} strokeWidth="2.5" opacity="0.7" />
      <circle cx="50" cy="54" r="11.5" fill={CREAM} />
      <path d={DOLLAR} transform="translate(0 -3)" fill="none" stroke={PINE} strokeWidth="3.5" strokeLinecap="round" />
    </g>
  </>],
  '🐷': [TEAL, <>
    <path d="M30 68 H42 V83 H31Z M60 68 H72 L71 83 H60Z" fill="#c96a7f" />
    <path d="M27 32 L25 19 L42 28Z" fill="#c96a7f" />
    <path d="M53 27 C75 27 86 39 86 53 C86 68 73 77 53 77 C40 77 31 73 25 66 L14 62 V48 L22 45 C26 34 37 27 53 27Z" fill="#f3a5b0" />
    <path d="M86 53 C86 68 73 77 53 77 C40 77 31 73 25 66 Q60 74 78 36 Q86 44 86 53Z" fill="#d97f91" opacity="0.7" />
    <circle cx="32" cy="46" r="3.8" fill={INK} />
    <path d="M46 36 H63" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
    <circle cx="55" cy="18" r="8.5" fill={AMBER} />
    <circle cx="54" cy="17" r="6" fill={SUN} />
  </>],
  '📱': [VIOLET, <>
    <rect x="29" y="12" width="42" height="76" rx="8" fill={INK} />
    <rect x="33.5" y="20" width="33" height="57" rx="2" fill="#8ccbea" />
    <path d="M60 20 H66.5 V77 H38Z" fill="#5a9fd0" />
    <rect x="38" y="27" width="24" height="16" rx="3" fill={SUN} />
    <path d="M39 53 H61 M39 63 H53" stroke={CREAM} strokeWidth="4.5" strokeLinecap="round" />
    <path d="M45 82.5 H55" stroke={STEEL} strokeWidth="2.8" strokeLinecap="round" />
  </>],
  '🌍': [BLUE, <>
    <circle cx="50" cy="50" r="33" fill="#6cb8e6" />
    <path d="M28 26 Q42 18 53 21 L57 31 L46 36 L47 45 L35 50 L31 62 L20 55 Q15 38 28 26Z M55 47 L70 43 L81 50 Q82 62 71 74 L62 78 L58 65 L51 58Z M64 22 Q74 27 78 34 L68 35Z" fill={GREEN} />
    <path d="M71 25 A33 33 0 0 1 32 78 A39 39 0 0 0 71 25Z" fill={INK} opacity="0.28" />
  </>],

  // ── Home and bills ──────────────────────────────────────────────────────
  '🏠': [SKY, <>
    <path d="M66 20 H75 V38 H66Z" fill={DEEP} />
    <path d="M23 44 H77 V81 H23Z" fill={CREAM} />
    <path d="M50 24 L77 48 V81 H56Z" fill={TAN} />
    <path d="M50 14 L89 47 L83 54 L50 27 L17 54 L11 47Z" fill={RED} />
    <path d="M50 14 L89 47 L83 54 L50 27Z" fill={DEEP} />
    <path d="M43 81 V60 Q43 54 50 54 Q57 54 57 60 V81Z" fill="#7d4229" />
    <path d="M28 55 h10 v10 h-10Z M62 55 h10 v10 h-10Z" fill="#5a9fd0" />
    <path d="M8 80 H92 V100 H8Z" fill={GREEN} />
  </>],
  '🏢': [TEAL, <>
    <path d="M62 40 H83 V84 H62Z" fill={STEEL} />
    <path d="M24 17 H62 V84 H24Z" fill={CREAM} />
    <path d="M52 17 H62 V84 H52Z" fill={TAN} />
    <path d="M30 25 h7 v8 h-7Z M42 25 h7 v8 h-7Z M30 39 h7 v8 h-7Z M42 39 h7 v8 h-7Z M30 53 h7 v8 h-7Z M42 53 h7 v8 h-7Z" fill="#4f86d1" />
    <path d="M67 47 h4.5 v6 h-4.5Z M75 47 h4.5 v6 h-4.5Z M67 59 h4.5 v6 h-4.5Z M75 59 h4.5 v6 h-4.5Z" fill={SUN} />
    <path d="M35 68 H46 V84 H35Z" fill={INK} />
    <path d="M8 83 H92 V100 H8Z" fill="#14403f" />
  </>],
  '🏨': [ROSE, <>
    <path d="M21 30 H79 V84 H21Z" fill={CREAM} />
    <path d="M66 30 H79 V84 H66Z" fill={TAN} />
    <rect x="33" y="13" width="34" height="21" rx="4" fill={INK} />
    <path d="M44 18 V29 M56 18 V29 M44 23.5 H56" stroke={SUN} strokeWidth="4" strokeLinecap="round" />
    <path d="M28 41 h10 v10 h-10Z M45 41 h10 v10 h-10Z M62 41 h10 v10 h-10Z M28 58 h10 v10 h-10Z M62 58 h10 v10 h-10Z" fill="#4f86d1" />
    <path d="M42 84 V65 H58 V84Z" fill="#7d4229" />
    <path d="M37 58 H63 L66 66 H34Z" fill={RED} />
    <path d="M8 83 H92 V100 H8Z" fill="#4c1b3a" />
  </>],
  '🔑': [VIOLET, <>
    <g transform="rotate(45 50 50)">
      <path d="M45 48 H55 V92 H45Z M55 71 H67 V79 H55Z M55 84 H64 V92 H55Z" fill={SUN} />
      <path d="M51 48 H55 V92 H51Z" fill={AMBER} />
      <circle cx="50" cy="29" r="21" fill={SUN} />
      <path d="M50 8 A21 21 0 0 1 50 50 Q62 30 50 8Z" fill={AMBER} opacity="0.7" />
      <circle cx="50" cy="25" r="8" fill="#5b429f" />
    </g>
  </>],
  '💡': [BLUE, <>
    <path d="M50 14 C32 14 22 27 23 41 C24 53 34 57 37 68 H63 C66 57 76 53 77 41 C78 27 68 14 50 14Z" fill={SUN} />
    <path d="M50 14 C68 14 78 27 77 41 C76 53 66 57 63 68 H52 C68 48 64 26 50 14Z" fill={AMBER} opacity="0.7" />
    <path d="M43 67 L39 46 L46 51 L50 45 L54 51 L61 46 L57 67" fill="none" stroke={CREAM} strokeWidth="3.5" strokeLinejoin="round" />
    <path d="M37 69 H63 V81 L57 88 H43 L37 81Z" fill={CREAM} />
    <path d="M37 72.5 H63 M38 79 H62" stroke={STEEL} strokeWidth="3" />
  </>],
  '🛠': [GOLD, <>
    <g transform="rotate(45 50 50)">
      <path d="M45 34 H55 V88 Q50 93 45 88Z" fill="#a5623a" />
      <path d="M51 34 H55 V88 Q53 91 51 91Z" fill="#7d4229" />
      <path d="M29 16 H63 Q72 17 74 28 L64 27 V36 H29Z" fill={INK} />
      <path d="M29 16 H37 V36 H29Z" fill={STEEL} />
    </g>
    <g transform="rotate(-45 50 50)">
      <path d="M45 36 H55 V84 Q55 90 50 90 Q45 90 45 84Z" fill={CREAM} />
      <path d="M51 36 H55 V84 Q55 90 51 90Z" fill={TAN} />
      <path d="M41 8 V22 H59 V8 Q69 13 67 26 Q64 38 50 39 Q36 38 33 26 Q31 13 41 8Z" fill={CREAM} />
    </g>
  </>],
  '🔁': [LEAF, loop],
  '🔄': [LEAF, loop],

  // ── Everyday spending ───────────────────────────────────────────────────
  '🛒': [CORAL, <>
    <path d="M12 23 H22 Q25 23 26 26 L36 66 H76" fill="none" stroke={INK} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M36 21 H49 V40 H36Z" fill={GREEN} />
    <path d="M51 14 Q60 10 66 18 V40 H51Z" fill={SUN} />
    <path d="M68 25 H78 V40 H68Z" fill={DEEP} />
    <path d="M28 35 H87 L79 58 H34Z" fill={CREAM} />
    <path d="M65 35 H87 L79 58 H59Z" fill={TAN} />
    <path d="M44 36 L47 57 M57 36 V57 M70 36 L67 57 M31 46 H83" stroke={STEEL} strokeWidth="2.5" />
    <circle cx="42" cy="77" r="7" fill={INK} />
    <circle cx="70" cy="77" r="7" fill={INK} />
    <circle cx="42" cy="77" r="2.6" fill={CREAM} />
    <circle cx="70" cy="77" r="2.6" fill={CREAM} />
  </>],
  '🍽': [TEAL, <>
    <circle cx="50" cy="50" r="25" fill={CREAM} />
    <path d="M67 32 A25 25 0 0 1 33 68 A30 30 0 0 0 67 32Z" fill={TAN} />
    <circle cx="50" cy="50" r="15.5" fill="none" stroke={TAN} strokeWidth="3" />
    <path d="M10 24 V36 Q10 43 16 43 Q22 43 22 36 V24 M16 24 V78" fill="none" stroke={SUN} strokeWidth="4.5" strokeLinecap="round" />
    <path d="M84 78 V24 Q74 32 76 54 H84" fill={SUN} stroke={SUN} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
  </>],
  '🍔': [SKY, <>
    <path d="M17 45 Q18 20 50 20 Q82 20 83 45Z" fill="#e8a24b" />
    <path d="M62 21 Q82 25 83 45 H66 Q70 32 62 21Z" fill="#b86f2a" opacity="0.7" />
    <path d="M36 31 L40 29 M51 28 L55 30 M44 38 L48 37 M62 36 L66 38" stroke={CREAM} strokeWidth="3" strokeLinecap="round" />
    <path d="M14 47 Q22 42 30 47 T46 47 T62 47 T78 47 L86 48 V54 H14Z" fill={GREEN} />
    <path d="M16 53 H84 V64 H16Z" fill="#7d4229" />
    <path d="M22 53 H78 L62 62Z" fill={SUN} />
    <path d="M17 66 H83 Q83 80 70 80 H30 Q17 80 17 66Z" fill="#e8a24b" />
  </>],
  '🛍': [ROSE, <>
    <path d="M52 34 Q52 19 63 19 Q74 19 74 34" fill="none" stroke={INK} strokeWidth="4" />
    <path d="M43 32 H83 L86 78 H46Z" fill={SUN} />
    <path d="M70 32 H83 L86 78 H70Z" fill={AMBER} opacity="0.7" />
    <path d="M26 46 Q26 30 38 30 Q50 30 50 46" fill="none" stroke={INK} strokeWidth="4" />
    <path d="M16 44 H59 L62 86 H13Z" fill={CREAM} />
    <path d="M47 44 H59 L62 86 H47Z" fill={TAN} />
    <path d="M38 75 Q25 66 28 58.5 Q33 53 38 60 Q43 53 48 58.5 Q51 66 38 75Z" fill={RED} />
  </>],
  '👕': [TEAL, <>
    <path d="M37 21 L12 35 L21 54 L31 49 V82 H69 V49 L79 54 L88 35 L63 21 Q50 33 37 21Z" fill={SUN} />
    <path d="M63 21 L88 35 L79 54 L69 49 V82 H56 Q64 52 56 27Z" fill={AMBER} opacity="0.65" />
    <path d="M37 21 Q50 33 63 21 L59 19 Q50 25 41 19Z" fill={CREAM} />
    <path d="M31 58 H69 V66 H31Z" fill={CREAM} />
  </>],
  '🎁': [CORAL, <>
    <path d="M50 32 Q28 33 27 21 Q30 9 43 18 Q49 23 50 32 Q51 23 57 18 Q70 9 73 21 Q72 33 50 32Z" fill="none" stroke={SUN} strokeWidth="6" strokeLinejoin="round" />
    <path d="M21 45 H79 V84 H21Z" fill="#5a9fd0" />
    <path d="M60 45 H79 V84 H60Z" fill="#3b6fa8" />
    <path d="M15 32 H85 V47 H15Z" fill="#8ccbea" />
    <path d="M60 32 H85 V47 H60Z" fill="#5a9fd0" />
    <path d="M43 32 H57 V84 H43Z" fill={SUN} />
    <path d="M51 32 H57 V84 H51Z" fill={AMBER} />
  </>],
  '📦': [BLUE, <>
    <path d="M50 17 L84 32 L50 48 L16 32Z" fill="#e6b778" />
    <path d="M16 32 L50 48 V86 L16 70Z" fill="#cf9550" />
    <path d="M84 32 L50 48 V86 L84 70Z" fill="#a56a34" />
    <path d="M31 25.5 L65 41 V53 L72 50 V37.7 L38.5 22Z" fill={CREAM} />
    <path d="M65 41 V53 L72 50 V37.7Z" fill={TAN} />
  </>],
  '🔘': [SKY, <>
    <circle cx="50" cy="50" r="28" fill={INK} />
    <circle cx="50" cy="50" r="21" fill={CREAM} />
    <circle cx="50" cy="50" r="11.5" fill={RED} />
    <path d="M58 41.8 A11.5 11.5 0 0 1 41.8 58 A14 14 0 0 0 58 41.8Z" fill={DEEP} />
  </>],

  // ── People, health, free time ───────────────────────────────────────────
  '👧': NORA,
  '👶': NORA,
  '❤': [SKY, <>
    <path d="M50 83 C20 63 11 46 17 32 C24 17 43 18 50 34 C57 18 76 17 83 32 C89 46 80 63 50 83Z" fill={RED} />
    <path d="M50 83 C80 63 89 46 83 32 Q80 25 73 22 Q80 52 50 83Z" fill={DEEP} />
    <path d="M25 41 Q24 31 33 28" fill="none" stroke={CREAM} strokeWidth="5" strokeLinecap="round" opacity="0.8" />
  </>],
  '🏥': [TEAL, <>
    <path d="M12 46 H88 V84 H12Z" fill={TAN} />
    <path d="M29 20 H71 V84 H29Z" fill={CREAM} />
    <path d="M45 27 H55 V35 H63 V45 H55 V53 H45 V45 H37 V35 H45Z" fill={RED} />
    <path d="M17 54 h7 v8 h-7Z M17 68 h7 v8 h-7Z M76 54 h7 v8 h-7Z M76 68 h7 v8 h-7Z" fill="#4f86d1" />
    <path d="M42 84 V63 H58 V84Z" fill={INK} />
    <path d="M6 83 H94 V100 H6Z" fill="#14403f" />
  </>],
  '💆': [VIOLET, <>
    <path d="M50 74 Q8 78 9 48 Q31 46 50 74Z M50 74 Q92 78 91 48 Q69 46 50 74Z" fill="#c96a7f" />
    <path d="M50 74 Q19 64 26 32 Q46 42 50 74Z M50 74 Q81 64 74 32 Q54 42 50 74Z" fill="#ee9fae" />
    <path d="M50 76 Q31 48 50 20 Q69 48 50 76Z" fill={CREAM} />
    <path d="M50 76 Q69 48 50 20 Q56 48 50 76Z" fill={TAN} />
    <path d="M24 84 Q50 77 76 84" fill="none" stroke="#8ccbea" strokeWidth="4.5" strokeLinecap="round" />
  </>],
  '🎮': [VIOLET, <>
    <path d="M30 31 H70 C84 31 90 54 89 68 C88 81 76 81 69 68 L65 62 H35 L31 68 C24 81 12 81 11 68 C10 54 16 31 30 31Z" fill={CREAM} />
    <path d="M70 31 C84 31 90 54 89 68 C88 81 76 81 69 68 L65 62 H50 Q78 58 70 31Z" fill={TAN} />
    <path d="M32 38 V54 M24 46 H40" stroke={INK} strokeWidth="7" strokeLinecap="round" />
    <circle cx="69" cy="39" r="4.5" fill={RED} />
    <circle cx="77" cy="47" r="4.5" fill="#4f86d1" />
    <circle cx="61" cy="47" r="4.5" fill={SUN} />
    <circle cx="69" cy="55" r="4.5" fill={GREEN} />
  </>],
  '🍿': [BLUE, <>
    <g fill={SUN}>
      <circle cx="31" cy="33" r="10" /><circle cx="69" cy="33" r="10" /><circle cx="42" cy="23" r="10.5" /><circle cx="59" cy="23" r="10.5" />
    </g>
    <g fill={CREAM}>
      <circle cx="29" cy="30" r="6.5" /><circle cx="67" cy="30" r="6.5" /><circle cx="40" cy="20" r="6.5" /><circle cx="57" cy="20" r="6.5" /><circle cx="50" cy="32" r="10" />
    </g>
    <path d="M21 39 H79 L70 87 H30Z" fill={CREAM} />
    <path d="M21 39 H33 L38 87 H30Z M44 39 H56 L54 87 H46Z M67 39 H79 L70 87 H62Z" fill={RED} />
    <path d="M67 39 H79 L70 87 H56Z" fill={INK} opacity="0.16" />
  </>],
  '📚': [LEAF, <>
    <path d="M17 65 H77 V81 H17Z" fill={RED} />
    <path d="M71 65 H83 V81 H71Z" fill={CREAM} />
    <path d="M23 48 H77 V65 H23Z" fill="#4f86d1" />
    <path d="M17 48 H29 V65 H17Z" fill={CREAM} />
    <g transform="rotate(-9 50 38)">
      <path d="M22 31 H74 V47 H22Z" fill={SUN} />
      <path d="M68 31 H80 V47 H68Z" fill={CREAM} />
      <path d="M31 31 H37 V47 H31Z" fill={AMBER} />
    </g>
    <path d="M27 65 H33 V81 H27Z M63 48 H69 V65 H63Z" fill={INK} opacity="0.4" />
  </>],
  '🎓': [CORAL, <>
    <path d="M27 48 V66 Q50 80 73 66 V48Z" fill="#3a4470" />
    <path d="M50 23 L92 42 L50 62 L8 42Z" fill={INK} />
    <path d="M50 23 L92 42 L50 62Z" fill="#171c38" />
    <path d="M50 42 L82 48 V67" fill="none" stroke={SUN} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M78 66 H86 L88 81 H76Z" fill={SUN} />
  </>],

  // ── Getting around ──────────────────────────────────────────────────────
  '✈': [SKY, <>
    <path d="M10 70 Q24 63 36 70 M62 84 Q74 78 88 84" fill="none" stroke={CREAM} strokeWidth="5" strokeLinecap="round" opacity="0.5" />
    <g transform="rotate(45 50 50)">
      <path d="M50 8 Q58 16 58 32 V40 L92 60 V69 L58 60 V77 L68 86 V92 L50 87 L32 92 V86 L42 77 V60 L8 69 V60 L42 40 V32 Q42 16 50 8Z" fill={CREAM} />
      <path d="M50 8 Q58 16 58 32 V40 L92 60 V69 L58 60 V77 L68 86 V92 L50 87Z" fill={TAN} />
      <path d="M8 60 L24 50.6 V64.8 L8 69Z M92 60 L76 50.6 V64.8 L92 69Z" fill={RED} />
      <path d="M45 22 Q50 17 55 22 V26 H45Z" fill={INK} />
    </g>
  </>],
  '🚗': [GOLD, <>
    <path d="M27 47 Q31 28 39 28 H61 Q69 28 73 47Z" fill={INK} />
    <path d="M33 46 Q36 34 40 34 H48 V46Z M52 46 V34 H60 Q64 34 67 46Z" fill="#8ccbea" />
    <path d="M14 53 Q15 45 24 45 H76 Q85 45 86 53 V70 H14Z" fill={RED} />
    <path d="M62 45 H76 Q85 45 86 53 V70 H50Z" fill={DEEP} opacity="0.6" />
    <path d="M18 70 H33 V80 H18Z M67 70 H82 V80 H67Z" fill={INK} />
    <circle cx="25" cy="56" r="5.5" fill={CREAM} />
    <circle cx="75" cy="56" r="5.5" fill={CREAM} />
    <path d="M37 60 H63" stroke={INK} strokeWidth="5" strokeLinecap="round" />
  </>],
  '🚌': [LEAF, <>
    <path d="M27 76 H39 V86 H27Z M61 76 H73 V86 H61Z" fill={INK} />
    <path d="M12 38 H20 V54 H12Z M80 38 H88 V54 H80Z" fill={INK} />
    <rect x="20" y="16" width="60" height="63" rx="8" fill={SUN} />
    <path d="M66 16 H72 Q80 16 80 24 V71 Q80 79 72 79 H54Z" fill={AMBER} opacity="0.6" />
    <rect x="26" y="30" width="48" height="26" rx="3" fill={INK} />
    <path d="M29 33 H48.5 V53 H29Z M51.5 33 H71 V53 H51.5Z" fill="#8ccbea" />
    <path d="M36 23 H64" stroke={CREAM} strokeWidth="5" strokeLinecap="round" />
    <circle cx="31" cy="67" r="5" fill={CREAM} />
    <circle cx="69" cy="67" r="5" fill={CREAM} />
  </>],
  '🚇': [BLUE, <>
    <path d="M12 100 V50 Q12 12 50 12 Q88 12 88 50 V100Z" fill="#171c38" />
    <path d="M36 80 L24 100 H76 L64 80Z" fill={STEEL} opacity="0.6" />
    <path d="M27 40 Q27 24 50 24 Q73 24 73 40 V72 Q73 80 65 80 H35 Q27 80 27 72Z" fill={CREAM} />
    <path d="M60 25 Q73 28 73 40 V72 Q73 80 65 80 H56Z" fill={TAN} />
    <path d="M33 41 H67 V56 H33Z" fill="#4f86d1" />
    <path d="M27 60 H73 V66 H27Z" fill={RED} />
    <path d="M42 33 H58" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
    <circle cx="36" cy="73" r="4" fill={SUN} />
    <circle cx="64" cy="73" r="4" fill={SUN} />
  </>],
  '🏄': [CORAL, <>
    <circle cx="28" cy="28" r="11" fill={SUN} />
    <g transform="rotate(24 60 44)">
      <path d="M60 4 Q75 32 71 60 Q67 82 60 86 Q53 82 49 60 Q45 32 60 4Z" fill={CREAM} />
      <path d="M60 4 Q75 32 71 60 Q67 82 60 86Z" fill={TAN} />
      <path d="M47.5 42 H72.5 L71.5 54 H48.5Z" fill={RED} />
    </g>
    <path d="M0 68 Q14 56 27 66 T54 66 T80 66 T106 66 V100 H0Z" fill="#4f9fd0" />
    <path d="M0 82 Q14 72 27 80 T54 80 T80 80 T106 80 V100 H0Z" fill="#2f63a5" />
    <path d="M4 66 Q16 57 27 66 T54 66 T80 66 T100 62" fill="none" stroke={CREAM} strokeWidth="3.5" strokeLinecap="round" />
  </>],
  '🏖': [SKY, <>
    <circle cx="80" cy="24" r="9" fill={SUN} />
    <path d="M0 64 H100 V84 H0Z" fill="#4f86d1" />
    <path d="M0 80 Q40 66 100 78 V100 H0Z" fill="#f0d08c" />
    <g transform="rotate(-14 46 50)">
      <path d="M46 26 V84" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
      <path d="M12 50 Q14 18 46 18 Q78 18 80 50Z" fill={RED} />
      <path d="M23 50 Q26 22 46 18 Q36 28 35 50Z M57 50 Q56 28 46 18 Q66 22 69 50Z" fill={CREAM} />
      <path d="M46 18 Q78 18 80 50 H66 Q66 28 46 18Z" fill={INK} opacity="0.14" />
    </g>
  </>],

  // ── Notices, sections, empty states ─────────────────────────────────────
  '⚠': [CORAL, <>
    <path d="M50 17 L85 77 H15Z" fill={SUN} stroke={SUN} strokeWidth="8" strokeLinejoin="round" />
    <path d="M50 17 L85 77 H50Z" fill={AMBER} stroke={AMBER} strokeWidth="8" strokeLinejoin="round" opacity="0.6" />
    <path d="M45 34 H55 L53.5 59 H46.5Z" fill={INK} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
    <circle cx="50" cy="70" r="5.2" fill={INK} />
  </>],
  '🌟': [BLUE, <>
    <path d="M50 17 L59.5 39.5 L84 41.5 L65.5 57.5 L71 81.5 L50 69 L29 81.5 L34.5 57.5 L16 41.5 L40.5 39.5Z" fill={SUN} />
    <path d="M50 53 V17 L59.5 39.5Z M50 53 L84 41.5 L65.5 57.5Z M50 53 L71 81.5 L50 69Z M50 53 L29 81.5 L34.5 57.5Z M50 53 L16 41.5 L40.5 39.5Z" fill={AMBER} opacity="0.75" />
  </>],
  '✨': [VIOLET, <>
    <path d={star(43, 55, 31)} fill={SUN} />
    <path d="M43 24 Q49.2 48.8 74 55 Q49.2 61.2 43 86Z" fill={AMBER} opacity="0.6" />
    <path d={star(75, 27, 15)} fill={CREAM} />
    <path d={star(76, 77, 9.5)} fill={CREAM} />
  </>],
  '🛡': [TEAL, <>
    <path d="M50 14 L81 25 V47 Q80 73 50 87 Q20 73 19 47 V25Z" fill={CREAM} />
    <path d="M50 22 L74 30.5 V47 Q73 67 50 78 Q27 67 26 47 V30.5Z" fill="#4f86d1" />
    <path d="M50 22 L74 30.5 V47 Q73 67 50 78Z" fill="#2f5f9f" />
    <path d="M38 50 L47 59 L63 40" fill="none" stroke={CREAM} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
  </>],
  '👑': [ROSE, <>
    <path d="M17 34 L34 51 L50 23 L66 51 L83 34 L76 73 H24Z" fill={SUN} stroke={SUN} strokeWidth="3" strokeLinejoin="round" />
    <path d="M50 23 L66 51 L83 34 L76 73 H50Z" fill={AMBER} opacity="0.7" />
    <path d="M24 71 H76 V81 H24Z" fill={CREAM} />
    <circle cx="17" cy="32" r="5" fill={CREAM} />
    <circle cx="50" cy="20" r="5.5" fill={CREAM} />
    <circle cx="83" cy="32" r="5" fill={CREAM} />
    <path d="M50 51 L57 60 L50 69 L43 60Z" fill={RED} />
  </>],
  '📅': [SKY, calendar],
  '🗓': [SKY, calendar],
  '📋': [TEAL, <>
    <rect x="22" y="21" width="56" height="65" rx="6" fill="#a5623a" />
    <rect x="28" y="29" width="44" height="51" rx="2" fill={CREAM} />
    <path d="M37 26 V21 Q37 17 42 17 Q43 11 50 11 Q57 11 58 17 Q63 17 63 21 V30 H37Z" fill={STEEL} />
    <path d="M36 43 H64 M36 54 H64 M36 65 H54" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
  </>],
  '📝': [GOLD, <>
    <rect x="21" y="16" width="50" height="68" rx="5" fill={CREAM} />
    <path d="M31 31 H61 M31 43 H61 M31 55 H47" stroke={STEEL} strokeWidth="4.5" strokeLinecap="round" />
    <g transform="rotate(42 64 62)">
      <path d="M58 32 H70 V76 L64 88 L58 76Z" fill={RED} />
      <path d="M64 32 H70 V76 L64 88Z" fill={DEEP} />
      <path d="M58 76 H70 L64 88Z" fill={TAN} />
      <path d="M61.5 83 H66.5 L64 88Z" fill={INK} />
      <path d="M58 29 H70 V38 H58Z" fill="#f3a5b0" />
    </g>
  </>],
  '🍃': [SKY, <>
    <path d="M84 17 Q88 64 55 72 Q30 76 23 60 Q20 35 84 17Z" fill={GREEN} />
    <path d="M84 17 Q88 64 55 72 Q36 75 27 66 Q58 52 84 17Z" fill={PINE} />
    <path d="M14 82 Q36 53 70 32" fill="none" stroke={CREAM} strokeWidth="4" strokeLinecap="round" />
    <path d="M36 60 L34 45 M50 47 L49 34 M42 54 L58 58 M56 42 L71 47" stroke={CREAM} strokeWidth="2.6" strokeLinecap="round" opacity="0.75" />
  </>],
  '🔍': [GOLD, <>
    <path d="M60 60 L83 83" stroke={INK} strokeWidth="13" strokeLinecap="round" />
    <circle cx="43" cy="43" r="27" fill={INK} />
    <circle cx="43" cy="43" r="19.5" fill="#a9dcf2" />
    <path d="M57 29.5 A19.5 19.5 0 0 1 29.5 57 A25 25 0 0 0 57 29.5Z" fill="#5a9fd0" />
    <path d="M31 42 Q32 32 41 31" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" />
  </>],
  '💤': [BLUE, <>
    <path d="M57 14 A37 37 0 1 0 86 62 A30 30 0 0 1 57 14Z" fill={SUN} />
    <path d="M86 62 A37 37 0 0 1 22 72 Q58 82 86 62Z" fill={AMBER} opacity="0.65" />
    <path d="M63 24 H84 L64 46 H86" fill="none" stroke={CREAM} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
  </>],
  '☁': [BLUE, <>
    <path d="M29 73 Q12 72 12 57 Q13 43 28 43 Q31 24 50 24 Q67 25 71 41 Q88 42 88 57 Q87 72 72 73Z" fill={CREAM} />
    <path d="M71 41 Q88 42 88 57 Q87 72 72 73 H29 Q18 72 14 64 Q66 70 71 41Z" fill="#c3cde8" />
  </>],
  '⏳': [TEAL, <>
    <path d="M29 20 H71 V27 Q70 42 55 50 Q70 58 71 73 V80 H29 V73 Q30 58 45 50 Q30 42 29 27Z" fill="#cfeaf2" />
    <path d="M35 33 H65 Q61 42 50 48 Q39 42 35 33Z M32 78 Q34 67 50 62 Q66 67 68 78Z" fill={SUN} />
    <path d="M50 46 V66" stroke={SUN} strokeWidth="3" />
    <path d="M24 14 H76 V23 H24Z M24 77 H76 V86 H24Z" fill="#a5623a" />
    <path d="M54 14 H76 V23 H54Z M54 77 H76 V86 H54Z" fill="#7d4229" />
  </>],
  '⏰': [CORAL, <>
    <path d="M31 78 L24 87 M69 78 L76 87" stroke={INK} strokeWidth="6.5" strokeLinecap="round" />
    <path d="M14 36 Q12 18 32 17Z M86 36 Q88 18 68 17Z" fill={SUN} stroke={SUN} strokeWidth="5" strokeLinejoin="round" />
    <circle cx="50" cy="53" r="31" fill={INK} />
    <circle cx="50" cy="53" r="24" fill={CREAM} />
    <path d="M67 36 A24 24 0 0 1 33 70 A30 30 0 0 0 67 36Z" fill={TAN} />
    <path d="M50 37 V53 L61 60" fill="none" stroke={RED} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
  </>],
  '📌': [TEAL, <>
    <g transform="rotate(35 50 50)">
      <path d="M48 58 H52 L50 93Z" fill={CREAM} />
      <path d="M37 13 H63 V21 L59 24 V41 Q70 46 71 58 H29 Q30 46 41 41 V24 L37 21Z" fill={RED} />
      <path d="M53 13 H63 V21 L59 24 V41 Q70 46 71 58 H53Z" fill={DEEP} />
    </g>
  </>],
  '📍': [LEAF, <>
    <ellipse cx="50" cy="83" rx="20" ry="6" fill={INK} opacity="0.3" />
    <path d="M50 84 Q23 56 23 39 A27 27 0 0 1 77 39 Q77 56 50 84Z" fill={RED} />
    <path d="M50 12 A27 27 0 0 1 77 39 Q77 56 50 84 Q66 44 50 12Z" fill={DEEP} />
    <circle cx="50" cy="38" r="11" fill={CREAM} />
  </>],
};
