import { describe, it, expect } from 'vitest'
import { isPlayNext, playNextBlock, losesPlayNext } from './playNext'

const game = (over) => ({ id: '1', title: 'X', status: 'Backlog', releaseStatus: 'Released', playNext: true, ...over })

describe('playNext', () => {
  it('allows Backlog and Completed (a replay), blocks Playing and Abandoned', () => {
    expect(playNextBlock(game())).toBeNull()
    expect(playNextBlock(game({ status: 'Completed' }))).toBeNull()
    expect(playNextBlock(game({ status: 'Playing' }))).toMatch(/Playing/)
    expect(playNextBlock(game({ status: 'Abandoned' }))).toMatch(/Abandoned/)
  })

  it('blocks a game that is not out yet, or ignored', () => {
    expect(playNextBlock(game({ releaseStatus: 'Coming Soon' }))).toBeTruthy()
    expect(playNextBlock(game({ releaseStatus: 'Ignored' }))).toBeTruthy()
  })

  it('never reads a contradictory Notion row as listed', () => {
    expect(isPlayNext(game())).toBe(true)
    expect(isPlayNext(game({ status: 'Playing' }))).toBe(false)
    expect(isPlayNext(game({ playNext: undefined }))).toBe(false)
    expect(isPlayNext(null)).toBe(false)
  })

  it('loses the tick on Playing, Abandoned and Completed, not when nothing changes', () => {
    for (const s of ['Playing', 'Abandoned', 'Completed']) expect(losesPlayNext(game(), s)).toBe(true)
    expect(losesPlayNext(game(), 'Backlog')).toBe(false)
    expect(losesPlayNext(game({ status: 'Completed' }), 'Backlog')).toBe(false)
    expect(losesPlayNext(game({ playNext: false }), 'Playing')).toBe(false)
  })

  it('drops a hidden tick instead of bringing it back when the game returns to Backlog', () => {
    expect(losesPlayNext(game({ status: 'Playing' }), 'Backlog')).toBe(true)
  })
})
