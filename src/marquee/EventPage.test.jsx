// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import EventPage from './EventPage.jsx'
import { toProductions } from './programme.js'
import { __resetBackToClose } from '../shared/useBackToClose'

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); vi.setSystemTime(new Date('2026-09-01T09:00:00Z')); __resetBackToClose() })
afterEach(() => { cleanup(); vi.useRealTimers() })

const show = (over = {}) => ({ key: 'k', venue: 'Teatrul Excelsior', title: 'Tomcat', date: '2026-09-27', time: '19:00', ticketState: 'open', hall: null, link: null, image: null, price: null, ...over })
const run = () => toProductions([
  show({ key: 'a', seatsLeft: 9, seatsTotal: 220 }),
  show({ key: 'b', date: '2026-10-30', seatsLeft: 110, seatsTotal: 220 }),
  show({ key: 'c', date: '2026-10-31', ticketState: 'sold-out' }),
])[0]
const open = (production, over = {}) => render(<EventPage production={production} venue={{ name: 'Teatrul Excelsior', address: 'Bd. Regina Elisabeta 2' }} category="play" onKeep={() => {}} onHide={() => {}} onWatch={() => {}} onClose={() => {}} {...over} />)
const nights = () => [...document.querySelectorAll('.date')]

describe('a run on its own page', () => {
  it('has every night as a button that keeps that night, except one with nothing left', () => {
    const onKeep = vi.fn()
    open(run(), { onKeep })
    expect(nights().map((n) => n.disabled)).toEqual([false, false, true])
    fireEvent.click(nights()[1])
    expect(onKeep.mock.calls[0][0].date).toBe('2026-10-30')
  })

  it('colours the tight night on its own button and leaves the roomy one plain (§9.74)', () => {
    open(run())
    const marks = [...document.querySelectorAll('.date__seats')]
    expect(marks.map((m) => m.textContent.replace(/^ · /, ''))).toEqual(['9 left', '110 left'])
    expect(marks.map((m) => m.className.includes('date__seats--scarce'))).toEqual([true, false])
  })

  it('prints the seat count AND the venue’s denial on a contested night, and still lets you keep it (§9.82)', () => {
    open(toProductions([
      show({ key: 'a', time: '17:00', seatsLeft: 2, listingSoldOut: true }), show({ key: 'b', time: '20:00', seatsLeft: 2, listingSoldOut: false }),
    ])[0])
    expect(document.querySelectorAll('.date__contested')).toHaveLength(1)
    expect(nights()[0].textContent).toMatch(/2 left.*venue says sold out/)
    expect(nights().every((n) => !n.disabled)).toBe(true)
  })
})

describe('what you can do', () => {
  it('keeps the first night there are tickets for', () => {
    const onKeep = vi.fn()
    open(toProductions([show({ key: 'a', ticketState: 'sold-out' }), show({ key: 'b', date: '2026-10-30' })])[0], { onKeep })
    fireEvent.click(screen.getByRole('button', { name: 'Keep in Wanderlist' }))
    expect(onKeep.mock.calls[0][0].date).toBe('2026-10-30')
  })

  it('offers to watch when nothing is left', () => {
    const onWatch = vi.fn()
    open(toProductions([show({ ticketState: 'sold-out' })])[0], { onWatch })
    expect(screen.queryByRole('button', { name: 'Keep in Wanderlist' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Watch for tickets' }))
    expect(onWatch).toHaveBeenCalledTimes(1)
  })

  it('has a way off the watchlist once the show is back on sale (§9.64)', () => {
    // The watch outlives the sell-out that started it, so a returned show shows Keep, and used to
    // show no way to stop watching. The mark was stuck.
    const onWatch = vi.fn()
    open(toProductions([show()])[0], { onWatch, watching: true })
    expect(screen.getByRole('button', { name: 'Keep in Wanderlist' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Watching/ }))
    expect(onWatch).toHaveBeenCalledTimes(1)
  })

  it('opens the entry itself once it is in Wanderlist, and Radar-B’s own page when it is there', () => {
    const p = { ...toProductions([show()])[0], saved: true, savedDates: new Set(['2026-09-27']) }
    open(p, { savedId: '4f6b2a5e-0c1d-4a6e-9b1a-2f3c4d5e6f70', radar: { id: 'r 1', good: true } })
    expect(screen.getByRole('link', { name: 'Open in Wanderlist' }).getAttribute('href')).toContain('wanderlist-react.html')
    expect(screen.getByRole('link', { name: 'recommended' }).getAttribute('href')).toBe('/radar-b-react.html#/at?event=r+1')
  })

  it('hides, brings back, and closes', () => {
    const onHide = vi.fn(); const onClose = vi.fn()
    open(toProductions([show()])[0], { onHide, onClose, hidden: true })
    fireEvent.click(screen.getByRole('button', { name: 'Bring back' }))
    expect(onHide).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })
})
