import type { Repo } from '../store/repo'
import type { CuratorClient } from './api'
import { roomPreferences, type Room } from '../app/room'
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
  /** Whose: "journal" (the orchestral journal) or "side" (the side room). */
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
 * The curator as a room uses it: every call from the side room says so (`line: "side"`), and the curator
 * puts the side room's brief at the head of the job's prompt (curator/curator.js `inSideRoom`). The
 * journal's calls are sent exactly as they always were.
 */
export function curatorIn(room: Room, curator: CuratorClient): CuratorClient {
  if (room === 'journal') return curator
  return { call: <T,>(op: string, payload: unknown) => curator.call<T>(op, inSide(payload)) }
}

type Prefs = Parameters<typeof roomPreferences>[0]
type Payload = { context?: { preferences?: Prefs }; preferences?: Prefs; sitting?: { shape?: string } }
const sideShapes = new Set<string>(sittingShapesFor(true).map((x) => x.shape))

/** A payload as the side room sends it: its line, its preferences without what it has no use for, a shape it offers. */
function inSide(payload: unknown): object {
  const p = { ...(payload as Payload), line: 'side' }
  if (p.context?.preferences) p.context = { ...p.context, preferences: roomPreferences(p.context.preferences, 'side') }
  if (p.preferences) p.preferences = roomPreferences(p.preferences, 'side')
  if (p.sitting?.shape && !sideShapes.has(p.sitting.shape)) p.sitting = { ...p.sitting, shape: 'free' }
  return p
}
