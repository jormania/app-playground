import { describe, it, expect } from 'vitest'
import { applyTasteUpdate, pendingFeedback, observationsByStance, temperSkips } from './taste'
import type { TasteProfile } from '../domain/types'

const empty: TasteProfile = { observations: [], questions: [], notesToCurator: '', updatedAt: '' }
const obs = (o: Partial<TasteResponseObs> = {}): TasteResponseObs => ({
  facet: 'orchestral-sound', subject: 'colour', statement: 'Drawn to orchestral colour.', stance: 'drawn-to', confidence: 'tentative', evidence: ['fb1'], ...o,
})
type TasteResponseObs = Parameters<typeof applyTasteUpdate>[1]['observations'][number]

describe('the taste profile', () => {
  it('adds an observation in prose, with its evidence, and no score', () => {
    const p = applyTasteUpdate(empty, { observations: [obs()], questions: ['What makes repetition feel alive?'], promptVersion: 'v' }, 't1')
    expect(p.observations).toHaveLength(1)
    expect(p.observations[0]).toMatchObject({ statement: 'Drawn to orchestral colour.', evidence: ['fb1'], firstSeen: 't1' })
    expect(Object.values(p.observations[0]).some((v) => typeof v === 'number')).toBe(false)
    expect(p.questions).toEqual(['What makes repetition feel alive?'])
  })

  it('strengthens what it has seen again instead of duplicating it', () => {
    const once = applyTasteUpdate(empty, { observations: [obs()], questions: [], promptVersion: 'v' }, 't1')
    const twice = applyTasteUpdate(once, { observations: [obs({ evidence: ['fb2'], statement: 'Keeps responding to colour.' })], questions: [], promptVersion: 'v' }, 't2')
    expect(twice.observations).toHaveLength(1)
    expect(twice.observations[0]).toMatchObject({ confidence: 'emerging', evidence: ['fb1', 'fb2'], statement: 'Keeps responding to colour.', lastSeen: 't2', firstSeen: 't1' })
  })

  it('supersedes rather than deletes when a taste moves', () => {
    const first = applyTasteUpdate(empty, { observations: [obs({ facet: 'contemporary-music', subject: 'minimalism', stance: 'wary-of', statement: 'Wary of minimalism.' })], questions: [], promptVersion: 'v' }, 't1')
    const id = first.observations[0].id
    const later = applyTasteUpdate(first, { observations: [obs({ facet: 'contemporary-music', subject: 'minimalism', stance: 'curious-about', statement: 'Now curious about minimalism’s slower kinds.', replaces: id })], questions: [], promptVersion: 'v' }, 't9')
    expect(later.observations).toHaveLength(2)
    expect(later.observations[0].supersededBy).toBe(later.observations[1].id)
    expect(later.observations[1].firstSeen).toBe('t1')
    expect(observationsByStance(later)['curious-about']).toHaveLength(1)
    expect(observationsByStance(later)['wary-of']).toHaveLength(0)
  })

  it('gathers lines it makes redundant into one: they retire, their evidence and certainty come with it', () => {
    const start = applyTasteUpdate(empty, { observations: [
      obs({ subject: 'Clyne, Prince of Clouds', statement: 'Loved Prince of Clouds.', evidence: ['fb1'], confidence: 'emerging' }),
      obs({ subject: 'Anna Clyne', statement: 'Clyne draws them in.', evidence: ['fb2'] }),
      obs({ facet: 'composer', subject: 'Brahms', statement: 'Warm to Brahms.', evidence: ['fb3'] }),
    ], questions: [], promptVersion: 'v' }, 't1')
    const [a, b, brahms] = start.observations
    const merged = applyTasteUpdate(start, { observations: [
      obs({ facet: 'composer', subject: 'recent concertos', statement: 'Recent concertos with a luminous orchestra, Clyne above all.', evidence: [], absorbs: [a.id, b.id] }),
    ], questions: [], promptVersion: 'v' }, 't2')
    const active = merged.observations.filter((o) => !o.supersededBy)
    expect(active.map((o) => o.statement)).toEqual(['Warm to Brahms.', 'Recent concertos with a luminous orchestra, Clyne above all.'])
    const fresh = active[1]
    expect(fresh).toMatchObject({ evidence: ['fb1', 'fb2'], confidence: 'emerging', firstSeen: 't1' })
    expect(merged.observations.find((o) => o.id === a.id)?.supersededBy).toBe(fresh.id)
    expect(merged.observations.find((o) => o.id === brahms.id)?.supersededBy).toBeUndefined()
  })

  it('a correction (replaces) takes the model\'s word on certainty, not the old line\'s', () => {
    const start = applyTasteUpdate(empty, { observations: [obs({ confidence: 'settled', statement: 'Loves all colour.' })], questions: [], promptVersion: 'v' }, 't1')
    const later = applyTasteUpdate(start, { observations: [obs({ subject: 'French colour', confidence: 'tentative', statement: 'Colour, but only the French kind.', evidence: ['fb9'], replaces: start.observations[0].id })], questions: [], promptVersion: 'v' }, 't2')
    expect(later.observations.filter((o) => !o.supersededBy)).toEqual([expect.objectContaining({ confidence: 'tentative', evidence: ['fb9'] })])
  })

  it('keeps the old questions when no new ones come', () => {
    const p = applyTasteUpdate({ ...empty, questions: ['Q'] }, { observations: [], questions: [], promptVersion: 'v' }, 't')
    expect(p.questions).toEqual(['Q'])
  })

  it('reads only feedback that says something and has not been read', () => {
    const t = { type: 'recording' as const, id: 'r' }
    expect(pendingFeedback([
      { id: 'a', at: '1', target: t, note: 'Lovely.' },
      { id: 'b', at: '1', target: t, reaction: 'liked', interpretedAt: 'x' },
      { id: 'c', at: '1', target: t },
      { id: 'd', at: '1', target: t, more: 'no' },
    ]).map((f) => f.id)).toEqual(['a', 'd'])
  })
})

describe('what a skip may teach (24 December 2026)', () => {
  const update = (...observations: TasteResponseObs[]) => ({ observations, questions: [], promptVersion: 'v' })
  const long = (evidence: string[], o: Partial<TasteResponseObs> = {}) => obs({ facet: 'form', subject: 'long works', statement: 'Wary of long works.', stance: 'wary-of', confidence: 'settled', evidence, ...o })
  const skips = new Map([
    ['s1', { workId: 'mahler', why: 'too-long' }], ['s1b', { workId: 'mahler', why: 'too-long' }],
    ['s2', { workId: 'bruckner', why: 'too-long' }], ['s3', { workId: 'ligeti', why: 'not-my-kind' }],
  ])
  const holding = (...o: TasteResponseObs[]) => applyTasteUpdate(empty, update(...o), 't1')

  it('never makes a dislike of one skip: a first impression at most, with mixed feelings', () => {
    expect(temperSkips(empty, update(long(['s1'])), skips).observations).toEqual([expect.objectContaining({ stance: 'mixed', confidence: 'tentative' })])
    // One work skipped twice, or two works for two reasons, is still no pattern.
    expect(temperSkips(empty, update(long(['s1', 's1b'])), skips).observations[0].stance).toBe('mixed')
    expect(temperSkips(empty, update(long(['s1', 's3'])), skips).observations[0].stance).toBe('mixed')
  })

  it('lets a second work passed over for the same reason say more, read together or later', () => {
    expect(temperSkips(empty, update(long(['s1', 's2'])), skips).observations[0].stance).toBe('wary-of')
    const profile = holding(long(['s1'], { stance: 'mixed', confidence: 'tentative' }))
    expect(temperSkips(profile, update(long(['s2'], { replaces: profile.observations[0].id })), skips).observations[0].stance).toBe('wary-of')
  })

  it('lets no single skip touch what is already held, or repeat itself into certainty', () => {
    const loves = holding(obs({ subject: 'Mahler', statement: 'Drawn to Mahler.', confidence: 'settled', evidence: ['f1', 'f2'] }))
    expect(temperSkips(loves, update(long(['s1'], { replaces: loves.observations[0].id })), skips).observations).toEqual([])
    expect(temperSkips(loves, update(long(['s1'], { absorbs: [loves.observations[0].id] })), skips).observations[0].absorbs).toEqual([])
    const once = holding(long(['s1'], { stance: 'mixed' }))
    expect(temperSkips(once, update(long(['s1b'], { stance: 'mixed' })), skips).observations).toEqual([])
    expect(temperSkips(empty, update(obs({ evidence: ['s1'] })), skips).observations).toEqual([])
  })

  it('leaves alone whatever rests on something heard or said', () => {
    const u = update(long(['s1', 'f1']), long(['f2']))
    expect(temperSkips(empty, u, skips)).toEqual(u)
  })

  it('reads the reasons that are about the music, and not the one about the evening', () => {
    const f = (id: string, skip: 'not-tonight' | 'too-long' | 'not-my-kind' | 'none') => ({ id, at: 't', target: { type: 'work' as const, id: 'w' }, skip })
    expect(pendingFeedback([f('a', 'not-tonight'), f('b', 'too-long'), f('c', 'not-my-kind'), f('d', 'none')]).map((x) => x.id)).toEqual(['b', 'c'])
  })
})
