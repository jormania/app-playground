// @vitest-environment happy-dom
// Going and Attended on an item's own page, tapped faster than Notion answers: the last tap wins, on screen and in
// Notion, and a change that isn't saved goes back and says so. Against a fake /api/notion that keeps one row.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'
import { __resetBackToClose } from '../shared/useBackToClose'

const row = (o) => ({ id: 'a', properties: {
  Name: { title: [{ plain_text: 'Expo', text: { content: 'Expo' } }] },
  Going: { checkbox: o.going }, Attended: { checkbox: o.attended }, ...(o.skipped === undefined ? {} : { Skipped: { checkbox: o.skipped } }), 'Planned Date': { date: { start: '2099-12-24' } },
} })

let server, patches, held, refuse, stale, unread
const wait = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })
/** Let the oldest waiting write through. */
const release = async () => { await waitFor(() => expect(held.length).toBeGreaterThan(0)); held.shift()(); await wait() }

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('wanderlist_token', 'secret_test')
  __resetBackToClose()
  window.history.replaceState(null, '')
  server = { going: false, attended: false }; patches = []; held = []; refuse = 0; stale = null; unread = false
  vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    const { method, body } = JSON.parse(init.body)
    const reply = (status, data) => ({ ok: status < 400, status, json: async () => data, headers: { get: () => null } })
    if (method !== 'PATCH') return unread ? reply(400, { message: 'No.' }) :  reply(200, { results: [row(stale ?? server)], has_more: false })
    await new Promise((r) => { held.push(r) })
    if (refuse) return reply(refuse, { message: 'No.' })
    for (const [name, v] of Object.entries(body.properties)) server = { ...server, [name.toLowerCase()]: v.checkbox }
    patches.push(Object.keys(body.properties).join())
    return reply(200, row(server))
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const button = (name) => screen.getByRole('button', { name })
const on = (name) => button(name).getAttribute('aria-pressed') === 'true'
async function openItem() {
  render(<App />)
  await userEvent.click((await screen.findByText('Expo', { selector: '.ct-open *' })).closest('button'))
  await screen.findByRole('button', { name: 'Going' })
}

test('three quick taps go to Notion in order, and the button never flips back meanwhile', async () => {
  await openItem()
  const seen = []
  for (let i = 0; i < 3; i++) { await userEvent.click(button('Going')); seen.push(on('Going')) }
  expect(seen).toEqual([true, false, true])
  expect(held.length).toBe(1) // one at a time
  for (let i = 0; i < 3; i++) { await release(); expect(on('Going')).toBe(true) }
  await wait(20)
  expect([patches.length, server.going, on('Going')]).toEqual([3, true, true])
})

test('a list read right after a write that still has the old row does not undo it', async () => {
  await openItem()
  stale = { going: false, attended: false }
  await userEvent.click(button('Going'))
  await release()
  await wait(20)
  expect(on('Going')).toBe(true)
})

test('nothing pops up for a toggle on the page, the line above says it', async () => {
  await openItem()
  await userEvent.click(button('Going'))
  expect(screen.queryByRole('status')).toBeNull()
  expect(document.querySelector('.ev-badges').textContent).toContain('going · ')
  await release()
  expect(screen.queryByRole('button', { name: 'Attended' })).toBeNull() // the day hasn't come
  await userEvent.click(button('Skip'))
  expect(document.querySelector('.ev-badges').textContent).toContain('skipped · ')
  await release()
  await userEvent.click(button('Skipped'))
  await release()
  await waitFor(() => button('Going'))
  expect(patches).toEqual(['Going', 'Skipped', 'Skipped'])
  expect(screen.queryByRole('status')).toBeNull()
})

test.each([['and the list can be read', false], ['and the list can’t be read either', true]])('changes Notion refuses go back to what is saved, however many were tapped, and say so: %s', async (_, down) => {
  await openItem()
  refuse = 404
  unread = down
  for (let i = 0; i < 3; i++) await userEvent.click(button('Going'))
  expect(on('Going')).toBe(true)
  for (let i = 0; i < 3; i++) await release()
  await waitFor(() => expect(on('Going')).toBe(false))
  expect([server.going, patches.length]).toEqual([false, 0])
  // Said by the buttons, since the note at the top of the page can be out of sight.
  expect(screen.getByRole('status').textContent).toBeTruthy()
})
