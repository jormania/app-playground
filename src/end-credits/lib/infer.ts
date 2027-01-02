import { clean, type Library, type Title, type Viewing } from '../domain'
import { tickedUpTo } from './caught'
import { dayOf, daysApart } from './days'
import { epKey, epOf } from './names'

/**
 * What really happened, where the log is wrong. A player writes down what it believes it played, and misses some: so a
 * diary that only repeats it has holes, doubles, and episodes that hadn't been broadcast yet. Nobody watches 1 to 4, then
 * 7 and 8. Run after every change, on the whole diary, and a second run changes nothing:
 *
 * 1. An episode noted under another's number gets its own: it was noted before it was broadcast, or out of turn and again in turn.
 * 2. The same episode twice, with nothing else of the series between, is one viewing.
 * 3. Times so close together that neither can be true are dropped; the day stays.
 * 4. Within a season, what comes before an episode you watched was watched too, on the day of the next one.
 * 5. So were the first ones of a season that only began once the diary had.
 *
 * Of any other season nothing is taken for granted: people jump to a later one. The app asks about the end of one you had begun (`lib/doubts.ts`), and the rest you mark yourself.
 *
 * What you said yourself is never touched, and everything the app put in says so.
 */
export const JOIN_DAYS = 30
/** Two things can't both have ended so close together, where their running times aren't known. */
const TOO_CLOSE = 10
/** Made to be watched in any order, or not to the last one. */
const ANY_ORDER = /^(talk-show|news|game-show|reality-tv|reality)$/i

const place = (v: Viewing) => v.season! * 10_000 + v.episode!
const byTime = (a: Viewing, b: Viewing) => dayOf(a.at).localeCompare(dayOf(b.at)) || (a.at.length > 10 && b.at.length > 10 ? a.at.localeCompare(b.at) : 0) || place(a) - place(b)
const keyOf = (v: Viewing) => epKey(v.season!, v.episode!)
const real = (v: Viewing) => !v.out && !v.gone && v.by !== 'app'
const noted = (v: Viewing) => !v.sure && (v.by === 'trakt' || v.by === 'stremio')

/** Each episode once, as it was first watched. */
function firsts(vs: Viewing[]): Viewing[] { const had = new Set<string>(); return vs.filter((v) => !had.has(keyOf(v)) && had.add(keyOf(v))) }
/** An anthology, a talk show: you pick from it, so what is between says nothing. Told by its kind, or by going back twice or more. */
export function anyOrder(t: Title, viewings: Viewing[]): boolean {
  if (t.details?.genres?.some((g) => ANY_ORDER.test(g))) return true
  const vs = firsts(viewings.filter((v) => real(v) && v.season! > 0).sort(byTime))
  let [back, far] = [0, 0]
  for (const v of vs) { if (place(v) < far) back += 1; else far = place(v) }
  if (back >= 2) return true
  // So many in one season, and only a few of them: something daily.
  const of = new Map<number, number[]>()
  for (const v of vs) of.set(v.season!, [...(of.get(v.season!) ?? []), v.episode!])
  return [...of.values()].some((eps) => { const [a, z] = [Math.min(...eps), Math.max(...eps)]; return z > 50 && eps.length * 3 < z - a + 1 })
}
/** The episodes from one to another, both left out: through the seasons between, where it is known how long they were. */
export function between(t: Title, a: [number, number], z: [number, number]): string[] {
  const out: string[] = []
  for (let s = a[0]; s <= z[0]; s++) {
    const end = s === z[0] ? z[1] - 1 : t.details?.seasons?.[s - 1] ?? 0
    for (let e = s === a[0] ? a[1] + 1 : 1; e <= end; e++) out.push(epKey(s, e))
  }
  return out
}

/** The day the log began: nothing from before it can be in there. What you put in by hand may be older. */
export const beganOn = (viewings: Viewing[]): string | undefined => viewings.reduce<string | undefined>((min, v) => (v.gone || (v.by !== 'trakt' && v.by !== 'stremio') || (min && dayOf(v.at) >= min) ? min : dayOf(v.at)), undefined)
/**
 * The episodes nobody noted, though later ones of the same season were watched, each with the day of the next one that was:
 * 2x3 was watched when 2x4 was. The owner's rules (2027-01-01 and 02): within a season nothing is ever jumped over, and of
 * another season nothing is taken for granted. So the end of a season you left for a later one is filled in only once you say
 * that you saw it, or Stremio has all of it ticked, and a season between, which you say you saw, has no day. Not those you said you skipped or didn't watch,
 * and of a series made to be picked from only those you said you did see. `since` is the day the log began.
 */
export function nextDays(t: Title, all: Viewing[], since?: string): Map<string, string> {
  const marks = t.mine.marks ?? {}
  const loose = anyOrder(t, all)
  const upTo = tickedUpTo(t)
  const no = new Set(all.filter((v) => v.out && !v.gone).map(keyOf))
  const seen = firsts(all.filter((v) => real(v) && v.season! > 0).sort(byTime)).sort((a, b) => place(a) - place(b))
  const out = new Map<string, string>()
  for (let i = 1; i < seen.length; i++) {
    const [a, b] = [seen[i - 1], seen[i]]
    for (const k of between(t, [a.season!, a.episode!], [b.season!, b.episode!])) {
      const [s] = epOf(k)
      if (no.has(k) || (s !== a.season && s !== b.season)) continue
      if (s === b.season && !loose ? marks[k] !== 'skipped' : marks[k] === 'seen' || (!loose && s < upTo && marks[k] !== 'skipped')) out.set(k, dayOf(b.at))
    }
  }
  const first = seen[0]
  const began = first && t.details?.began?.[first.season! - 1]
  if (!loose && since && began && began >= since) for (let e = 1; e < first.episode!; e++) { const k = epKey(first.season!, e); if (!no.has(k) && !marks[k]) out.set(k, dayOf(first.at)) }
  return out
}

/** One series put right. Gives back only its viewings, each of which changed is marked to be sent. */
function putRight(t: Title, given: Viewing[], since?: string): Viewing[] {
  let all = [...given]
  const change = (v: Viewing, patch: Partial<Viewing>) => { const next = clean({ ...v, ...patch, unsent: true as const }); all = all.map((x) => (x.id === v.id ? next : x)) }
  const timeline = () => all.filter((v) => real(v) && v.season! > 0).sort(byTime)

  // 1. Under another's number.
  for (const v of timeline()) {
    if (!noted(v) || v.was) continue
    const now = timeline()
    const have = new Set(now.map(keyOf))
    const at = now.findIndex((x) => x.id === v.id)
    const before = now.slice(0, at).reverse().find((x) => keyOf(x) !== keyOf(v))
    if (!before || place(before) > place(v)) continue
    const early = !!v.released && daysApart(dayOf(v.at), v.released) > 1
    const next = now.slice(at + 1).find((x) => keyOf(x) !== keyOf(v))
    const turn = next && place(next) < place(v) && place(next) > place(before) && now.slice(at + 1).some((x) => keyOf(x) === keyOf(v))
    const room = (early ? between(t, [before.season!, before.episode!], [v.season!, v.episode!]) : turn ? between(t, [before.season!, before.episode!], [next!.season!, next!.episode!]) : []).filter((k) => !have.has(k))
    if (!room.length) continue
    const [season, episode] = epOf(room[0])
    for (const same of now.slice(at).filter((x) => keyOf(x) === keyOf(v) && (x.id === v.id || (early && noted(x) && daysApart(dayOf(x.at), x.released ?? '') > 1)))) change(same, { season, episode, name: undefined, released: undefined, was: keyOf(v) })
  }

  // 2. Twice, with nothing of it between.
  for (let again = true; again;) {
    again = false
    const now = timeline()
    for (let i = 1; i < now.length; i++) {
      const [a, b] = [now[i - 1], now[i]]
      if (keyOf(a) !== keyOf(b) || !noted(a) || !noted(b) || daysApart(dayOf(a.at), dayOf(b.at)) > JOIN_DAYS) continue
      change(a, { trakt: a.trakt || b.trakt ? [...new Set([...(a.trakt ?? []), ...(b.trakt ?? [])])].sort((x, y) => x - y) : undefined, by: a.trakt || b.trakt ? 'trakt' : a.by, where: a.where ?? b.where, name: a.name ?? b.name })
      all = b.notionId ? all.map((x) => (x.id === b.id ? { ...x, gone: true as const } : x)) : all.filter((x) => x.id !== b.id)
      again = true
      break
    }
  }

  // 4. What lies between, on the day of the next one that was watched.
  const wanted = nextDays(t, all, since)
  const mine = new Map(all.filter((v) => v.by === 'app' && !v.gone).map((v) => [keyOf(v), v]))
  // One the app no longer has a reason for goes, unless you said something of it.
  all = all.flatMap((v) => (v.by !== 'app' || v.gone || v.out || wanted.has(keyOf(v)) ? [v] : v.notionId ? [{ ...v, gone: true as const }] : []))
  for (const [k, at] of wanted) {
    const had = mine.get(k)
    if (had) { if (had.at !== at) change(had, { at }); continue }
    const [season, episode] = epOf(k)
    const id = `f-${t.id}-${k}`
    const row = all.find((v) => v.id === id)
    all = [...all.filter((v) => v.id !== id), clean({ id, title: t.id, at, season, episode, by: 'app' as const, about: true as const, notionId: row?.notionId, unsent: true as const })]
  }
  return all
}

/** 3. Times that can't be true: two things noted closer together than half of the shorter one takes. */
function withoutImpossible(viewings: Viewing[], titles: Map<string, Title>): Viewing[] {
  const timed = viewings.filter((v) => real(v) && v.at.length > 10 && v.by === 'trakt').sort((a, b) => a.at.localeCompare(b.at))
  const wrong = new Set<string>()
  for (let i = 1; i < timed.length; i++) {
    const [a, b] = [timed[i - 1], timed[i]]
    const mins = [titles.get(a.title)?.minutes, titles.get(b.title)?.minutes].filter((m): m is number => !!m)
    if ((Date.parse(b.at) - Date.parse(a.at)) / 60_000 < (mins.length ? Math.min(...mins) / 2 : TOO_CLOSE)) for (const v of [a, b]) if (!v.sure) wrong.add(v.id)
  }
  return wrong.size ? viewings.map((v) => (wrong.has(v.id) ? { ...v, at: dayOf(v.at), unsent: true as const } : v)) : viewings
}

/** The whole diary put right. The very same object where there was nothing to do. */
export function settle(lib: Library): Library {
  const once = settled(lib)
  // A time that was dropped no longer speaks against what lies between.
  return once === lib ? lib : settled(once)
}
function settled(lib: Library): Library {
  const since = beganOn(lib.viewings)
  const titles = new Map(lib.titles.map((t) => [t.id, t]))
  const by = new Map<string, Viewing[]>()
  for (const v of lib.viewings) { const l = by.get(v.title); if (l) l.push(v); else by.set(v.title, [v]) }
  const touched = new Set<string>()
  let viewings: Viewing[] = []
  for (const [id, vs] of by) {
    const t = titles.get(id)
    const eps = t?.kind === 'series' ? vs.filter((v) => v.season !== undefined) : []
    const next = eps.length ? [...vs.filter((v) => v.season === undefined), ...putRight(t!, eps, since)] : vs
    if (next.length !== vs.length || next.some((v) => !vs.includes(v))) touched.add(id)
    viewings.push(...next)
  }
  const timed = withoutImpossible(viewings, titles)
  if (!touched.size && timed === viewings) return lib
  viewings = timed
  // How many you saw stands on the title's row too.
  return { viewings, titles: lib.titles.map((t) => (touched.has(t.id) ? { ...t, unsent: { ...t.unsent, facts: true as const } } : t)) }
}
