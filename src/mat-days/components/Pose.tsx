/**
 * A figure on a mat, in one line and a head: one for each way to practise. Drawn
 * for this app; they suggest a posture and don't teach it.
 */
const POSES = {
  // plank
  strength: { d: 'M39 14 28 17 7 26.5M36 15 37 27', head: [43, 11.5] },
  // seated fold
  flexibility: { d: 'M10 27H40M10 27C9 19 16 15 24 18L31 21M24 18 38 24', head: [33, 17.5] },
  // child's pose
  restore: { d: 'M9 26.5H18C12 24 11 17 17 16 24 15 28 20 31 24.5M27 21 41 26.5', head: [34.5, 24] },
  // cat
  mobility: { d: 'M12 27 13 17C18 9 28 9 33 17L34 27M12 27H7', head: [38, 19] },
  // tree
  balance: { d: 'M24 28V13M24 21 31 19 24.5 24M24 13 19 6 24 1M24 13 29 6 24 1', head: [24, 8] },
  // crescent, arms up
  energise: { d: 'M25 17 34 19 34 28M25 17 16 23 8 27.5M25 17 24 9 29 1M24 9 22 1', head: [26, 5.5] },
  // lying down
  relax: { d: 'M13 25H42M20 25 25 27.5', head: [8.5, 24] },
  // cobra
  posture: { d: 'M6 27H24C31 27 33 21 33 13M33 16 38 27', head: [34.5, 8.5] },
  // easy seat
  short: { d: 'M24 24V13M24 14 15 23M24 14 33 23M24 24C17 22 11 25 13 27.5H35C37 25 31 22 24 24', head: [24, 8] },
  // downward dog
  area: { d: 'M7 27.5 24 8 41 27.5', head: [30.5, 20.5] },
} as const

export type PoseName = keyof typeof POSES

export function Pose({ name, className }: { name: PoseName; className?: string }) {
  const { d, head } = POSES[name]
  return (
    <svg viewBox="0 0 48 34" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 31.5H45" strokeWidth="1.2" opacity="0.5" />
      <path d={d} />
      <circle cx={head[0]} cy={head[1]} r="2.7" fill="currentColor" stroke="none" />
    </svg>
  )
}
