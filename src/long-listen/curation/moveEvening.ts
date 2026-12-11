import type { Repo, Mark } from '../store/repo'
import type {
  Album, Comparison, Explanation, Feedback, ListeningEvent, Programme, Recording, Resource, Work,
} from '../domain/types'

/**
 * An evening off the record, moved into the side room (LONG_LISTEN_ROADMAP.md item 32): it leaves the
 * journal whole — the programme, what was heard of it and what was said — and arrives in the side room on
 * the record, where what was said of it then teaches the side room's taste. Nothing of it is left behind
 * for the journal's curator to read; nothing is lost on the way.
 */
export interface EveningBundle {
  programme: Programme
  works: Work[]
  recordings: Recording[]
  albums: Album[]
  comparisons: Comparison[]
  events: ListeningEvent[]
  feedback: Feedback[]
  explanations: Explanation[]
  resources: Resource[]
  marks: Mark[]
}

/** Everything of one evening, read from its room's store. */
export async function bundleOf(repo: Repo, programmeId: string): Promise<EveningBundle> {
  const programme = await repo.programmes.require(programmeId)
  const items = programme.sections.flatMap((s) => s.items)
  const comparisons = await repo.comparisons.many([...programme.comparisonIds, ...items.map((i) => `cmp:${programmeId}:${i.id}`)])
  const recordingIds = [...new Set([...items.map((i) => i.recordingId), ...comparisons.flatMap((c) => c.perspectives.map((x) => x.recordingId))])]
  const recordings = await repo.recordings.many(recordingIds)
  const works = await repo.works.many([...new Set(items.map((i) => i.workId))])
  const albums = await repo.albums.many([...new Set(recordings.map((r) => r.albumId).filter((x): x is string => Boolean(x)))])
  const [events, feedback, explanations, resources, marks] = await Promise.all([
    repo.events.all(), repo.feedback.all(), repo.explanations.all(), repo.resources.all(), repo.marks.all(),
  ])
  const ids = new Set(recordingIds)
  const ofIt = (x: { programmeId?: string; recordingId?: string }) => x.programmeId === programmeId || (!x.programmeId && x.recordingId !== undefined && ids.has(x.recordingId))
  const itemIds = new Set(items.map((i) => i.id))
  return {
    programme,
    works,
    recordings,
    albums,
    comparisons,
    events: events.filter((e) => ofIt(e)),
    feedback: feedback.filter((f) => f.programmeId === programmeId || (!f.programmeId && (ids.has(f.target.id) || itemIds.has(f.target.id)))),
    explanations: explanations.filter((x) => x.id.startsWith(`${programmeId}:`)),
    resources: resources.filter((r) => r.programmeId === programmeId),
    marks: marks.filter((m) => m.id === `resources:${programmeId}` || m.id === `tags:${programmeId}` || recordingIds.some((rid) => m.id === `companion:${rid}`)),
  }
}

/**
 * Take the evening out of `repo`: its programme and everything that was its alone. A work or recording
 * another programme of this room also holds stays, with that programme's listening; this evening's own
 * listening and words go with it.
 */
export async function removeEvening(repo: Repo, b: EveningBundle): Promise<void> {
  const others = (await repo.programmes.all()).filter((p) => p.id !== b.programme.id)
  const heldRecordings = new Set(others.flatMap((p) => p.sections.flatMap((s) => s.items.map((i) => i.recordingId))))
  for (const c of await repo.comparisons.all()) {
    if (!b.comparisons.some((x) => x.id === c.id)) for (const x of c.perspectives) heldRecordings.add(x.recordingId)
  }
  const heldWorks = new Set(others.flatMap((p) => p.sections.flatMap((s) => s.items.map((i) => i.workId))))
  const freed = b.recordings.filter((r) => !heldRecordings.has(r.id))
  const freedIds = new Set(freed.map((r) => r.id))
  await Promise.all([
    repo.programmes.delete(b.programme.id),
    ...b.comparisons.map((c) => repo.comparisons.delete(c.id)),
    ...b.events.filter((e) => e.programmeId === b.programme.id || freedIds.has(e.recordingId)).map((e) => repo.events.delete(e.id)),
    ...b.feedback.map((f) => repo.feedback.delete(f.id)),
    ...b.explanations.map((x) => repo.explanations.delete(x.id)),
    ...b.resources.map((r) => repo.resources.delete(r.id)),
    ...b.marks.filter((m) => !m.id.startsWith('companion:') || freedIds.has(m.id.slice('companion:'.length))).map((m) => repo.marks.delete(m.id)),
    ...freed.map((r) => repo.recordings.delete(r.id)),
    ...b.works.filter((w) => !heldWorks.has(w.id)).map((w) => repo.works.delete(w.id)),
  ])
}

/** Put the evening's records into `repo`, an album already there keeping the recordings it knew. */
export async function writeEvening(repo: Repo, b: EveningBundle, programme: Programme): Promise<void> {
  const albums = await Promise.all(b.albums.map(async (a) => {
    const had = await repo.albums.get(a.id)
    return had ? { ...a, recordingIds: [...new Set([...had.recordingIds, ...a.recordingIds])] } : a
  }))
  const works = await Promise.all(b.works.map(async (w) => (await repo.works.get(w.id)) ?? w))
  const recordings = await Promise.all(b.recordings.map(async (r) => (await repo.recordings.get(r.id)) ?? r))
  await repo.works.putMany(works)
  await repo.recordings.putMany(recordings)
  await repo.albums.putMany(albums)
  await repo.comparisons.putMany(b.comparisons)
  await repo.events.putMany(b.events)
  // Read afresh in the new room: what was said of the evening teaches the side room's taste.
  await repo.feedback.putMany(b.feedback.map(({ interpretedAt: _i, ...f }) => f))
  await repo.explanations.putMany(b.explanations)
  await repo.resources.putMany(b.resources)
  await repo.marks.putMany(b.marks)
  await repo.addProgramme(programme)
}
