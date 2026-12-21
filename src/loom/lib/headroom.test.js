import { describe, it, expect } from 'vitest'
import { nextBarHidden } from './headroom.js'

const base = { naturalTop: 100, hidden: false, pinned: false }

describe('nextBarHidden', () => {
  it('stays shown in its own place at the top of the page', () => {
    expect(nextBarHidden({ ...base, y: 80, lastY: 0 })).toBe(false)
    expect(nextBarHidden({ ...base, y: 0, lastY: 400, hidden: true })).toBe(false)
  })
  it('hides on a scroll down past its place, shows on a scroll up', () => {
    expect(nextBarHidden({ ...base, y: 300, lastY: 200 })).toBe(true)
    expect(nextBarHidden({ ...base, y: 280, lastY: 300, hidden: true })).toBe(false)
  })
  it('ignores a few pixels of jitter', () => {
    expect(nextBarHidden({ ...base, y: 303, lastY: 300, hidden: true })).toBe(true)
    expect(nextBarHidden({ ...base, y: 297, lastY: 300, hidden: false })).toBe(false)
  })
  it('never hides while in use', () => {
    expect(nextBarHidden({ ...base, y: 900, lastY: 300, pinned: true })).toBe(false)
  })
})
