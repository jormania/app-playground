// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { NOTICE_MS, useNotice, type NoticeBody } from './notice'

interface Line extends NoticeBody { text: string }
beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

const open = () => renderHook(() => useNotice<Line>()).result
const after = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

describe('useNotice', () => {
  it('shows a plain line for its time, and an Undo for longer', () => {
    const r = open()
    act(() => r.current.say({ text: 'Saved' }))
    after(NOTICE_MS.plain - 1)
    expect(r.current.notice?.text).toBe('Saved')
    after(1)
    expect(r.current.notice).toBeNull()

    act(() => r.current.say({ text: 'Deleted', undo: () => {} }))
    after(NOTICE_MS.undo - 1)
    expect(r.current.notice?.text).toBe('Deleted')
    after(1)
    expect(r.current.notice).toBeNull()
  })

  it('the newest replaces the last, with a full time of its own', () => {
    const r = open()
    act(() => r.current.say({ text: 'one' }))
    after(3000)
    act(() => r.current.say({ text: 'two' }))
    expect(r.current.notices.map((n) => n.text)).toEqual(['two'])
    after(3000)
    expect(r.current.notice?.text).toBe('two')
  })

  it('a plain line never takes an alarm away, and an alarm replaces everything', () => {
    const r = open()
    act(() => r.current.say({ text: 'Kept' }))
    act(() => r.current.say({ text: 'It didn’t save', alarm: true }))
    expect(r.current.notices.map((n) => n.text)).toEqual(['It didn’t save'])
    act(() => r.current.say({ text: 'Moved' }))
    expect(r.current.notices.map((n) => n.text)).toEqual(['It didn’t save', 'Moved'])
    after(NOTICE_MS.plain)
    expect(r.current.notice?.text).toBe('It didn’t save')
  })

  it('drop takes down the one it is given, and nothing said since', () => {
    const r = open()
    const mine = { text: 'Marked' }
    act(() => r.current.say(mine))
    act(() => r.current.say({ text: 'Something else' }))
    act(() => r.current.drop(mine))
    expect(r.current.notice?.text).toBe('Something else')
    act(() => r.current.say(null))
    expect(r.current.notice).toBeNull()
  })

  it('leaves no timer behind when the screen goes', () => {
    const { result, unmount } = renderHook(() => useNotice<Line>())
    act(() => result.current.say({ text: 'Saved' }))
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
