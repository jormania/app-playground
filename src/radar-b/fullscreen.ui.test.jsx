// @vitest-environment happy-dom
// Full screen on tap is opt-in (Settings), off by default: a phone in a browser tab
// stays a normal page until asked, and switching it off leaves full screen at once.
import { test, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'

let request, exit
beforeEach(() => {
  localStorage.clear()
  // A phone in a browser tab, with the Fullscreen API.
  vi.spyOn(window, 'matchMedia').mockImplementation((q) => ({
    matches: q === '(pointer: coarse)' || q === '(display-mode: browser)',
    media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  }))
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true })
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, writable: true, value: null })
  request = vi.fn(() => { document.fullscreenElement = document.documentElement; return Promise.resolve() })
  exit = vi.fn(() => { document.fullscreenElement = null; return Promise.resolve() })
  document.documentElement.requestFullscreen = request
  document.exitFullscreen = exit
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

test('off by default: tapping around never enters full screen', async () => {
  render(<App />)
  await screen.findByRole('tab', { name: /Ce urmează/ })
  fireEvent.click(document.body)
  await userEvent.click(screen.getByRole('tab', { name: /Ce urmează/ }))
  expect(request).not.toHaveBeenCalled()
})

test('turned on in Settings it enters with that tap; turned off it leaves at once', async () => {
  render(<App />)
  await screen.findByRole('tab', { name: /Ce urmează/ })
  await userEvent.click(screen.getByRole('button', { name: 'Mai multe' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Setări' }))
  const toggle = screen.getByLabelText(/Ecran complet la atingere/)
  expect(toggle.checked).toBe(false)
  await userEvent.click(toggle)
  expect(request).toHaveBeenCalled() // that tap itself counts
  expect(JSON.parse(localStorage.getItem('radarb_prefs')).fullscreen).toBe(true)
  await userEvent.click(screen.getByLabelText(/Ecran complet la atingere/))
  expect(exit).toHaveBeenCalledTimes(1)
  request.mockClear()
  fireEvent.click(document.body)
  expect(request).not.toHaveBeenCalled()
})
