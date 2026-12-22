// @vitest-environment happy-dom
// The feedback pass (2026-12-21): every action says what it did, in one status
// line, with Undo where it can be taken back; the masthead names its buttons; a
// first visit gets one card explaining the gestures.
import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'
import { __resetBackToClose } from '../shared/useBackToClose'

beforeEach(() => { localStorage.clear(); __resetBackToClose(); window.history.replaceState(null, '') })
afterEach(cleanup)

const status = () => document.querySelector('.toastRegion')

async function start() {
  render(<App />)
  await screen.findByRole('heading', { name: /Trio Nocturn/ })
}

describe('status line', () => {
  test('hiding names the event, and Undo brings it back by name', async () => {
    await start()
    await userEvent.click(screen.getByRole('heading', { name: /Lumin/ }).querySelector('button'))
    await userEvent.click(screen.getByRole('button', { name: /Ascunde/ }))
    expect(status().textContent).toMatch(/Ascuns.*Lumin/)
    await userEvent.click(within(status()).getByRole('button', { name: /Anulează/ }))
    await waitFor(() => expect(status().textContent).toMatch(/Adus înapoi: Lumin/))
    expect(screen.getByRole('heading', { name: /Lumin/ })).toBeTruthy()
  })

  test('clearing filters says so, and Undo puts them back', async () => {
    await start()
    await userEvent.click(screen.getByRole('button', { name: 'Filtre' }))
    const sheet = screen.getByRole('dialog')
    await userEvent.click(within(sheet).getByRole('button', { name: 'gratuit' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Gata' }))
    // The masthead button counts what's on.
    expect(screen.getByRole('button', { name: 'Filtre (1 active)' })).toBeTruthy()
    await userEvent.click(within(document.querySelector('.ct-narrow')).getByRole('button', { name: 'Șterge' }))
    expect(status().textContent).toMatch(/Filtre șterse/)
    expect(document.querySelector('.ct-narrow')).toBeNull()
    await userEvent.click(within(status()).getByRole('button', { name: /Anulează/ }))
    expect(document.querySelector('.ct-narrow').textContent).toMatch(/gratuit/)
  })

  test('the masthead refresh reports what it did', async () => {
    await start()
    await userEvent.click(screen.getByRole('button', { name: 'Reîmprospătează' }))
    await waitFor(() => expect(status().textContent).toMatch(/Reîncărcat \(mod demo\)/))
  })
})

describe('first visit', () => {
  test('a card explains the gestures, once', async () => {
    await start()
    const card = screen.getByRole('region', { name: 'Cum se folosește' })
    expect(card.textContent).toMatch(/Glisează la stânga/)
    await userEvent.click(within(card).getByRole('button', { name: 'Am înțeles' }))
    expect(screen.queryByRole('region', { name: 'Cum se folosește' })).toBeNull()
    cleanup()
    await start()
    expect(screen.queryByRole('region', { name: 'Cum se folosește' })).toBeNull()
  })
})

describe('masthead labels', () => {
  test('every masthead control has a name, and ⋯ leads to the guide and Settings', async () => {
    await start()
    for (const name of ['Caută evenimente noi în oraș', 'Caută', 'Filtre', 'Mai multe']) expect(screen.getByRole('button', { name })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Mai multe' }))
    const menu = screen.getByRole('menu')
    expect(within(menu).getAllByRole('menuitem').map((i) => i.textContent).slice(-2)).toEqual(['Cum funcționează', 'Setări'])
  })
})
