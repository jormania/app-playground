// @vitest-environment happy-dom
// The detail view as a reader meets it: focus, the background, the calendar
// file, and where each detail came from. Demo mode (fixtures.js).
import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'
import { __resetBackToClose } from '../shared/useBackToClose'

beforeEach(() => {
  localStorage.clear()
  __resetBackToClose()
  window.history.replaceState(null, '')
})
afterEach(cleanup)

async function openCard(name) {
  render(<App />)
  await screen.findByRole('tab', { name: /Ce urmează/ })
  const heading = await screen.findByRole('heading', { name })
  const card = heading.querySelector('button')
  card.focus()
  await userEvent.click(card)
  return { card, dialog: await screen.findByRole('dialog') }
}

describe('the detail is a real modal dialog', () => {
  test('is labelled by the event name and takes focus on its heading', async () => {
    const { dialog } = await openCard(/Trio Nocturn/)
    const h1 = within(dialog).getByRole('heading', { level: 1 })
    expect(dialog.getAttribute('aria-labelledby')).toBe(h1.id)
    expect(document.activeElement).toBe(h1)
  })

  test('makes the stream behind it inert, and gives it back on close', async () => {
    const { card } = await openCard(/Trio Nocturn/)
    expect(document.querySelector('main.stream').hasAttribute('inert')).toBe(true)
    expect(document.querySelector('header.masthead').hasAttribute('inert')).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: /Înapoi/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.querySelector('main.stream').hasAttribute('inert')).toBe(false)
    expect(document.activeElement).toBe(card) // focus returns to the card that opened it
  })

  test('Escape closes it and focus returns to the card', async () => {
    const { card } = await openCard(/Trio Nocturn/)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(card)
  })

  test('the toast is announced', async () => {
    await openCard(/Trio Nocturn/)
    await userEvent.click(screen.getByRole('button', { name: /Ascunde/ }))
    expect((await screen.findByRole('status')).textContent).toMatch(/Ascuns/)
  })
})

describe('how to go comes before where it came from', () => {
  test('the ways to go are at the foot of the screen, outside the page that scrolls', async () => {
    const { dialog } = await openCard(/Trio Nocturn/)
    const foot = dialog.querySelector('.ct-pager')
    expect(foot.querySelectorAll('.ct-btn').length).toBeGreaterThan(0)
    expect(dialog.querySelector('.ct-over__in').contains(foot)).toBe(false)
    expect(dialog.querySelector('.ct-over__in .sources')).not.toBeNull()
  })
})

describe('add to calendar', () => {
  test('a dated, reported event offers a real .ics download', async () => {
    const { dialog } = await openCard(/Trio Nocturn/)
    const link = within(dialog).getByRole('link', { name: /Adaugă în calendar/ })
    expect(link.getAttribute('download')).toMatch(/trio-nocturn.*\.ics$/)
    const ics = decodeURIComponent(link.getAttribute('href').replace(/^data:text\/calendar;charset=utf-8,/, ''))
    expect(ics).toContain('SUMMARY:Trio Nocturn — jazz de improvizație')
    expect(ics).toContain('DTSTART;TZID=Europe/Bucharest:')
    expect(ics).toContain('T210000')
  })

  test('an uncertain event offers none', async () => {
    render(<App />)
    await userEvent.click((await screen.findByRole('heading', { name: /Cărturești Verona/ })).querySelector('button'))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByRole('link', { name: /Adaugă în calendar/ })).toBeNull()
  })
})

describe('field-level provenance', () => {
  test('a merged event says which record each detail came from, folded by default', async () => {
    const { dialog } = await openCard(/Lumină difuză/)
    const details = dialog.querySelector('details.fieldProv')
    expect(details).not.toBeNull()
    expect(details.open).toBe(false)
    // The confirmed row has three sources; its details are credited to all of
    // them as a compilation — never to Curatorial alone because it's listed first.
    expect(details.textContent).toContain('compilat din Curatorial, B365, Combinatul Fondului Plastic')
    expect(details.textContent).toContain('confirmat pe pagina evenimentului')
  })

  test('shown for a merge of two records, not for a single row — whose source list already says it', async () => {
    const { dialog } = await openCard(/Trio Nocturn/)
    // Trio Nocturn merges a Radar row with your Wanderlist entry: two records.
    expect(dialog.querySelector('details.fieldProv')).not.toBeNull()
    cleanup()
    localStorage.clear()
    __resetBackToClose()
    render(<App />)
    await userEvent.click((await screen.findByRole('heading', { name: /Cărturești Verona/ })).querySelector('button'))
    expect((await screen.findByRole('dialog')).querySelector('details.fieldProv')).toBeNull()
  })

  test('the complete source list is still there', async () => {
    const { dialog } = await openCard(/Lumină difuză/)
    const names = [...dialog.querySelectorAll('.sources .source a')].map((a) => a.textContent.trim())
    expect(names).toEqual(expect.arrayContaining(['Curatorial', 'B365', 'Combinatul Fondului Plastic', 'Buletin']))
  })
})
