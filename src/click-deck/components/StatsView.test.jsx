/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest'
import { render, screen, within, fireEvent, cleanup } from '@testing-library/react'
import { StatsView } from './StatsView'
import { afterEach } from 'vitest'

const mockGames = [
  {
    id: '1',
    title: 'Monkey Island',
    year: 1990,
    developer: 'LucasArts',
    status: 'Completed',
    rating: 5,
    tags: ['Comedy', 'Pirates']
  },
  {
    id: '2',
    title: 'Grim Fandango',
    year: 1998,
    developer: 'LucasArts',
    status: 'Completed',
    rating: 5,
    tags: ['Comedy', 'Noir']
  },
  {
    id: '3',
    title: 'Broken Age',
    year: 2014,
    developer: 'Double Fine',
    status: 'Playing',
    rating: null,
    tags: ['Comedy']
  },
  {
    id: '4',
    title: 'Bad Game',
    year: 2020,
    developer: 'Unknown',
    status: 'Abandoned',
    rating: 1,
    tags: ['Horror']
  }
]

describe('StatsView', () => {
  it('shows one number for a tag in YOUR_TASTE and HOW_IT_PLAYS', () => {
    const walk = (id, over) => ({ id, title: id, year: 2015, status: 'Completed', rating: 5, tags: ['Walking Simulator'], ...over })
    render(<StatsView games={[walk('a'), walk('b'), walk('c', { rating: 4 }), walk('d', { status: 'Abandoned', rating: null }),
      ...[1, 2, 3].map(i => walk(`x${i}`, { rating: 1, tags: ['Space'] }))]} />)
    const shown = (panel) => within(screen.getByText(panel).closest('.cd-panel')).getByText('Walking Simulator').closest('li, tr').querySelector('.val').textContent
    expect(shown('YOUR_TASTE')).toMatch(/^4\.0★/)
    expect(shown('HOW_IT_PLAYS')).toBe('4.0★')
  })

  afterEach(() => cleanup());

  it('renders empty state correctly when no games provided', () => {
    render(<StatsView games={[]} />)
    expect(screen.getByText('INSUFFICIENT DATA TO COMPILE STATISTICS.')).toBeTruthy()
  })

  it('counts each status, and how much of what you settled you saw through', () => {
    render(<StatsView games={mockGames} />)
    expect(screen.getByText('4 GAMES')).toBeTruthy()
    expect(screen.getByText('COMPLETED').parentElement.textContent).toContain('2')
    // Two finished, one given up.
    expect(screen.getByText(/you saw 67% through/)).toBeTruthy()
  })

  it('shows "never synced" when no game has a priceUpdatedAt', () => {
    render(<StatsView games={mockGames} />)
    expect(screen.getByText('PRICES LAST SYNCED: NEVER')).toBeTruthy()
  })

  it('surfaces the most recent priceUpdatedAt across the collection', () => {
    const withSyncDates = [
      { ...mockGames[0], priceUpdatedAt: '2026-07-01T00:00:00.000Z' },
      { ...mockGames[1], priceUpdatedAt: '2026-07-20T00:00:00.000Z' }
    ]
    render(<StatsView games={withSyncDates} />)
    const expected = new Date('2026-07-20T00:00:00.000Z').toLocaleDateString()
    expect(screen.getByText(`PRICES LAST SYNCED: ${expected}`)).toBeTruthy()
  })

  it('leads from a status and a decade to the games behind them', () => {
    const onShow = vi.fn()
    render(<StatsView games={mockGames} onShow={onShow} />)
    fireEvent.click(screen.getByRole('button', { name: 'COMPLETED' }))
    expect(onShow).toHaveBeenLastCalledWith({ status: 'Completed' })
    fireEvent.click(screen.getAllByRole('button', { name: /^\d{4}s$/ })[0])
    expect(onShow.mock.calls[1][0].era).toMatch(/^\d0s$/)
  })

  it('YOUR_TASTE counts an unrated abandoned game against its tags, and leaves out tags with too few games', () => {
    const g = (id, tags, over) => ({ id: String(id), title: `G${id}`, year: 2000, developer: '', status: 'Completed', tags, ...over })
    render(<StatsView games={[
      ...[1, 2, 3].map(i => g(i, ['Comedy'], { rating: 5 })),
      ...[4, 5, 6].map(i => g(i, ['Horror'], { status: 'Abandoned', rating: null })),
      g(7, ['Space'], { rating: 5 })
    ]} />)
    const panel = screen.getByText('YOUR_TASTE').closest('.cd-panel')
    expect(within(panel).getByText('Comedy').closest('.cd-sub-panel').textContent).toContain('LIKE MOST')
    expect(within(panel).getByText('Horror').closest('.cd-sub-panel').textContent).toContain('LIKE LEAST')
    expect(within(panel).queryByText('Space')).toBeNull()
  })

  it('leads from a tag and a developer you like to their games', () => {
    const onPickTag = vi.fn(), onPickDeveloper = vi.fn()
    const g = (id, developer, tag, rating) => ({ id, title: id, year: 2000, developer, status: 'Completed', tags: [tag], rating })
    render(<StatsView onPickTag={onPickTag} onPickDeveloper={onPickDeveloper} games={[
      g('a', 'Joe', 'Noir', 5), g('b', 'Joe', 'Noir', 5), g('c', 'Joe', 'Noir', 5), g('d', 'X', 'Space', 1)]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Noir' }))
    fireEvent.click(screen.getByRole('button', { name: 'Joe' }))
    expect([onPickTag.mock.calls[0][0], onPickDeveloper.mock.calls[0][0]]).toEqual(['Noir', 'Joe'])
  })

  it('leads from a length, a rating and a title to the games behind them', () => {
    const onShow = vi.fn(), onOpenGame = vi.fn()
    const short = { id: 's', title: 'Tiny', status: 'Backlog', tags: [], lengthHours: 2, reviewCheckedAt: '2026-07-24', steamReviewPercent: 97, steamReviewCount: 900 }
    render(<StatsView games={[...mockGames, short]} onShow={onShow} onOpenGame={onOpenGame} />)
    fireEvent.click(screen.getByRole('button', { name: 'Short (<4h)' }))
    expect(onShow).toHaveBeenLastCalledWith({ status: 'Backlog', filters: { length: 'Short' } })
    fireEvent.click(screen.getByRole('button', { name: '5★' }))
    expect(onShow).toHaveBeenLastCalledWith({ filters: { rating: '5★' } })
    fireEvent.click(within(screen.getByText('BACKLOG_AHEAD').closest('.cd-panel')).getByRole('button', { name: 'Tiny' }))
    expect(onOpenGame).toHaveBeenCalledWith(short)
    // Nothing that long, so nowhere to lead.
    expect(screen.queryByRole('button', { name: 'Epic (25h+)' })).toBeNull()
  })

  it('takes what you want now, one tap for more and a second for less, and keeps it', async () => {
    localStorage.clear()
    render(<StatsView games={mockGames} />)
    const panel = within(screen.getByText('WHAT YOU WANT NOW').closest('.cd-lean'))
    fireEvent.click(panel.getByText('CHOOSE TAGS'))
    fireEvent.click(await panel.findByRole('button', { name: 'Surreal', hidden: true }))
    fireEvent.click(panel.getByRole('button', { name: 'Puzzle-Heavy', hidden: true }))
    fireEvent.click(panel.getByRole('button', { name: 'Puzzle-Heavy: more', hidden: true }))
    expect(JSON.parse(localStorage.getItem('cd_leaning'))).toEqual({ Surreal: 'more', 'Puzzle-Heavy': 'less' })
    fireEvent.click(panel.getByRole('button', { name: 'Remove Surreal' }))
    expect(JSON.parse(localStorage.getItem('cd_leaning'))).toEqual({ 'Puzzle-Heavy': 'less' })
  })
})
