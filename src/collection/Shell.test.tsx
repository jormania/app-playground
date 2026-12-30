// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Disc3, LayoutGrid } from 'lucide-react'
import { PageHead } from './bits'
import { asVars, light } from './lamp'
import { Shell, type ShellProps } from './Shell'

afterEach(() => { cleanup(); light(null) })
const frame = (p: Partial<ShellProps> = {}) => (
  <Shell app="music" styles={{}} homeSays="the player" tabs={[{ screen: 'player', label: 'Player', icon: Disc3 }, { screen: 'albums', label: 'Albums', icon: LayoutGrid, badge: 3 }]} tab="player" screen="player" connected={null}
    demo={false} showMine={() => {}} sync={{ state: 'off' }} ready toasts={{ toasts: [], dismiss: () => {} }} question={null} {...p}><h1>Here</h1></Shell>
)
describe('the frame round every screen', () => {
  it('has the app’s name, its places, and the way to the other app', () => {
    render(frame())
    expect(screen.getByRole('link', { name: 'Liner Notes, to the player' }).getAttribute('href')).toBe('#/player')
    expect(screen.getByRole('link', { name: /^Player/ }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Marginalia' }).getAttribute('href')).toBe('/marginalia-react.html')
  })
  it('says how Notion is, and that a demo is one', () => {
    const { rerender } = render(frame({ sync: { state: 'busy', done: 2, total: 9 } }))
    expect(screen.getByText('Notion 2/9')).toBeTruthy()
    rerender(frame({ sync: { state: 'failed' } }))
    expect(document.body.textContent).toContain('Can’t reach Notion')
    const mine = vi.fn()
    rerender(frame({ demo: true, showMine: mine }))
    fireEvent.click(screen.getByRole('button', { name: 'Use my own' }))
    expect(mine).toHaveBeenCalled()
  })
  it('says what is in the way when it can’t open, and goes on by itself', () => {
    vi.useFakeTimers()
    try {
      const { rerender } = render(frame({ ready: false, demo: true }))
      expect(document.body.textContent).toContain('Opening…')
      expect(document.body.textContent).not.toContain('Demo')
      act(() => { vi.advanceTimersByTime(5100) })
      expect(document.body.textContent).toContain('Close the other Liner Notes tabs')
      expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
      rerender(frame())
      expect(screen.getByRole('heading', { name: 'Here' })).toBeTruthy()
    } finally { vi.useRealTimers() }
  })
  it('moves the focus to a new page, unless you are somewhere already', () => {
    const { rerender } = render(frame())
    rerender(frame({ screen: 'albums', tab: 'albums' }))
    expect(document.activeElement).toBe(screen.getByRole('main'))
  })
  it('is lit by one cover, and by none when there is none', () => {
    light({ h: 200, c: 0.1, h2: 40, c2: 0.05 })
    expect(document.documentElement.style.getPropertyValue('--h')).toBe('200.0')
    light(null)
    expect(document.documentElement.style.getPropertyValue('--h')).toBe('')
    expect(asVars(null)).toEqual({})
  })
  it('steps to a neighbour, and says nothing of neighbours where there are none', () => {
    const step = vi.fn()
    const { rerender } = render(<PageHead back={() => {}} step={step} what="book" beside={{ at: 1, of: 2, after: 'b' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'The next book' }))
    expect(step).toHaveBeenCalledWith('b')
    expect((screen.getByRole('button', { name: 'The book before' }) as HTMLButtonElement).disabled).toBe(true)
    rerender(<PageHead back={() => {}} step={step} what="book" beside={{ at: 1, of: 1 }} />)
    expect(screen.queryByRole('navigation')).toBeNull()
  })
})
