// @vitest-environment happy-dom
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import laws from './data/laws.json'
import { getTodayKey } from './lib/rotation'
import { neighbours } from './lib/record'
import { ThemeProvider } from './lib/themeContext'
import App from './App'

const LAW = laws[2]
const set = (key, value) => localStorage.setItem(`lawofday:${key}`, JSON.stringify(value))
const open = () => render(<ThemeProvider><App /></ThemeProvider>)

beforeEach(() => {
  localStorage.clear()
  window.scrollTo = vi.fn()
  set('season', { order: [LAW.id, ...laws.map((l) => l.id).filter((id) => id !== LAW.id)], position: 0 })
  set('lastShownDate', getTodayKey())
})
afterEach(cleanup)

describe('Law of the Day', () => {
  it('names a miss without hiding what was picked, and keeps the law readable all day', () => {
    open()
    const options = screen.getAllByRole('listitem').map((li) => within(li).getByRole('button'))
    expect(options).toHaveLength(4)
    // Nothing on the question gives the family or the explanation away.
    expect(screen.queryByText('Concealment')).toBeNull()
    const wrong = options.find((b) => b.textContent !== LAW.lawTitle)
    const picked = wrong.textContent
    fireEvent.click(wrong)

    expect(screen.getByText('Not quite')).toBeTruthy()
    expect(screen.getByRole('heading', { name: LAW.lawTitle })).toBeTruthy()
    expect(screen.getByText(`You said: ${picked}`)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText(/not quite today/)).toBeTruthy()
    expect(screen.getByText(LAW.explanationText)).toBeTruthy()

    cleanup()
    open()
    expect(screen.getByText(LAW.explanationText)).toBeTruthy()
    expect(screen.getByRole('img', { name: '1 of 48 laws met' })).toBeTruthy()
  })

  it('opens a met law from the record, and no other', () => {
    set('history', { [LAW.id]: { correctCount: 1, incorrectCount: 1, lastAnsweredCorrect: true, lastAnsweredDate: getTodayKey() } })
    set('lastAnsweredDate', getTodayKey())
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Open the record' }))
    expect(screen.getByRole('button', { name: 'Law 1, not met yet' }).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: `Law 3: ${LAW.lawTitle}, named` }))
    expect(screen.getByText('Law 3 · right 1 of 2 times')).toBeTruthy()
  })

  it('changes the difficulty beside the question, and in Settings', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: /^Difficulty: Standard/ }))
    expect(localStorage.getItem('lawofday:difficulty')).toBe('"complex"')
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('radio', { name: 'Complex' }).getAttribute('aria-checked')).toBe('true')
  })
})

describe('neighbours', () => {
  it('puts the law’s own family first', () => {
    for (const law of laws) {
      const [first, second] = neighbours(law, laws)
      expect(second.id).not.toBe(law.id)
      if (second.family === law.family) expect(first.family).toBe(law.family)
    }
  })
})
