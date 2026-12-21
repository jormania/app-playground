import type { WeekVirtue } from '../utils/date';

// One line drawing for each virtue-week, each out of the readings themselves: the
// lamp of Meditations XII, the promontory of Meditations IV, a plain pair of scales,
// and water poured from one vessel to another without a drop over the brim.
const DRAWINGS: Record<WeekVirtue, React.ReactNode> = {
  Wisdom: (
    <>
      <path d="M12 40c0 9 9 14 20 14 9 0 15-4 18-9l10-7c-3-3-9-3-13 0-3-3-8-4-15-4-12 0-20 1-20 6Z" />
      <path d="M12 40c-6-3-9 3-6 7 2 3 6 3 9 1" />
      <path d="M26 34c0-3 3-4 6-4s6 1 6 4M24 54l-3 5h22l-3-5" />
      <path d="M58 33c-5-4-4-9 0-15 1 4 5 6 4 11-.4 2-2 3.5-4 4Z" />
      <path d="M58 11V6M68 15l3-3M48 15l-3-3M71 25h4" strokeWidth="1.1" />
    </>
  ),
  Courage: (
    <>
      <path d="M8 52c2-14 7-20 13-24 3-9 9-15 19-16 6 3 7 9 6 14 4 6 5 13 6 20" />
      <path d="M27 28c3 2 4 6 3 11M39 20c-2 4-1 9 2 13" strokeWidth="1.1" />
      <path d="M46 46c4-6 11-8 15-3 2 4-3 6-5 3M52 52c6-1 9-6 14-6 4 0 6 2 8 4" />
      <path d="M4 58c6-4 10-4 16 0s10 4 16 0 10-4 16 0 10 4 16 0 5-3 8-3" />
      <path d="M58 32l1-4M64 34l4-4M52 36l-1-4" strokeWidth="1.1" />
    </>
  ),
  Justice: (
    <>
      <path d="M40 8v46M28 58h24M34 54h12M14 18c9 0 17-1 26-4 9 3 17 4 26 4" />
      <circle cx="40" cy="8" r="2.5" />
      <path d="M14 18 6 40M14 18l8 22M66 18l-8 22M66 18l8 22" strokeWidth="1.1" />
      <path d="M4 40h20c-1 6-5 9-10 9s-9-3-10-9ZM56 40h20c-1 6-5 9-10 9s-9-3-10-9Z" />
    </>
  ),
  Temperance: (
    <>
      <path d="M13 12 31 5l3 7c-1 9-5 14-11 16-5-2-9-8-10-16Z" />
      <path d="M13 12c-6 0-8 6-4 10 2 2 5 2 7 0" />
      <path d="M34 12c8 3 12 9 12 21" />
      <path d="M31 14c7 4 10 10 10 19" strokeWidth="1.1" />
      <path d="M30 35h28M33 35c-1 5-5 7-5 13 0 7 6 11 16 11s16-4 16-11c0-6-4-8-5-13" />
      <path d="M29 47c5-2 9 2 15 0s10-2 15 0" strokeWidth="1.1" />
      <path d="M57 39c6-1 9 3 7 7-1 2-3 3-5 3" />
    </>
  ),
};

export default function VirtueEmblem({ virtue, className = 'hb-emblem' }: { virtue: WeekVirtue; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 80 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {DRAWINGS[virtue]}
    </svg>
  );
}
