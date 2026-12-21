import { QUOTES, Quote } from '../data/quotes';
import { PASSAGES, TRANSLATORS, Passage } from '../data/passages';

export function getDayOfYear(date: Date = new Date()): number {
  const utcDate = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const utcStart = Date.UTC(date.getFullYear(), 0, 1);
  return Math.floor((utcDate - utcStart) / (1000 * 60 * 60 * 24)) + 1;
}

/** A day's reading. The two extra fields exist only for days read from
 *  data/passages.ts; days before it keep the maxim they were lived with. */
export interface Reading extends Quote {
  title?: string;
  translator?: string;
}

/** The first morning the readings came from data/passages.ts. */
const BOOK_OPENED = new Date(2026, 11, 22);

// The readings replaced the old maxims from one date on, not everywhere at once:
// a favourite is stored as a day number, so changing what an old day held would
// have silently swapped every maxim already kept in the Enchiridion.
export function firstBookDay(cycleStartDate?: string, now: Date = new Date()): number {
  const start = cycleStartDate
    ?? (typeof localStorage === 'undefined' ? '' : localStorage.getItem('daily-stoic:cycle-start-date') || '');
  if (start) return getCycleDay(start, BOOK_OPENED);
  // With no start date the count is the day of the current year.
  return now.getFullYear() > BOOK_OPENED.getFullYear() ? 1 : getDayOfYear(BOOK_OPENED);
}

const WEEKS_PER_VIRTUE = 8;

function readingFrom(virtue: WeekVirtue, block: number, dayOfWeek: number, day: number): Reading {
  const pool = PASSAGES.filter((p) => p.virtue === virtue);
  return toReading(pool[(block % WEEKS_PER_VIRTUE) * 7 + dayOfWeek - 1]!, day);
}

function toReading(p: Passage, day: number): Reading {
  return {
    day,
    quote: p.text,
    author: p.author,
    source: p.source,
    theme: [p.virtue],
    title: p.title,
    translator: TRANSLATORS[p.author],
  };
}

export function getQuoteForDay(dayOfYear: number, bookDay: number = firstBookDay()): Reading {
  if (dayOfYear < bookDay) return QUOTES[(dayOfYear - 1) % QUOTES.length]!;
  // The day reads from its own week's virtue, so the reading, the exercise and the
  // week's theme all pull the same way. Eight cycles (32 weeks) without a repeat.
  const { cycle, week, dayOfWeek } = getCycleInfo(dayOfYear);
  return readingFrom(getVirtueForWeek(week), cycle - 1, dayOfWeek, dayOfYear);
}

export function formatDateLabel(date: Date = new Date()): string {
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function getLocalTodayStr(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Parse a 'YYYY-MM-DD' string as a LOCAL calendar date. `new Date('YYYY-MM-DD')`
// parses the string as UTC midnight, but getFullYear/getMonth/getDate then read
// it back in local time — so for anyone west of UTC (all of the Americas) that
// date lands on the day *before*, shifting every cycle-day number and every
// stored date by one. Building the Date from split parts keeps the intended
// calendar day intact in every timezone. Every place that turns a stored
// date string back into a Date for day math must go through this.
export function parseLocalDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

// The app's "day number" (QuoteID) is an unbounded count of days since
// cycleStartDate — not the calendar day-of-year, and (as of the 28-day cycle
// rewrite) not wrapped at any fixed length either. Cycles/weeks are a pure
// derived view over this count (see getCycleInfo); the count itself just
// keeps growing, which also means QuoteID can never collide across cycles
// the way a wrapping counter could.
export function getCycleDay(startDateStr: string, today: Date = new Date()): number {
  // Count civil days in UTC, as getDayOfYear does. Subtracting two *local*
  // midnights in milliseconds and flooring loses a day whenever the span
  // crosses the spring clock change (it is 23 hours short of whole days), so
  // the Monday after it got Sunday's number and overwrote Sunday's entry.
  if (!startDateStr) return getDayOfYear(today);
  const startD = parseLocalDateStr(startDateStr);
  const startUtc = Date.UTC(startD.getFullYear(), startD.getMonth(), startD.getDate());
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const diffDays = Math.max(0, Math.round((todayUtc - startUtc) / (1000 * 60 * 60 * 24)));
  return diffDays + 1;
}

/** The Four Cardinal Virtues, in fixed weekly rotation order (Week 1 → 4). */
export const WEEK_VIRTUES = ['Wisdom', 'Courage', 'Justice', 'Temperance'] as const;
export type WeekVirtue = (typeof WEEK_VIRTUES)[number];

export interface CycleInfo {
  cycle: number;
  week: number; // 1-4
  dayOfWeek: number; // 1-7, Monday = 1
}

// A 28-day cycle is four 7-day weeks, each themed to one Cardinal Virtue.
// cycleStartDate is required to be a Monday (enforced at every point a new
// cycle can begin — see mostRecentMonday), and 28 is a multiple of 7, so
// every week boundary this produces lands exactly on a real Monday: "week"
// here and "calendar week" always agree, by construction.
export function getCycleInfo(absoluteDay: number): CycleInfo {
  const zeroIdx = Math.max(0, absoluteDay - 1);
  const cycle = Math.floor(zeroIdx / 28) + 1;
  const dayInCycle = zeroIdx % 28;
  const week = Math.floor(dayInCycle / 7) + 1;
  const dayOfWeek = (dayInCycle % 7) + 1;
  return { cycle, week, dayOfWeek };
}

export function getVirtueForWeek(week: number): WeekVirtue {
  return WEEK_VIRTUES[(week - 1) % WEEK_VIRTUES.length];
}

export function formatCycleLabel(info: CycleInfo): string {
  return `Day ${info.dayOfWeek} of Week ${info.week} of Cycle ${info.cycle}`;
}

// A shorter variant for tight spaces (e.g. a subheader under a wizard step
// title) — same information as formatCycleLabel, middle-dot separated.
export function formatCycleLabelCompact(info: CycleInfo): string {
  return `Day ${info.dayOfWeek} · Week ${info.week} · Cycle ${info.cycle}`;
}

// Theme tags (from data/quotes.ts) that count as "about" each virtue, for the
// weekly Quote of the Week banner. Deliberately doesn't touch the existing
// daily quote rotation (getQuoteForDay) — this is a separate, second quote.
// "Temperance" has no quote tagged with that exact word, so it matches the
// closest adjacent themes instead.
const VIRTUE_THEME_TAGS: Record<WeekVirtue, string[]> = {
  Wisdom: ['Wisdom'],
  Courage: ['Courage'],
  Justice: ['Justice'],
  Temperance: ['Control', 'Discipline', 'Restraint'],
};

// One quote per week, stable across all 7 days of that week, themed to the
// week's virtue. Picks deterministically from the matching pool using cycle
// + week as the seed, so the same week number (e.g. every Week 2) doesn't
// always resurface the exact same quote cycle after cycle.
export function getQuoteOfTheWeek(info: CycleInfo, bookDay: number = firstBookDay()): Reading | null {
  const virtue = getVirtueForWeek(info.week);
  const lastDayOfWeek = (info.cycle - 1) * 28 + info.week * 7;
  if (lastDayOfWeek >= bookDay) {
    // The shortest of the seven read four cycles away: brief enough to carry about,
    // and never also one of this week's own.
    return [1, 2, 3, 4, 5, 6, 7]
      .map((d) => readingFrom(virtue, info.cycle - 1 + WEEKS_PER_VIRTUE / 2, d, lastDayOfWeek))
      .reduce((a, b) => (b.quote.length < a.quote.length ? b : a));
  }
  const tags = VIRTUE_THEME_TAGS[virtue];
  const matches = QUOTES.filter((q) => q.theme.some((t) => tags.includes(t)));
  if (matches.length === 0) return null;
  const seed = info.cycle * WEEK_VIRTUES.length + info.week;
  return matches[seed % matches.length];
}

// Snaps back to the most recent Monday (or the date itself, if it already is
// one). Used whenever a new cycle can start — the natural 28-day rollover
// already preserves the Monday-start invariant on its own since 28 is a
// multiple of 7, so this only matters for a manual "start over" reset,
// which could otherwise happen on any day of the week.
export function mostRecentMonday(date: Date = new Date()): Date {
  const day = date.getDay(); // 0 = Sunday ... 6 = Saturday
  const diffFromMonday = day === 0 ? 6 : day - 1;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - diffFromMonday);
}

// The inverse of getCycleDay: the calendar date a given cycle-day position maps
// to, anchored at cycleStartDate (or Jan 1 of the current year if no cycle has
// been started yet — matching getCycleDay's own fallback). Every write path that
// needs "what real date does cycle day N correspond to" must go through this, or
// they silently drift apart (as the favorite-toggle path once did, anchoring to
// Jan 1 unconditionally regardless of the actual cycle start).
export function cycleDayToDateStr(dayNum: number, cycleStartDate: string, today: Date = new Date()): string {
  const startStr = cycleStartDate || `${today.getFullYear()}-01-01`;
  const start = parseLocalDateStr(startStr);
  const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + (dayNum - 1));
  return getLocalTodayStr(date);
}


/** A stored 'YYYY-MM-DD' as it is said: "12 June 2026". Anything else comes back as is. */
export function longDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  return parseLocalDateStr(dateStr).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}
