// @vitest-environment happy-dom
// An open delight, ported from Wanderlist's item view: Previous/Next (the bar, the arrow
// keys and a swipe) walk the list in the order it was opened from; Back returns to the
// list; the phone's Back keeps a new delight as a draft rather than losing it.
import { test, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'
import { __resetBackToClose } from '../shared/useBackToClose'
import { listDrafts } from './store.js'

// Without Web Animations the move is immediate (the motion is checked in a browser).
const animate = Element.prototype.animate
beforeEach(() => {
  Element.prototype.animate = undefined
  localStorage.clear()
  __resetBackToClose()
  window.history.replaceState(null, '')
})
afterEach(() => { Element.prototype.animate = animate; cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

async function openRow(i) {
  render(<App />)
  await screen.findAllByText(/./, { selector: '.row-title' })
  const titles = [...document.querySelectorAll('.row-title')].map(n => n.textContent)
  await userEvent.click(document.querySelectorAll('.entry-row')[i])
  return titles
}
const title = () => document.querySelector('.entry-view h1').textContent
const pager = () => screen.getByRole('navigation', { name: 'Other delights' })
async function browserBack() {
  await act(async () => { window.history.back(); await new Promise(r => setTimeout(r, 30)) })
}

test('the newest delight offers Next only, named, with its place in the list', async () => {
  const titles = await openRow(0)
  expect(title()).toBe(titles[0])
  const nav = pager()
  expect(within(nav).queryByRole('button', { name: /Previous/ })).toBeNull()
  expect(within(nav).getByRole('button', { name: new RegExp(`Next.*${titles[1].slice(0, 10)}`) })).toBeTruthy()
  expect(within(nav).getByLabelText(`Delight 1 of ${titles.length}`)).toBeTruthy()
})

test('Next and Previous walk the list; the title takes focus; Back returns to the list', async () => {
  const titles = await openRow(1)
  await userEvent.click(within(pager()).getByRole('button', { name: /Next/ }))
  expect(title()).toBe(titles[2])
  expect(document.activeElement).toBe(document.querySelector('.entry-view h1'))
  await userEvent.click(within(pager()).getByRole('button', { name: /Previous/ }))
  await userEvent.click(within(pager()).getByRole('button', { name: /Previous/ }))
  expect(title()).toBe(titles[0])
  await userEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(document.querySelector('.entry-view')).toBeNull()
  expect(document.querySelectorAll('.row-title').length).toBe(titles.length)
})

test('arrow keys and a touch swipe page as well', async () => {
  const titles = await openRow(0)
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  expect(title()).toBe(titles[1])
  const page = document.querySelector('.entry-view')
  fireEvent.pointerDown(page, { pointerId: 1, clientX: 300, clientY: 200, pointerType: 'touch', button: 0 })
  fireEvent.pointerMove(page, { pointerId: 1, clientX: 120, clientY: 205 })
  fireEvent.pointerUp(page, { pointerId: 1, clientX: 120, clientY: 205 })
  expect(title()).toBe(titles[2])
  fireEvent.keyDown(window, { key: 'ArrowLeft' })
  expect(title()).toBe(titles[1])
})

test('the body reads as paragraphs and People/Tags sit under their own labels', async () => {
  await openRow(1) // "a stranger holding the lift": one person, two tags
  expect(screen.getByRole('heading', { name: 'People' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Tags' })).toBeTruthy()
  expect(document.querySelectorAll('.entry-view .ev-body p').length).toBeGreaterThan(0)
})

test('the browser Back closes an open delight, and the masthead comes back with the list', async () => {
  await openRow(0)
  expect(document.querySelector('.masthead')).toBeNull()
  await browserBack()
  expect(document.querySelector('.entry-view')).toBeNull()
  expect(document.querySelector('.masthead')).not.toBeNull()
})

test('Cancel on a saved delight returns to it, not to the list', async () => {
  const titles = await openRow(0)
  await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(title()).toBe(titles[0])
})

test('the browser Back from a new delight keeps it as a draft, with no prompt', async () => {
  const confirm = vi.fn(() => true)
  vi.stubGlobal('confirm', confirm)
  render(<App />)
  await screen.findAllByText(/./, { selector: '.row-title' })
  await userEvent.click(screen.getByRole('button', { name: /Today/ }))
  await userEvent.type(screen.getByLabelText(/Entry/), 'the bus driver waved')
  await browserBack()
  expect(confirm).not.toHaveBeenCalled()
  expect(document.querySelector('.editor')).toBeNull()
  expect(listDrafts([]).some(d => d.entry === 'the bus driver waved')).toBe(true)
})
