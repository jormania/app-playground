/**
 * @vitest-environment jsdom
 */
// Where you are and how you get back: the opening screen, a game's page, and the
// browser's Back.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act, within } from '@testing-library/react'
import { App } from './App'
import { McpConnector as M } from './lib/mcp-connector'
import { __resetBackToClose } from '../shared/useBackToClose'

vi.mock('./lib/mcp-connector', () => ({
  McpConnector: { isInitialized: () => true, getGames: vi.fn(), addGame: vi.fn(), updateGameStatus: vi.fn().mockResolvedValue(undefined), deleteGame: vi.fn().mockResolvedValue(undefined) }
}))
window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} }

const game = (id, title, over = {}) => ({
  id, title, developer: 'Dev', status: 'Backlog', year: 1995, tags: ['Mystery', 'Noir', 'Sci-Fi', 'Comedy'], journal: '', ...over
})
const back = async () => { await act(async () => { window.history.back(); await new Promise(r => setTimeout(r, 40)) }) }
const go = (place) => fireEvent.click(screen.getByLabelText(`${place} view`))
const page = () => document.querySelector('.cd-game-page')

describe('Places and Back', () => {
  beforeEach(async () => {
    localStorage.clear()
    window.scrollTo = vi.fn()
    __resetBackToClose()
    M.getGames.mockReset().mockResolvedValue([
      game('1', 'Current', { status: 'Playing' }),
      game('2', 'Shortlisted', { playNext: true, developer: 'Other' }),
      game('3', 'Sibling', { year: 2004, tags: ['Horror'] }),
      game('4', 'Due Soon', { releaseStatus: 'Coming Soon', releaseDate: 'Q1 2027' }),
      game('5', 'Declined', { releaseStatus: 'Ignored' })
    ])
    render(<App />)
    await waitFor(() => expect(screen.getByText('Current')).toBeTruthy())
  })
  afterEach(cleanup)

  it('opens on what is being played, what is next and what is coming', () => {
    expect(screen.getByText('PLAYING NOW').closest('section').textContent).toContain('Current')
    expect(screen.getByText('Shortlisted')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Next up: Due Soon, Q1 2027/ })).toBeTruthy()
    expect(document.body.textContent).not.toContain('Declined')
  })

  it("a game's page lists its developer's other games and similar ones, never unreleased or ignored ones", () => {
    fireEvent.click(screen.getByText('Current'))
    const [more, similar] = page().querySelectorAll('.cd-section')
    expect(within(more).getAllByRole('button').map(b => b.textContent)).toEqual(['Sibling'])
    expect(similar.textContent).toContain('Shortlisted')
    expect(page().textContent).not.toMatch(/Due Soon|Declined/)
  })

  it('Back steps through the pages, then to Now', async () => {
    go('Collection')
    fireEvent.click(screen.getByRole('button', { name: 'Current' }))
    fireEvent.click(within(page()).getByText('Sibling'))
    expect(page().getAttribute('aria-label')).toBe('Sibling')
    await back()
    expect(page().getAttribute('aria-label')).toBe('Current')
    await back()
    expect(page()).toBeNull()
    expect(document.querySelector('.cd-timeline')).toBeTruthy()
    await back()
    expect(screen.getByText('PLAYING NOW')).toBeTruthy()
  })

  it('Back closes the Editor over a page, and asks first about unsaved changes', async () => {
    fireEvent.click(screen.getByText('Current'))
    fireEvent.click(within(page()).getByText('[E]DIT'))
    await back()
    expect(screen.queryByText('EDIT_ENTRY')).toBeNull()
    expect(page()).toBeTruthy()
    fireEvent.click(within(page()).getByText('[E]DIT'))
    fireEvent.change(document.querySelector('.cd-modal textarea'), { target: { value: 'half a thought' } })
    await back()
    expect(screen.getByText('DISCARD_CHANGES?')).toBeTruthy()
    expect(document.querySelector('.cd-modal textarea').value).toBe('half a thought')
  })

  it('choosing a place closes the page', () => {
    fireEvent.click(screen.getByText('Current'))
    go('Stats')
    expect(page()).toBeNull()
    expect(screen.getByText('STATUS_MATRIX')).toBeTruthy()
  })

  it('a tag on a page leads to every game with it', () => {
    fireEvent.click(screen.getByText('Current'))
    fireEvent.click(within(page()).getByRole('button', { name: 'Show games tagged Noir' }))
    expect([...document.querySelectorAll('.cd-timeline .cd-game-title')].map(e => e.textContent)).toEqual(['Current', 'Shortlisted'])
  })

  it('the full cards are the default, and Settings swaps them for rows', () => {
    go('Collection')
    expect(document.querySelectorAll('.cd-timeline .cd-game-card')).toHaveLength(3)
    fireEvent.click(screen.getByLabelText('Settings'))
    fireEvent.click(screen.getByLabelText('COMPACT TIMELINE'))
    expect(document.querySelectorAll('.cd-timeline .cd-game-card')).toHaveLength(0)
    expect(document.querySelectorAll('.cd-timeline .cd-row')).toHaveLength(3)
    expect(localStorage.getItem('cd_compact')).toBe('true')
  })

  it('titles each decade, and only when the list is in release order', () => {
    go('Collection')
    expect([...document.querySelectorAll('.cd-decade-card')].map(e => e.id)).toEqual(['cd-decade-1990', 'cd-decade-2000'])
    fireEvent.click(screen.getByText('Timeline'))
    fireEvent.click(screen.getByText('Alphabetical'))
    expect(document.querySelectorAll('.cd-decade-card')).toHaveLength(0)
  })

  it('stamps a game finished here, not one that was finished already', async () => {
    fireEvent.click(screen.getByText('Current'))
    expect(page().querySelector('.cd-stamp')).toBeNull()
    fireEvent.click(within(page()).getByRole('button', { name: 'Completed' }))
    await waitFor(() => expect(page().querySelector('.cd-stamp')).toBeTruthy())
  })

  it('a game rated out of a RATING filter keeps its place until the filter changes', () => {
    go('Collection')
    fireEvent.click(within(screen.getByText('Sibling').closest('.cd-game-card')).getByRole('button', { name: 'Completed' }))
    fireEvent.click(screen.getByLabelText('Rate 4 stars'))
    fireEvent.click(screen.getByText(/^FILTERS/))
    fireEvent.click(within(screen.getByRole('group', { name: 'RATING' })).getByText('4★'))
    fireEvent.click(screen.getByLabelText('Rate 5 stars'))
    expect(screen.getByText('Sibling')).toBeTruthy()
  })

  it('COVERS keeps the decades, and a cover opens the game', () => {
    go('Collection')
    fireEvent.click(screen.getByText('COVERS'))
    expect(document.querySelectorAll('.cd-cover-grid .cd-decade-card')).toHaveLength(2)
    fireEvent.click(screen.getByText('Sibling'))
    expect(page().getAttribute('aria-label')).toBe('Sibling')
  })

  it('keeps a change made while Notion is still answering', async () => {
    cleanup()
    localStorage.setItem('cd_notion_token', 'secret_x')
    localStorage.setItem('cd_notion_db', 'db')
    localStorage.setItem('cd_games_copy', JSON.stringify({ dbId: 'db', at: '2026-12-01T10:00:00Z', games: [game('1', 'Current', { status: 'Playing' }), game('2', 'Other')] }))
    let answer
    M.getGames.mockImplementationOnce(() => new Promise(resolve => { answer = resolve }))
    render(<App />)
    fireEvent.click(screen.getByText('Current'))
    fireEvent.click(within(page()).getByRole('button', { name: 'Completed' }))
    await act(async () => {})
    // Read before the change landed.
    await act(async () => answer([game('1', 'Current', { status: 'Playing' }), game('2', 'Other', { status: 'Playing' })]))
    expect(within(page()).getByRole('button', { name: 'Completed' }).className).toContain('active')
    go('Now')
    expect(screen.getByText('PLAYING NOW').closest('section').textContent).toContain('Other')
    expect(screen.getByText('PLAYING NOW').closest('section').textContent).not.toContain('Current')
  })

  it('a game just added goes to its own year, not to the end', async () => {
    go('Collection')
    M.addGame.mockResolvedValueOnce(game('9', 'Older', { year: 1989 }))
    fireEvent.keyDown(document.body, { key: 'n' })
    fireEvent.change(document.querySelector('input[name="title"]'), { target: { value: 'Older' } })
    fireEvent.change(document.querySelector('input[name="year"]'), { target: { value: '1989' } })
    fireEvent.click(screen.getByText('SAVE_DATA'))
    await waitFor(() => expect(document.querySelectorAll('.cd-timeline-node')).toHaveLength(4))
    expect(document.querySelector('.cd-timeline-node').textContent).toContain('Older')
  })

  it('a tag group stays open when its last tag is taken off', () => {
    go('Collection')
    fireEvent.click(screen.getByText(/^FILTERS/))
    const noir = () => within(document.getElementById('cd-filters')).getByRole('button', { name: /^Noir/, hidden: true })
    fireEvent.click(noir())
    expect(noir().closest('details').open).toBe(true)
    fireEvent.click(noir())
    expect(noir().getAttribute('aria-pressed')).toBe('false')
    expect(noir().closest('details').open).toBe(true)
  })

  it('NEXT UP can be put away, brought back and kept, like the other banners', () => {
    const banner = () => document.querySelector('.cd-upcoming-banner')
    const dismiss = () => within(banner()).queryByLabelText('Dismiss for 24 hours')
    fireEvent.click(dismiss())
    expect(banner()).toBeNull()
    expect(Number(localStorage.getItem('cd_upcoming_snooze_until'))).toBeGreaterThan(Date.now())
    fireEvent.click(screen.getByLabelText(/settings/i))
    fireEvent.click(screen.getByText('Show Next Up Banner Now'))
    expect(banner()).toBeTruthy()
    expect(localStorage.getItem('cd_upcoming_snooze_until')).toBeNull()
    fireEvent.click(screen.getByLabelText(/^NEXT UP BANNER: ALWAYS SHOW/))
    expect(banner()).toBeTruthy()
    expect(dismiss()).toBeNull()
  })
})
