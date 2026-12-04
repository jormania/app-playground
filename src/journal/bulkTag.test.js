// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest'
import { motifMatches, cleanTagName, resolveTagName, planTagging, planUntagging, applyPlan, getLastTagging, setLastTagging } from './bulkTag.js'
import { ConflictError } from './notionClient.js'

const J = [
  { id: 'a', date: '2024-03-02', title: 'swifts over the courtyard', entry: 'The swifts came back.', tags: ['Birds'], people: [], photo: { url: 'u', name: 'p.jpg' } },
  { id: 'b', date: '2025-03-04', title: 'dusk', entry: 'A swift circling the chimney.', tags: [], people: ['Mara'], pending: true },
  { id: 'c', date: '2025-06-10', title: 'tram', entry: 'Nothing with that word here.', tags: [], people: [] },
  { id: 'd', date: '2025-07-01', title: 'again', entry: 'Swifts, swifts.', tags: ['swift'], people: [] },
]

describe('which delights hold a word', () => {
  it('counts the word as motifs do (plural and case folded), newest first', () => {
    expect(motifMatches(J, 'swift').map(e => e.id)).toEqual(['d', 'b', 'a'])
  })
})

describe('the tag name', () => {
  it('is what Notion will take: no commas, trimmed, at most 100 characters', () => {
    expect(cleanTagName('  first, snow ')).toBe('first snow')
    expect(cleanTagName('x'.repeat(140))).toHaveLength(100)
  })
  it('reuses an existing spelling, so no near-duplicate option is created', () => {
    expect(resolveTagName('birds', J)).toBe('Birds')
    expect(resolveTagName('fog', J)).toBe('fog')
  })
})

describe('the plan', () => {
  it('adds the tag only where it is missing, and changes nothing but tags', () => {
    const plan = planTagging(J, 'swift', ['a', 'b', 'd'])
    expect(plan.map(p => p.entry.id)).toEqual(['a', 'b'])
    expect(plan[0].next).toEqual({ ...J[0], tags: ['Birds', 'swift'] })
  })
  it('undo takes it off exactly the chosen delights that still carry it', () => {
    const after = J.map(e => (['a', 'b'].includes(e.id) ? { ...e, tags: [...e.tags, 'swift'] } : e))
    const plan = planUntagging(after, 'Swift', ['a', 'b'])
    expect(plan.map(p => p.entry.id)).toEqual(['a', 'b'])
    expect(plan[0].next.tags).toEqual(['Birds'])
  })
})

describe('writing it', () => {
  it('writes one at a time, paced, each against the copy it was planned from, without app markers', async () => {
    const calls = []
    const client = { updateEntry: vi.fn(async (id, entry, opts) => { calls.push({ id, entry, opts }) }) }
    const sleep = vi.fn(async () => {})
    const progress = []
    const r = await applyPlan(client, planTagging(J, 'swift', ['a', 'b']), { sleep, onProgress: p => progress.push(p.done) })
    expect(r).toEqual({ done: ['a', 'b'], skipped: [] })
    expect(sleep).toHaveBeenCalledTimes(1)
    expect(sleep).toHaveBeenCalledWith(1100)
    expect(calls[1].opts.base).toBe(J[1])
    expect(calls[1].entry.pending).toBeUndefined()
    expect(calls[0].entry.entry).toBe(J[0].entry)
    expect(progress).toEqual([1, 2])
  })
  it('skips and names a delight changed elsewhere, and carries on', async () => {
    const client = { updateEntry: vi.fn(async (id) => { if (id === 'a') throw new ConflictError({}) }) }
    const r = await applyPlan(client, planTagging(J, 'swift', ['a', 'b']), { sleep: async () => {} })
    expect(r.done).toEqual(['b'])
    expect(r.skipped).toEqual([{ entry: J[0], reason: 'changed elsewhere since it was read' }])
  })
  it('stops before the next write when asked', async () => {
    const signal = { aborted: false }
    const client = { updateEntry: vi.fn(async () => { signal.aborted = true }) }
    const r = await applyPlan(client, planTagging(J, 'swift', ['a', 'b']), { sleep: async () => {}, signal })
    expect(r.done).toEqual(['a'])
  })
  it('remembers the last run for a later undo', () => {
    setLastTagging({ tag: 'swift', ids: ['a'], at: 'x' })
    expect(getLastTagging()).toEqual({ tag: 'swift', ids: ['a'], at: 'x' })
    setLastTagging(null)
    expect(getLastTagging()).toBeNull()
  })
})
