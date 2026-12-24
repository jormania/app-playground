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
  afterEach(() => cleanup());

  it('renders empty state correctly when no games provided', () => {
    render(<StatsView games={[]} />)
    expect(screen.getByText('INSUFFICIENT DATA TO COMPILE STATISTICS.')).toBeTruthy()
  })

  it('renders global stats correctly', () => {
    render(<StatsView games={mockGames} />)
    // 4 total games
    expect(screen.getByText('4')).toBeTruthy()
    // 2 completed, 1 playing, 0 backlog, 1 abandoned
    expect(screen.getByText('COMPLETED')).toBeTruthy()
    // Find the value associated with completed
    expect(screen.getAllByText('2')[0]).toBeTruthy()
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

  describe('STEAM_CONSENSUS panel', () => {
    it('shows "N/A" and no MOST ACCLAIMED/comparison lines when nothing has been checked yet', () => {
      render(<StatsView games={mockGames} />)
      const panel = screen.getByText('STEAM_CONSENSUS').closest('.cd-panel')
      expect(within(panel).getByText('CHECKED').closest('li').textContent).toContain('0')
      expect(within(panel).getByText('AVG STEAM RATING').closest('li').textContent).toContain('N/A')
      expect(screen.queryByText(/MOST ACCLAIMED/)).toBeNull()
      expect(screen.getByText('NO OVERLAP YET BETWEEN YOUR RATINGS AND CHECKED STEAM REVIEWS.')).toBeTruthy()
    })

    it('computes the collection average and names the most acclaimed game by Wilson-adjusted score, not raw percentage', () => {
      const withReviews = [
        // Higher raw % but far fewer reviews — should NOT win MOST ACCLAIMED
        // over the large, slightly-lower-% sample (the whole point of using
        // the confidence-adjusted score instead of raw percent).
        { id: 'r1', title: 'Tiny Sample Darling', year: 2020, status: 'Backlog', tags: [], reviewCheckedAt: '2026-07-24', steamReviewPercent: 100, steamReviewCount: 4, steamReviewDesc: 'Positive' },
        { id: 'r2', title: 'True Classic', year: 2021, status: 'Backlog', tags: [], reviewCheckedAt: '2026-07-24', steamReviewPercent: 94, steamReviewCount: 50000, steamReviewDesc: 'Overwhelmingly Positive' }
      ]
      render(<StatsView games={withReviews} />)
      const panel = screen.getByText('STEAM_CONSENSUS').closest('.cd-panel')
      expect(within(panel).getByText('CHECKED').closest('li').textContent).toContain('2')
      expect(screen.getByText(/MOST ACCLAIMED: True Classic/)).toBeTruthy()
    })

    it('reports an honest average gap between your ratings and Steam\'s, only over games with both', () => {
      const games = [
        { id: 'r1', title: 'You Loved It', year: 2020, status: 'Completed', rating: 5, tags: [], reviewCheckedAt: '2026-07-24', steamReviewPercent: 60, steamReviewCount: 100 },
        { id: 'r2', title: 'No Rating Yet', year: 2021, status: 'Backlog', rating: null, tags: [], reviewCheckedAt: '2026-07-24', steamReviewPercent: 90, steamReviewCount: 100 }
      ]
      render(<StatsView games={games} />)
      // Only "You Loved It" has both a rating and review data: yours = 5/5 =
      // 100%, Steam = 60% -> you rate 40 points higher on average.
      expect(screen.getByText(/OVER 1 GAMES YOU'VE RATED, YOUR SCORE \(★ ×20\) AVERAGES 40 PTS HIGHER THAN STEAM'S %/)).toBeTruthy()
    })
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
