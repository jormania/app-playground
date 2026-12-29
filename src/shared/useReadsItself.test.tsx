// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { There } from './drive'
import type { KeyValueStore } from './kvStore'
import { FRESH, useReadsItself } from './useReadsItself'

const T = new Date('2026-12-29T12:00:00Z')
const handle = { queryPermission: async () => 'granted', async *values() { yield {} } }
const store = { get: async () => handle } as unknown as KeyValueStore
const read = vi.fn(async () => {})
let last: string | undefined
let held = false
function Reads({ there, on = true }: { there: There | null; on?: boolean }) {
  useReadsItself({ store, key: 'k', on, there, last: () => last, now: () => T, hold: () => held, read })
  return null
}
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 5)) })
beforeEach(() => { read.mockClear(); held = false; last = new Date(T.getTime() - FRESH - 1).toISOString(); vi.stubGlobal('showDirectoryPicker', () => {}) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('reading by itself', () => {
  it('happens once each time the drive is connected', async () => {
    const { rerender } = render(<Reads there="here" />)
    await settle()
    rerender(<Reads there="unsure" />); rerender(<Reads there="here" />)
    await settle()
    expect(read).toHaveBeenCalledTimes(1)
    rerender(<Reads there="away" />); rerender(<Reads there="here" />)
    await settle()
    expect(read).toHaveBeenCalledTimes(2)
  })
  it('waits: for a first reading made by hand, for the last one to age, for whoever is at it, for being switched on', async () => {
    for (const set of [() => { last = undefined }, () => { last = T.toISOString() }, () => { held = true }]) {
      last = new Date(T.getTime() - FRESH - 1).toISOString(); set()
      render(<Reads there="here" />)
      await settle()
      cleanup()
    }
    render(<Reads there="here" on={false} />)
    await settle()
    expect(read).not.toHaveBeenCalled()
  })
  it('looks again when you come back to the page', async () => {
    held = true
    render(<Reads there="here" />)
    await settle()
    held = false
    document.dispatchEvent(new Event('visibilitychange'))
    await settle()
    expect(read).toHaveBeenCalledTimes(1)
  })
})
