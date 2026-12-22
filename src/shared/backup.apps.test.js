// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { stoicBackup } from '../daily-stoic/lib/backup'
import { lexi5Backup } from '../lexi5/lib/backup'
import { yoruBackup } from '../yoru/lib/backup'

// What each app's backup carries. The mechanism is backup.test.tsx's; Law of the Day's
// is in its own App.test.jsx.
beforeEach(() => localStorage.clear())
const set = (data) => Object.entries(data).forEach(([k, v]) => localStorage.setItem(k, v))

describe('Daily Stoic', () => {
  it('carries the journal, and none of the keys', () => {
    set({
      'daily-stoic:reflection-12': 'I kept my temper.',
      'daily-stoic:commitments': '[]',
      'daily-stoic:cycle-start-date': '2026-12-07',
      'daily-stoic:notion-token': 'ntn_secret',
      'daily-stoic:anthropic-key': 'sk-ant-secret',
    })
    const text = JSON.stringify(stoicBackup.build())
    expect(text).toContain('I kept my temper.')
    expect(text).not.toMatch(/ntn_|sk-ant/)
    const r = stoicBackup.parse(text)
    localStorage.removeItem('daily-stoic:reflection-12')
    expect(r.ok && stoicBackup.restore(r.file)).toBe(true)
    expect(localStorage.getItem('daily-stoic:reflection-12')).toBe('I kept my temper.')
    expect(localStorage.getItem('daily-stoic:notion-token')).toBe('ntn_secret')
  })
})

describe('Lexi5', () => {
  it('carries the statistics and the list, not today’s game, and refuses a list that isn’t words', () => {
    set({ lexi5_stats: '{"standard":{"gamesPlayed":4}}', lexi5_custom_dict: '["crane","slate"]', lexi5_game: '{"word":"secret"}' })
    const text = JSON.stringify(lexi5Backup.build())
    expect(text).toContain('crane')
    expect(text).not.toContain('secret')
    expect(lexi5Backup.parse(text).ok).toBe(true)
    localStorage.setItem('lexi5_custom_dict', '["crane","toolong"]')
    expect(lexi5Backup.parse(JSON.stringify(lexi5Backup.build())).ok).toBe(false)
  })
})

describe('Yoru', () => {
  it('carries your blends, not tonight’s note', () => {
    set({ 'yoru:settings': '{"mix":{"rain":4},"customMixes":[{"id":"a","name":"mine","mix":{"rain":2}}]}', 'yoru:active': '{"note":"tired"}' })
    const text = JSON.stringify(yoruBackup.build())
    expect(text).toContain('mine')
    expect(text).not.toContain('tired')
    expect(yoruBackup.parse(text).ok).toBe(true)
  })
})
