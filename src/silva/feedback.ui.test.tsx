// @vitest-environment happy-dom
// The feedback pass (2026-12-21), end to end in demo mode: an action answers in
// the status line, and its Undo really puts things back.
import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import { cleanup, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

beforeEach(() => { localStorage.clear() })
afterEach(cleanup)

const status = () => screen.getByRole('status')

describe('Silva status line', () => {
  it('keeping says where it went, and Undo sends it back to the Nursery', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: 'Nursery' }))
    const keeps = await screen.findAllByRole('button', { name: /^Keep/ })
    const before = keeps.length
    await user.click(keeps[0])
    await waitFor(() => expect(status().textContent).toMatch(/Kept — it is in the Forest now\./))
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Keep/ }).length).toBe(before - 1))
    await user.click(within(status()).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Keep/ }).length).toBe(before))
  })

  it('the settings button names itself', async () => {
    render(<App />)
    expect(await screen.findByRole('button', { name: 'Settings (Hearth)' })).toBeTruthy()
  })
})
