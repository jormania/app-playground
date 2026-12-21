import type { ReactNode } from 'react'
import { Medallion, type Ground } from './Medallion'

/**
 * KeyPath's pictures: the four doors, the badges, the games, Today. One style
 * with the avatars (Avatar.tsx), in place of the phone's own emoji, which look
 * different on every phone. Plain controls (repeat, a lock) are Lucide's line
 * icons, not these.
 */

const CORAL: Ground = ['#f09a7b', '#a33f36']
const TEAL: Ground = ['#63b7a2', '#1a5555']
const GOLD: Ground = ['#f5cb5f', '#b0661f']
const VIOLET: Ground = ['#ab90e6', '#46318d']
const BLUE: Ground = ['#6f82d6', '#232a63']
const SKY: Ground = ['#8ccbea', '#2f63a5']
const LEAF: Ground = ['#a9d28a', '#2f6b52']
const ROSE: Ground = ['#dc7f99', '#6a2650']

const CREAM = '#fff7e6'
const TAN = '#ecd9b4'
const INK = '#232a4b'
const SUN = '#f7c94f'
const AMBER = '#d8942c'
const RED = '#e0654f'
const DEEP = '#a83b3c'
const GREEN = '#4f9d6a'

const HAND = (
  <>
    <g stroke={CREAM} strokeWidth="9.5" strokeLinecap="round">
      <path d="M36 52 L31 29 M46.5 48 L45 21 M57 48 L60 24 M66 54 L73 35 M38 70 L21 55" />
    </g>
    <path d="M31.5 50 H70.5 Q70 60 68 68 Q64 84 50 84 Q38 83 33 68Z" fill={CREAM} />
    <path d="M39 66 Q46 60 50 70 M54 60 Q62 58 66 62" fill="none" stroke="#dcb98a" strokeWidth="2.5" strokeLinecap="round" />
  </>
)
const calendar = (marks: ReactNode) => (
  <>
    <rect x="21" y="24" width="58" height="56" rx="7" fill={CREAM} />
    <path d="M21 41 V31 Q21 24 28 24 H72 Q79 24 79 31 V41Z" fill={RED} />
    <path d="M35 18 V29 M65 18 V29" stroke={INK} strokeWidth="5" strokeLinecap="round" />
    {marks}
  </>
)

const ART = {
  note: [CORAL, <>
    <path d="M49 21 H55 Q57 32 68 37 Q79 45 71 61 Q71 48 55 44 V71 H49Z" fill={CREAM} />
    <ellipse cx="41" cy="71" rx="14.5" ry="10.5" transform="rotate(-20 41 71)" fill={CREAM} />
    <path d="M31 77 Q46 80 54 66 Q56 73 48 79 Q38 84 31 77Z" fill={TAN} />
  </>],
  notes: [ROSE, <>
    <path d="M37 30 L79 20 V65 H73 V36 L43 43 V75 H37Z" fill={CREAM} />
    <path d="M43 43 L73 36 V40 L43 47Z" fill={TAN} />
    <ellipse cx="32" cy="75" rx="12" ry="9" transform="rotate(-20 32 75)" fill={CREAM} />
    <ellipse cx="68" cy="65" rx="12" ry="9" transform="rotate(-20 68 65)" fill={SUN} />
  </>],
  map: [TEAL, <>
    <path d="M16 32 L39 23 V71 L16 80Z M61 32 L84 23 V71 L61 80Z" fill={CREAM} />
    <path d="M39 23 L61 32 V80 L39 71Z" fill={TAN} />
    <path d="M16 62 Q28 52 39 60 V71 L16 80Z M61 32 L84 23 V38 Q72 48 61 42Z" fill="#a9d28a" />
    <path d="M25 67 Q34 45 47 55 Q58 66 70 50" fill="none" stroke={DEEP} strokeWidth="3.5" strokeLinecap="round" strokeDasharray="6 6" />
    <path d="M72 50 Q62 39 62 33 A10 10 0 0 1 82 33 Q82 39 72 50Z" fill={RED} />
    <circle cx="72" cy="33" r="3.8" fill={CREAM} />
  </>],
  bolt: [GOLD, <>
    <path d="M58 13 L24 56 H45 L39 88 L76 42 H54Z" fill={CREAM} />
    <path d="M45 56 L39 88 L76 42 H64Z" fill={TAN} />
  </>],
  palette: [VIOLET, <>
    <path d="M50 19 C25 19 13 36 15 54 C17 73 34 83 48 81 C58 79 51 70 56 65 C61 60 73 67 81 58 C91 43 76 19 50 19Z" fill={CREAM} />
    <path d="M15 54 C17 73 34 83 48 81 C52 80 53 78 53 75 C36 79 20 70 15 50Z" fill={TAN} />
    <circle cx="32" cy="42" r="6.5" fill={RED} />
    <circle cx="48" cy="31" r="6.5" fill={SUN} />
    <circle cx="66" cy="35" r="6.5" fill={GREEN} />
    <circle cx="73" cy="50" r="5.5" fill="#4f86d1" />
    <circle cx="33" cy="60" r="5.5" fill="#8a6fd1" />
  </>],
  hand: [SKY, HAND],
  hands: [CORAL, <>
    <g transform="translate(3 22) scale(0.6)">{HAND}</g>
    <g transform="translate(97 22) scale(-0.6 0.6)">{HAND}</g>
    <path d="M50 13 V23 M34 17 L38 25 M66 17 L62 25" stroke={SUN} strokeWidth="4" strokeLinecap="round" />
  </>],
  score: [BLUE, <>
    <path d="M10 33 H90 M10 43 H90 M10 53 H90 M10 63 H90 M10 73 H90" stroke={CREAM} strokeWidth="1.8" opacity="0.6" />
    <path d="M42 80 Q43 88 50 87 Q57 85 55 74 L47 29 Q46 15 53 13 Q60 21 53 35 Q33 48 35 61 Q38 73 51 72 Q64 70 63 58 Q59 48 50 51 Q43 55 47 62" fill="none" stroke={SUN} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="43" cy="80" r="4" fill={SUN} />
  </>],
  star: [BLUE, <>
    <path d="M50.0 19.0 L58.5 40.3 L81.4 41.8 L63.8 56.5 L69.4 78.7 L50.0 66.5 L30.6 78.7 L36.2 56.5 L18.6 41.8 L41.5 40.3Z" fill={SUN} />
    <path d="M50 52 L50.0 19.0 L58.5 40.3Z M50 52 L81.4 41.8 L63.8 56.5Z M50 52 L69.4 78.7 L50.0 66.5Z M50 52 L30.6 78.7 L36.2 56.5Z M50 52 L18.6 41.8 L41.5 40.3Z" fill={AMBER} opacity="0.75" />
  </>],
  puzzle: [TEAL, <>
    <path d="M23 38 H41 C35 24 43 18 50 18 C57 18 65 24 59 38 H77 V54 C64 48 59 55 59 61 C59 67 64 74 77 68 V83 H23Z" fill={SUN} />
    <path d="M23 77 H77 V83 H23Z" fill={AMBER} />
  </>],
  medal: [SKY, <>
    <path d="M27 11 H44 L56 44 L43 49Z" fill={RED} />
    <path d="M73 11 H56 L44 44 L57 49Z" fill={DEEP} />
    <circle cx="50" cy="63" r="22" fill={AMBER} />
    <circle cx="50" cy="62" r="18.5" fill={SUN} />
    <path d="M50.0 50.0 L53.1 57.8 L61.4 58.3 L54.9 63.6 L57.1 71.7 L50.0 67.2 L42.9 71.7 L45.1 63.6 L38.6 58.3 L46.9 57.8Z" fill={CREAM} />
  </>],
  loop: [LEAF, <>
    {[0, 180].map((a) => (
      <g key={a} transform={`rotate(${a} 50 50)`}>
        <path d="M24 53 V48 Q24 33 39 33 H64" fill="none" stroke={a ? SUN : CREAM} strokeWidth="8.5" strokeLinecap="round" />
        <path d="M61 19 L80 33 L61 47Z" fill={a ? SUN : CREAM} />
      </g>
    ))}
  </>],
  stopwatch: [CORAL, <>
    <path d="M43 13 H57 V24 H43Z M70 25 L77 32 L71 38 L64 31Z" fill={INK} />
    <circle cx="50" cy="55" r="31" fill={INK} />
    <circle cx="50" cy="55" r="25" fill={CREAM} />
    <path d="M50 55 V30 A25 25 0 0 1 73.5 63.5Z" fill={SUN} />
    <path d="M50 34 V37 M29 55 H32 M71 55 H68 M50 76 V73" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
    <path d="M50 55 L62 41" stroke={RED} strokeWidth="4" strokeLinecap="round" />
    <circle cx="50" cy="55" r="4" fill={INK} />
  </>],
  mountain: [SKY, <>
    <path d="M38 82 L68 36 L104 82Z" fill="#4a5689" />
    <path d="M-6 84 L41 22 L82 84Z" fill="#66749f" />
    <path d="M41 22 L82 84 H48 L52 56 L43 44Z" fill="#4a5689" />
    <path d="M41 22 L25.5 42.5 L33 40 L38 47 L44 41 L49 47 L56 45Z" fill={CREAM} />
    <path d="M41 23 V9" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
    <path d="M42 9 L56 13 L42 18Z" fill={RED} />
    <path d="M0 82 Q30 74 55 80 T100 78 V100 H0Z" fill={GREEN} />
  </>],
  flag: [CORAL, <>
    <g transform="skewY(-7) translate(0 8)">
      <path d="M30 24 H78 V57 H30Z" fill={CREAM} />
      <path d="M30 24 h12 v11 h-12Z M54 24 h12 v11 h-12Z M42 35 h12 v11 h-12Z M66 35 h12 v11 h-12Z M30 46 h12 v11 h-12Z M54 46 h12 v11 h-12Z" fill={INK} />
    </g>
    <path d="M27 21 V86" stroke={INK} strokeWidth="5" strokeLinecap="round" />
    <circle cx="27" cy="19" r="4.5" fill={SUN} />
  </>],
  drum: [TEAL, <>
    <path d="M20 46 V69 Q22 84 50 84 Q78 84 80 69 V46Z" fill={RED} />
    <path d="M50 84 Q78 84 80 69 V46 H58Z" fill={DEEP} opacity="0.55" />
    <path d="M22 52 L34 80 L47 58 L58 82 L68 57 L78 74" fill="none" stroke={CREAM} strokeWidth="2.8" strokeLinejoin="round" />
    <ellipse cx="50" cy="46" rx="31" ry="12.5" fill={SUN} />
    <ellipse cx="50" cy="45" rx="26.5" ry="9.5" fill={CREAM} />
    <path d="M16 17 L44 43 M85 15 L58 42" stroke={TAN} strokeWidth="4.5" strokeLinecap="round" />
    <circle cx="44" cy="43" r="4.5" fill={AMBER} />
    <circle cx="58" cy="42" r="4.5" fill={AMBER} />
  </>],
  tray: [BLUE, <>
    <path d="M27 48 H73 L83 63 V77 Q83 82 78 82 H22 Q17 82 17 77 V63Z" fill={TAN} />
    <path d="M17 63 H37 Q39 71 50 71 Q61 71 63 63 H83 V77 Q83 82 78 82 H22 Q17 82 17 77Z" fill={CREAM} />
    <path d="M44 16 H56 V37 H68 L50 58 L32 37 H44Z" fill={SUN} />
    <path d="M50 16 H56 V37 H68 L50 58Z" fill={AMBER} opacity="0.6" />
  </>],
  sun: [SKY, <>
    <g fill={SUN}><path d="M50 15 L55 28 H45Z" transform="rotate(0 50 50)" /><path d="M50 15 L55 28 H45Z" transform="rotate(45 50 50)" /><path d="M50 15 L55 28 H45Z" transform="rotate(90 50 50)" /><path d="M50 15 L55 28 H45Z" transform="rotate(135 50 50)" /><path d="M50 15 L55 28 H45Z" transform="rotate(180 50 50)" /><path d="M50 15 L55 28 H45Z" transform="rotate(225 50 50)" /><path d="M50 15 L55 28 H45Z" transform="rotate(270 50 50)" /><path d="M50 15 L55 28 H45Z" transform="rotate(315 50 50)" /></g>
    <circle cx="50" cy="50" r="19" fill={SUN} />
    <path d="M63 36 A19 19 0 1 1 36 63 A23 23 0 0 0 63 36Z" fill={AMBER} opacity="0.55" />
  </>],
  week: [TEAL, calendar(
    <>
      <path d="M36 50 H63 V54 L52 74 H45 L54.5 55.5 H36Z" fill={INK} />
    </>,
  )],
  month: [VIOLET, calendar(
    <>
      <path d="M29 48 h8 v7 h-8Z M41 48 h8 v7 h-8Z M53 48 h8 v7 h-8Z M29 58 h8 v7 h-8Z M41 58 h8 v7 h-8Z M29 68 h8 v7 h-8Z" fill={TAN} />
      <path d="M50 66 L58 74 L74 54" fill="none" stroke={GREEN} strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
    </>,
  )],
  sprig: [GOLD, <>
    <path d="M47 88 Q44 58 56 16" fill="none" stroke="#2f6b52" strokeWidth="4.5" strokeLinecap="round" />
    <path d="M46 72 Q24 72 18 52 Q42 50 46 72Z M48 50 Q28 48 25 28 Q48 30 48 50Z" fill={GREEN} />
    <path d="M47 64 Q68 66 78 47 Q54 43 47 64Z M51 41 Q68 40 73 22 Q54 22 51 41Z" fill="#2f6b52" />
    <path d="M46 71 Q34 62 25 57 M48 49 Q39 40 32 35" stroke="#a9d28a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
  </>],
  tree: [SKY, <>
    <path d="M0 84 Q50 74 100 84 V100 H0Z" fill="#79b96a" />
    <path d="M45 54 H55 L58 86 H42Z" fill="#7d5237" />
    <circle cx="33" cy="49" r="17" fill={GREEN} />
    <circle cx="67" cy="49" r="17" fill="#2f6b52" />
    <circle cx="50" cy="33" r="20" fill={GREEN} />
    <path d="M56 14 Q72 22 69 38 Q62 53 46 53 Q60 60 74 56 Q66 66 50 62 Q60 40 56 14Z" fill="#2f6b52" opacity="0.7" />
    <circle cx="40" cy="30" r="3" fill={RED} />
    <circle cx="30" cy="48" r="3" fill={RED} />
    <circle cx="57" cy="42" r="3" fill={RED} />
  </>],
  trophy: [ROSE, <>
    <path d="M30 28 H18 Q17 50 37 53 M70 28 H82 Q83 50 63 53" fill="none" stroke={AMBER} strokeWidth="5.5" />
    <path d="M28 18 H72 Q73 56 50 60 Q27 56 28 18Z" fill={SUN} />
    <path d="M54 18 H72 Q73 56 50 60 Q58 44 54 18Z" fill={AMBER} opacity="0.65" />
    <path d="M46 58 H54 V71 H46Z" fill={AMBER} />
    <path d="M36 71 H64 L68 84 H32Z" fill={INK} />
    <path d="M50.0 28.0 L52.5 34.5 L59.5 34.9 L54.1 39.3 L55.9 46.1 L50.0 42.3 L44.1 46.1 L45.9 39.3 L40.5 34.9 L47.5 34.5Z" fill={CREAM} />
  </>],
  piano: [BLUE, <>
    <rect x="16" y="24" width="68" height="54" rx="6" fill={INK} />
    <path d="M20 34 H34.5 V74 H23 Q20 74 20 71Z M36.5 34 H49 V74 H36.5Z M51 34 H63.5 V74 H51Z M65.5 34 H80 V71 Q80 74 77 74 H65.5Z" fill={CREAM} />
    <path d="M30.5 34 H40.5 V57 H30.5Z M59.5 34 H69.5 V57 H59.5Z M45 34 H55 V57 H45Z" fill={INK} />
    <path d="M16 32 H84" stroke={RED} strokeWidth="3" />
  </>],
  ear: [VIOLET, <>
    <path d="M37 47 Q34 17 58 17 Q80 19 78 42 Q76 54 67 61 Q62 66 61 74 Q57 87 46 83 Q38 79 39 69 Q43 60 37 47Z" fill="#fbd3b0" />
    <path d="M47 41 Q46 27 58 27 Q69 29 67 42 Q65 50 57 52 Q50 56 54 63 Q53 70 48 71" fill="none" stroke="#c9825f" strokeWidth="4.5" strokeLinecap="round" />
    <path d="M27 37 Q22 49 27 61 M16 31 Q8 49 16 67" fill="none" stroke={SUN} strokeWidth="4.5" strokeLinecap="round" />
  </>],
  book: [LEAF, <>
    <path d="M13 30 H87 V78 H13Z" fill={DEEP} />
    <path d="M50 34 Q36 22 17 26 V72 Q36 69 50 79Z" fill={CREAM} />
    <path d="M50 34 Q64 22 83 26 V72 Q64 69 50 79Z" fill={TAN} />
    <path d="M24 37 Q35 35 43 40 M24 46 Q35 44 43 49 M24 55 Q35 53 43 58" fill="none" stroke="#b9a47c" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M67 39 V57" stroke={INK} strokeWidth="3" />
    <path d="M67 39 Q69 45 75 46" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    <ellipse cx="62.5" cy="58" rx="6" ry="4.5" transform="rotate(-20 62.5 58)" fill={INK} />
  </>],
  compass: [TEAL, <>
    <circle cx="50" cy="50" r="33" fill={SUN} />
    <circle cx="50" cy="50" r="27" fill={CREAM} />
    <path d="M50 27 V31 M50 69 V73 M27 50 H31 M69 50 H73" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    <path d="M65 33 L56 56 L44 44Z" fill={RED} />
    <path d="M35 67 L44 44 L56 56Z" fill={INK} />
    <circle cx="50" cy="50" r="3.5" fill={CREAM} />
  </>],
  door: [SKY, <>
    <path d="M27 16 H73 V84 H27Z" fill={INK} />
    <path d="M33 22 H67 V84 H33Z" fill={SUN} />
    <path d="M33 22 L58 30 V90 L33 84Z" fill={RED} />
    <path d="M38 33 L53 37.5 V53 L38 50.5Z M38 58 L53 60.5 V78 L38 75Z" fill={DEEP} />
    <circle cx="54" cy="57" r="2.3" fill={CREAM} />
  </>],
  gear: [BLUE, <>
    <g fill={TAN}><rect x="44" y="17" width="12" height="16" rx="2.5" transform="rotate(0 50 50)" /><rect x="44" y="17" width="12" height="16" rx="2.5" transform="rotate(45 50 50)" /><rect x="44" y="17" width="12" height="16" rx="2.5" transform="rotate(90 50 50)" /><rect x="44" y="17" width="12" height="16" rx="2.5" transform="rotate(135 50 50)" /><rect x="44" y="17" width="12" height="16" rx="2.5" transform="rotate(180 50 50)" /><rect x="44" y="17" width="12" height="16" rx="2.5" transform="rotate(225 50 50)" /><rect x="44" y="17" width="12" height="16" rx="2.5" transform="rotate(270 50 50)" /><rect x="44" y="17" width="12" height="16" rx="2.5" transform="rotate(315 50 50)" /></g>
    <circle cx="50" cy="50" r="24" fill={CREAM} />
    <circle cx="50" cy="50" r="10" fill={INK} />
  </>],
  sparkles: [VIOLET, <>
    <path d="M42 20 Q46 48 72 54 Q46 60 42 86 Q38 60 14 54 Q38 48 42 20Z" fill={SUN} />
    <path d="M73 13 Q75 27 88 30 Q75 33 73 47 Q71 33 58 30 Q71 27 73 13Z" fill={CREAM} />
    <path d="M76 62 Q77 71 86 73 Q77 75 76 84 Q75 75 66 73 Q75 71 76 62Z" fill={CREAM} />
  </>],
  coach: [TEAL, <>
    <path d="M29 49 V66 Q38 77 50 77 Q62 77 71 66 V49Z" fill="#3b4377" />
    <path d="M50 25 L92 44 L50 63 L8 44Z" fill={INK} />
    <path d="M50 25 L92 44 L50 44Z" fill="#3b4377" />
    <path d="M50 44 L80 50 V66" fill="none" stroke={SUN} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M80 64 L85 79 H75Z" fill={SUN} />
  </>],
  party: [VIOLET, <>
    <path d="M18 84 L36 40 L62 66Z" fill={SUN} />
    <path d="M29 57 L46 73 L36 77 L25 67Z" fill={RED} />
    <ellipse cx="49" cy="53" rx="18" ry="7" transform="rotate(45 49 53)" fill={AMBER} />
    <path d="M52 44 Q60 34 54 20 M58 52 Q70 46 82 54" fill="none" stroke={CREAM} strokeWidth="4" strokeLinecap="round" />
    <path d="M68 20 l7 4 -4 7 -7 -4Z M80 36 l6 2 -2 6 -6 -2Z M36 18 l6 1 -1 6 -6 -1Z" fill="#8ccbea" />
    <circle cx="66" cy="38" r="4" fill={RED} />
    <circle cx="76" cy="68" r="3.5" fill={SUN} />
  </>],
  flame: [BLUE, <>
    <path d="M52 11 Q56 30 70 42 Q82 56 74 72 Q66 87 50 87 Q32 87 25 71 Q20 55 33 42 Q36 50 41 51 Q38 27 52 11Z" fill={RED} />
    <path d="M52 40 Q56 52 63 60 Q68 72 60 81 Q55 85 49 85 Q38 84 36 73 Q36 64 43 59 Q47 63 49 62 Q46 50 52 40Z" fill={SUN} />
    <path d="M50 66 Q58 74 54 81 Q46 85 43 77 Q43 71 50 66Z" fill={CREAM} />
  </>],
  train: [LEAF, <>
    <path d="M12 82 H88" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
    <path d="M56 26 H82 V70 H56Z" fill={DEEP} />
    <path d="M52 20 H86 V28 H52Z" fill={INK} />
    <path d="M62 34 H76 V48 H62Z" fill="#bfe3f5" />
    <path d="M24 42 H58 V70 H20 V46 Q20 42 24 42Z" fill={RED} />
    <path d="M28 24 H42 L39 42 H31Z" fill={INK} />
    <path d="M44 42 Q44 35 49 35 Q54 35 54 42Z" fill={SUN} />
    <path d="M20 62 H82 V70 H20Z" fill={INK} />
    <path d="M20 70 L12 79 H24Z" fill={SUN} />
    <g fill={SUN} stroke={INK} strokeWidth="3">
      <circle cx="33" cy="73" r="7" />
      <circle cx="50" cy="73" r="7" />
      <circle cx="71" cy="70" r="10" />
    </g>
    <path d="M34 17 Q30 9 40 9 Q46 3 51 10 Q58 13 52 17Z" fill={CREAM} opacity="0.9" />
  </>],
  headphones: [ROSE, <>
    <path d="M22 60 V50 A28 28 0 0 1 78 50 V60" fill="none" stroke={CREAM} strokeWidth="7" />
    <path d="M17 55 Q17 50 22 50 H33 V80 H22 Q17 80 17 75Z M83 55 Q83 50 78 50 H67 V80 H78 Q83 80 83 75Z" fill={SUN} />
    <path d="M29 50 H36 V80 H29Z M71 50 H64 V80 H71Z" fill={INK} />
  </>],
} satisfies Record<string, [Ground, ReactNode]>

export type EmblemName = keyof typeof ART

/** Decorative: the words beside it, or the button around it, carry the meaning. */
export function Emblem({ name, inline, className }: { name: EmblemName; inline?: boolean | 'after'; className?: string }) {
  const [ground, art] = ART[name]
  return (
    <Medallion ground={ground} inline={inline} className={className} data-emblem={name}>
      {art}
    </Medallion>
  )
}
