// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { enqueueOp, overlay, renameInOps, loadOutbox, saveOutbox, loadCache, saveCache } from './outbox.js'

const T = { id: 'a', title: 'One', skein: null, day: null, order: 0, done: false }

describe('enqueueOp', () => {
  it('folds a patch into a still-queued create', () => {
    const ops = enqueueOp([{ kind: 'create', tmp: 'tmp-1', thread: { title: 'x' } }], { kind: 'patch', id: 'tmp-1', patch: { done: true } })
    expect(ops).toEqual([{ kind: 'create', tmp: 'tmp-1', thread: { title: 'x', done: true } }])
  })
  it('merges consecutive patches to one thread', () => {
    let ops = enqueueOp([], { kind: 'patch', id: 'a', patch: { title: 'b' } })
    ops = enqueueOp(ops, { kind: 'patch', id: 'a', patch: { done: true } })
    expect(ops).toEqual([{ kind: 'patch', id: 'a', patch: { title: 'b', done: true } }])
  })
  it('a remove of a queued create cancels both, and its patches', () => {
    let ops = [{ kind: 'create', tmp: 'tmp-1', thread: {} }, { kind: 'patch', id: 'tmp-1', patch: {} }, { kind: 'patch', id: 'a', patch: {} }]
    ops = enqueueOp(ops, { kind: 'remove', id: 'tmp-1' })
    expect(ops).toEqual([{ kind: 'patch', id: 'a', patch: {} }])
  })
  it('keeps order across threads', () => {
    let ops = enqueueOp([], { kind: 'patch', id: 'a', patch: { order: 1 } })
    ops = enqueueOp(ops, { kind: 'patch', id: 'b', patch: { order: 2 } })
    ops = enqueueOp(ops, { kind: 'patch', id: 'a', patch: { order: 3 } })
    expect(ops.map(o => o.id)).toEqual(['a', 'b', 'a'])
  })
})

describe('overlay', () => {
  it('lays creates, patches and removes over a board, idempotently', () => {
    const ops = [
      { kind: 'create', tmp: 'tmp-1', thread: { title: 'New' } },
      { kind: 'patch', id: 'a', patch: { title: 'Changed' } },
      { kind: 'remove', id: 'b' },
    ]
    const board = [T, { ...T, id: 'b' }]
    const once = overlay(board, ops)
    expect(once.map(t => t.id)).toEqual(['a', 'tmp-1'])
    expect(once[0]).toMatchObject({ title: 'Changed', pending: true })
    expect(overlay(once, ops)).toHaveLength(2)
  })
})

describe('renameInOps', () => {
  it('points later ops at the real id', () => {
    expect(renameInOps([{ kind: 'patch', id: 'tmp-1' }, { kind: 'patch', id: 'a' }], 'tmp-1', 'r')).toEqual([{ kind: 'patch', id: 'r' }, { kind: 'patch', id: 'a' }])
  })
})

describe('storage', () => {
  beforeEach(() => localStorage.clear())
  it('keys by database and clears an empty outbox', () => {
    saveOutbox('db1', [{ kind: 'remove', id: 'a' }])
    expect(loadOutbox('db1')).toHaveLength(1)
    expect(loadOutbox('db2')).toEqual([])
    saveOutbox('db1', [])
    expect(localStorage.getItem('loom_outbox:db1')).toBeNull()
  })
  it('survives a corrupt cache', () => {
    localStorage.setItem('loom_cache:db1', '{nope')
    expect(loadCache('db1')).toBeNull()
    saveCache('db1', [T])
    expect(loadCache('db1')).toEqual([T])
  })
})
