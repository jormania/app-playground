/**
 * What happened since the Kobo was last here: what you read and how far it took you, what you finished and marked, and
 * which books came and went. Worked out of the readings that were kept (Library.past), so it needs no Kobo. A device that
 * never sees the Kobo writes such a reading itself, out of what changed in Notion since it last looked (`newsBetween`).
 */
import type { Book, Happened, Held, Library, News, PastReading } from '../domain'
import { plural } from '../../shared/words'
import { sameWork } from './openLibrary'

const dayOf = (at: string) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** One book you had in your hands: from where to where, how long, and what you marked in it. */
export interface Step { book: string; title: string; author: string; what: 'finished' | 'started' | 'again' | 'moved' | 'noted'; from?: number; to?: number; secs: number; marks: number; chapter?: string; added?: true }
export interface Recap { at: string; since?: string; read: Step[]; added: News[]; back: News[]; removed: News[]; finished: number; secs: number; marks: number; /** Every book that came, also those you've begun. */ came: number }

/** Readings from before 2026-12-30 have how far you were only in their words. */
function placesIn(n: News): { from?: number; to?: number } {
  if (n.to !== undefined) return { from: n.from, to: n.to }
  if (n.what === 'finished') return { from: n.from, to: 100 }
  if (n.what !== 'moved' && n.what !== 'started' && n.what !== 'again') return {}
  const at = [...n.said.matchAll(/(\d+)%/g)].map((m) => Number(m[1]))
  return at.length ? { from: n.what === 'moved' ? at.at(-2) ?? at[0] : 0, to: at.at(-1) } : {}
}
const marksIn = (n: News) => (n.what === 'noted' ? n.n ?? (parseInt(n.said, 10) || 1) : 0)
const RANK: Step['what'][] = ['finished', 'started', 'again', 'moved', 'noted']

/** Several readings as one, the newest first as they are kept. A book is in it once. */
export function recapOf(of: PastReading[]): Recap {
  const steps = new Map<string, Step>()
  const there = new Map<string, News>()
  for (const r of [...of].reverse()) for (const n of r.news) {
    if (n.what === 'added' || n.what === 'back' || n.what === 'removed') {
      // Taken off and put back between two looks: nothing has changed.
      const was = there.get(n.book)
      if (was && (was.what === 'removed') !== (n.what === 'removed')) there.delete(n.book); else there.set(n.book, n)
      continue
    }
    const { from, to } = placesIn(n)
    const s = steps.get(n.book) ?? { book: n.book, title: n.title, author: n.author, what: n.what, secs: 0, marks: 0 }
    steps.set(n.book, {
      ...s, title: n.title, from: s.from ?? from, to: to ?? s.to, secs: s.secs + (n.secs ?? 0), marks: s.marks + marksIn(n), chapter: n.what === 'finished' ? undefined : n.in ?? s.chapter,
      what: n.what === 'finished' || n.what === 'again' ? n.what : RANK.indexOf(n.what) < RANK.indexOf(s.what) ? n.what : s.what,
    })
  }
  const kinds = (what: Happened) => [...there.values()].filter((n) => n.what === what)
  const added = kinds('added')
  const gained = (s: Step) => (s.to ?? 0) - (s.from ?? 0)
  const read = [...steps.values()].map((s): Step => (added.some((n) => n.book === s.book) ? { ...s, added: true } : s))
    .sort((a, b) => Number(b.what === 'finished') - Number(a.what === 'finished') || Number(a.what === 'noted') - Number(b.what === 'noted') || gained(b) - gained(a) || b.secs - a.secs)
  return {
    at: of[0].at, since: of.at(-1)!.since, read, added: added.filter((n) => !steps.has(n.book)), back: kinds('back'), removed: kinds('removed'),
    finished: read.filter((s) => s.what === 'finished').length, secs: read.reduce((n, s) => n + s.secs, 0), marks: read.reduce((n, s) => n + s.marks, 0), came: added.length,
  }
}
/**
 * The last time something was new. All readings of one day are one: plugging the Kobo in twice doesn't start over.
 * `quiet` is a later reading that found nothing. Null until the Kobo was read a second time.
 */
export function latest(lib: Library): { recap: Recap; quiet?: string } | null {
  const i = lib.past.findIndex((r) => !r.first && r.news.length)
  if (i < 0) return null
  const day = dayOf(lib.past[i].at)
  let j = i
  while (lib.past[j + 1] && !lib.past[j + 1].first && dayOf(lib.past[j + 1].at) === day) j++
  const recap = recapOf(lib.past.slice(i, j + 1))
  const seen = [lib.reading?.at, lib.elsewhere?.at].filter((x): x is string => !!x).sort().at(-1)
  return { recap: { ...recap, since: recap.since ?? lib.past[j + 1]?.at }, quiet: seen && dayOf(seen) > day ? seen : undefined }
}

/** The reading to count from: the last one on an earlier day, so that a second look the same day doesn't make it "since an hour ago". */
export const sinceOf = (was: { at: string; since?: string } | null | undefined, now: string): string | undefined => (!was ? undefined : dayOf(was.at) < dayOf(now) ? was.at : was.since)

const span = (days: number) => (days <= 1 ? 'day' : days < 14 ? `${days} days` : days < 60 ? plural(Math.round(days / 7), 'week') : plural(Math.round(days / 30.4), 'month')).replace(/^1 /, '')
const short = (at: string, year: boolean) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) })
/** Which stretch of time it is about, in a sentence. `quiet`: the Kobo has been read since, and had nothing new. */
export function spanWords({ at, since }: Pick<Recap, 'at' | 'since'>, today: string, quiet?: boolean): string {
  const [day, from] = [dayOf(at), since && dayOf(since)]
  const other = day.slice(0, 4) !== today.slice(0, 4) || (!!from && from.slice(0, 4) !== today.slice(0, 4))
  if (!since || !from || from === day) return day === today ? 'Since you last connected the Kobo.' : `When the Kobo was read on ${short(at, other)}.`
  if (day === today) return `In the ${span(Math.round((Date.parse(`${day}T12:00Z`) - Date.parse(`${from}T12:00Z`)) / 86_400_000))} since you last connected the Kobo.`
  // The month and the year once, where both days share them.
  const [year, month] = [from.slice(0, 4) === day.slice(0, 4), from.slice(0, 7) === day.slice(0, 7)]
  return `From ${month ? Number(from.slice(8)) : short(since, other && !year)} to ${short(at, other)}${quiet ? '' : ', when the Kobo was last read'}.`
}

/* ── on a device that never sees the Kobo ────────────────────────────────── */
/** What this device last knew of each book, to tell the next time what is new. */
export const heldNow = (lib: Library): Held => {
  const marks = new Map<string, number>()
  for (const n of lib.notes) if (!n.dropped) marks.set(n.book, (marks.get(n.book) ?? 0) + 1)
  return Object.fromEntries(lib.books.filter((b) => !b.dropped).map((b) => [b.id, [b.gone ? 'gone' : b.status, b.percent, b.secsRead, marks.get(b.id) ?? 0]]))
}
export function newsBetween(was: Held, lib: Library): News[] {
  const now = heldNow(lib)
  return lib.books.flatMap((b): News[] => {
    const to = now[b.id]
    if (!to) return []
    const from = was[b.id]
    const say = (what: Happened, more: Partial<News> = {}): News => ({ what, book: b.id, title: b.title, author: b.author, said: '', ...more })
    if (!from && to[0] === 'gone') return []
    if (to[0] === 'gone') return from[0] === 'gone' ? [] : [say('removed')]
    const out: News[] = !from ? [say('added')] : from[0] === 'gone' ? [say('back')] : []
    const [status, percent, secs, marks] = from && from[0] !== 'gone' ? from : ['unread', 0, from?.[2] ?? 0, from?.[3] ?? 0]
    const read = Math.max(0, to[2] - secs)
    const step = { ...(read >= 60 ? { secs: read } : {}), ...(b.chapter ? { in: b.chapter } : {}) }
    // One that came back as it was hasn't been read since.
    const same = from?.[0] === 'gone' && read < 60 && to[1] === from[1]
    if (!same) {
      if (to[0] === 'finished' && status !== 'finished') out.push(say('finished', { ...step, from: percent, to: 100 }))
      else if (to[0] === 'reading' && status === 'finished') out.push(say('again', { ...step, from: 0, to: to[1] }))
      else if (to[0] === 'reading' && status === 'unread') out.push(say('started', { ...step, from: 0, to: to[1] }))
      else if (to[0] === 'reading' && (to[1] !== percent || read >= 60)) out.push(say('moved', { ...step, from: percent, to: to[1] }))
    }
    if (to[3] > marks) out.push(say('noted', { n: to[3] - marks }))
    return out
  })
}

/** What left the Kobo for good, and what left while another copy of it stayed: that one is still yours to read, so it stands for the two. */
export function lastCopies(books: readonly Book[], removed: readonly News[]): { left: News[]; extra: News[] } {
  const [left, extra]: [News[], News[]] = [[], []]
  for (const n of removed) {
    const stays = books.find((b) => !b.gone && !b.dropped && b.id !== n.book && sameWork(b, { title: n.title, author: n.author }))
    if (stays) extra.push({ ...n, book: stays.id }); else left.push(n)
  }
  return { left, extra }
}
