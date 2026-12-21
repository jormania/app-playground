import type { SeriesDef } from '../domain/types'
import { placeInSeries } from './channel'
import { fold } from './filter'

/**
 * Noticing a series Mat Days doesn't know yet. Adriene's January journeys are
 * named a few weeks before they start, so none of them can be in
 * data/series.ts in time. This reads the name (and the length, only when a
 * title states it) from recent uploads. It only ever makes an offer: you check
 * the name and the number of practices before a series is created.
 */

export interface TitledUpload { title: string; publishedAt: string | null | undefined }

export interface SeriesOffer {
  name: string
  /** Number of practices, when a title says so ("A 30 Day Yoga Journey"). */
  length: number | null
  unit: 'Day' | 'Week'
  /** The practice numbers seen so far, in order. Empty when only the announcement is up. */
  days: number[]
}

/** Older uploads are never offered: a missed match from years ago isn't news. */
const RECENT_DAYS = 120
const DAY_MS = 86_400_000

const NOT_A_NAME = new Set(['yoga with adriene', 'yoga', '30 days of yoga', 'welcome', 'day', 'week', 'part', 'live'])

interface Reading { name: string; day?: number; length?: number; unit?: 'Day' | 'Week' }

// "RISE - A 30 Day Yoga Journey", "Return - A 4 Part Journey - 2026!"
const JOURNEY = /^(?:welcome to |intro to )?(.+?) ?[-:] ?an? (\d{1,2})[- ](day|week|part)s?\b.*\b(?:journey|series)\b/i

const tidy = (name: string) => name.replace(/^[\s\-:|]+|[\s\-:|]+$/g, '').trim()

export function readSeriesTitle(raw: string): Reading | null {
  const title = raw.replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim()
  const parts = title.split(/ ?\| ?/)

  const journey = parts.map((p) => JOURNEY.exec(p)).find(Boolean)
  const length = journey ? Number(journey[2]) : undefined
  const unit = journey && /week/i.test(journey[3]) ? 'Week' as const : undefined

  // "Day 8 - Snuggle | RISE - A 30 Day Yoga Journey"
  const lead = /^(day|week) ?(\d{1,2})\b/i.exec(title)
  if (lead) {
    const name = tidy(journey ? journey[1] : parts.length > 1 ? parts[parts.length - 1] : '')
    return name ? { name, day: Number(lead[2]), length, unit: /week/i.test(lead[1]) ? 'Week' : unit } : null
  }

  // "Rise - Day 4 - Open", "Yoga Camp Day 1 - I Accept", "Unwind - Rise - Day 25": the name sits right before the number.
  const named = /(?:^| - |\| ?)([^|]+?) ?-? ?\b(day|week) ?(\d{1,2})\b(?! ?(?:day|week|min))/i.exec(title)
  if (named) {
    const name = tidy(named[1].split(' - ').pop() ?? '')
    if (name) return { name, day: Number(named[3]), length, unit: /week/i.test(named[2]) ? 'Week' : unit }
  }

  // "Return - 2 - Ground"
  const bare = /^([^|]+?) - (\d{1,2}) - /.exec(title)
  if (bare) return { name: tidy(bare[1]), day: Number(bare[2]), length, unit }

  return journey ? { name: tidy(journey[1]), length, unit } : null
}

/** Series in recent uploads that no known series claims, newest-named first. */
export function findNewSeries(uploads: TitledUpload[], known: SeriesDef[], now = new Date()): SeriesOffer[] {
  const taken = new Set(known.flatMap((d) => [d.name, ...d.match].map((n) => fold(n).trim())))
  const groups = new Map<string, { name: string; length: number | null; week: boolean; days: Map<number, number> }>()
  for (const u of uploads) {
    const at = u.publishedAt ? Date.parse(u.publishedAt) : NaN
    if (!Number.isFinite(at) || now.getTime() - at > RECENT_DAYS * DAY_MS) continue
    if (placeInSeries(u.title, known)) continue
    const r = readSeriesTitle(u.title)
    if (!r) continue
    const key = fold(r.name)
    if (key.length > 40 || taken.has(key) || NOT_A_NAME.has(key)) continue
    const g = groups.get(key) ?? { name: r.name, length: null, week: false, days: new Map<number, number>() }
    if (r.length && r.length <= 90) g.length = r.length
    if (r.unit === 'Week') g.week = true
    if (r.day && r.day <= 90) g.days.set(r.day, at)
    groups.set(key, g)
  }
  const out: SeriesOffer[] = []
  for (const g of groups.values()) {
    const days = [...g.days.keys()].sort((a, b) => a - b)
    // A stated length, a first practice, or two practices. A lone "… Day 9" is nothing.
    if (!g.length && !days.includes(1) && days.length < 2) continue
    out.push({ name: g.name, length: g.length, unit: g.week || weekly(g.days) ? 'Week' : 'Day', days })
  }
  return out
}

/** Practices numbered one apart but posted about a week apart are weekly, whatever the title calls them. */
function weekly(days: Map<number, number>): boolean {
  const s = [...days].sort((a, b) => a[0] - b[0])
  const steps = s.slice(1).map(([d, at], i) => (at - s[i][1]) / DAY_MS / (d - s[i][0]))
  return steps.length > 0 && steps.every((x) => x >= 5)
}
