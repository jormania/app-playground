import type { ReactNode } from 'react'
import { Medallion } from './Medallion'

/**
 * The players' avatars, drawn for KeyPath: ten animal portraits in one style,
 * lit from the upper left, on a round ground. A profile still stores the emoji
 * it always has (`AVATARS` in profiles.ts), which is only the key here, so an
 * existing player keeps their animal; a key with no portrait shows as itself.
 */

/** The left half drawn once and mirrored; `shade` darkens the far side a little. */
function Mirror({ children, shade }: { children: ReactNode; shade?: string }) {
  return (
    <>
      {children}
      <g transform="matrix(-1 0 0 1 100 0)">
        {children}
        {shade && <path d={shade} fill="#0b0d24" opacity="0.13" />}
      </g>
    </>
  )
}

/** One eye, on the left: an iris, a pupil and a single catch of light. */
function Eye({ x, y, r, iris, slit }: { x: number; y: number; r: number; iris: string; slit?: boolean }) {
  return (
    <>
      <circle cx={x} cy={y} r={r} fill={iris} />
      <ellipse cx={x} cy={y} rx={slit ? r * 0.3 : r * 0.58} ry={slit ? r * 0.82 : r * 0.58} fill="#12142b" />
    </>
  )
}
/** The catch of light is not mirrored: both eyes see the same lamp. */
const Glints = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g fill="#fff">
    <circle cx={x - r * 0.3} cy={y - r * 0.35} r={r * 0.24} />
    <circle cx={100 - x - r * 0.3} cy={y - r * 0.35} r={r * 0.24} />
  </g>
)

type Portrait = { ground: [string, string]; art: ReactNode }

const WOLF_HEAD = 'M50 27 Q38 25 29 35 L17 58 L25 60 L22 69 L34 71 Q41 83 50 87Z'
const FOX_HEAD = 'M50 32 Q37 29 28 39 L13 61 Q26 66 34 73 Q42 84 50 88Z'
const OWL_HEAD = 'M50 25 Q36 27 24 15 Q17 32 20 50 Q24 72 50 78Z'
const CAT_HEAD = 'M50 31 Q39 30 31 35 Q19 44 20 58 Q22 78 50 81Z'
const PANDA_HEAD = 'M50 25 Q18 26 17 55 Q18 82 50 83Z'
const FROG_HEAD = 'M50 36 Q44 36 41 33 Q15 40 13 60 Q15 80 50 81Z'
const TURTLE_HEAD = 'M50 30 Q29 31 28 52 Q28 76 50 78Z'
const OCTO_HEAD = 'M50 13 Q20 14 20 41 Q20 52 27 59 Q35 72 50 73Z'

const PORTRAITS: Record<string, Portrait> = {
  // Wolf
  '🐺': {
    ground: ['#5a68b8', '#1d2250'],
    art: (
      <>
        <circle cx="70" cy="26" r="17" fill="#f4ecd0" opacity="0.9" />
        <Mirror shade={WOLF_HEAD}>
          <path d="M50 100 H5 Q12 77 25 64 L50 60Z" fill="#66749a" />
          <path d="M50 100 H25 L33 90 L32 82 L42 80 L50 84Z" fill="#cfd7e8" />
          <path d="M25 47 L24 9 Q41 19 48 34Z" fill="#5b688d" />
          <path d="M29 38 L29 19 Q38 26 42 35Z" fill="#2c3459" />
          <path d={WOLF_HEAD} fill="#8b99ba" />
          <path d="M50 27 Q43 26 38 29 L46 53 L50 57Z" fill="#5b688d" />
          <path d="M50 58 L44 55 Q35 61 19 58.6 L25 60 L22 69 L34 71 Q41 83 50 87Z" fill="#eef1f8" />
          <path d="M28 48 Q37 44 45 55 Q34 58 28 48Z" fill="#232a4b" />
          <Eye x={37.5} y={51.6} r={3.2} iris="#f5c451" />
          <path d="M50 68.5 Q43 68 43.4 71.6 Q45 76 50 77Z" fill="#1a1e3d" />
          <path d="M50 76 V79.5 Q46.5 82.5 42 80" fill="none" stroke="#1a1e3d" strokeWidth="1.5" strokeLinecap="round" />
        </Mirror>
        <Glints x={37.5} y={51.6} r={3.2} />
      </>
    ),
  },
  // Fox
  '🦊': {
    ground: ['#4f9d8a', '#123b42'],
    art: (
      <>
        <Mirror shade={FOX_HEAD}>
          <path d="M50 100 H10 Q15 80 30 68 L50 64Z" fill="#c4552a" />
          <path d="M50 100 H29 Q33 86 40 79 L50 84Z" fill="#fbeedd" />
          <path d="M24 50 L20 11 Q39 21 47 37Z" fill="#d9632f" />
          <path d="M21.7 27 L20 11 Q28 15 34 20.5Z" fill="#3a2230" />
          <path d="M27 42 L26 25 Q36 31 40 38Z" fill="#6b2d2c" />
          <path d={FOX_HEAD} fill="#ee7f42" />
          <path d="M50 66 Q46 58 38 58 Q27 58 13 61 Q26 66 34 73 Q42 84 50 88Z" fill="#fff5e8" />
          <path d="M50 32 Q46 31 43 32 L50 50Z" fill="#d9632f" />
          <path d="M28 51 Q37 47 43 57 Q33 59 28 51Z" fill="#3a2230" />
          <Eye x={36.4} y={53.7} r={3} iris="#ffc457" />
          <path d="M50 76 Q43.5 75.5 44 79 Q46 83 50 84Z" fill="#2a1a2a" />
        </Mirror>
        <Glints x={36.4} y={53.7} r={3} />
      </>
    ),
  },
  // Owl
  '🦉': {
    ground: ['#d99a4e', '#6b3a35'],
    art: (
      <>
        <Mirror shade={OWL_HEAD}>
          <path d="M50 100 H12 Q13 78 24 64 L50 60Z" fill="#6b4634" />
          <path d="M50 100 H28 Q28 84 36 74 L50 76Z" fill="#e8cfa6" />
          <path d="M34 86 q4 5 8 0 M42 86 q4 5 8 0 M30 95 q4 5 8 0 M38 95 q4 5 8 0 M46 95 q2 3 4 3" fill="none" stroke="#9a6a45" strokeWidth="2" strokeLinecap="round" />
          <path d={OWL_HEAD} fill="#8a5c40" />
          <path d="M50 25 Q36 27 24 15 Q24 27 34 34 Q44 38 50 50Z" fill="#5b3a2e" />
          <path d="M50 46 Q44 34 34 35 Q22 38 23 53 Q26 70 44 71 L50 66Z" fill="#f3dfbb" />
          <circle cx="36.5" cy="51" r="11.2" fill="#5b3a2e" />
          <Eye x={36.5} y={51} r={9} iris="#ffb834" />
          <path d="M50 53 Q44.5 56 45.5 61 Q47 67 50 70Z" fill="#e58a2b" />
        </Mirror>
        <Glints x={36.5} y={51} r={9} />
      </>
    ),
  },
  // Cat
  '🐱': {
    ground: ['#c25b72', '#4f1f42'],
    art: (
      <>
        <Mirror shade={CAT_HEAD}>
          <path d="M50 100 H15 Q17 82 29 71 L50 68Z" fill="#d29a45" />
          <path d="M50 100 H33 Q34 88 41 80 L50 82Z" fill="#fff3dc" />
          <path d="M21 52 L21 15 Q36 21 46 34Z" fill="#dfa750" />
          <path d="M25.5 39 L25.5 23.5 Q34 28 38 34Z" fill="#e99a94" />
          <path d={CAT_HEAD} fill="#f0bd66" />
          <path d="M50 30.7 H46.7 L48 45 L50 48Z M42.5 31 L38.5 32 L43 43Z M20.2 56 L20.8 61 L30 61Z M21.7 66 L24 70 L32 66Z" fill="#b9762f" />
          <path d="M50 62 Q44 60 38 64 Q33 71 38 78 Q43 81 50 81Z" fill="#fff3dc" />
          <path d="M26.5 54 Q35 44 43.5 56 Q34 61 26.5 54Z" fill="#3b2030" />
          <Eye x={35.4} y={53.6} r={4.3} iris="#8fd08a" slit />
          <path d="M50 64 H46 Q45 66 50 69.5Z" fill="#c9556a" />
          <path d="M50 69 V71.5 Q46.5 75.5 42.5 73" fill="none" stroke="#3b2030" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M36 69 L17 66 M36 72 L19 75" stroke="#fff3dc" strokeWidth="0.9" strokeLinecap="round" opacity="0.85" />
        </Mirror>
        <Glints x={35.4} y={53.6} r={4.3} />
      </>
    ),
  },
  // Turtle
  '🐢': {
    ground: ['#58b4c4', '#15486b'],
    art: (
      <>
        <Mirror>
          <path d="M50 11 Q5 13 1 66 Q2 90 22 96 H50Z" fill="#d9a85a" />
          <path d="M50 16 Q10 18 6 66 Q8 88 26 92 H50Z" fill="#5a3b2a" />
          <path d="M50 19 H40.5 L34 31 L41 40 H50Z" fill="#b97f42" />
          <path d="M36.5 20.5 Q22 25 14.5 39 L29 45 L38 40 L31 31Z" fill="#a56c38" />
          <path d="M13 43 Q9.5 52 9 63 L25 65 L28 49Z" fill="#b97f42" />
          <path d="M9.2 67 Q10 82 22 88 L30 80 L25 69Z" fill="#a56c38" />
          <path d="M34 11.5 L36.5 18 M18 21.5 L23 26 M6.5 38 L12.5 41 M1.5 60 L7 61 M4 80 L10 77.5" stroke="#5a3b2a" strokeWidth="1.4" />
          <path d="M50 100 H22 Q28 84 36 74 H50Z" fill="#4e8a52" />
        </Mirror>
        <Mirror shade={TURTLE_HEAD}>
          <path d={TURTLE_HEAD} fill="#79b96a" />
          <path d="M50 30 Q43 30 39 32 L43 42 L50 44Z M35.5 34 Q30 38 28.7 45 L35 45 L39 41Z" fill="#4e8a52" />
          <path d="M50 64 Q38 65 29 60 Q32 77 50 78Z" fill="#d9e6a3" />
          <path d="M50 66.5 Q40 67 33 62.5" fill="none" stroke="#2c5238" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="37" cy="53" r="6" fill="#2c5238" />
          <Eye x={37} y={53} r={4.6} iris="#f2c14e" />
          <path d="M47.5 58.5 v1.2" stroke="#2c5238" strokeWidth="1.6" strokeLinecap="round" />
        </Mirror>
        <Glints x={37} y={53} r={4.6} />
      </>
    ),
  },
  // Unicorn, in profile
  '🦄': {
    ground: ['#b58be0', '#3b2a78'],
    art: (
      <>
        <g fill="#fff" opacity="0.8">
          <path d="M17 24 l1.5 4 4 1.5 -4 1.5 -1.5 4 -1.5 -4 -4 -1.5 4 -1.5Z" />
          <circle cx="29" cy="14" r="1.3" />
          <circle cx="12" cy="48" r="1.2" />
        </g>
        <path d="M62 24 Q92 26 90 62 Q90 84 98 100 H62Z" fill="#6f4fc0" />
        <path d="M60 28 Q82 34 79 62 Q78 84 88 100 H60Z" fill="#e87fae" />
        <path d="M44 100 Q50 84 47 70 L62 36 Q76 48 73 70 Q73 88 79 100Z" fill="#f4f1fb" />
        <path d="M61 34 Q74 44 70 64 Q68 84 76 100 H71 Q62 82 64 62 Q65 46 58 38Z" fill="#f6b45f" />
        <path d="M44 27 L31 3 L52 24Z" fill="#f2c14e" />
        <path d="M40.5 20.5 L46.5 17.6 M36.8 13.7 L41.3 11.6" stroke="#b27c1c" strokeWidth="1.6" />
        <path d="M58 32 L62 13 Q69 22 66 36Z" fill="#dcd5ef" />
        <path d="M60.5 30 L62.5 19 Q66 25 64 33Z" fill="#e87fae" />
        <path d="M42 28 Q52 21 61 29 Q71 40 66 54 Q61 67 47 70 Q40 73 33 80 Q26 84 20 78 Q15 72 20 65 Q31 49 35 38 Q37 31 42 28Z" fill="#fff" />
        <path d="M20 65 Q15 72 20 78 Q26 84 33 80 Q36 77 39 74.5 Q29 72 27 56Z" fill="#e6dff5" />
        <path d="M61 29 Q71 40 66 54 Q61 67 47 70 Q59 60 59 46 Q59 36 55 26Z" fill="#dcd5ef" />
        <path d="M43 28 Q50 17 61 26 Q56 28 55 36 Q51 30 43 28Z" fill="#e87fae" />
        <path d="M42 43 Q47 38 52 44 Q47 49 42 43Z" fill="#2b2159" />
        <path d="M41.5 42.5 Q47 36.5 53 43.5" fill="none" stroke="#2b2159" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="46" cy="42.3" r="0.9" fill="#fff" />
        <ellipse cx="22.5" cy="70" rx="1.3" ry="1.9" fill="#8f7fb8" transform="rotate(25 22.5 70)" />
        <path d="M23 78.5 Q28 78 31 74.5" fill="none" stroke="#8f7fb8" strokeWidth="1.5" strokeLinecap="round" />
      </>
    ),
  },
  // Frog
  '🐸': {
    ground: ['#f0c75e', '#b5652f'],
    art: (
      <>
        <Mirror shade={FROG_HEAD}>
          <path d="M50 100 H14 Q16 84 28 74 H50Z" fill="#3b8a55" />
          <path d="M50 100 H30 Q32 86 40 78 H50Z" fill="#e4efb4" />
          <circle cx="31" cy="34" r="13.5" fill="#4aa564" />
          <path d={FROG_HEAD} fill="#5bb871" />
          <path d="M50 64 Q30 67 14.5 57 Q12 80 50 81Z" fill="#e4efb4" />
          <path d="M50 64.5 Q30 67.5 16 58" fill="none" stroke="#1f5138" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M50 38 Q46 38 44 37 L47 46 L50 47Z M20 50 q3 -4 6 -1 q-2 4 -6 1Z" fill="#3b8a55" />
          <circle cx="31" cy="33.5" r="9.8" fill="#1f5138" />
          <circle cx="31" cy="33.5" r="8.3" fill="#f7d04f" />
          <ellipse cx="31" cy="33.5" rx="5.6" ry="3.5" fill="#12142b" />
          <path d="M46.5 53 v1.4" stroke="#1f5138" strokeWidth="1.7" strokeLinecap="round" />
        </Mirror>
        <Glints x={31} y={33.5} r={6.5} />
      </>
    ),
  },
  // Panda
  '🐼': {
    ground: ['#a5cf86', '#2f6b52'],
    art: (
      <>
        <g fill="#2f6b52" opacity="0.55">
          <path d="M78 0 h6 v100 h-6Z M10 0 h5 v100 h-5Z" />
          <path d="M84 30 Q98 22 100 10 Q86 14 84 30Z M15 52 Q0 46 0 34 Q13 38 15 52Z" />
        </g>
        <Mirror shade={PANDA_HEAD}>
          <path d="M50 100 H9 Q12 80 28 72 H50Z" fill="#23263f" />
          <circle cx="24" cy="28" r="12" fill="#23263f" />
          <circle cx="25" cy="29" r="6" fill="#4a4e6e" />
          <path d={PANDA_HEAD} fill="#fbfaf5" />
          <path d="M43 47 Q38 40 31 44 Q23 51 25 60 Q29 67 36 62 Q44 56 43 47Z" fill="#23263f" />
          <Eye x={35.8} y={52.6} r={4} iris="#8a5a3a" />
          <path d="M50 60 Q43 60 43.5 63.5 Q45.5 67.5 50 68.5Z" fill="#23263f" />
          <path d="M50 68 V71 Q46 75 41.5 72" fill="none" stroke="#23263f" strokeWidth="1.6" strokeLinecap="round" />
        </Mirror>
        <Glints x={35.8} y={52.6} r={4} />
      </>
    ),
  },
  // Octopus
  '🐙': {
    ground: ['#3f7fc0', '#141d52'],
    art: (
      <>
        <g fill="none" stroke="#bfe0f5" strokeWidth="1.2" opacity="0.7">
          <circle cx="83" cy="24" r="3.5" />
          <circle cx="76" cy="13" r="2" />
          <circle cx="14" cy="34" r="2.5" />
        </g>
        <Mirror>
          <path d="M31 56 Q24 70 13 68 Q5 66 8 58" fill="none" stroke="#b93d5c" strokeWidth="8" strokeLinecap="round" />
          <path d="M36 60 Q33 82 20 85 Q9 86 10 78" fill="none" stroke="#d65270" strokeWidth="8.5" strokeLinecap="round" />
          <path d="M44 62 Q45 86 33 97" fill="none" stroke="#ec6f86" strokeWidth="9" strokeLinecap="round" />
          <g fill="#ffc9c4">
            <circle cx="33" cy="75" r="1.5" />
            <circle cx="28" cy="81" r="1.5" />
            <circle cx="21.5" cy="84.5" r="1.4" />
            <circle cx="43.5" cy="76" r="1.5" />
            <circle cx="41.5" cy="83" r="1.5" />
            <circle cx="38" cy="90" r="1.5" />
          </g>
        </Mirror>
        <Mirror shade={OCTO_HEAD}>
          <path d={OCTO_HEAD} fill="#ec6f86" />
          <circle cx="37" cy="47" r="7.4" fill="#5c1a3d" />
          <circle cx="37" cy="47" r="6" fill="#ffd27a" />
          <rect x="32.8" y="45" width="8.4" height="4" rx="2" fill="#12142b" />
        </Mirror>
        <path d="M29 36 Q30 23 42 19.5" fill="none" stroke="#ffb3b4" strokeWidth="3.5" strokeLinecap="round" />
        <g fill="#d65270">
          <circle cx="60" cy="25" r="3" />
          <circle cx="68" cy="34" r="2.2" />
          <circle cx="53" cy="32" r="1.8" />
        </g>
        <path d="M44.5 59.5 Q50 63.5 55.5 59.5" fill="none" stroke="#5c1a3d" strokeWidth="1.7" strokeLinecap="round" />
        <Glints x={37} y={47} r={5.5} />
      </>
    ),
  },
  // Butterfly
  '🦋': {
    ground: ['#f3b7a2', '#8a4f8f'],
    art: (
      <>
        <Mirror>
          <path d="M48 46 Q40 14 14 15 Q4 20 9 36 Q15 52 47 54Z" fill="#1d2557" />
          <path d="M47 53 Q20 52 16 66 Q15 82 28 87 Q42 86 49 60Z" fill="#1d2557" />
          <path d="M45 46 Q38 23 27 20 L34 42Z" fill="#4fb3e8" />
          <path d="M24 19 Q15 18 13.5 23 L30 41Z" fill="#6fd0f2" />
          <path d="M12.5 26 Q11 35 17 42 L31 44Z" fill="#4fb3e8" />
          <path d="M20 44.5 Q31 51 45 50 L33 46Z" fill="#3b83d6" />
          <path d="M45 56 Q31 55 24 59 L30 64Z" fill="#3b83d6" />
          <path d="M22 61 Q18 68 20 75 L30 67Z" fill="#4fb3e8" />
          <path d="M45 59 L33 66 L34 83 Q42 78 45 59Z" fill="#6fd0f2" />
          <path d="M31 69 L22 78 Q25 83 31 83.5Z" fill="#4fb3e8" />
          <g fill="#fff3dc">
            <circle cx="10.6" cy="24" r="1.2" />
            <circle cx="10.3" cy="31" r="1.2" />
            <circle cx="13" cy="38.5" r="1.2" />
            <circle cx="17.8" cy="71" r="1.1" />
            <circle cx="20" cy="79" r="1.1" />
          </g>
          <path d="M49 34 Q46 22 38 17" fill="none" stroke="#1d2557" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="37.5" cy="16.7" r="1.8" fill="#1d2557" />
        </Mirror>
        <path d="M50 32 Q54.5 33 53.5 40 Q55 50 53 62 Q52 74 50 79 Q48 74 47 62 Q45 50 46.5 40 Q45.5 33 50 32Z" fill="#2c1c45" />
        <path d="M47.8 48 h4.4 M47.8 54 h4.4 M48 60 h4 M48.5 66 h3" stroke="#f2c14e" strokeWidth="1.3" strokeLinecap="round" />
      </>
    ),
  },
}

/** Decorative: the player's name, or the button around it, says whose it is. */
export function Avatar({ of, inline, className }: { of: string; inline?: boolean; className?: string }) {
  const portrait = PORTRAITS[of]
  if (!portrait) return <span className={className} aria-hidden>{of}{inline && ' '}</span>
  return (
    <Medallion ground={portrait.ground} inline={inline} className={className} data-avatar={of}>
      {portrait.art}
    </Medallion>
  )
}
