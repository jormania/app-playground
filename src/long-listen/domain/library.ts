import type { Comparison, Concert, Feedback, ListeningEvent, ListeningState, Programme, ProposedRecording, Reaction, Recording, ThemeExploration, WeekRecord, Work } from './types'
import { displaySurname, fold } from './identity'
import { groupByComposer } from './composerGroups'
import { listeningState, shownState, when } from './listening'
import { feedbackOnAny, heardAs, itemFeedback, nowhereToPlay, standInPlayersOf, standInsOf } from './standIns'
import type { LibraryEntry, LibraryWork } from './librarySearch'
import { currentRoom } from '../app/room'

/** One recording as the Library shows it: the one that played, where it came from, where you stand with it and what you said. */
export interface LibraryRecording {
  /** The recording that plays — a stand-in's where it stood in and was played. */
  recordingId: string
  rec?: Recording
  proposed: ProposedRecording
  /** Read as one with it: the curator's recording and its stand-in. */
  ids: string[]
  state: ListeningState
  said: { reaction?: Reaction; notes: string[] }
  programmeId?: string
  programmeTitle?: string
  /** The programme item it was met as — the way back into its listening view, with its notes and your earlier hearing. */
  itemId?: string
  /** "another perspective", or what a stand-in played instead of. */
  note?: string
  /** When it was first met, for the order within a work. */
  at: string
  /** When it last played or was marked (heard, begun, skipped), for *Recent*; absent if never touched. */
  lastPlayed?: string
  /** Spotify lacks every recording it could play through (domain/standIns.ts): never *Still to hear*. */
  nowhere?: boolean
  /** The week of the programme it came from: *Still to hear* gathers the earlier weeks', as This week counts them. */
  weekKey?: string
}

export interface LibraryWorkEntry extends LibraryWork { recordings: LibraryRecording[] }
/** A composer's entry, with every way their name was written, so a page asked for by any of them finds it. */
export interface LibraryComposer extends LibraryEntry<LibraryWorkEntry> { spellings: string[] }

export interface LibraryInput {
  works: Work[]
  recordings: Recording[]
  programmes: Programme[]
  comparisons: Comparison[]
  events: ListeningEvent[]
  feedback: Feedback[]
  concerts: Concert[]
  weeks: WeekRecord[]
  explorations: ThemeExploration[]
}

/**
 * Everything met so far, as the Library files it — the one reading behind the
 * Library and a composer's page, so the two never tell it differently.
 *
 * - One row per programme item. Where a stand-in played in its place, the row
 *   is the recording that played, with the curator's choice said beside it;
 *   a stand-in nothing has been played of yet leaves the curator's row alone.
 * - A second perspective is a row of its own, credited to the programme it
 *   was asked from.
 * - A programme set aside by a change of direction keeps only what was heard
 *   of it or said about it (LONG_LISTEN §3).
 * - Heard live: concerts on or before `today`, never one still to come.
 * - Within a work, the curator's recording first, then the rest as they were met.
 */
export function libraryEntries(input: LibraryInput, opts: { hideSkipped: boolean; today: string }): LibraryComposer[] {
  const { works, recordings, programmes, comparisons, events, feedback, concerts } = input
  const recById = new Map(recordings.map((r) => [r.id, r]))
  // A stand-in counts as what played once anything was heard or said through it, as playedProposed reads it.
  const played = (id: string) => events.some((e) => e.recordingId === id) || feedback.some((f) => f.target.id === id)
  // What of a set-aside programme counts: begun, or spoken of — on the recording, or on the work from that programme (as Threads reads it).
  const begun = (ids: string[], from?: { workId: string; programmeId: string }) => listeningState(events, ids) !== 'not-started'
    || feedback.some((f) => (f.reaction || f.more || f.note) && (ids.includes(f.target.id) || (from && f.target.id === from.workId && f.programmeId === from.programmeId)))

  const setAside = setAsideProgrammes(input.weeks, input.explorations, programmes)

  type Row = Omit<LibraryRecording, 'state' | 'said'> & { workId: string; composer: string; fromItem: boolean }
  const rows: Row[] = []
  const shown = new Set<string>()
  const byTime = <T extends { createdAt: string }>(xs: T[]) => [...xs].sort((a, b) => a.createdAt.localeCompare(b.createdAt))

  const standIns = standInsOf(comparisons)
  const players = standInPlayersOf(comparisons)
  for (const p of byTime(programmes)) {
    for (const item of p.sections.flatMap((x) => x.items)) {
      const ids = heardAs(item, p.id, standIns)
      if (setAside.has(p.id) && !begun(ids, { workId: item.workId, programmeId: p.id })) continue
      const standIn = players.get(`cmp:${p.id}:${item.id}`)
      const through = standIn && standIn.recordingId !== item.recordingId && played(standIn.recordingId) ? standIn : undefined
      const recordingId = through?.recordingId ?? item.recordingId
      if (shown.has(recordingId)) continue
      for (const id of ids) shown.add(id)
      const whose = leadOf(item.proposed)
      rows.push({
        recordingId, rec: recById.get(recordingId), proposed: through?.proposed ?? item.proposed, ids,
        programmeId: p.id, programmeTitle: p.title, itemId: item.id, at: p.createdAt, weekKey: p.weekKey, workId: item.workId, composer: item.proposed.composer, fromItem: true,
        ...(nowhereToPlay(ids, recById) ? { nowhere: true } : {}),
        ...(through ? { note: whose ? `on Spotify instead of ${whose}’s recording` : 'on Spotify instead' } : {}),
      })
    }
  }
  // A second perspective: from the programme it was asked from (`cmp:<programmeId>:<itemId>`), or the
  // programme a pair was written into. A stand-in is its item's row above, never a row of its own.
  for (const c of byTime(comparisons)) {
    if (c.standIn) continue
    const p = programmes.find((x) => c.id.startsWith(`cmp:${x.id}:`) || x.comparisonIds.includes(c.id))
    for (const pv of c.perspectives) {
      if (shown.has(pv.recordingId)) continue
      if (p && setAside.has(p.id) && !begun([pv.recordingId])) continue
      shown.add(pv.recordingId)
      rows.push({
        recordingId: pv.recordingId, rec: recById.get(pv.recordingId), proposed: pv.proposed, ids: [pv.recordingId],
        programmeId: p?.id, programmeTitle: p?.title, note: 'another perspective', at: c.createdAt, ...(p ? { weekKey: p.weekKey } : {}), workId: c.workId, composer: pv.proposed.composer, fromItem: false,
      })
    }
  }

  // Heard live: each concert's works, by work, the latest first.
  const liveFor = new Map<string, Concert[]>()
  for (const c of [...concerts].filter((x) => x.date <= opts.today).sort((a, b) => b.date.localeCompare(a.date))) {
    for (const w of c.works) liveFor.set(w.workId, [...(liveFor.get(w.workId) ?? []), c])
  }

  const metWorks: { composer: string; spellings: string[]; work: LibraryWorkEntry }[] = []
  for (const w of works) {
    const mine = rows
      .filter((r) => r.workId === w.id)
      .map((r) => {
        const touched = events.filter((e) => r.ids.includes(e.recordingId)).map(when).sort().pop()
        return { ...r, state: listeningState(events, r.ids), ...(touched ? { lastPlayed: touched } : {}) }
      })
      .filter((r) => !opts.hideSkipped || r.state !== 'skipped')
      .sort((a, b) => a.at.localeCompare(b.at) || Number(b.fromItem) - Number(a.fromItem))
    const live = liveFor.get(w.id) ?? []
    if (!mine.length && !live.length) continue
    // What was said of the work itself goes with its first row — the curator's recording — not repeated on each.
    const recs: LibraryRecording[] = mine.map(({ workId: _w, composer: _c, fromItem: _f, ...r }, i) => {
      const said = i === 0 ? itemFeedback(feedback, r.ids, w.id) : feedbackOnAny(feedback, r.ids)
      return { ...r, state: shownState(r.state, said.reaction), said: { reaction: said.reaction, notes: said.notes } }
    })
    const spellings = [...mine.map((r) => r.composer), ...live.flatMap((c) => c.works.filter((x) => x.workId === w.id).map((x) => x.composer))]
    metWorks.push({ composer: spellings[0] ?? '', spellings, work: { work: w, recordings: recs, live } })
  }

  // One composer however the name was written (domain/composerGroups.ts), filed by the surname as written:
  // Rimsky-Korsakov under R, Dvořák under D.
  return [...groupByComposer(metWorks, (x) => x.composer)]
    .map(([composer, list]) => ({
      composer,
      spellings: [...new Set(list.flatMap((x) => x.spellings))],
      works: list.map((x) => x.work).sort((a, b) => a.work.title.localeCompare(b.work.title)),
    }))
    .sort((a, b) => filingName(a.composer).localeCompare(filingName(b.composer)) || fold(a.composer).localeCompare(fold(b.composer)))
}

/**
 * The name a composer is filed under: the surname as written, folded — "rimsky korsakov", "dvorak". In the back
 * room, the name on the sleeve, "The" aside, as a record shop files it (26 December 2026): Joy Division under J,
 * The Cure under C, never "division" or "cure" read as surnames.
 */
export function filingName(composer: string): string {
  if (currentRoom() === 'back') return fold(composer.replace(/^\s*the\s+/i, ''))
  return fold(displaySurname(composer))
}

/** The card catalogue's guide letter for a composer. */
export function filingLetter(composer: string): string {
  return filingName(composer).charAt(0).toUpperCase()
}

/**
 * A work's facts without the catalogue number its title already carries:
 * "Scheherazade, Op. 35" doesn't need "· Op. 35" again underneath.
 */
export function catalogueNotInTitle(title: string, catalogue: string | undefined): string | undefined {
  if (!catalogue?.trim()) return undefined
  return ` ${fold(title)} `.includes(` ${fold(catalogue)} `) ? undefined : catalogue
}

/** Whose recording it is, by the name it goes by: the soloist's, else the conductor's, else the ensemble's or orchestra's. */
function leadOf(r: ProposedRecording): string | undefined {
  return r.soloists[0]?.name ?? r.conductor ?? r.ensemble ?? r.orchestra
}

/**
 * The programmes set aside — the one a changed direction replaced, and with it every programme that
 * joined it (a sitting, "More of this theme"): one rule for every reader of the journey (the Library,
 * the Notion Journal), so they never disagree about what still counts.
 */
export function setAsideProgrammes(
  weeks: { setAsideProgrammeIds: string[] }[],
  explorations: { setAside?: boolean; programmeId: string; extraProgrammeIds?: string[] }[],
  programmes: { id: string; extends?: string }[],
): Set<string> {
  const setAside = new Set([
    ...weeks.flatMap((w) => w.setAsideProgrammeIds),
    ...explorations.filter((e) => e.setAside).flatMap((e) => [e.programmeId, ...(e.extraProgrammeIds ?? [])]),
  ])
  // "More of this theme" continues the programme it extends, set aside with it.
  for (const p of programmes) if (p.extends && setAside.has(p.extends)) setAside.add(p.id)
  return setAside
}

export type LibraryView = 'all' | 'heard' | 'tohear' | 'recent'
export const LIBRARY_VIEWS: { value: LibraryView; label: string }[] = [
  { value: 'all', label: 'Everything' },
  { value: 'heard', label: 'Heard' },
  { value: 'tohear', label: 'Still to hear' },
  { value: 'recent', label: 'Recent' },
]

/**
 * The Library seen three ways. *Everything*: as filed, A–Z. *Heard*: only the
 * works heard — through a recording, or live — so what was only offered stops
 * crowding out what was listened to. *Still to hear*: the works offered in
 * earlier weeks (given `thisWeek`) and not yet heard or skipped, the ones begun first, then newest first — about a third of each week's works were left
 * there when the week turned (December 2026), and nothing gathered them.
 * *Recent*: composers and their works by when they were last met, newest first.
 */
export function viewLibrary(entries: LibraryComposer[], view: LibraryView, thisWeek?: string): LibraryComposer[] {
  if (view === 'all') return entries
  if (view === 'heard') {
    // The latest heard first (27 December 2026, the owner's choice): when it last played or was marked, or heard live.
    const lastHeard = (w: LibraryWorkEntry) => [...w.recordings.filter((r) => r.state === 'heard').map((r) => r.lastPlayed ?? r.at), ...w.live.map((c) => c.date)].sort().pop() ?? ''
    return entries
      .map((e) => ({ ...e, works: e.works.filter((w) => w.live.length > 0 || w.recordings.some((r) => r.state === 'heard')).sort((a, b) => lastHeard(b).localeCompare(lastHeard(a))) }))
      .filter((e) => e.works.length > 0)
      .sort((a, b) => lastHeard(b.works[0]).localeCompare(lastHeard(a.works[0])))
  }
  if (view === 'tohear') {
    // Not begun in any recording, not heard live, not set aside as skipped: still waiting — from an earlier
    // week. A work on this week's programme is on This week, not left behind (domain/leftovers.ts counts the same).
    // Begun and left unfinished stays here too (27 December 2026, the owner's ask): played from this list and
    // paused, a work vanished from it and was hard to find again. Started works lead, then the newest offered.
    const waiting = (w: LibraryWorkEntry) => w.live.length === 0 && w.recordings.length > 0 && w.recordings.every((r) => r.state === 'not-started' || r.state === 'listening') && !w.recordings.every((r) => r.nowhere)
      && !(thisWeek && w.recordings.some((r) => r.weekKey !== undefined && r.weekKey >= thisWeek))
    // The begun ones first, then the rest (27 December 2026, the owner's choice).
    const begun = (w: LibraryWorkEntry) => w.recordings.some((r) => r.state === 'listening')
    // As Recent goes (27 December 2026, the owner's choice): the latest of offered and last played, so the work just
    // paused leads; a work never begun has only its offered date.
    const offered = (w: LibraryWorkEntry) => w.recordings.flatMap((r) => [r.at, r.lastPlayed ?? '']).sort().pop() ?? ''
    const order = (a: LibraryWorkEntry, b: LibraryWorkEntry) => Number(begun(b)) - Number(begun(a)) || offered(b).localeCompare(offered(a))
    // A composer with a work begun and another not is shown twice, so nothing unbegun sits above a work begun.
    return entries
      .flatMap((e) => {
        const ws = e.works.filter(waiting)
        return [{ ...e, works: ws.filter((w) => begun(w)).sort(order) }, { ...e, works: ws.filter((w) => !begun(w)).sort(order) }]
      })
      .filter((e) => e.works.length > 0)
      .sort((a, b) => order(a.works[0], b.works[0]))
  }
  // Met is offered, played or marked, or heard live: a work played tonight from an earlier week leads (27 December
  // 2026, the owner's ask: *Recent* went by when a work was offered, so what was just heard from Still to hear sat low).
  const lastMet = (w: LibraryWorkEntry) => [...w.recordings.flatMap((r) => [r.at, r.lastPlayed ?? '']), ...w.live.map((c) => c.date)].sort().pop() ?? ''
  return entries
    .map((e) => ({ ...e, works: [...e.works].sort((a, b) => lastMet(b).localeCompare(lastMet(a))) }))
    .sort((a, b) => lastMet(b.works[0]).localeCompare(lastMet(a.works[0])))
}

/**
 * A performer's part of the Library: every work met in a recording they play
 * on — as conductor, soloist, orchestra or ensemble — and every evening they
 * were heard live, with only those recordings and evenings kept. The name is
 * matched whole (folded: "Dutoit" never finds "Charles Dutoit's" neighbour),
 * and `roles` says what they were, in the credits' own words.
 */
export function performerEntries(entries: LibraryComposer[], name: string): { entries: LibraryComposer[]; roles: string[] } {
  const want = fold(name)
  const roles = new Set<string>()
  const same = (n?: string) => Boolean(n && fold(n) === want)
  const out = entries.map((e) => ({
    ...e,
    works: e.works.map((w) => {
      const recordings = w.recordings.filter((r) => {
        const p = r.proposed
        let found = false
        if (same(p.conductor)) { roles.add('conductor'); found = true }
        if (same(p.orchestra)) { roles.add('orchestra'); found = true }
        if (same(p.ensemble)) { roles.add('ensemble'); found = true }
        for (const x of p.soloists) if (same(x.name)) { roles.add(x.instrument ? x.instrument : 'soloist'); found = true }
        return found
      })
      const live = w.live.filter((c) => {
        const found = same(c.conductor) || same(c.orchestra) || c.soloists.some((x) => same(x.name))
        if (found) roles.add('heard live')
        return found
      })
      return { ...w, recordings, live }
    }).filter((w) => w.recordings.length || w.live.length),
  })).filter((e) => e.works.length)
  return { entries: out, roles: [...roles] }
}
