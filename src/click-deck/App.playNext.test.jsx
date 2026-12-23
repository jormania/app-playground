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
  id, title, status, year: 2000, developer: 'Dev', tags: ['Mystery'], journal: '', playNext: false, ...over
})
const card = (title) => screen.getByText(title).closest('.cd-game-card')

// The app opens on Now; the cards are in the Collection.
const renderCollection = () => { render(<App />); fireEvent.click(screen.getByLabelText('Collection view')) }

describe('Play Next', () => {
  beforeEach(async () => {
    localStorage.clear()
    M.updateGame.mockReset().mockResolvedValue({})
    M.updateGameStatus.mockReset().mockResolvedValue(undefined)
    M.getGames.mockReset().mockResolvedValue([
      game('1', 'Listed Game', 'Backlog', { playNext: true }),
      game('2', 'Other Game', 'Backlog'),
      game('3', 'Current Game', 'Playing', { playNext: true }) // a contradiction typed into Notion
    ])
    renderCollection()
    await waitFor(() => expect(screen.getByText('Listed Game')).toBeTruthy())
  })
  afterEach(cleanup)

  it('filters to the shortlist, leaving out a Playing game ticked in Notion', () => {
    fireEvent.click(screen.getByText('[PLAY NEXT]'))
    expect(screen.getByText('Listed Game')).toBeTruthy()
    expect(screen.queryByText('Other Game')).toBeNull()
    expect(screen.queryByText('Current Game')).toBeNull()
  })

  it('adds from a card, writing only the tick, and offers no button on a Playing game', async () => {
    fireEvent.click(within(card('Other Game')).getByRole('button', { name: /PLAY NEXT/ }))
    await waitFor(() => expect(screen.getByText(/ON PLAY NEXT: Other Game/)).toBeTruthy())
    const [id, next, previous] = M.updateGame.mock.calls[0]
    expect([id, next.playNext, previous.playNext]).toEqual(['2', true, false])
    expect(within(card('Current Game')).queryByRole('button', { name: /PLAY NEXT/ })).toBeNull()
  })

  it('puts the tick back when the write fails', async () => {
    M.updateGame.mockRejectedValueOnce(new Error('nope'))
    const button = () => within(card('Listed Game')).getByRole('button', { name: /PLAY NEXT/ })
    fireEvent.click(button())
    expect(button().getAttribute('aria-pressed')).toBe('false')
    await waitFor(() => expect(button().getAttribute('aria-pressed')).toBe('true'))
  })

  it.each(['Playing', 'Abandoned'])('takes a game off in the same write that makes it %s', async (status) => {
    fireEvent.click(within(card('Listed Game')).getByRole('button', { name: status }))
    await waitFor(() => expect(M.updateGameStatus).toHaveBeenCalledTimes(1))
    const args = M.updateGameStatus.mock.calls[0]
    expect([args[0], args[1], args[4]]).toEqual(['1', status, false])
  })

  it('restores the tick when the status write fails', async () => {
    M.updateGameStatus.mockRejectedValueOnce(new Error('nope'))
    fireEvent.click(within(card('Listed Game')).getByRole('button', { name: 'Playing' }))
    await waitFor(() => expect(within(card('Listed Game')).getByRole('button', { name: /PLAY NEXT/ }).getAttribute('aria-pressed')).toBe('true'))
  })

  it('Now keeps a removed row in place with an UNDO that puts it back', async () => {
    fireEvent.click(screen.getByLabelText('Now view'))
    fireEvent.click(screen.getByLabelText('Remove Listed Game from Play Next'))
    fireEvent.click(await screen.findByLabelText('Put Listed Game back'))
    await waitFor(() => expect(screen.getByLabelText('Start playing Listed Game')).toBeTruthy())
    expect(M.updateGame.mock.calls.map(c => [c[1].playNext, c[2].playNext])).toEqual([[false, true], [true, false]])
  })

  it('PLAY on Now starts the game, and UNDO returns it to Backlog and to the list', async () => {
    fireEvent.click(screen.getByLabelText('Now view'))
    fireEvent.click(screen.getByLabelText('Start playing Listed Game'))
    fireEvent.click(await screen.findByLabelText('Put Listed Game back'))
    await waitFor(() => expect(M.updateGame).toHaveBeenCalledTimes(1))
    expect(M.updateGameStatus.mock.calls.map(c => c[1])).toEqual(['Playing', 'Backlog'])
    expect(M.updateGame.mock.calls[0][1].playNext).toBe(true)
  })

  it('the editor drops the tick when the status becomes Playing, and blocks adding it back', async () => {
    fireEvent.click(within(card('Listed Game')).getByText('[E]DIT'))
    const toggle = within(await screen.findByRole('dialog')).getByRole('button', { name: /ON PLAY NEXT/ })
    const select = document.querySelector('select[name="status"]')
    fireEvent.change(select, { target: { value: 'Playing' } })
    expect(toggle.textContent).toContain('ADD TO PLAY NEXT')
    expect(toggle.disabled).toBe(true)
    fireEvent.change(select, { target: { value: 'Backlog' } })
    expect(toggle.textContent).toContain('ADD TO PLAY NEXT')
  })
})
