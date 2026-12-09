import { describe, it, expect } from 'vitest'
import { parseCapture, sharedText } from './capture.js'

const today = new Date(2026, 11, 9) // Wednesday

describe('parseCapture', () => {
  it('leaves a plain line alone', () => {
    expect(parseCapture('Call the framer', { today })).toEqual({ title: 'Call the framer' })
  })
  it('takes a skein, matching an existing one case-insensitively', () => {
    expect(parseCapture('Order linen #studio', { skeins: ['Studio'], today })).toEqual({ title: 'Order linen', skein: 'Studio' })
    expect(parseCapture('Draft #Deep_work plan', { today })).toEqual({ title: 'Draft plan', skein: 'Deep work' })
  })
  it('takes a day: weekdays roll forward, today counts', () => {
    expect(parseCapture('Swim @fri', { today }).day).toBe('2026-12-11')
    expect(parseCapture('Swim @mon', { today }).day).toBe('2026-12-14')
    expect(parseCapture('Swim @wed', { today }).day).toBe('2026-12-09')
    expect(parseCapture('Swim @tomorrow', { today }).day).toBe('2026-12-10')
    expect(parseCapture('Swim @next', { today }).day).toBe('2026-12-14')
    expect(parseCapture('Swim @later', { today })).toEqual({ title: 'Swim', day: null })
  })
  it('leaves emails, numbers and unknown words as text', () => {
    expect(parseCapture('mail bob@example.com', { today })).toEqual({ title: 'mail bob@example.com' })
    expect(parseCapture('#1 priority', { today })).toEqual({ title: '#1 priority' })
    expect(parseCapture('meet @noon', { today })).toEqual({ title: 'meet @noon' })
  })
})

describe('sharedText', () => {
  it('reads ?add=', () => {
    expect(sharedText('?add=Buy%20wool%20%23Home')).toBe('Buy wool #Home')
  })
  it('joins a share sheet title, text and url, without repeats', () => {
    expect(sharedText('?title=Wool&text=Wool%20sale&url=https%3A%2F%2Fx.test')).toBe('Wool sale — https://x.test')
    expect(sharedText('?title=Same&text=Same')).toBe('Same')
  })
  it('is empty with nothing to add', () => {
    expect(sharedText('')).toBe('')
    expect(sharedText('?foo=1')).toBe('')
  })
})
