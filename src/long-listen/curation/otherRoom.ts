import type { Repo } from '../store/repo'
import type { CuratorClient } from './api'
import { neighboursOf, roomPreferences, type Room } from '../app/room'
import { sittingShapesFor } from '../domain/sittings'
import { offRecordOf } from '../domain/offRecord'

/**
 * What one room's curator is told of the other (LONG_LISTEN_ROADMAP.md, "The side room"):
 *
 * - Both are told the works the other has programmed, so neither hands back the other's — works only.
 * - The wall is one-way, like src/ds/'s boundary: the side room's curator is also given the journal's
 *   taste, for orientation; the journal's curator never reads the side room's. That rule is drawn here,
 *   and nowhere else: a context built for the journal carries no taste of the side room's at all.
 */
export interface OtherRoomContext {
  /** Whose: "journal" (the orchestral journal), "side" (the side room) or "back" (the back room). */
  room: Room
  /** The works that room has programmed, newest first, at most sixty. */
  programmed: { composer: string; work: string }[]
  /** The journal's taste, given to the side room only: orientation, not instruction. */
  taste?: { facet: string; subject: string; statement: string; stance: string }[]
}

const MAX_WORKS = 60

/** The other room, as the curator in `here` may know it. Off-record evenings are left out of both. */
export async function otherRoomContext(other: Repo, otherIs: Room): Promise<OtherRoomContext | undefined> {
  const all = await other.programmes.all()
  const off = offRecordOf(all).programmes
  const seen = new Set<string>()
  const programmed: OtherRoomContext['programmed'] = []
  for (const p of [...all].filter((x) => !off.has(x.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    for (const i of p.sections.flatMap((s) => s.items)) {
      const k = `${i.proposed.composer}|${i.proposed.work}`
      if (seen.has(k)) continue
      seen.add(k)
      programmed.push({ composer: i.proposed.composer, work: i.proposed.work })
    }
  }
  const taste = otherIs === 'journal'
    ? (await other.taste()).observations.filter((o) => !o.supersededBy).map(({ facet, subject, statement, stance }) => ({ facet, subject, statement, stance }))
    : undefined
  if (!programmed.length && !taste?.length) return undefined
  return { room: otherIs, programmed: programmed.slice(0, MAX_WORKS), ...(taste?.length ? { taste } : {}) }
}

/**
 * What a room's curator is told of the rooms beside it (app/room.ts `neighboursOf`), as its context's fields:
 * - the main hall: `otherRoom`, the side room's works (as it always was);
 * - the side room: `otherRoom`, the main hall's works and taste, and `backRoom`, the back room's works;
 * - the back room: `otherRoom`, the side room's works. Never the main hall's taste, never the side room's:
 *   its taste is its own, learnt here, and the orchestral hall has nothing to say about a band.
 */
export async function roomsContext(room: Room, get: (r: Room) => Promise<OtherRoomContext | undefined>): Promise<{ otherRoom?: OtherRoomContext; backRoom?: OtherRoomContext }> {
  const [first, second] = neighboursOf(room)
  const [a, b] = await Promise.all([get(first).catch(() => undefined), second ? get(second).catch(() => undefined) : Promise.resolve(undefined)])
  // Taste crosses one wall only: the main hall's, to the side room.
  const strip = (c: OtherRoomContext | undefined) => (c && !(room === 'side' && c.room === 'journal') ? (({ taste: _t, ...rest }) => rest)(c) : c)
  const other = strip(a)
  const back = room === 'side' ? strip(b) : undefined
  return { ...(other ? { otherRoom: other } : {}), ...(back ? { backRoom: back } : {}) }
}

/**
 * The curator as a room uses it: every call from the side room or the back room says so (`line: "side"` or
 * `"back"`), and the curator puts that room's brief at the head of the job's prompt (curator/curator.js
 * `inSideRoom`, `inBackRoom`). The journal's calls are sent exactly as they always were.
 */
export function curatorIn(room: Room, curator: CuratorClient): CuratorClient {
  if (room === 'journal') return curator
  return { call: <T,>(op: string, payload: unknown) => curator.call<T>(op, inRoom(room, payload)) }
}

type Prefs = Parameters<typeof roomPreferences>[0]
type Payload = { context?: { preferences?: Prefs }; preferences?: Prefs; sitting?: { shape?: string } }
const albumShapes = new Set<string>(sittingShapesFor(true).map((x) => x.shape))

/** A payload as the side room or the back room sends it: its line, its preferences without what it has no use for, a shape it offers. */
function inRoom(room: Exclude<Room, 'journal'>, payload: unknown): object {
  const p = { ...(payload as Payload), line: room }
  if (p.context?.preferences) p.context = { ...p.context, preferences: roomPreferences(p.context.preferences, room) }
  if (p.preferences) p.preferences = roomPreferences(p.preferences, room)
  if (p.sitting?.shape && !albumShapes.has(p.sitting.shape)) p.sitting = { ...p.sitting, shape: 'free' }
  return p
}
