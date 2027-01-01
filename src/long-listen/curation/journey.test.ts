import { describe, it, expect, beforeEach } from 'vitest'
import { Journey } from './journey'
import { Repo, memoryStore } from '../store/repo'
import type { CuratorClient, CuratedItem, ProgrammeResponse, ThemesResponse } from './api'
import { CuratorUnavailable } from './api'
import { buildContext } from './context'
import { threadDigest } from './continuity'
import { weekOf } from '../domain/week'
import { pendingFeedback } from './taste'
import { knownWorkIds, latestFeedback, notesOn } from '../domain/listening'
import { creditLine } from '../domain/identity'
import { AlreadyKept } from '../domain/going'

// A curator stand-in: records every call, answers from per-op scripts.
function fakeCurator(script: Partial<Record<string, (payload: any, n: number) => unknown>>) {
  const calls: { op: string; payload: any }[] = []
  const client: CuratorClient = {
    async call<T>(op: string, payload: unknown): Promise<T> {
      calls.push({ op, payload })
      const fn = script[op]
      if (!fn) throw new Error(`unexpected curator call: ${op}`)
      return fn(payload, calls.filter((c) => c.op === op).length) as T
    },
  }
  return { client, calls, count: (op: string) => calls.filter((c) => c.op === op).length }
}

const item = (composer: string, workTitle: string, conductor: string, orchestra: string): CuratedItem => ({
  composer, workTitle, conductor, orchestra, soloists: [], character: ['clear'], why: 'Because.', whyThisRecording: 'This one.', listenFor: ['the opening'],
})

const themes = (titles: [string, string, string], returning?: { at: number; themeId: string }): ThemesResponse => ({
  options: (['immersive', 'curious', 'adventurous'] as const).map((mood, i) => ({
    mood, title: titles[i], pitch: `${titles[i]} pitch`, character: ['x'], why: 'why', angle: `${titles[i]} angle`,
    returning: returning?.at === i ? { themeId: returning.themeId, note: 'We first explored this earlier.' } : undefined,
  })),
  promptVersion: 'themes@test', model: 'm',
})

const programme = (title: string, items: CuratedItem[], continuityNote?: string): ProgrammeResponse => ({
  programme: {
    title, dek: 'dek', introduction: 'intro', whyNow: 'now', historicalPlace: 'h', howTheyRelate: 'r', continuityNote,
    sections: [{ role: 'start', heading: 'Start here', items: items.slice(0, 1) }, { role: 'then', heading: 'Then', items: items.slice(1) }],
    comparisons: [{
      composer: items[0].composer, workTitle: items[0].workTitle, framing: 'f', whyBoth: 'If you want to hear …, listen to both.',
      perspectives: [
        { conductor: items[0].conductor, orchestra: items[0].orchestra, soloists: [], character: 'clear' },
        { conductor: 'Herbert von Karajan', orchestra: 'Berliner Philharmoniker', soloists: [], character: 'lush' },
      ],
    }],
  },
  removedRepeats: 0, promptVersion: 'programme@test', model: 'm',
})

const FRENCH = [item('Claude Debussy', 'La mer', 'Pierre Boulez', 'Cleveland Orchestra'), item('Maurice Ravel', 'Daphnis et Chloé', 'Pierre Monteux', 'London Symphony Orchestra'), item('Lili Boulanger', "D'un matin de printemps", 'Yan Pascal Tortelier', 'BBC Philharmonic')]
const FRENCH_AGAIN = [item('Albert Roussel', 'Bacchus et Ariane', 'Stéphane Denève', 'Royal Scottish National Orchestra'), item('Henri Dutilleux', 'Métaboles', 'George Szell', 'Cleveland Orchestra'), item('Claude Debussy', 'Jeux', 'Pierre Boulez', 'Cleveland Orchestra')]

let clock: Date
let repo: Repo
const at = (iso: string) => { clock = new Date(iso) }
const journey = (client: CuratorClient) => new Journey(repo, client, { now: () => clock })

beforeEach(() => {
  repo = new Repo(memoryStore())
  at('2026-10-08T09:00:00Z') // Thursday, week 41
})

describe('a week', () => {
  it('offers three different directions once, and keeps them', async () => {
    const c = fakeCurator({ themes: () => themes(['Into the night', 'How Debussy changed the orchestra', 'After the war']) })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    expect(w.weekKey).toBe('2026-W41')
    const options = await repo.options.many(w.optionIds)
    expect(options.map((o) => o.mood)).toEqual(['immersive', 'curious', 'adventurous'])
    expect(options.every((o) => o.status === 'offered')).toBe(true)

    // Opening the app again — even twice at once — never asks again.
    await Promise.all([j.ensureWeek(), journey(c.client).ensureWeek()])
    at('2026-10-11T20:59:00Z') // Sunday 23:59 in Bucharest
    await j.ensureWeek()
    expect(c.count('themes')).toBe(1)
  })

  it('choosing one makes a programme and keeps the other two open — not rejected', async () => {
    const c = fakeCurator({ themes: () => themes(['Colour', 'Night', 'After the war']), programme: () => programme('The orchestra becomes colour', FRENCH) })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    const p = await j.choose(w.optionIds[0])
    const options = await repo.options.many(w.optionIds)
    expect(options.map((o) => o.status)).toEqual(['chosen', 'open', 'open'])
    expect((await repo.weeks.require('2026-W41')).programmeId).toBe(p.id)
    expect(p.sections.flatMap((s) => s.items)).toHaveLength(3)
    expect(p.comparisonIds).toHaveLength(1)
  })

  it('leaves the week untouched when the curator fails mid-choice', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => { throw new CuratorUnavailable('busy', 'busy') } })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    await expect(j.choose(w.optionIds[0])).rejects.toThrow()
    expect((await repo.weeks.require('2026-W41')).programmeId).toBeUndefined()
    expect(await repo.programmes.all()).toEqual([])
    expect((await repo.options.many(w.optionIds)).every((o) => o.status === 'offered')).toBe(true)
  })
})

describe('this week, differently', () => {
  it('carries the week’s mood to new directions and to the programme, and keeps it when asking again', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('Colour', FRENCH) })
    const j = journey(c.client)
    await j.ensureWeek()
    await j.setWeekMood(['shorter', 'quieter'])
    const again = await j.offerOtherDirections()
    expect(again.mood).toEqual(['shorter', 'quieter'])
    expect(c.calls[1].payload.context.thisWeek).toEqual(['shorter', 'quieter'])
    await j.choose(again.optionIds[0])
    expect(c.calls.find((x) => x.op === 'programme')!.payload.thisWeek).toEqual(['shorter', 'quieter'])
  })
})

describe('second hearings', () => {
  it('offers a work found too difficult again after three weeks, once', async () => {
    const c = fakeCurator({ themes: () => themes(['Colour', 'B', 'C']), programme: (_p, n) => programme(n === 1 ? 'Colour' : 'Colour again', n === 1 ? FRENCH : [FRENCH[1], ...FRENCH_AGAIN]) })
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    const ravel = p.sections.flatMap((s) => s.items)[1]
    await j.giveFeedback({ target: { type: 'recording', id: ravel.recordingId }, reaction: 'too-difficult', note: 'Lost me in the middle.' })

    at('2026-10-15T09:00:00Z') // a week on: too soon
    expect((await buildContext(repo, weekOf(clock))).secondHearings).toEqual([])

    at('2026-11-05T09:00:00Z') // four weeks on
    const ctx = await buildContext(repo, weekOf(clock))
    expect(ctx.secondHearings).toEqual([expect.objectContaining({ composer: 'Maurice Ravel', work: 'Daphnis et Chloé', reaction: 'too-difficult', note: 'Lost me in the middle.' })])

    // Offered in the next programme: never offered again.
    const j2 = journey(c.client)
    await j2.choose((await j2.ensureWeek()).optionIds[0])
    expect(c.calls.filter((x) => x.op === 'programme')[1].payload.secondHearings).toHaveLength(1)
    expect((await buildContext(repo, weekOf(clock))).secondHearings).toEqual([])
  })
})

const MER_NOTES = [
  { numeral: 'I', title: 'De l’aube à midi sur la mer', note: 'n1' },
  { numeral: 'II', title: 'Jeux de vagues', note: 'n2' },
  { numeral: 'III', title: 'Dialogue du vent et de la mer', note: 'n3' },
]
/** Every string the curator was sent, flattened: to check nothing from Spotify is among them. */
const sentText = (payload: unknown) => JSON.stringify(payload)

describe('the listening companion', () => {
  it('writes notes once per confirmed recording from nothing of Spotify’s, laid under the tracks in code', async () => {
    const c = fakeCurator({
      themes: () => themes(['A', 'B', 'C']),
      programme: () => programme('Colour', FRENCH),
      companion: (payload) => ({ works: payload.works.map((w: { key: string }) => ({ key: w.key, movements: MER_NOTES })), promptVersion: 'companion@test' }),
      explain: (payload) => ({ heading: 'H', body: `about ${payload.nowPlaying?.movement}`, promptVersion: 'explain@test' }),
    })
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    const [first] = p.sections.flatMap((s) => s.items)
    // Nothing confirmed yet: nothing to write, no call.
    expect(await j.companion(p.id)).toBe(0)
    expect(c.count('companion')).toBe(0)

    const r = await repo.recordings.require(first.recordingId)
    // The album leaves out the middle movement: the notes keep to their movements, never sliding.
    await repo.recordings.put({ ...r, verification: 'verified', spotify: { albumId: 'a', albumName: 'Spotify Album Name', albumUri: 'u', artistNames: ['Claude Debussy', 'The Cleveland Orchestra', 'Pierre Boulez'], trackIds: ['t1', 't3'], trackUris: ['spotify:track:t1', 'spotify:track:t3'], trackNames: ['La mer: I. De l’aube à midi', 'La mer: III. Dialogue du vent'], confidence: 'strong', matchedAt: 'x' } })
    expect(await j.companion(p.id)).toBe(1)
    expect(((await repo.marks.get(`companion:${first.recordingId}`))?.value as { movements: string[] }).movements).toEqual(['n1', 'n3'])
    const asked = c.calls.find((x) => x.op === 'companion')!.payload
    expect(sentText(asked)).not.toMatch(/Spotify Album Name|The Cleveland Orchestra|De l’aube à midi"|Dialogue du vent"|tracks/)
    expect(asked.works[0]).toMatchObject({ composer: first.proposed.composer, work: first.proposed.work, recording: creditLine(first.proposed) })
    expect(await j.companion(p.id)).toBe(0) // written once
    expect(c.count('companion')).toBe(1)

    // A question while it plays: the curator is told the movement's numeral, the listener keeps its name.
    const a = await j.explain(p.id, first.id, 'Why the cor anglais?', { recording: 'Boulez', numeral: 'II', movement: 'II. Jeux de vagues' })
    expect(a).toMatchObject({ question: 'Why the cor anglais?', movement: 'II. Jeux de vagues', body: 'about II' })
    expect(c.calls.find((x) => x.op === 'explain')!.payload.nowPlaying).toEqual({ recording: 'Boulez', movement: 'II' })
    expect((await j.answers(p.id, first.id)).map((x) => x.question)).toEqual(['Why the cor anglais?'])
  })

  it('lays notes kept with what was written under another album’s tracks again, with no call', async () => {
    const c = fakeCurator({
      themes: () => themes(['A', 'B', 'C']),
      programme: () => programme('Colour', FRENCH),
      companion: (payload) => ({ works: payload.works.map((w: { key: string }) => ({ key: w.key, movements: MER_NOTES })), promptVersion: 'companion@test' }),
    })
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    const [first] = p.sections.flatMap((s) => s.items)
    const r = await repo.recordings.require(first.recordingId)
    const spotify = { albumId: 'a', albumName: 'A', albumUri: 'u', artistNames: [], trackIds: ['t1'], trackUris: ['spotify:track:t1'], trackNames: ['La mer: I. De l’aube'], confidence: 'strong' as const, matchedAt: 'x' }
    await repo.recordings.put({ ...r, verification: 'verified', spotify })
    await j.companion(p.id)
    await repo.recordings.put({ ...r, verification: 'verified', spotify: { ...spotify, trackIds: ['u1', 'u2', 'u3'], trackNames: ['I. De l’aube', 'II. Jeux de vagues', 'III. Dialogue'] } })
    expect(await j.companion(p.id)).toBe(1)
    expect(c.count('companion')).toBe(1)
    expect(((await repo.marks.get(`companion:${first.recordingId}`))?.value as { movements: string[] }).movements).toEqual(['n1', 'n2', 'n3'])
  })
})

describe('the listening companion, when Spotify credits other performers', () => {
  it('writes about the music alone, never told who Spotify credits, and about the curator’s performers again when they play', async () => {
    const c = fakeCurator({
      themes: () => themes(['A', 'B', 'C']),
      programme: () => programme('Colour', FRENCH),
      companion: (payload) => ({ works: payload.works.map((w: { key: string }) => ({ key: w.key, movements: MER_NOTES })), promptVersion: 'companion@test' }),
    })
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    const [first] = p.sections.flatMap((s) => s.items)
    const r = await repo.recordings.require(first.recordingId)
    const spotify = { albumId: 'a', albumName: 'A', albumUri: 'u', trackIds: ['t1', 't2'], trackUris: ['spotify:track:t1', 'spotify:track:t2'], trackNames: ['I. De l’aube', 'II. Jeux de vagues'], confidence: 'probable' as const, confirmedByListener: 'x', matchedAt: 'x' }
    // Confirmed by the listener, though Spotify credits another conductor with the same orchestra.
    await repo.recordings.put({ ...r, verification: 'verified', spotify: { ...spotify, artistNames: ['Claude Debussy', 'The Cleveland Orchestra', 'Christoph von Dohnányi'] } })
    expect(await j.companion(p.id)).toBe(1)
    const sent = c.calls.find((x) => x.op === 'companion')!.payload
    expect(sent.works[0].recording).toBeUndefined()
    expect(sentText(sent)).not.toContain('Dohnányi')
    expect(await j.companion(p.id)).toBe(0) // written once about the music

    // Notes kept before December 2026 carry no subject: where Spotify credits others, written afresh about the music.
    await repo.marks.put({ id: `companion:${first.recordingId}`, at: 'x', value: { movements: ['a', 'b'], tracks: spotify.trackNames.join('\u241e'), counted: true, credit: 'Christoph von Dohnányi' } })
    expect(await j.companion(p.id)).toBe(1)
    expect(c.count('companion')).toBe(2)

    // The curator's own recording after all: written for Boulez, by the curator's names.
    await repo.recordings.put({ ...r, verification: 'verified', spotify: { ...spotify, confidence: 'strong', confirmedByListener: undefined, artistNames: ['Claude Debussy', 'The Cleveland Orchestra', 'Pierre Boulez'] } })
    expect(await j.companion(p.id)).toBe(1)
    expect(c.calls.filter((x) => x.op === 'companion')[2].payload.works[0].recording).toBe(creditLine(first.proposed))
  })
})

describe('the two five-step scales in Settings reach the curator', () => {
  it('sends breadth and familiarity as chosen, with the directions and with the programme', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('Colour', FRENCH) })
    await repo.savePreferences({ ...(await repo.preferences()), breadth: 5, familiarity: 1 })
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    const asked = (op: string) => c.calls.find((x) => x.op === op)!.payload
    const prefs = (op: string) => asked(op).preferences ?? asked(op).context?.preferences
    expect(prefs('themes')).toMatchObject({ breadth: 5, familiarity: 1 })
    expect(prefs('programme')).toMatchObject({ breadth: 5, familiarity: 1 })
    expect(p.id).toBeTruthy()
  })

  it('sends the middle step of each scale when nothing was chosen', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('Colour', FRENCH) })
    const j = journey(c.client)
    await j.ensureWeek()
    const first = c.calls.find((x) => x.op === 'themes')!.payload
    expect((first.preferences ?? first.context?.preferences)).toMatchObject({ breadth: 3, familiarity: 3 })
  })
})

describe('concerts', () => {
  it('reads a screenshot, keeps the concert, and makes its works known and its note heard', async () => {
    const c = fakeCurator({
      concert: (payload) => ({ venue: 'Filarmonica George Enescu', date: `${payload.year}-10-06`, soloists: [], works: [{ composer: 'Johannes Brahms', title: 'Double Concerto in A minor', catalogue: 'Op. 102' }], promptVersion: 'concert@test' }),
      themes: () => themes(['A', 'B', 'C']),
    })
    const j = journey(c.client)
    const draft = await j.readConcert({ mediaType: 'image/jpeg', data: 'AAAA' })
    expect(c.calls[0].payload).toMatchObject({ image: { mediaType: 'image/jpeg', data: 'AAAA' }, year: 2026 })
    expect(draft.date).toBe('2026-10-06')

    await expect(j.saveConcert({ ...draft, works: [], source: 'screenshot' })).rejects.toThrow(/at least one work/)
    const kept = await j.saveConcert({ ...draft, note: 'The cello sang.', source: 'screenshot' })
    expect(kept.works[0].workId).toBeTruthy()
    expect((await repo.works.require(kept.works[0].workId)).catalogue).toBe('Op. 102')
    const fb = await repo.feedback.all()
    expect(fb).toEqual([expect.objectContaining({ target: { type: 'concert', id: kept.id }, note: 'The cello sang.' })])

    // Edited without changing the note: no second piece of feedback.
    await j.saveConcert({ ...draft, note: 'The cello sang.', conductor: 'Gabriel Bebeșelea', source: 'screenshot' }, kept.id)
    expect(await repo.feedback.all()).toHaveLength(1)

    const ctx = await buildContext(repo, weekOf(clock))
    expect(ctx.alreadyKnown).toContainEqual({ composer: 'Johannes Brahms', work: 'Double Concerto in A minor' })
    expect(ctx.concerts).toEqual([expect.objectContaining({ venue: 'Filarmonica George Enescu', works: ['Johannes Brahms — Double Concerto in A minor'], note: 'The cello sang.', performers: 'Gabriel Bebeșelea' })])
    // A concert still to come isn't kept as heard: the form refuses it, and one already in the store
    // (kept before the refusal) isn't told to the curator as heard.
    await expect(j.saveConcert({ ...draft, date: '2026-12-20', note: '', source: 'typed' })).rejects.toThrow(/once you’ve heard it/)
    await repo.concerts.put({ ...kept, id: 'concert_ahead', date: '2026-12-20' })
    expect((await buildContext(repo, weekOf(clock), undefined, undefined, '2026-10-08')).concerts).toHaveLength(1)
  })

  it('refuses the same evening twice, however the venue was written, and closes a going for it', async () => {
    const j = journey(fakeCurator({}).client)
    const evening = { venue: 'Filarmonica George Enescu', hall: 'Sala Mare', date: '2026-10-06', time: '19:00', soloists: [], works: [{ composer: 'Claude Debussy', title: 'La mer' }], source: 'typed' as const }
    await j.goingTo({ venue: 'Filarmonica George Enescu', hall: 'Sala Mare', title: 'Debussy', date: '2026-10-06', time: '19:00' }, true)
    const kept = await j.saveConcert(evening)
    // The going for that evening is kept by it, so its "How was it?" card goes.
    expect((await j.goings())[0].concertId).toBe(kept.id)
    const twice = await j.saveConcert({ ...evening, venue: 'the Ateneu', hall: 'sala mare' }).catch((e: unknown) => e)
    expect(twice).toBeInstanceOf(AlreadyKept)
    expect((twice as AlreadyKept).concertId).toBe(kept.id)
    // Correcting the one kept is no duplicate; a matinee, another hall or another day is another concert.
    await j.saveConcert({ ...evening, conductor: 'Gabriel Bebeșelea' }, kept.id)
    await j.saveConcert({ ...evening, time: '11:00' })
    await j.saveConcert({ ...evening, hall: 'Sala Mică' })
    await j.saveConcert({ ...evening, date: '2026-10-05' })
    expect(await repo.concerts.all()).toHaveLength(4)
  })

  it('removes a concert with what was said of it, and opens its going again', async () => {
    const j = journey(fakeCurator({}).client)
    await j.goingTo({ venue: 'Sala Radio', title: 'Mahler 5', date: '2026-10-06' }, true)
    const kept = await j.saveConcert({ venue: 'Sala Radio', date: '2026-10-06', soloists: [], works: [{ composer: 'Gustav Mahler', title: 'Symphony No. 5' }], note: 'Overwhelming.', source: 'typed' })
    await repo.feedback.put({ id: 'other', at: 'x', target: { type: 'recording', id: 'r' }, note: 'Kept.' })
    expect((await j.goings())[0].concertId).toBe(kept.id)
    await j.deleteConcert(kept.id)
    expect(await repo.concerts.all()).toEqual([])
    expect((await repo.feedback.all()).map((f) => f.id)).toEqual(['other'])
    expect((await j.goings())[0].concertId).toBeUndefined()
  })
})

describe('works and recordings', () => {
  it('keeps two interpretations of one work as two recordings of one work', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('Colour', FRENCH) })
    const j = journey(c.client)
    await j.choose((await j.ensureWeek()).optionIds[0])
    const works = await repo.works.all()
    const laMer = works.find((w) => w.title === 'La mer')!
    const recs = (await repo.recordings.all()).filter((r) => r.workId === laMer.id)
    expect(recs).toHaveLength(2) // Boulez/Cleveland in the programme, Karajan/Berlin in the comparison
    expect(new Set(recs.map((r) => r.conductorId))).toEqual(new Set(['conductor:pierre-boulez', 'conductor:herbert-von-karajan']))
    expect(recs.every((r) => r.verification === 'unchecked')).toBe(true)
    const composers = (await repo.artists.all()).filter((a) => a.kind === 'composer').map((a) => a.name)
    expect(composers).toContain('Lili Boulanger')
  })
})

describe('listening and feedback', () => {
  it('records events and feedback against the specific recording', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('Colour', FRENCH) })
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    const first = p.sections[0].items[0]
    await j.markListening(first, 'opened', p.id, 'app')
    await j.markListening(first, 'heard', p.id)
    const fb = await j.giveFeedback({ target: { type: 'recording', id: first.recordingId }, programmeId: p.id, reaction: 'loved', more: 'yes', note: '  The colour!  ' })
    expect(fb.note).toBe('The colour!')
    const stored = await repo.feedback.require(fb.id)
    expect(stored.target).toEqual({ type: 'recording', id: first.recordingId })
    expect((await repo.events.all()).map((e) => e.kind)).toEqual(['opened', 'heard'])
  })

  it('mends a typo in the note in place, keeping its reaction, its day and its reading (29 December 2026)', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('Colour', FRENCH) })
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    const first = p.sections[0].items[0]
    const fb = await j.giveFeedback({ target: { type: 'recording', id: first.recordingId }, programmeId: p.id, reaction: 'interesting', note: 'At yhr same time it was sad' })
    await repo.feedback.put({ ...fb, interpretedAt: '2026-12-29T10:00:00Z' })
    const target = { type: 'recording' as const, id: first.recordingId }
    expect(await j.reviseFeedback({ target, notes: [{ ids: [fb.id], note: '  At the same time it was sad ' }] })).toBeUndefined()
    const all = await repo.feedback.all()
    expect(all).toHaveLength(1)
    expect(all[0]).toMatchObject({ note: 'At the same time it was sad', reaction: 'interesting', at: fb.at, interpretedAt: '2026-12-29T10:00:00Z' })
  })

  it('edits what was said as one: a new reaction said anew, one taken back gone from every record, an emptied note removed (1 January 2027)', async () => {
    const j = journey(fakeCurator({}).client)
    const target = { type: 'recording' as const, id: 'r1' }
    const at = (n: number) => `2025-12-2${n}T20:00:00Z`
    const other = { id: 'other', at: at(1), target: { type: 'recording' as const, id: 'r2' }, reaction: 'loved' as const }
    await repo.feedback.putMany([
      { id: 'a', at: at(1), target, reaction: 'liked', note: 'the horns' },
      { id: 'b', at: at(2), target, reaction: 'loved' },
      { id: 'c', at: at(3), target, note: 'The horns.' },
      { id: 'k', at: at(4), target, reaction: 'loved', known: true },
      other,
    ])
    const said = async () => latestFeedback(await repo.feedback.all(), 'r1')
    const horns = async () => notesOn(await repo.feedback.all(), 'r1')
    // The same words said twice are one note, and both records are mended, or the old words would come back.
    expect(await horns()).toEqual([{ ids: ['a', 'c'], note: 'the horns' }])
    await j.reviseFeedback({ target, notes: [{ ids: ['a', 'c'], note: 'the low horns' }] })
    expect((await said()).notes).toEqual(['the low horns'])

    const anew = await j.reviseFeedback({ target, programmeId: 'p1', reaction: 'interesting' })
    expect(anew).toMatchObject({ target, programmeId: 'p1', reaction: 'interesting' })
    expect(anew).not.toHaveProperty('note')
    expect((await said()).reaction).toBe('interesting')

    // Taken back: no older "Loved it" or "Liked it" shows through, and having known it is untouched.
    await j.reviseFeedback({ target, reaction: null, notes: [{ ids: ['a', 'c'], note: ' ' }] })
    expect(await said()).toEqual({ notes: [], known: true })
    expect((await repo.feedback.all()).map((f) => f.id).sort()).toEqual(['k', 'other'])
    expect(await repo.feedback.get('other')).toEqual(other)
  })
})

describe('the long view', () => {
  async function aFrenchWeek(c: ReturnType<typeof fakeCurator>) {
    const j = journey(c.client)
    const w = await j.ensureWeek()
    const p = await j.choose(w.optionIds[0])
    const [debussy, ravel] = p.sections.flatMap((s) => s.items)
    await j.markListening(debussy, 'heard', p.id)
    await j.giveFeedback({ target: { type: 'recording', id: debussy.recordingId }, reaction: 'loved', note: 'I loved the orchestral colour but found the middle section too repetitive.' })
    await j.markListening(ravel, 'skipped', p.id)
    return { j, p }
  }

  it('rolls over: closes the thread, reads feedback, then offers new directions that know both', async () => {
    let themeIdSeen: string | undefined
    const c = fakeCurator({
      themes: (payload, n) => {
        if (n === 1) return themes(['French orchestral colour', 'Night', 'After the war'])
        themeIdSeen = payload.context.threads[0]?.themeId
        return themes(['Colour, by another door', 'Beethoven late', 'Spectral'], { at: 0, themeId: themeIdSeen! })
      },
      programme: (_p, n) => (n === 1 ? programme('Colour', FRENCH) : programme('Colour, again', FRENCH_AGAIN, 'We first explored this six weeks ago.')),
      continuity: () => ({ reaction: 'Strong response to La mer; Daphnis skipped.', openQuestions: ['Where does colour go after Debussy?'], adjacentTopics: ['Spectralism'], nextDirections: ['Roussel and Dutilleux'], closingNote: 'You found the sea.', promptVersion: 'c' }),
      taste: (payload) => ({
        observations: [{ facet: 'orchestral-sound', subject: 'colour', statement: 'Drawn to orchestral colour, less to repetition.', stance: 'drawn-to', confidence: 'tentative', evidence: [payload.feedback[0].id] }],
        questions: [], promptVersion: 't',
      }),
    })
    const { p } = await aFrenchWeek(c)

    // Six weeks later.
    at('2026-11-19T09:00:00Z')
    const j = journey(c.client)
    const w2 = await j.ensureWeek()
    expect(w2.weekKey).toBe('2026-W47')
    // Closing the thread and reading feedback run side by side, both before the new directions.
    const ops = c.calls.map((x) => x.op)
    expect(ops.slice(0, 2)).toEqual(['themes', 'programme'])
    expect(ops.slice(2, 4).sort()).toEqual(['continuity', 'taste'])
    expect(ops[4]).toBe('themes')

    // The previous week is preserved exactly.
    expect(await repo.weeks.get('2026-W41')).toBeTruthy()
    expect(await repo.programmes.require(p.id)).toEqual(p)

    // The new options were generated knowing the thread, the reaction and the taste.
    const ctx = c.calls[4].payload.context
    expect(ctx.threads[0]).toMatchObject({ title: 'French orchestral colour', since: 'six weeks ago', reaction: 'Strong response to La mer; Daphnis skipped.', nextDirections: ['Roussel and Dutilleux'] })
    expect(ctx.threads[0].response.drawnTo[0]).toContain('La mer')
    expect(ctx.threads[0].response.skipped[0]).toContain('Daphnis')
    expect(ctx.taste[0].statement).toBe('Drawn to orchestral colour, less to repetition.')
    expect(ctx.openPaths.map((o: any) => o.title)).toEqual(['Night', 'After the war'])
    expect((await repo.feedback.all())[0].interpretedAt).toBeTruthy()
  })

  it('a returning theme continues the thread: same theme, next stage, covered works sent', async () => {
    let returnTo = ''
    const c = fakeCurator({
      themes: (payload, n) => {
        if (n === 1) return themes(['French orchestral colour', 'Night', 'After the war'])
        returnTo = payload.context.threads[0].themeId
        return themes(['Colour, by another door', 'Beethoven late', 'Spectral'], { at: 0, themeId: returnTo })
      },
      programme: (_p, n) => (n === 1 ? programme('Colour', FRENCH) : programme('Colour, again', FRENCH_AGAIN, 'We first explored this six weeks ago.')),
      continuity: () => ({ reaction: 'r', openQuestions: [], adjacentTopics: [], nextDirections: ['n'], closingNote: 'c', promptVersion: 'c' }),
      taste: () => ({ observations: [], questions: [], promptVersion: 't' }),
    })
    const { p: first } = await aFrenchWeek(c)
    at('2026-11-19T09:00:00Z')
    const j = journey(c.client)
    const w2 = await j.ensureWeek()
    const second = await j.choose(w2.optionIds[0])

    const req = c.calls.filter((x) => x.op === 'programme')[1].payload
    expect(req.thread.stage).toBe(2)
    expect(req.thread.covered.works.map((w: any) => w.title)).toEqual(['La mer', 'Daphnis et Chloé', "D'un matin de printemps"])
    expect(req.option.continuityNote).toBe('We first explored this earlier.')

    expect(second.themeId).toBe(first.themeId)
    expect(second.stage).toBe(2)
    const theme = await repo.themes.require(first.themeId)
    expect(theme.explorationIds).toHaveLength(2)
    expect(await repo.themes.all()).toHaveLength(1) // one thread, not a new one

    // The Debussy work is one Work across both months: Jeux is new, La mer is not duplicated.
    const debussyWorks = (await repo.works.all()).filter((w) => w.composerId === 'composer:claude-debussy').map((w) => w.title).sort()
    expect(debussyWorks).toEqual(['Jeux', 'La mer'])
  })

  it('changing direction keeps the first programme exactly as it was', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: (_p, n) => programme(n === 1 ? 'First' : 'Second', n === 1 ? FRENCH : FRENCH_AGAIN) })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    const first = await j.choose(w.optionIds[0])
    await expect(j.choose(w.optionIds[1])).rejects.toThrow(/change direction/)
    const second = await j.changeDirection(w.optionIds[1])

    const week = await repo.weeks.require('2026-W41')
    expect(week.programmeId).toBe(second.id)
    expect(week.setAsideProgrammeIds).toEqual([first.id])
    expect(await repo.programmes.require(first.id)).toEqual(first)
    expect((await repo.explorations.require(first.explorationId)).setAside).toBe(true)
    expect((await repo.options.many(w.optionIds)).map((o) => o.status)).toEqual(['set-aside', 'chosen', 'open'])
    await expect(repo.addProgramme(first)).rejects.toThrow(/immutable/)
  })

  it('an open path from an earlier week can be taken later', async () => {
    const c = fakeCurator({ themes: (_p, n) => themes(n === 1 ? ['A', 'Night music', 'C'] : ['D', 'E', 'F']), programme: () => programme('P', FRENCH) })
    const j = journey(c.client)
    const w1 = await j.ensureWeek()
    await j.choose(w1.optionIds[0])
    at('2026-10-15T09:00:00Z')
    const j2 = journey(c.client)
    await j2.ensureWeek()
    await j2.takeOpenPath(w1.optionIds[1])
    const taken = await repo.options.require(w1.optionIds[1])
    expect(taken).toMatchObject({ status: 'taken-later', takenInWeek: '2026-W42' })
    expect((await repo.weeks.require('2026-W42')).chosenOptionId).toBe(taken.id)
  })
})

describe('on-request extras are cached', () => {
  it('asks for resources and explanations once', async () => {
    const c = fakeCurator({
      themes: () => themes(['A', 'B', 'C']),
      programme: () => programme('Colour', FRENCH),
      resources: () => ({ resources: [{ kind: 'read', title: 'Note', url: 'https://example.org/a', source: 'Org', purpose: 'p' }], dropped: 0, promptVersion: 'r' }),
      explain: () => ({ heading: 'H', body: 'B', promptVersion: 'e' }),
    })
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    await j.resources(p.id)
    expect(await j.resources(p.id)).toHaveLength(1)
    const itemId = p.sections[0].items[0].id
    await j.explain(p.id, itemId)
    await j.explain(p.id, itemId)
    expect(c.count('resources')).toBe(1)
    expect(c.count('explain')).toBe(1)
  })

  it('writes "More context" afresh when the curator’s language changes, and keeps it while it doesn’t', async () => {
    const c = fakeCurator({
      themes: () => themes(['A', 'B', 'C']),
      programme: () => programme('Colour', FRENCH),
      explain: (payload) => ({ heading: 'H', body: `in ${payload.preferences.language}`, promptVersion: 'e' }),
    })
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    const itemId = p.sections[0].items[0].id
    expect((await j.explain(p.id, itemId)).body).toBe('in en')
    await j.explain(p.id, itemId)
    expect(c.count('explain')).toBe(1)
    await repo.savePreferences({ ...(await repo.preferences()), language: 'ro' })
    const again = await j.explain(p.id, itemId)
    expect(again).toMatchObject({ body: 'in ro', language: 'ro' })
    expect(c.count('explain')).toBe(2)
    // The note kept is the new one: asked again in Romanian, it is returned as it is.
    await j.explain(p.id, itemId)
    expect(c.count('explain')).toBe(2)
  })

  it('remembers an empty resource search too', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('Colour', FRENCH), resources: () => ({ resources: [], dropped: 2, promptVersion: 'r' }) })
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    await j.resources(p.id)
    await j.resources(p.id)
    expect(c.count('resources')).toBe(1)
  })

  it('a second perspective sits beside the programme’s recording', async () => {
    const c = fakeCurator({
      themes: () => themes(['A', 'B', 'C']),
      programme: () => programme('Colour', FRENCH),
      compare: (payload) => {
        expect(payload.alreadyHeard.map((x: any) => x.conductor)).toEqual(['Herbert von Karajan'])
        return { framing: 'f', whyBoth: 'w', current: { character: 'lucid' }, other: { conductor: 'Ernest Ansermet', orchestra: "Orchestre de la Suisse Romande", soloists: [], character: 'pointed' }, promptVersion: 'x' }
      },
    })
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    const cmp = await j.compare(p.id, p.sections[0].items[0].id)
    expect(cmp.perspectives.map((x) => x.proposed.conductor)).toEqual(['Pierre Boulez', 'Ernest Ansermet'])
    await j.compare(p.id, p.sections[0].items[0].id)
    expect(c.count('compare')).toBe(1)
    expect(cmp.standInNote).toBeUndefined()
  })

  it('a stand-in keeps its one line apart, about the recording that plays (13 November 2026)', async () => {
    const c = fakeCurator({
      themes: () => themes(['A', 'B', 'C']),
      programme: () => programme('Colour', FRENCH),
      compare: (payload) => {
        expect(payload.mustBeOnSpotify).toBe(true)
        return { framing: 'Ansermet hears the sea as a dancer would.', whyBoth: '', current: { character: 'lucid' }, other: { conductor: 'Ernest Ansermet', orchestra: 'Orchestre de la Suisse Romande', soloists: [], character: 'pointed' }, promptVersion: 'x' }
      },
    })
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    const cmp = await j.compare(p.id, p.sections[0].items[0].id, { mustBeOnSpotify: true })
    expect(cmp.standIn).toBe(true)
    expect(cmp.standInNote).toBe('Ansermet hears the sea as a dancer would.')
  })

  it('replaces a stand-in Spotify couldn’t match either from the ranked list, then a fresh one, up to ten in all', async () => {
    let n = 0
    const rec = (k: number) => ({ conductor: `Conductor ${k}`, orchestra: 'Orchestre de la Suisse Romande', soloists: [], character: 'pointed', framing: `Line ${k}.` })
    const c = fakeCurator({
      themes: () => themes(['A', 'B', 'C']),
      programme: () => programme('Colour', FRENCH),
      compare: () => {
        const base = n
        n += 5
        return { framing: `Line ${base + 1}.`, whyBoth: '', current: { character: 'lucid' }, other: rec(base + 1), alternatives: [2, 3, 4, 5].map((k) => rec(base + k)), promptVersion: 'x' }
      },
    })
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    const id = p.sections[0].items[0].id
    const first = await j.compare(p.id, id, { mustBeOnSpotify: true })
    expect(first.perspectives[1].proposed.conductor).toBe('Conductor 1')
    // The next four come off the ranked list, in order, with no call; each with its own line.
    for (const k of [2, 3, 4, 5]) {
      const next = await j.compare(p.id, id, { mustBeOnSpotify: true, replace: true })
      expect(next.perspectives[1].proposed.conductor).toBe(`Conductor ${k}`)
      expect(next.standInNote).toBe(`Line ${k}.`)
      expect(next.standInTries).toBe(k)
    }
    expect(c.count('compare')).toBe(1)
    // The list used up: a fresh one, told every stand-in tried.
    const sixth = await j.compare(p.id, id, { mustBeOnSpotify: true, replace: true })
    expect(sixth.perspectives[1].proposed.conductor).toBe('Conductor 6')
    expect(c.count('compare')).toBe(2)
    const heard = c.calls.filter((x) => x.op === 'compare')[1].payload.alreadyHeard.map((h: { conductor?: string }) => h.conductor)
    expect(heard).toEqual(expect.arrayContaining(['Conductor 1', 'Conductor 2', 'Conductor 3', 'Conductor 4', 'Conductor 5']))
    for (let k = 7; k <= 10; k++) await j.compare(p.id, id, { mustBeOnSpotify: true, replace: true })
    // The tenth was the last: asked again, the work keeps it.
    const last = await j.compare(p.id, id, { mustBeOnSpotify: true, replace: true })
    expect(last.standInTries).toBe(10)
    expect(last.perspectives[1].proposed.conductor).toBe('Conductor 10')
    expect(c.count('compare')).toBe(2)
  })
})

describe('an observation called not quite right (batch two, 23 October 2026)', () => {
  it('reaches the taste reader as a correction of that observation, named by its id, and is then read', async () => {
    await repo.saveTaste({
      observations: [{ id: 'obs-1', facet: 'other', subject: 'Sibelius', statement: 'Drawn to Sibelius above all.', stance: 'drawn-to', confidence: 'emerging', evidence: [], firstSeen: '2026-10-01T10:00:00Z', lastSeen: '2026-10-01T10:00:00Z' }],
      questions: [], notesToCurator: '', updatedAt: '2026-10-01T10:00:00Z',
    })
    const c = fakeCurator({ taste: () => ({ observations: [], questions: [], promptVersion: 'x', model: 'm' }) })
    const j = journey(c.client)
    const f = await j.giveFeedback({ target: { type: 'observation', id: 'obs-1' }, note: 'Only the late symphonies.' })
    expect(await j.interpretPendingFeedback()).toBe(1)
    const sent = c.calls[0].payload
    expect(sent.feedback[0]).toMatchObject({ id: f.id, note: 'Only the late symphonies.' })
    expect(sent.feedback[0].about).toContain('obs-1')
    expect(sent.feedback[0].about).toContain('Drawn to Sibelius above all.')
    expect(sent.profile.observations.map((o: { id: string }) => o.id)).toContain('obs-1')
    expect((await repo.feedback.get(f.id))?.interpretedAt).toBeTruthy()
  })
})

describe('a taste profile grown long (stabilisation, 23 October 2026)', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `obs-${i}`, facet: 'other' as const, subject: `s${i}`, statement: `Line ${i}.`, stance: 'drawn-to' as const, confidence: 'tentative' as const, evidence: ['f'], firstSeen: '2026-10-01T10:00:00Z', lastSeen: '2026-10-01T10:00:00Z' }))

  it('is gathered on request with nothing new to read, and asked to be tidied', async () => {
    await repo.saveTaste({ observations: many(30), questions: [], notesToCurator: '', updatedAt: 'x' })
    const c = fakeCurator({ taste: () => ({ observations: [{ facet: 'other', subject: 'all', statement: 'One line.', stance: 'drawn-to', confidence: 'emerging', evidence: [], absorbs: ['obs-0', 'obs-1', 'obs-2'] }], questions: [], promptVersion: 'x', model: 'm' }) })
    const j = journey(c.client)
    expect(await j.interpretPendingFeedback()).toBe(0)
    expect(c.count('taste')).toBe(0) // nothing to read and not asked to tidy: no call
    await j.interpretPendingFeedback({ tidy: true })
    expect(c.calls[0].payload).toMatchObject({ tidy: true, feedback: [] })
    expect((await repo.taste()).observations.filter((o) => !o.supersededBy)).toHaveLength(28)
  })

  it('is not tidied while it is short, even when asked', async () => {
    await repo.saveTaste({ observations: many(10), questions: [], notesToCurator: '', updatedAt: 'x' })
    const c = fakeCurator({})
    expect(await journey(c.client).interpretPendingFeedback({ tidy: true })).toBe(0)
    expect(c.calls).toHaveLength(0)
  })
})

describe('the curator context', () => {
  it('is bounded and contains no numbers dressed as taste', async () => {
    const ctx = await buildContext(repo, weekOf(clock))
    expect(ctx).toMatchObject({ threads: [], openPaths: [], recentWeeks: [], recentListening: [], taste: [] })
  })

  it('reaches past the twelve latest threads for one the request names (batch two, 23 October 2026)', async () => {
    const theme = (n: number, title: string) => ({ id: `t${n}`, title, summary: '', firstIntroduced: '2026-W30', explorationIds: [], openQuestions: [], adjacentTopics: [], nextDirections: [], updatedAt: `2026-09-${String(n + 1).padStart(2, '0')}T10:00:00Z` })
    await repo.themes.putMany([theme(0, 'Old French colour'), ...Array.from({ length: 13 }, (_, i) => theme(i + 1, `Thread ${i + 1}`))])
    const plainCtx = await buildContext(repo, weekOf(clock), '')
    expect(plainCtx.threads.map((x) => x.title)).not.toContain('Old French colour')
    expect(plainCtx.threads).toHaveLength(12)
    const asked = await buildContext(repo, weekOf(clock), 'Return to the thread “Old French colour”, from where it was left.')
    expect(asked.threads.map((x) => x.title)).toContain('Old French colour')
  })
})

describe('what the listener tells the curator', () => {
  it('sends preferences with every programme and reads a next-week wish once', async () => {
    await repo.savePreferences({ ...(await repo.preferences()), timePerWeek: 'short', language: 'ro', nextRequest: 'Something for long evenings' })
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('P', FRENCH) })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    expect(c.calls[0].payload.context.requestedNext).toBe('Something for long evenings')
    expect(c.calls[0].payload.context.preferences).toMatchObject({ timePerWeek: 'short', language: 'ro' })
    expect(c.calls[0].payload.context.preferences.nextRequest).toBeUndefined()
    expect((await repo.preferences()).nextRequest).toBe('')

    await j.choose(w.optionIds[0])
    expect(c.calls[1].payload.preferences).toMatchObject({ timePerWeek: 'short', language: 'ro' })
  })

  it('keeps a wish when the curator could not be reached', async () => {
    await repo.savePreferences({ ...(await repo.preferences()), nextRequest: 'Sibelius, please' })
    const c = fakeCurator({ themes: () => { throw new CuratorUnavailable('offline', 'x') } })
    await expect(journey(c.client).ensureWeek()).rejects.toThrow()
    expect((await repo.preferences()).nextRequest).toBe('Sibelius, please')
  })

  it('tells a new theme what was programmed recently elsewhere', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('P', FRENCH) })
    let j = journey(c.client)
    await j.choose((await j.ensureWeek()).optionIds[0])
    at('2026-10-15T09:00:00Z')
    j = journey(c.client)
    await j.ensureWeek()
    const ctx = c.calls.filter((x) => x.op === 'themes')[1].payload.context
    expect(ctx.alreadyProgrammed.map((a: any) => a.work)).toContain('La mer')
    expect(ctx.alreadyProgrammed[0].weeksAgo).toBe(1)
  })

  it('tells the curator what the listener knew before, and forgets it when they take it back', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('P', FRENCH) })
    let j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    const item = p.sections[0].items[0]
    await j.markKnown(item.workId, true, p.id)
    // Familiarity is not a reaction: the taste interpreter has nothing to read, the listening state is untouched.
    expect(pendingFeedback(await repo.feedback.all())).toEqual([])
    at('2026-10-15T09:00:00Z')
    j = journey(c.client)
    await j.ensureWeek()
    const ctx = c.calls.filter((x) => x.op === 'themes')[1].payload.context
    expect(ctx.alreadyKnown).toEqual([{ composer: item.proposed.composer, work: item.proposed.work }])
    await j.markKnown(item.workId, false, p.id)
    expect(knownWorkIds(await repo.feedback.all()).size).toBe(0)
  })
})

describe('three other directions', () => {
  it('keeps the first three as open paths and offers three new ones', async () => {
    const c = fakeCurator({ themes: (_p, n) => themes(n === 1 ? ['A', 'B', 'C'] : ['D', 'E', 'F']) })
    const j = journey(c.client)
    const first = await j.ensureWeek()
    const again = await j.offerOtherDirections('Something quieter')
    expect(c.calls[1].payload.alsoOfferedThisWeek).toEqual(['A', 'B', 'C'])
    expect(c.calls[1].payload.context.requestedNext).toBe('Something quieter')
    expect((await repo.options.many(again.optionIds)).map((o) => o.title)).toEqual(['D', 'E', 'F'])
    expect(again.earlierOptionIds).toEqual(first.optionIds)
    expect((await repo.options.many(first.optionIds)).every((o) => o.status === 'open')).toBe(true)
    expect(again.createdAt).toBe(first.createdAt)
  })

  it('after a setting changed, brings the same three back reworked for it — not three somewhere else', async () => {
    const c = fakeCurator({ themes: (_p, n) => themes(n === 1 ? ['A', 'B', 'C'] : ['A, shorter', 'B', 'C']) })
    const j = journey(c.client)
    const first = await j.ensureWeek()
    expect(first.madeWith?.preferences.timePerWeek).toBe('generous')
    await repo.savePreferences({ ...(await repo.preferences()), timePerWeek: 'standard', familiarity: 2 })

    const again = await j.offerOtherDirections()
    const sent = c.calls[1].payload
    // Not "differ clearly from these" — rework these, told what moved.
    expect(sent.alsoOfferedThisWeek).toEqual([])
    expect(sent.rework.directions.map((d: { title: string; mood: string }) => [d.mood, d.title])).toEqual([['immersive', 'A'], ['curious', 'B'], ['adventurous', 'C']])
    expect(sent.rework.changed).toEqual([
      { setting: 'Music each week', was: '4–5 h', now: '2–3 h' },
      { setting: 'How well known the music is', was: 'A mix', now: 'Well loved' },
    ])
    // The earlier versions are history, not open paths: their reworked selves are on the page.
    expect((await repo.options.many(first.optionIds)).every((o) => o.status === 'reworked')).toBe(true)
    expect(again.earlierOptionIds).toEqual(first.optionIds)
    // And the new three know what they were made with, so asking again now is a plain "three others".
    expect(again.madeWith?.preferences.timePerWeek).toBe('standard')
    await j.offerOtherDirections()
    expect(c.calls[2].payload.rework).toBeUndefined()
    expect(c.calls[2].payload.alsoOfferedThisWeek).toEqual(['A, shorter', 'B', 'C'])
  })

  it('after the week was tuned, reworks the three for the tuning too', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']) })
    const j = journey(c.client)
    await j.ensureWeek()
    await j.setWeekMood(['quieter'])
    await j.offerOtherDirections()
    expect(c.calls[1].payload.rework.changed).toEqual([{ setting: 'Tune this week', was: 'no changes', now: 'quieter' }])
  })

  it('a week offered before it kept its settings takes today’s as its own, so a later change is still seen', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']) })
    const j = journey(c.client)
    const first = await j.ensureWeek()
    const { madeWith: _, ...legacy } = first
    await repo.weeks.put(legacy)
    const reopened = await journey(c.client).ensureWeek()
    expect(reopened.madeWith?.preferences.breadth).toBe(3)
    await repo.savePreferences({ ...(await repo.preferences()), breadth: 5 })
    await journey(c.client).offerOtherDirections()
    expect(c.calls[1].payload.rework.changed).toEqual([{ setting: 'How widely a week ranges', was: 'Several', now: 'Centuries' }])
  })

  it('is not offered once a programme is chosen', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('P', FRENCH) })
    const j = journey(c.client)
    await j.choose((await j.ensureWeek()).optionIds[0])
    await expect(j.offerOtherDirections()).rejects.toThrow(/change direction/)
  })
})

describe('where next, within the week', () => {
  it('adds more of the same theme as its own programme, told what the week already holds', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: (_p, n) => (n === 1 ? programme('Colour', FRENCH) : programme('More colour', FRENCH_AGAIN, 'Carrying on.')) })
    const j = journey(c.client)
    const first = await j.choose((await j.ensureWeek()).optionIds[0])
    const more = await j.extendProgramme(first.id, 'something later')
    const call = c.calls.filter((x) => x.op === 'programme')[1].payload
    expect(call.extension).toMatchObject({ of: 'Colour', wish: 'something later' })
    expect(call.thread.covered.works.map((w: any) => w.title)).toEqual(expect.arrayContaining(['La mer', 'Daphnis et Chloé']))
    expect(more).toMatchObject({ extends: first.id, explorationId: first.explorationId, weekKey: first.weekKey })
    // The week's programme is still the week's programme; the thread now counts both.
    expect((await repo.weeks.require('2026-W41')).programmeId).toBe(first.id)
    expect((await repo.explorations.require(first.explorationId)).extraProgrammeIds).toEqual([more.id])
    // Asking from the companion page continues the week's programme, not the companion.
    await j.extendProgramme(more.id)
    expect(c.calls.filter((x) => x.op === 'programme')[2].payload.extension.of).toBe('Colour')
    expect(c.calls.filter((x) => x.op === 'programme')[2].payload.extension.size).toBeUndefined()
    // A whole set is asked for as such; a shorter one says nothing, as before.
    await j.extendProgramme(first.id, '', 'full')
    expect(c.calls.filter((x) => x.op === 'programme')[3].payload.extension.size).toBe('full')
  })

  it('offers three new directions after a programme was chosen, without dropping it', async () => {
    const c = fakeCurator({ themes: (_p, n) => (n === 1 ? themes(['A', 'B', 'C']) : themes(['D', 'E', 'F'])), programme: () => programme('Colour', FRENCH) })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    const first = await j.choose(w.optionIds[0])
    await repo.savePreferences({ ...(await repo.preferences()), nextRequest: 'Sibelius next week' })
    const after = await j.moreDirections('quieter')
    // A request made now is not next week's wish: that one waits for next week.
    expect((await repo.preferences()).nextRequest).toBe('Sibelius next week')
    expect(c.calls.filter((x) => x.op === 'themes')[1].payload.context.requestedNext).toBe('quieter')
    expect(after.programmeId).toBe(first.id)
    expect(after.earlierOptionIds).toEqual(w.optionIds)
    expect((await repo.options.many(after.optionIds)).map((o) => [o.title, o.status])).toEqual([['D', 'offered'], ['E', 'offered'], ['F', 'offered']])
    expect((await repo.options.many(w.optionIds)).map((o) => o.status)).toEqual(['chosen', 'open', 'open'])
    expect(c.calls.filter((x) => x.op === 'themes')[1].payload.alsoOfferedThisWeek).toEqual(['A', 'B', 'C'])
  })
})

describe('a sitting for tonight', () => {
  it('pitches three evenings, then writes the one chosen, in its shape and length, with its closing note', async () => {
    const ideas = [{ title: 'A', line: 'a', shape: 'concert' }, { title: 'B', line: 'b', shape: 'concert' }, { title: 'C', line: 'c', shape: 'concert' }]
    const c = fakeCurator({
      evenings: () => ({ evenings: ideas, promptVersion: 'x' }),
      programme: () => ({ ...programme('A night', FRENCH), programme: { ...programme('A night', FRENCH).programme, closingNote: 'Go out into the night humming.' } }),
    })
    const j = journey(c.client)
    expect(await j.eveningIdeas('something big', 120, true, 'concert')).toEqual(ideas)
    expect(c.calls[0].payload).toMatchObject({ request: 'something big', minutes: 120, shape: 'concert', own: true })
    const p = await j.sitting('something big', 120, false, { shape: 'concert', chosen: { title: 'C', line: 'c' } })
    expect(c.calls[1].payload.sitting).toEqual({ request: 'something big', hours: 2, minutes: 120, shape: 'concert', chosen: { title: 'C', line: 'c' }, own: false })
    expect(c.calls[1].payload.option.title).toBe('C')
    expect(p.closingNote).toBe('Go out into the night humming.')
  })

  it('a week’s programme drops a closing note the curator wrote anyway', async () => {
    const c = fakeCurator({
      themes: () => themes(['French colour', 'B', 'C']),
      programme: () => ({ ...programme('French colour', FRENCH), programme: { ...programme('French colour', FRENCH).programme, closingNote: 'stray' } }),
    })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    expect((await j.choose(w.optionIds[0])).closingNote).toBeUndefined()
  })

  it('with no programme this week, becomes the week’s programme and begins a thread named for the evening — with no directions paid for', async () => {
    const c = fakeCurator({ programme: () => programme('A quiet evening', FRENCH) })
    const j = journey(c.client)
    const p = await j.sitting('quiet, nothing I know', 1)
    expect(c.count('themes')).toBe(0)
    expect(c.calls[0].payload.sitting).toEqual({ request: 'quiet, nothing I know', hours: 1, minutes: 60, own: false })
    expect(p.sitting).toEqual({ request: 'quiet, nothing I know', hours: 1, minutes: 60, own: false })
    const week = await repo.weeks.require('2026-W41')
    expect(week.programmeId).toBe(p.id)
    const theme = await repo.themes.require(p.themeId)
    expect(theme.title).toBe('A quiet evening')
  })

  it('asked for on its own terms, is given neither the week’s direction nor its thread', async () => {
    const c = fakeCurator({
      themes: () => themes(['French colour', 'B', 'C']),
      programme: (_p, n) => (n === 1 ? programme('French colour', FRENCH) : programme('Something else entirely', FRENCH_AGAIN)),
    })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    await j.choose(w.optionIds[0])
    const tonight = await j.sitting('minimalist music', 1, true)
    const call = c.calls.filter((x) => x.op === 'programme')[1]
    expect(call.payload.sitting).toEqual({ request: 'minimalist music', hours: 1, minutes: 60, own: true })
    expect(call.payload.thread).toBeUndefined()
    expect(call.payload.option.title).toBe('Tonight')
    expect(call.payload.option.pitch).toBe('minimalist music')
    expect(tonight.sitting?.own).toBe(true)
    // In the week's timeline (beside its programme), but not in the thread: an evening of its own.
    expect(tonight.extends).toBeTruthy()
    expect((await repo.explorations.require(tonight.explorationId)).extraProgrammeIds ?? []).not.toContain(tonight.id)
    // One tap puts it with the week's theme, and one takes it out again.
    await j.placeEvening(tonight.id, true)
    expect((await repo.explorations.require(tonight.explorationId)).extraProgrammeIds).toContain(tonight.id)
    await j.placeEvening(tonight.id, false)
    expect((await repo.explorations.require(tonight.explorationId)).extraProgrammeIds).not.toContain(tonight.id)
  })

  it('off the record, keeps what is said of it from the taste and the curator, until put back on it', async () => {
    const c = fakeCurator({
      themes: () => themes(['French colour', 'B', 'C']),
      programme: (_p, n) => (n === 1 ? programme('French colour', FRENCH) : programme('Jóhannsson', FRENCH_AGAIN)),
      taste: () => ({ observations: [], questions: [], promptVersion: 'x', model: 'm' }),
    })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    await j.choose(w.optionIds[0])
    // Asked beside the theme, off the record still makes it an evening of its own.
    const tonight = await j.sitting('Jóhann Jóhannsson', 1, false, { offRecord: true })
    expect(tonight.sitting).toMatchObject({ own: true, offRecord: true })
    expect((await repo.explorations.require(tonight.explorationId)).extraProgrammeIds ?? []).not.toContain(tonight.id)
    const item = tonight.sections[0].items[0]
    await j.giveFeedback({ target: { type: 'recording', id: item.recordingId }, programmeId: tonight.id, reaction: 'loved', note: 'the organ' })
    expect(await j.interpretPendingFeedback()).toBe(0)
    // Nor is it in what the next programme is told (asked from the week's own programme, before more is made).
    const weekWorks = new Set((await repo.programmes.all()).filter((p) => !p.sitting?.offRecord).flatMap((p) => p.sections.flatMap((x) => x.items.map((i) => i.proposed.work))))
    await j.sitting('something big', 1)
    const told = c.calls.filter((x) => x.op === 'programme').pop()!.payload
    expect(JSON.stringify(told.recentListening ?? [])).not.toContain(item.proposed.work)
    const onlyTonight = tonight.sections.flatMap((x) => x.items.map((i) => i.proposed.work)).filter((w) => !weekWorks.has(w))
    expect(onlyTonight.length).toBeGreaterThan(0)
    for (const work of onlyTonight) expect(told.alreadyProgrammed.map((x: { work: string }) => x.work)).not.toContain(work)
    // Back on the record, it is read as new.
    await j.setOffRecord(tonight.id, false)
    expect(await j.interpretPendingFeedback()).toBe(1)
  })

  it('with a programme this week, joins its thread and is told what the thread has covered', async () => {
    const c = fakeCurator({
      themes: () => themes(['French colour', 'B', 'C']),
      programme: (_p, n) => (n === 1 ? programme('French colour', FRENCH) : programme('Tonight, further', FRENCH_AGAIN)),
    })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    const first = await j.choose(w.optionIds[0])
    const tonight = await j.sitting('something big', 2)
    const call = c.calls.filter((x) => x.op === 'programme')[1]
    expect(call.payload.sitting).toEqual({ request: 'something big', hours: 2, minutes: 120, own: false })
    expect(call.payload.thread.covered.works.length).toBeGreaterThan(0)
    expect(tonight.extends).toBe(first.id)
    expect(tonight.themeId).toBe(first.themeId)
    const ex = await repo.explorations.require(first.explorationId)
    expect(ex.extraProgrammeIds).toContain(tonight.id)
    // The week's programme is still the one chosen.
    expect((await repo.weeks.require('2026-W41')).programmeId).toBe(first.id)
  })
})

describe('sittings filed into a thread before evenings of their own existed (24 October 2026)', () => {
  it('move out to the week\'s timeline once, leaving "more of this theme" in the thread', async () => {
    await repo.programmes.put({ id: 'sit1', extends: 'p1', sitting: { request: 'minimalism', hours: 2 } } as never)
    await repo.programmes.put({ id: 'more1', extends: 'p1' } as never)
    // Asked for on its own terms before today, and still filed into the thread then.
    await repo.programmes.put({ id: 'sit3', extends: 'p1', sitting: { request: 'pulse', hours: 2, own: true } } as never)
    // Made beside the theme since the choice existed: it says so, and stays.
    await repo.programmes.put({ id: 'sit2', extends: 'p1', sitting: { request: 'more of it', hours: 1, own: false } } as never)
    await repo.explorations.put({ id: 'ex1', themeId: 't1', weekKey: '2026-W41', stage: 1, angle: 'a', programmeId: 'p1', extraProgrammeIds: ['sit1', 'more1', 'sit2', 'sit3'] })
    const j = journey(fakeCurator({}).client)
    expect(await j.settleEvenings()).toBe(2)
    expect((await repo.explorations.require('ex1')).extraProgrammeIds).toEqual(['more1', 'sit2'])
    // Once: a sitting put back with its theme afterwards stays there.
    await repo.explorations.put({ ...(await repo.explorations.require('ex1')), extraProgrammeIds: ['more1', 'sit2', 'sit1'] })
    expect(await j.settleEvenings()).toBe(0)
    expect((await repo.explorations.require('ex1')).extraProgrammeIds).toContain('sit1')
  })
})

describe('reactions filed under a recording that was never heard', () => {
  it('move to the stand-in that played in its place, once', async () => {
    await repo.recordings.put({ id: 'rec-boult', workId: 'w-rvw6', soloistIds: [], character: [], verification: 'not-found' })
    await repo.recordings.put({ id: 'rec-brabbins', workId: 'w-rvw6', soloistIds: [], character: [], verification: 'verified', spotify: { albumId: 'a', albumName: 'A', albumUri: 'u', artistNames: [], trackIds: ['t'], trackUris: ['u'], confidence: 'strong', matchedAt: 'x' } })
    await repo.comparisons.put({
      id: 'cmp:p1:i1', workId: 'w-rvw6', framing: '', whyBoth: '', origin: 'on-request', standIn: true, createdAt: 'x',
      perspectives: [
        { recordingId: 'rec-boult', proposed: { composer: 'Ralph Vaughan Williams', work: 'Symphony No. 6', conductor: 'Sir Adrian Boult', soloists: [] }, character: '' },
        { recordingId: 'rec-brabbins', proposed: { composer: 'Ralph Vaughan Williams', work: 'Symphony No. 6', conductor: 'Martyn Brabbins', soloists: [] }, character: '' },
      ],
    })
    await repo.feedback.put({ id: 'fb1', at: 'x', target: { type: 'recording', id: 'rec-boult' }, reaction: 'interesting', note: 'It was a good listen.' })
    await repo.feedback.put({ id: 'fb2', at: 'x', target: { type: 'work', id: 'w-rvw6' }, note: 'The work itself.' })
    const j = journey(fakeCurator({}).client)
    expect(await j.repairStandInFeedback()).toBe(1)
    expect((await repo.feedback.require('fb1')).target).toEqual({ type: 'recording', id: 'rec-brabbins' })
    expect((await repo.feedback.require('fb2')).target.id).toBe('w-rvw6')
    expect(await j.repairStandInFeedback()).toBe(0)
  })
})

describe('the season in review', () => {
  const review = { title: 'Colour', opening: 'O', threads: [], taste: '', open: '', again: [], closing: '', promptVersion: 'season@test' }
  it('offers a season only once it is over, writes it once, and never a season of empty weeks', async () => {
    const c = fakeCurator({
      themes: () => themes(['French colour', 'B', 'C']),
      programme: () => programme('French colour', FRENCH),
      season: () => review,
    })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    await j.choose(w.optionIds[0])
    // Under way: nothing to read, nothing to pay for.
    at('2026-12-23T09:00:00Z') // W52, the season's last week
    expect(await j.seasons()).toEqual([])
    expect((await j.seasonReview(1)).season.begun).toBe(true)
    await expect(j.writeSeasonReview(1)).rejects.toThrow(/once it is over/)
    // Over: offered, and written once.
    at('2027-01-05T09:00:00Z') // W1 of 2027, season two
    const list = await j.seasons()
    expect(list.map((x) => [x.number, x.complete])).toEqual([[1, true]])
    expect((await j.seasonReview(1)).review).toBeUndefined()
    await j.writeSeasonReview(1)
    await j.writeSeasonReview(1)
    expect(c.count('season')).toBe(1)
    expect(c.calls.find((x) => x.op === 'season')!.payload).not.toHaveProperty('soFar')
    expect((await j.seasonReview(1)).review?.title).toBe('Colour')
    // Twelve weeks with no programme in them: not listed, not written, though over.
    at('2027-03-24T09:00:00Z') // W12 of 2027, after season two
    expect((await j.seasons()).map((x) => x.number)).toEqual([1])
    expect((await j.seasonReview(2)).listened).toBe(false)
    await expect(j.writeSeasonReview(2)).rejects.toThrow(/Nothing was listened to/)
    expect(c.count('season')).toBe(1)
  })
})

describe('"listen for" tied to its movement, for a programme written before', () => {
  it('asks once, saves the tags into the programme, and never asks again', async () => {
    const c = fakeCurator({
      themes: () => themes(['A', 'B', 'C']),
      programme: () => programme('Colour', FRENCH),
      // Tags for the first work only; the others left out read as untagged.
      tags: (p: { works: { key: string }[] }) => ({ works: [{ key: p.works[0].key, movements: ['III', '', 'iv.'] }], promptVersion: 'tags@test' }),
    })
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    expect(p.sections.flatMap((s) => s.items).every((i) => !i.listenForAt)).toBe(true)

    expect(await j.tagListenFor(p.id)).toBe(3)
    const items = (await repo.programmes.require(p.id)).sections.flatMap((s) => s.items)
    // The answer is kept as given (validated upstream); a work left out is "the whole work" throughout.
    expect(items[0].listenForAt).toEqual(['III', '', 'iv.'].slice(0, items[0].listenFor.length))
    expect(items[1].listenForAt).toEqual(items[1].listenFor.map(() => ''))

    expect(await j.tagListenFor(p.id)).toBe(0)
    expect(c.count('tags')).toBe(1)
  })
})

describe('a skipped work, known already, is settled, not waiting (26 October 2026)', () => {
  const continuity = (closingNote: string) => () => ({ reaction: 'r', openQuestions: [], adjacentTopics: [], nextDirections: [], closingNote, promptVersion: 'c' })

  async function weekWithKnownSkip(c: ReturnType<typeof fakeCurator>) {
    const j = journey(c.client)
    const w = await j.ensureWeek()
    const p = await j.choose(w.optionIds[0])
    const [debussy, ravel] = p.sections.flatMap((s) => s.items)
    await j.markListening(debussy, 'heard', p.id)
    await j.markListening(ravel, 'skipped', p.id)
    await j.markKnown(ravel.workId, true, p.id)
    return p
  }

  it('tells the thread’s closing that a skipped work was known already', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('Colour', FRENCH), continuity: continuity('You found the sea.') })
    await weekWithKnownSkip(c)
    at('2026-10-15T09:00:00Z')
    await journey(c.client).closeEndedExplorations()
    const items = c.calls.find((x) => x.op === 'continuity')!.payload.programme.items
    expect(items[1]).toMatchObject({ work: 'Daphnis et Chloé', state: 'skipped', knewIt: true })
    expect(items[0].knewIt).toBeUndefined()
  })

  it('rewrites, once, the latest closing note of a thread whose week had a work skipped or known', async () => {
    let note = 'The Daphnis is still waiting for you.'
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('Colour', FRENCH), continuity: () => continuity(note)() })
    const p = await weekWithKnownSkip(c)
    at('2026-10-15T09:00:00Z')
    const j = journey(c.client)
    await j.closeEndedExplorations()
    const ex = (await repo.explorations.all()).find((e) => e.programmeId === p.id)!
    expect(ex.closingNote).toBe('The Daphnis is still waiting for you.')

    note = 'You found the sea; the Daphnis you knew already.'
    expect(await j.rewriteClosingNotesForSkips()).toBe(1)
    expect((await repo.explorations.require(ex.id)).closingNote).toBe('You found the sea; the Daphnis you knew already.')
    // Once only.
    expect(await j.rewriteClosingNotesForSkips()).toBe(0)
    expect(c.calls.filter((x) => x.op === 'continuity')).toHaveLength(2)
  })

  it('leaves a thread alone whose week had nothing skipped or known', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('Colour', FRENCH), continuity: continuity('n') })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    const p = await j.choose(w.optionIds[0])
    await j.markListening(p.sections[0].items[0], 'heard', p.id)
    at('2026-10-15T09:00:00Z')
    await j.closeEndedExplorations()
    expect(await j.rewriteClosingNotesForSkips()).toBe(0)
    expect(c.calls.filter((x) => x.op === 'continuity')).toHaveLength(1)
  })
})


describe('directions asked for after the week’s choice (26 October 2026)', () => {
  it('are left open once their week ends, and the next week’s three know them', async () => {
    const c = fakeCurator({
      themes: (_p, n) => themes(n === 1 ? ['A', 'B', 'C'] : n === 2 ? ['From the evening 1', 'From the evening 2', 'From the evening 3'] : ['X', 'Y', 'Z']),
      programme: () => programme('Colour', FRENCH),
      continuity: () => ({ reaction: 'r', openQuestions: [], adjacentTopics: [], nextDirections: [], closingNote: 'n', promptVersion: 'c' }),
    })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    await j.choose(w.optionIds[0])
    const more = await j.moreDirections('Carry on from the evening')
    expect((await repo.options.many(more.optionIds)).every((o) => o.status === 'offered')).toBe(true)

    at('2026-10-15T09:00:00Z') // the next week
    await j.ensureWeek()
    expect((await repo.options.many(more.optionIds)).every((o) => o.status === 'open')).toBe(true)
    const openPaths = c.calls.filter((x) => x.op === 'themes').at(-1)!.payload.context.openPaths.map((p: { title: string }) => p.title)
    expect(openPaths).toEqual(expect.arrayContaining(['From the evening 1', 'From the evening 2', 'From the evening 3', 'B', 'C']))
    // Already-stale ones (from before this existed) are settled the same way at startup; idempotent.
    expect(await j.leaveOpenWhatWeeksLeft()).toBe(0)
  })
})

describe('threads, audited (26 October 2026)', () => {
  const continuity = () => ({ reaction: 'r', openQuestions: ['q'], adjacentTopics: [], nextDirections: ['n'], closingNote: 'note', promptVersion: 'c' })

  it('the thread’s memory says a skipped work was known already', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: () => programme('Colour', FRENCH), continuity })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    const p = await j.choose(w.optionIds[0])
    const ravel = p.sections.flatMap((s) => s.items)[1]
    await j.markListening(ravel, 'skipped', p.id)
    await j.markKnown(ravel.workId, true, p.id)
    const digest = await threadDigest(repo, p.themeId, '2026-W42')
    expect(digest.covered.recordings.find((r) => r.work === 'Daphnis et Chloé')).toMatchObject({ state: 'skipped', knewIt: true })
    expect(digest.response.skipped[0]).toMatch(/knew it already/)
  })

  it('a visit set aside after something of it was heard is closed too, and the curator is told it was set aside', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: (_p, n) => programme(n === 1 ? 'Colour' : 'Night', n === 1 ? FRENCH : FRENCH_AGAIN), continuity })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    const first = await j.choose(w.optionIds[0])
    await j.markListening(first.sections[0].items[0], 'heard', first.id)
    await j.changeDirection(w.optionIds[1]) // the first is set aside, with one work heard
    at('2026-10-15T09:00:00Z')
    await j.closeEndedExplorations()
    const closings = c.calls.filter((x) => x.op === 'continuity')
    expect(closings).toHaveLength(2)
    expect(closings.find((x) => x.payload.exploration.setAside)?.payload.programme.title).toBe('Colour')
    const firstVisit = (await repo.explorations.all()).find((e) => e.programmeId === first.id)!
    expect(firstVisit.closedAt).toBeTruthy()
    expect((await repo.themes.require(first.themeId)).openQuestions).toEqual(['q'])
  })

  it('a visit set aside with nothing of it heard is left alone', async () => {
    const c = fakeCurator({ themes: () => themes(['A', 'B', 'C']), programme: (_p, n) => programme(n === 1 ? 'Colour' : 'Night', n === 1 ? FRENCH : FRENCH_AGAIN), continuity })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    await j.choose(w.optionIds[0])
    await j.changeDirection(w.optionIds[1])
    at('2026-10-15T09:00:00Z')
    await j.closeEndedExplorations()
    expect(c.calls.filter((x) => x.op === 'continuity')).toHaveLength(1)
  })
})

describe('what was loved and what was skipped, as the curator is told (24 December 2026)', () => {
  const minute = (n: number) => at(`2026-10-08T09:${String(n).padStart(2, '0')}:00Z`)
  const curatorWith = (taste: (p: any) => unknown = () => ({ observations: [], questions: [], promptVersion: 't' })) =>
    fakeCurator({ themes: () => themes(['Colour', 'B', 'C']), programme: () => programme('Colour', FRENCH), taste })

  async function week(c: ReturnType<typeof fakeCurator>) {
    const j = journey(c.client)
    const p = await j.choose((await j.ensureWeek()).optionIds[0])
    return { j, p, items: p.sections.flatMap((s) => s.items) }
  }

  it('gives a skip’s reason with the work, in the listening and in the thread', async () => {
    const { j, p, items: [debussy, ravel, boulanger] } = await week(curatorWith())
    minute(1)
    for (const i of [debussy, ravel, boulanger]) await j.markListening(i, 'skipped', p.id)
    minute(2)
    await j.saySkipped(debussy.workId, 'not-tonight', p.id)
    await j.saySkipped(ravel.workId, 'too-long', p.id)
    await j.markKnown(boulanger.workId, true, p.id)
    const { recentListening, threads } = await buildContext(repo, weekOf(clock))
    const of = (composer: string) => recentListening.find((r) => r.composer === composer)
    expect(of('Claude Debussy')).toMatchObject({ state: 'skipped', skipReason: 'not tonight' })
    expect(of('Maurice Ravel')).toMatchObject({ state: 'skipped', skipReason: 'too long' })
    expect(of('Lili Boulanger')).toMatchObject({ state: 'skipped', knewIt: true })
    expect(threads[0].response.skipped.map((l) => l.split(' — ').pop())).toEqual(['not tonight', 'too long', 'knew it already'])
  })

  it('never counts a word on a skipped work as music heard and not liked', async () => {
    const { j, p, items: [debussy] } = await week(curatorWith())
    await j.markListening(debussy, 'skipped', p.id)
    minute(1)
    await j.giveFeedback({ target: { type: 'work', id: debussy.workId }, programmeId: p.id, reaction: 'not-for-me' })
    const { recentListening, threads } = await buildContext(repo, weekOf(clock))
    expect(threads[0].response.cooler).toEqual([])
    expect(recentListening.find((r) => r.composer === 'Claude Debussy')).toMatchObject({ state: 'skipped', heardTimes: 0 })
  })

  it('reads a skip’s reason into taste as a skip, once, and never “not tonight”', async () => {
    const c = curatorWith((p) => ({ observations: [{ facet: 'form', subject: 'long works', statement: 'Wary of long works.', stance: 'wary-of', confidence: 'emerging', evidence: [p.feedback[0].id] }], questions: [], promptVersion: 't' }))
    const { j, p, items: [debussy, ravel, boulanger] } = await week(c)
    for (const i of [debussy, ravel, boulanger]) await j.markListening(i, 'skipped', p.id)
    minute(1)
    await j.saySkipped(debussy.workId, 'not-tonight', p.id)
    await j.saySkipped(ravel.workId, 'too-long', p.id)
    await j.saySkipped(boulanger.workId, 'not-my-kind', p.id)
    minute(2)
    // Taken back before it was read: never read.
    await j.saySkipped(boulanger.workId, undefined, p.id)
    expect(await j.interpretPendingFeedback()).toBe(1)
    const { feedback } = c.calls.find((x) => x.op === 'taste')!.payload
    expect(feedback).toEqual([expect.objectContaining({ skipped: true, skipReason: 'too long' })])
    // One skip: a first impression, whatever the curator made of it.
    expect((await repo.taste()).observations).toEqual([expect.objectContaining({ stance: 'mixed', confidence: 'tentative' })])
    expect(await j.interpretPendingFeedback()).toBe(0)
  })

  it('keeps a work loved long ago in sight of the directions, and only of them', async () => {
    const c = curatorWith()
    const { j, p, items: [debussy, ravel] } = await week(c)
    await j.giveFeedback({ target: { type: 'work', id: debussy.workId }, programmeId: p.id, reaction: 'loved', more: 'yes', note: 'The sea at the end.' })
    await j.giveFeedback({ target: { type: 'work', id: ravel.workId }, programmeId: p.id, reaction: 'liked' })
    const now = await buildContext(repo, weekOf(clock))
    expect(now.recentListening.find((r) => r.composer === 'Claude Debussy')).toMatchObject({ state: 'heard', reaction: 'loved', more: 'yes' })
    expect(now.lovedBefore).toEqual([])

    // Thirty other works since: past what the recent listening holds.
    for (let n = 0; n < 30; n++) await repo.events.put({ id: `e${n}`, at: `2026-11-${String(1 + (n % 28)).padStart(2, '0')}T10:00:00Z`, kind: 'heard', recordingId: `other-${n}`, workId: `o-${n}`, source: 'manual' })
    at('2026-12-10T09:00:00Z')
    const later = await buildContext(repo, weekOf(clock))
    expect(later.recentListening).toEqual([])
    expect(later.lovedBefore).toEqual([{ composer: 'Claude Debussy', work: 'La mer', note: 'The sea at the end.', weeksAgo: 9 }])

    const j2 = journey(c.client)
    await j2.choose((await j2.ensureWeek()).optionIds[0])
    const last = (op: string) => c.calls.filter((x) => x.op === op).pop()!.payload
    expect(last('themes').context.lovedBefore).toHaveLength(1)
    expect(last('programme')).not.toHaveProperty('lovedBefore')
  })

  it('doesn’t call a work waiting, never begun, once the listener has rated it', async () => {
    const { j, p, items: [debussy] } = await week(curatorWith())
    await repo.events.put({ id: 'seen', at: '2026-10-08T10:00:00Z', kind: 'heard', recordingId: debussy.recordingId, workId: debussy.workId, programmeId: p.id, source: 'spotify-recent' })
    await j.giveFeedback({ target: { type: 'work', id: debussy.workId }, programmeId: p.id, reaction: 'loved' })
    at('2026-10-22T09:00:00Z')
    const { stillWaiting, recentListening } = await buildContext(repo, weekOf(clock))
    expect(stillWaiting.map((w) => w.composer)).toEqual(['Maurice Ravel', 'Lili Boulanger'])
    expect(recentListening.map((r) => [r.composer, r.reaction])).toEqual([['Claude Debussy', 'loved']])
  })

  it('leaves out of the waiting, saying nothing, a work Spotify saw played and the listener never marked', async () => {
    const { p, items: [debussy, ravel] } = await week(curatorWith())
    await repo.events.put({ id: 'seen', at: '2026-10-08T10:00:00Z', kind: 'heard', recordingId: ravel.recordingId, workId: ravel.workId, programmeId: p.id, source: 'spotify-recent' })
    at('2026-10-22T09:00:00Z')
    const context = await buildContext(repo, weekOf(clock))
    expect(context.stillWaiting.map((w) => w.composer)).toEqual([debussy.proposed.composer, 'Lili Boulanger'])
    expect(context.recentListening).toEqual([])
  })

  it('tells the curator nothing of the listening habits read from Spotify’s history', async () => {
    const c = curatorWith()
    await week(c)
    for (const { payload } of c.calls) expect(JSON.stringify(payload)).not.toContain('"habits"')
  })
})

describe('the background, written when opened', () => {
  it('is asked for once, on request, and kept on the programme; one written with the programme is not asked for', async () => {
    const bare = (title: string, items: CuratedItem[]): ProgrammeResponse => {
      const r = programme(title, items)
      return { ...r, programme: { ...r.programme, whyNow: '', historicalPlace: '', howTheyRelate: '' } }
    }
    const c = fakeCurator({
      themes: () => themes(['Colour', 'Night', 'After the war']),
      programme: () => bare('The orchestra becomes colour', FRENCH),
      background: () => ({ whyNow: 'Because now.', historicalPlace: 'Paris, 1905.', howTheyRelate: 'Sea to ballet.', promptVersion: 'background@test' }),
    })
    const j = journey(c.client)
    const w = await j.ensureWeek()
    const p = await j.choose(w.optionIds[0])
    expect(c.count('background')).toBe(0) // not with the programme
    const written = await j.background(p.id)
    expect(written).toMatchObject({ whyNow: 'Because now.', historicalPlace: 'Paris, 1905.', howTheyRelate: 'Sea to ballet.' })
    expect((await repo.programmes.require(p.id)).whyNow).toBe('Because now.')
    const asked = c.calls.find((x) => x.op === 'background')!.payload
    expect(asked.programme).toMatchObject({ title: 'The orchestra becomes colour', introduction: 'intro' })
    expect(asked.works.map((x: { workTitle: string }) => x.workTitle)).toEqual(['La mer', 'Daphnis et Chloé', "D'un matin de printemps"])
    await j.background(p.id)
    expect(c.count('background')).toBe(1) // kept

    // A programme that came with its background (written before 25 December 2026) is returned as it is.
    const old = { ...(await repo.programmes.require(p.id)), id: 'p-old', whyNow: 'Old.' }
    await repo.programmes.put(old)
    expect((await j.background('p-old')).whyNow).toBe('Old.')
    expect(c.count('background')).toBe(1)
  })
})
