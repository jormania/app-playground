/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import { App } from './App'
import { McpConnector as M } from './lib/mcp-connector'

vi.mock('./lib/mcp-connector', () => ({
  McpConnector: {
    isInitialized: () => true,
    getGames: vi.fn(), addGame: vi.fn(), updateGame: vi.fn(), updateGameStatus: vi.fn(), deleteGame: vi.fn()
  }
}))

window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} }

const game = (id, title, status, over = {}) => ({
  id, title, status, year: 2000, developer: 'Dev', tags: ['Mystery'], journal: '', abandonReason: null, abandonedAt: null, ...over
})
const card = (title) => screen.getByText(title).closest('.cd-game-card')

// The app opens on Now; the cards are in the Collection.
const renderCollection = () => { render(<App />); fireEvent.click(screen.getByLabelText('Collection view')) }

describe('Why a game was abandoned', () => {
  beforeEach(async () => {
    localStorage.clear()
    M.updateGame.mockReset().mockResolvedValue({})
    M.updateGameStatus.mockReset().mockResolvedValue(undefined)
    M.getGames.mockReset().mockResolvedValue([
      game('1', 'Current Game', 'Playing'),
      game('2', 'Dropped Game', 'Abandoned', { rating: 2, abandonReason: 'Wrong moment', abandonedAt: '2020-01-10' })
    ])
    renderCollection()
    await waitFor(() => expect(screen.getByText('Current Game')).toBeTruthy())
  })
  afterEach(cleanup)
  const press = (title, name) => fireEvent.click(within(card(title)).getByRole('button', { name }))

  it('dates giving up, then takes one optional tap that writes only the reason', async () => {
    expect(within(card('Current Game')).queryByText('WHY? (OPTIONAL)')).toBeNull()
    press('Current Game', 'Abandoned')
    await waitFor(() => expect(M.updateGameStatus).toHaveBeenCalledTimes(1))
    expect(M.updateGameStatus.mock.calls[0][5]).toEqual({ abandonedAt: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) })
    press('Current Game', 'Too hard')
    const [id, next, previous] = M.updateGame.mock.calls[0]
    expect([id, next.abandonReason, previous.abandonReason, next.abandonedAt === previous.abandonedAt]).toEqual(['1', 'Too hard', null, true])
    expect(within(card('Current Game')).queryByRole('button', { name: 'Too slow' })).toBeNull()
    press('Current Game', 'Too hard. Remove this reason')
    expect(within(card('Current Game')).getByRole('button', { name: 'Too slow' })).toBeTruthy()
  })

  it('puts the old reason back when the write fails', async () => {
    M.updateGame.mockRejectedValueOnce(new Error('nope'))
    press('Dropped Game', /^Wrong moment/)
    expect(within(card('Dropped Game')).getByText('WHY? (OPTIONAL)')).toBeTruthy()
    await waitFor(() => expect(within(card('Dropped Game')).getByText('ABANDONED:')).toBeTruthy())
  })

  it('offers it again on Now, and going back to it clears both fields', async () => {
    fireEvent.click(screen.getByLabelText('Now view'))
    const section = screen.getByText('SECOND CHANCE?').closest('section')
    fireEvent.click(within(section).getByText('Dropped Game'))
    fireEvent.click(within(document.querySelector('.cd-game-page')).getByRole('button', { name: 'Playing' }))
    await waitFor(() => expect(M.updateGameStatus).toHaveBeenCalledTimes(1))
    expect(M.updateGameStatus.mock.calls[0][5]).toEqual({ abandonReason: null, abandonedAt: null })
    expect(screen.queryByText('SECOND CHANCE?')).toBeNull()
  })

  it('warns on Play Next and on the page of a game that shares what stopped you', async () => {
    cleanup()
    M.getGames.mockResolvedValue([
      game('1', 'Long Read', 'Backlog', { tags: ['Text-Heavy'], playNext: true }),
      game('2', 'Dropped Game', 'Abandoned', { tags: ['Text-Heavy'], abandonReason: 'Too much text', abandonedAt: '2026-12-24' })
    ])
    render(<App />)
    const warning = /Text-Heavy, like Dropped Game, which was too much text for you/
    const row = (await screen.findByText(warning)).closest('.cd-pn-row')
    fireEvent.click(within(row).getByText('Long Read'))
    const page = () => within(document.querySelector('.cd-game-page'))
    expect(page().getByText(warning)).toBeTruthy()
    fireEvent.click(page().getByRole('button', { name: /^completed$/i }))
    await waitFor(() => expect(page().queryByText(warning)).toBeNull())
  })

  it('can be set in the Editor too', async () => {
    press('Dropped Game', '[E]DIT')
    fireEvent.change(screen.getByLabelText('WHY YOU STOPPED (OPTIONAL)'), { target: { value: 'Too slow' } })
    fireEvent.click(screen.getByRole('button', { name: /SAVE/i }))
    await waitFor(() => expect(M.updateGame).toHaveBeenCalledTimes(1))
    expect(M.updateGame.mock.calls[0][1]).toMatchObject({ abandonReason: 'Too slow', abandonedAt: '2020-01-10' })
  })
})
