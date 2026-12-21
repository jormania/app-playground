// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { LexiconProvider } from '../lib/lexiconContext'
import DraftsModal from './DraftsModal.jsx'
import { addDraft, loadDrafts } from '../lib/drafts.js'

afterEach(cleanup)
beforeEach(() => localStorage.clear())

const monday = new Date(2026, 11, 21)
const base = { open: true, onClose: () => {}, weekStart: monday, weekLabel: '21 – 27 Dec', rhythmSkeinNames: new Set() }
const ui = props => render(<LexiconProvider><DraftsModal {...base} {...props} /></LexiconProvider>)
const draft = () => addDraft({ name: 'Work week', items: [
  { title: 'Report', skein: 'Work', dayIndex: 0, order: 0 },
  { title: 'Review', skein: 'Work', dayIndex: 2, order: 1000 },
] })

describe('DraftsModal', () => {
  it('says how many threads a draft will add, and adds them', () => {
    const d = draft()
    const onUse = vi.fn()
    ui({ threads: [], onUse })
    fireEvent.click(screen.getByRole('button', { name: 'Add 2 threads to this week' }))
    expect(onUse).toHaveBeenCalledWith(expect.objectContaining({ id: d.id }))
  })

  it('counts only what is missing, and says so when nothing is', () => {
    draft()
    const one = [{ id: 'a', title: 'Report', skein: 'Work', day: '2026-12-21', order: 0, done: false }]
    ui({ threads: one, onUse: () => {} })
    expect(screen.getByRole('button', { name: 'Add 1 thread to this week' })).toBeTruthy()
    expect(screen.getByText('1 already there, skipped')).toBeTruthy()
    cleanup()
    const both = [...one, { id: 'b', title: 'Review', skein: 'Work', day: '2026-12-23', order: 0, done: false }]
    ui({ threads: both, onUse: () => {} })
    const btn = screen.getByRole('button', { name: 'Already on this week' })
    expect(btn.disabled).toBe(true)
  })

  it('keeps repeat, rename and delete in the draft menu, not as bare icons', () => {
    draft()
    ui({ threads: [], onUse: () => {} })
    expect(screen.queryByText('⟳')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /More for Work week/ }))
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /every/i }))
    expect(loadDrafts()[0].repeat).toBe(true)
  })

  it('saves the week shown, named after it by default', () => {
    const threads = [{ id: 'a', title: 'Swim', skein: null, day: '2026-12-22', order: 0, done: false }]
    ui({ threads, onUse: () => {} })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(loadDrafts()[0]).toMatchObject({ name: 'Week of 21 – 27 Dec', items: [expect.objectContaining({ title: 'Swim', dayIndex: 1 })] })
  })
})
