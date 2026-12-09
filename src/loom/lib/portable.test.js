// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { toJson, toCsv, demoThreadsToMove, readDemoThreads } from './portable.js'

beforeEach(() => localStorage.clear())
const T = [
  { id: 'a', title: 'Plain', skein: 'Work', day: '2026-12-09', order: 0, done: false, pending: true },
  { id: 'b', title: 'Has, "quotes"', skein: null, day: null, order: 1000, done: true },
]

describe('export', () => {
  it('JSON keeps the five fields and the settings, nothing transient', () => {
    const out = JSON.parse(toJson(T, new Date('2026-12-09T12:00:00Z')))
    expect(out).toMatchObject({ app: 'loom', v: 1, exportedAt: '2026-12-09T12:00:00.000Z' })
    expect(out.threads[0]).toEqual({ id: 'a', title: 'Plain', skein: 'Work', day: '2026-12-09', order: 0, done: false })
    expect(out.settings.app).toBe('loom')
  })
  it('CSV uses the Starter Template’s columns and quotes safely', () => {
    expect(toCsv(T)).toBe('Name,Skein,Day,Order,Done\r\nPlain,Work,2026-12-09,0,No\r\n"Has, ""quotes""",,,1000,Yes\r\n')
  })
})

describe('demo → Notion', () => {
  it('moves only what the live board lacks, once', () => {
    localStorage.setItem('loom_threads', JSON.stringify([...T, { ...T[0], id: 'dup' }]))
    const live = [{ title: 'Plain', skein: 'Work', day: '2026-12-09' }]
    expect(demoThreadsToMove(readDemoThreads(), live).map(t => t.title)).toEqual(['Has, "quotes"'])
  })
})
