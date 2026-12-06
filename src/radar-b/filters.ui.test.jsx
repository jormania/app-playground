// @vitest-environment happy-dom
// Filters as a reader meets them: real labels on every chip, a live count, a
// visible summary once the sheet closes, and an empty lens that points elsewhere.
import { describe, test, expect, beforeEach, afterEach, vi, onTestFinished } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'
import { __resetBackToClose } from '../shared/useBackToClose'

beforeEach(() => { localStorage.clear(); __resetBackToClose(); window.history.replaceState(null, '') })
afterEach(cleanup)

async function openFilters() {
  render(<App />)
  await screen.findByRole('heading', { name: /Trio Nocturn/ })
  await userEvent.click(screen.getByRole('button', { name: 'Filtre' }))
  return screen.getByRole('dialog')
}

describe('the filter sheet', () => {
  test('no chip shows a raw i18n key', async () => {
    const sheet = await openFilters()
    const labels = within(sheet).getAllByRole('button').map((b) => b.textContent)
    expect(labels.some((l) => /\b(signal|category|area)\./.test(l))).toBe(false)
  })

  test('says how many events the filters leave in this lens, live', async () => {
    // "Azi" holds only what is still ahead today: late in the evening a single (free)
    // event can be left, and the free filter then changes nothing. Read it at noon.
    const noon = new Date(); noon.setHours(12, 0, 0, 0)
    vi.useFakeTimers({ now: noon, toFake: ['Date'] })
    onTestFinished(() => vi.useRealTimers())
    const sheet = await openFilters()
    const count = () => sheet.querySelector('.filterCount').textContent
    const before = count()
    expect(before).toMatch(/în „Azi” cu aceste filtre/)
    await userEvent.click(within(sheet).getByRole('button', { name: 'gratuit' }))
    expect(count()).not.toBe(before)
  })

  test('choosing "for kids" explains that a missing tag is not a no', async () => {
    const sheet = await openFilters()
    const kids = within(sheet).getAllByRole('button').find((b) => /copii|familie/i.test(b.textContent))
    expect(kids).toBeTruthy()
    await userEvent.click(kids)
    expect(sheet.textContent).toMatch(/lipsa semnalului nu înseamnă că nu e potrivit/)
  })
})

describe('after the sheet closes', () => {
  test('a filter bar says what is on, and clears it', async () => {
    const sheet = await openFilters()
    await userEvent.click(within(sheet).getByRole('button', { name: 'gratuit' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Gata' }))
    const bar = document.querySelector('.filterBar')
    expect(bar.textContent).toMatch(/Filtre:.*gratuit/)
    await userEvent.click(within(bar).getByRole('button', { name: 'Șterge filtrele' }))
    expect(document.querySelector('.filterBar')).toBeNull()
  })

  test('a search with nothing in this lens points to the lenses that do have it', async () => {
    render(<App />)
    await screen.findByRole('heading', { name: /Trio Nocturn/ })
    await userEvent.click(screen.getByRole('button', { name: 'Caută' }))
    // The tour is nine days out on any weekday: never in "Azi", always in "Mai
    // încolo". The Cărturești launch used here sits "this week", which on a
    // Sunday (the week's last day) is today, so the lens wasn't empty.
    await userEvent.type(screen.getByPlaceholderText(/./), 'Botanică')
    const empty = document.querySelector('.emptyLenses')
    expect(empty).not.toBeNull()
    expect(within(empty).getAllByRole('button').some((b) => /Mai încolo/.test(b.textContent))).toBe(true)
  })
})
