// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { LexiconProvider } from '../lib/lexiconContext'
import PlanRitual from './PlanRitual.jsx'
import { addDraft } from '../lib/drafts.js'

afterEach(cleanup)
beforeEach(() => localStorage.clear())

const monday = new Date(2026, 11, 7)
const base = {
  open: true, onClose: () => {}, weekStart: monday, weekStartKey: '2026-12-07', weekLabel: '7 – 13 Dec',
  carried: [], fromKey: '2026-12-07', distaffCount: 0, onRewarp: () => {}, onDrafts: () => {},
}
const ui = props => render(<LexiconProvider><PlanRitual {...base} {...props} /></LexiconProvider>)

describe('PlanRitual', () => {
  it('offers only what the week still lacks, and casts it', () => {
    const actions = { castRhythm: vi.fn(), castDraft: vi.fn() }
    const threads = [{ id: 's', title: 'Stretch', skein: 'Body', day: null, order: 0, done: false }]
    ui({ threads, rhythms: [{ skeinName: 'Body', days: [0, 2] }], actions })
    expect(screen.getByText(/2 threads to add/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add 2 threads' }))
    expect(actions.castRhythm).toHaveBeenCalledWith(monday)
    expect(screen.getByText('Added 2.')).toBeTruthy()
  })

  it('says a rhythm is already on the week when every instance is there', () => {
    const threads = ['2026-12-07', '2026-12-09'].map((day, i) => ({ id: 'x' + i, title: 'Stretch', skein: 'Body', day, order: 0, done: i === 0 }))
    ui({ threads, rhythms: [{ skeinName: 'Body', days: [0, 2] }], actions: {} })
    expect(screen.getByText('Already on the week.')).toBeTruthy()
  })

  it('lists drafts with how many threads each would add', () => {
    addDraft({ name: 'Studio week', items: [{ title: 'Paint', dayIndex: 1 }, { title: 'Swim', dayIndex: 0 }] })
    const threads = [{ id: 'a', title: 'Swim', skein: null, day: '2026-12-07', order: 0, done: false }]
    const actions = { castDraft: vi.fn() }
    ui({ threads, rhythms: [], actions })
    expect(screen.getByText('1 new')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Add 1 thread from “Studio week”/ }))
    expect(actions.castDraft).toHaveBeenCalled()
  })
})
