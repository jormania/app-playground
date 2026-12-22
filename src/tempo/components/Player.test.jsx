// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import { Player } from './Player'
import { ThemeProvider } from '../lib/themeContext'
import { PreferencesProvider } from '../lib/preferencesContext'
import { MODES } from '../lib/modes'

const segments = [
  { id: 'a', label: 'Move', seconds: 20, kind: 'active' },
  { id: 'b', label: 'Rest', seconds: 10, kind: 'rest' },
]

function renderPlayer(props = {}) {
  return render(
    <ThemeProvider>
      <PreferencesProvider>
        <Player mode={MODES.rounds} segments={segments} onExit={() => {}} {...props} />
      </PreferencesProvider>
    </ThemeProvider>,
  )
}

describe('Player', () => {
  beforeEach(() => {
    localStorage.clear()
    // No count-in, so the first step is the first segment.
    localStorage.setItem('tempo:preferences', JSON.stringify({ prepare: false, sound: false }))
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('shows what comes next and how much is left', () => {
    renderPlayer()
    expect(screen.getByText('Rest')).toBeTruthy()
    expect(screen.getByText('Step 1 of 2')).toBeTruthy()
    expect(screen.getByText('0:30')).toBeTruthy()
  })

  it('Escape inside Settings closes Settings without arming Exit', () => {
    renderPlayer()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    act(() => {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    })
    expect(screen.queryByText('Sure?')).toBeNull()
  })

  it('Space pauses, and the paused state is labelled', () => {
    renderPlayer()
    fireEvent.keyDown(document.body, { key: ' ', code: 'Space' })
    expect(screen.getByText('Paused')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Resume/ })).toBeTruthy()
  })

  it('Ctrl+S does not skip', () => {
    renderPlayer()
    fireEvent.keyDown(document.body, { key: 's', ctrlKey: true })
    expect(screen.getByText(/Step 1 of 2/)).toBeTruthy()
  })

  it('a resumed session says so and starts paused', () => {
    renderPlayer({ resumeFrom: { modeId: 'rounds', segments, currentIndex: 1, secondsRemaining: 6 } })
    expect(screen.getByText('Picked up where you left off.')).toBeTruthy()
    expect(screen.getByText('Last step')).toBeTruthy()
    expect(screen.getByText('Paused')).toBeTruthy()
  })

  it('shows the practice’s own progress words when the step has them', () => {
    render(
      <ThemeProvider>
        <PreferencesProvider>
          <Player mode={MODES.rounds} segments={MODES.rounds.build({ work: 20, rest: 10, rounds: 8, sets: 1, setRest: 60, warmup: 0 })} onExit={() => {}} />
        </PreferencesProvider>
      </ThemeProvider>,
    )
    expect(screen.getByText('Round 1 of 8')).toBeTruthy()
  })

  it('+15s lengthens a short step, and Back restarts it', () => {
    renderPlayer()
    fireEvent.click(screen.getByRole('button', { name: 'Add 15 seconds to this step' }))
    expect(screen.getByText('35')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Back/ }))
    expect(screen.getByText('20')).toBeTruthy()
    expect(screen.getAllByText('Move').length).toBeGreaterThan(0)
  })

  it('a longer count-in is prepended, labelled Starting', () => {
    localStorage.setItem('tempo:preferences', JSON.stringify({ countIn: 5, sound: false }))
    renderPlayer()
    expect(screen.getAllByText('Get ready').length).toBeGreaterThan(0)
    expect(screen.getByText('5')).toBeTruthy()
    expect(screen.getAllByText('Starting')[0]).toBeTruthy()
  })
})
