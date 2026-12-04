// @vitest-environment happy-dom
// Previous/Next from an open item: the pager at its foot, the arrow keys and a swipe
// all walk the list in the order it was opened from, and Back still goes to the list.
import { test, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'
import { __resetBackToClose } from '../shared/useBackToClose'

// Without Web Animations the move is immediate (the motion is checked in a browser).
const animate = Element.prototype.animate
afterEach(() => { Element.prototype.animate = animate })
beforeEach(() => {
  Element.prototype.animate = undefined
  localStorage.clear()
  __resetBackToClose()
  window.history.replaceState(null, '')
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

async function openRow(i) {
  render(<App />)
  await screen.findAllByText(/./, { selector: '.row-name' })
  const names = [...document.querySelectorAll('.row-name')].map(n => n.textContent)
  await userEvent.click(document.querySelectorAll('.row-name')[i].closest('button'))
  return names
}
const title = () => document.querySelector('.entry-view h1').textContent
const pager = () => screen.getByRole('navigation', { name: 'Other items' })

test('the first item offers Next only, named, with its place in the list', async () => {
  const names = await openRow(0)
  expect(title()).toBe(names[0])
  const nav = pager()
  expect(within(nav).queryByRole('button', { name: /Previous/ })).toBeNull()
  expect(within(nav).getByRole('button', { name: new RegExp(`Next.*${names[1].slice(0, 10)}`) })).toBeTruthy()
  expect(within(nav).getByLabelText(`Item 1 of ${names.length}`)).toBeTruthy()
})

test('Next and Previous walk the list; the title takes focus; Back returns to the list', async () => {
  const names = await openRow(1)
  await userEvent.click(within(pager()).getByRole('button', { name: /Next/ }))
  expect(title()).toBe(names[2])
  expect(document.activeElement).toBe(document.querySelector('.entry-view h1'))
  await userEvent.click(within(pager()).getByRole('button', { name: /Previous/ }))
  await userEvent.click(within(pager()).getByRole('button', { name: /Previous/ }))
  expect(title()).toBe(names[0])
  await userEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(document.querySelector('.entry-view')).toBeNull()
  expect(document.querySelectorAll('.row-name').length).toBe(names.length)
})

test('arrow keys and a touch swipe page as well', async () => {
  const names = await openRow(0)
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  expect(title()).toBe(names[1])
  const page = document.querySelector('.entry-view')
  fireEvent.pointerDown(page, { pointerId: 1, clientX: 300, clientY: 200, pointerType: 'touch', button: 0 })
  fireEvent.pointerMove(page, { pointerId: 1, clientX: 120, clientY: 205 })
  fireEvent.pointerUp(page, { pointerId: 1, clientX: 120, clientY: 205 })
  expect(title()).toBe(names[2])
  fireEvent.keyDown(window, { key: 'ArrowLeft' })
  expect(title()).toBe(names[1])
})
