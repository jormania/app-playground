// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, it, expect } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { Repo, memoryStore } from './store/repo'
import { demoCurator } from './dev/demoCurator'
import type { CuratorClient } from './curation/api'
import { enterRoom } from './app/room'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  localStorage.setItem('long-listen:settings', JSON.stringify({ anthropicKey: 'sk-ant-api03-test' }))
  enterRoom('journal')
  window.location.hash = '#/'
})
afterEach(cleanup)

function curator(): CuratorClient & { lines: (string | undefined)[] } {
  const demo = demoCurator()
  const lines: (string | undefined)[] = []
  return { lines, call: (op, payload) => { lines.push((payload as { line?: string })?.line); return demo.call(op, payload) } }
}

describe('the switch between the two rooms', () => {
  it('turns the whole app into the side room and back, each room where it was left', async () => {
    const journal = new Repo(memoryStore())
    const side = new Repo(memoryStore())
    const c = curator()
    render(<App repo={journal} sideRepo={side} curator={c} />)
    await screen.findByText('Three directions for the week', {}, { timeout: 4000 })
    expect(document.documentElement.dataset.line).toBe('journal')
    expect(screen.getByRole('button', { name: 'Main hall' }).getAttribute('aria-pressed')).toBe('true')
    await userEvent.click(screen.getAllByRole('button', { name: 'Take this direction →' })[0])
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/p\//), { timeout: 4000 })
    const journalPage = window.location.hash
    const journalProgramme = (await journal.weeks.all())[0].programmeId

    // Into the side room: its own palette and mark, its own first week, asked of the curator in its line.
    await userEvent.click(screen.getByRole('button', { name: 'Side room' }))
    await screen.findByText('Three directions for the week', {}, { timeout: 4000 })
    expect(document.documentElement.dataset.line).toBe('side')
    expect(window.location.hash).toBe('#/')
    expect(screen.getByRole('link', { name: 'The Long Listen, the side room' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Side room' }).getAttribute('aria-pressed')).toBe('true')
    await waitFor(() => expect(c.lines).toContain('side'))
    expect((await side.weeks.all())).toHaveLength(1)
    expect((await side.weeks.all())[0].programmeId).toBeUndefined()
    // Nothing of the journal's in it: its options are the side room's own.
    expect((await side.options.all()).length).toBe(3)
    expect((await journal.weeks.all())[0].programmeId).toBe(journalProgramme)

    // Back to the journal: the programme it was left on, nothing lost.
    await userEvent.click(screen.getByRole('button', { name: 'Main hall' }))
    await waitFor(() => expect(window.location.hash).toBe(journalPage))
    expect(document.documentElement.dataset.line).toBe('journal')
    expect(await screen.findByRole('heading', { name: 'La mer' }, { timeout: 4000 })).toBeTruthy()
    expect(localStorage.getItem('long-listen:room')).toBe('"journal"')
  }, 20000)

  it('opens a link to the other room’s programme in that room', async () => {
    const journal = new Repo(memoryStore())
    const side = new Repo(memoryStore())
    render(<App repo={journal} sideRepo={side} curator={curator()} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Side room' }))
    await screen.findByText('Three directions for the week', {}, { timeout: 4000 })
    await userEvent.click(screen.getAllByRole('button', { name: 'Take this direction →' })[0])
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/p\//), { timeout: 4000 })
    const sidePage = window.location.hash
    await userEvent.click(screen.getByRole('button', { name: 'Main hall' }))
    await waitFor(() => expect(document.documentElement.dataset.line).toBe('journal'))
    // A side-room link opened from the journal: the app turns to the side room, on that page.
    window.location.hash = sidePage
    await waitFor(() => expect(document.documentElement.dataset.line).toBe('side'), { timeout: 4000 })
    expect(window.location.hash).toBe(sidePage)
    expect(await screen.findByRole('heading', { name: 'The Blue Notebooks' }, { timeout: 4000 })).toBeTruthy()
  }, 20000)

  it('keeps concerts and the season in review to the journal', async () => {
    const journal = new Repo(memoryStore())
    render(<App repo={journal} curator={curator()} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Side room' }))
    window.location.hash = '#/journal'
    await screen.findByText('The weeks so far', {}, { timeout: 4000 })
    expect(screen.queryByText('All concerts')).toBeNull()
    window.location.hash = '#/concerts'
    await waitFor(() => expect(document.documentElement.dataset.line).toBe('journal'), { timeout: 4000 })
  }, 20000)
})
