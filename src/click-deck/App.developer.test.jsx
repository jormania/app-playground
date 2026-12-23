/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import { App } from './App'
import { McpConnector as M } from './lib/mcp-connector'

vi.mock('./lib/mcp-connector', () => ({
  McpConnector: { isInitialized: () => true, getGames: vi.fn() }
}))

window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} }

const game = (id, title, developer, over = {}) => ({
  id, title, developer, status: 'Backlog', year: 2000, tags: ['Mystery'], journal: '', ...over
})
const titles = () => [...document.querySelectorAll('.cd-game-title')].map(e => e.textContent)
const tapDeveloper = (title) => fireEvent.click(
  within(screen.getByText(title).closest('.cd-game-card')).getByRole('button', { name: /^Show games by/ }))

// The app opens on Now; the cards are in the Collection.
const renderCollection = () => { render(<App />); fireEvent.click(screen.getByLabelText('Collection view')) }

describe('Developer filter', () => {
  beforeEach(async () => {
    localStorage.clear()
    window.scrollTo = vi.fn()
    M.getGames.mockReset().mockResolvedValue([
      game('1', 'First', 'Joe Richardson'),
      game('2', 'Second', 'Joe Richardson', { status: 'Playing' }),
      game('3', 'Third', 'Joe Richardson', { status: 'Completed', rating: 4 }),
      game('4', 'Mentions Him', 'Joe Richardson Fans', { journal: 'Joe Richardson' }),
      game('5', 'Unreleased', 'Joe Richardson', { releaseStatus: 'Coming Soon' })
    ])
    renderCollection()
    await waitFor(() => expect(screen.getByText('First')).toBeTruthy())
  })
  afterEach(cleanup)

  it('shows every game by exactly that developer, dropping the status filter it was tapped from', () => {
    fireEvent.click(screen.getByRole('button', { name: /\[BACKLOG\]/ }))
    expect(titles()).toEqual(['First', 'Mentions Him'])
    tapDeveloper('First')
    expect(titles()).toEqual(['First', 'Second', 'Third'])
  })

  it('goes back to everything from the chip', () => {
    tapDeveloper('First')
    fireEvent.click(screen.getByRole('button', { name: 'Stop filtering by Joe Richardson' }))
    expect(titles()).toHaveLength(4)
  })

  it('counts the unreleased games it leaves out, and leads to them', () => {
    tapDeveloper('First')
    fireEvent.click(screen.getByRole('button', { name: /\+1 UNRELEASED/ }))
    expect(screen.getByText('Unreleased')).toBeTruthy()
  })

  it('works from the Watchlist', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Watchlist view' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Show games by Joe Richardson' })[0])
    expect(titles()).toEqual(['First', 'Second', 'Third'])
  })

  it('is one of the filters, where a second developer can join it', () => {
    tapDeveloper('First')
    fireEvent.click(screen.getByText('FILTERS (1) ▼'))
    fireEvent.click(screen.getByRole('button', { name: /^Joe Richardson Fans/ }))
    expect(titles()).toHaveLength(4)
    expect(screen.getByText('FILTERS (2) ▲')).toBeTruthy()
  })
})
