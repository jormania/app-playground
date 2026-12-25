// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, it, expect } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { Repo, memoryStore } from './store/repo'
import { demoCurator } from './dev/demoCurator'
import { CuratorUnavailable, type CuratorClient } from './curation/api'

beforeEach(() => {
  localStorage.clear()
  // The trail, the open folds and kept searches live for the tab: one test's must not reach the next.
  sessionStorage.clear()
  // A key, as a listener would have: every curator request is offered only with one
  // (the demo curator below answers in Claude's place; the key is never sent).
  localStorage.setItem('long-listen:settings', JSON.stringify({ anthropicKey: 'sk-ant-api03-test' }))
  window.location.hash = '#/'
})
afterEach(cleanup)

// The demo curator's canned answers stand in for Claude; the store is memory.
const curator = (): CuratorClient => {
  const demo = demoCurator()
  return { call: (op, payload) => demo.call(op, payload) }
}

describe('The Long Listen', () => {
  it('goes from three directions to a programme with named recordings', async () => {
    const repo = new Repo(memoryStore())
    await repo.savePreferences({ ...(await repo.preferences()), pairs: true }) // side-by-side pairs are opt-in
    render(<App repo={repo} curator={curator()} />)
    expect(await screen.findByText('Three directions for the week', {}, { timeout: 4000 })).toBeTruthy()
    const choose = screen.getAllByRole('button', { name: 'Take this direction →' })
    expect(choose).toHaveLength(3)

    await userEvent.click(choose[0])
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/p\//), { timeout: 4000 })
    expect(await screen.findByRole('heading', { name: 'La mer' }, { timeout: 4000 })).toBeTruthy()
    // Each performer under their role: never one run-on name.
    // Performers as a programme prints them: name first, the role after (none for an orchestra).
    expect(document.body.textContent).toContain('Pierre Boulez conductor')
    expect(document.body.textContent).toContain('The Cleveland Orchestra')
    expect(screen.getByText('Same work, two perspectives')).toBeTruthy()

    // The other two directions are kept open, not discarded.
    const options = await repo.options.all()
    expect(options.filter((o) => o.status === 'open')).toHaveLength(2)
  }, 15000)

  it('never shows a streak, a score or a statistic', async () => {
    render(<App repo={new Repo(memoryStore())} curator={curator()} />)
    await screen.findByText('Three directions for the week', {}, { timeout: 4000 })
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/streak|points|badge|minutes listened|days listened|%|level \d|xp\b/i)
  })

  it('asks for three other directions and keeps the first three open', async () => {
    const repo = new Repo(memoryStore())
    render(<App repo={repo} curator={curator()} />)
    await screen.findByText('Three directions for the week', {}, { timeout: 4000 })
    // The card opens on its field, then the same button asks.
    await userEvent.click(screen.getByRole('button', { name: 'Ask for three others' }))
    await userEvent.type(screen.getByLabelText(/What are you in the mood for/), 'Something quieter')
    await userEvent.click(screen.getByRole('button', { name: 'Ask for three others' }))
    await waitFor(async () => expect((await repo.options.all()).filter((o) => o.status === 'open')).toHaveLength(3), { timeout: 4000 })
  }, 15000)

  it('fills the journal and the library once a week has been listened to', async () => {
    const repo = new Repo(memoryStore())
    render(<App repo={repo} curator={curator()} />)
    await screen.findByText('Three directions for the week', {}, { timeout: 4000 })
    await userEvent.click(screen.getAllByRole('button', { name: 'Take this direction →' })[0])
    await screen.findByRole('heading', { name: 'La mer' }, { timeout: 4000 })
    await userEvent.click(screen.getAllByRole('radio', { name: 'Heard' })[0])

    window.location.hash = '#/journal'
    expect(await screen.findByText('The weeks so far')).toBeTruthy()
    expect(await screen.findByRole('link', { name: 'The orchestra becomes colour' })).toBeTruthy()
    // The week under way stops at its head, marked still going: This week holds the rest (25 December 2026).
    expect(screen.getByText('still going')).toBeTruthy()
    expect(screen.queryAllByText(/left open/)).toHaveLength(0)

    window.location.hash = '#/library'
    expect(await screen.findByText('Everything met so far')).toBeTruthy()
    expect(await screen.findByRole('heading', { name: 'Claude Debussy' })).toBeTruthy()
    await userEvent.type(screen.getByLabelText('Search the library'), 'monteux')
    expect(screen.queryByRole('heading', { name: 'Claude Debussy' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Maurice Ravel' })).toBeTruthy()
  }, 20000)

  it('asks why a work was skipped where it stood, though the work itself steps out of the page', async () => {
    const repo = new Repo(memoryStore())
    render(<App repo={repo} curator={curator()} />)
    await screen.findByText('Three directions for the week', {}, { timeout: 4000 })
    await userEvent.click(screen.getAllByRole('button', { name: 'Take this direction →' })[0])
    await screen.findByRole('heading', { name: 'La mer' }, { timeout: 4000 })
    await userEvent.click(screen.getAllByRole('radio', { name: 'Skipped' })[0])

    const asked = await screen.findByRole('complementary', { name: 'Skipped: La mer' })
    expect(screen.queryByRole('heading', { name: 'La mer' })).toBeNull()
    await userEvent.click(within(asked).getByText('Not tonight'))
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Skipped: La mer' })).toBeNull())
    expect((await repo.feedback.all()).map((f) => [f.target.type, f.skip])).toEqual([['work', 'not-tonight']])

    // Shown again, the work keeps the reason, and a second tap takes it back.
    await userEvent.click(screen.getByRole('button', { name: 'Show' }))
    await screen.findByRole('heading', { name: 'La mer' })
    // Never owed: a skip can be left without a word.
    await userEvent.click(screen.getByRole('button', { name: 'Hide again' }))
    await userEvent.click(screen.getAllByRole('radio', { name: 'Skipped' })[0])
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }))
    await waitFor(() => expect(screen.queryByText('Why did you skip it?')).toBeNull())
    expect(await repo.feedback.all()).toHaveLength(1)
  }, 20000)

  it('settings offers each connection with a test, and preferences', async () => {
    window.location.hash = '#/settings'
    localStorage.setItem('long-listen:settings', JSON.stringify({ anthropicKey: 'sk-ant-api03-test' }))
    render(<App repo={new Repo(memoryStore())} curator={curator()} />)
    // The key it used to keep for itself is found, and there is nothing to type.
    expect(await screen.findByRole('link', { name: 'Manage it in the Cabinet' })).toBeTruthy()
    expect(screen.getByLabelText('Spotify Client ID')).toBeTruthy()
    expect(screen.getByLabelText('Notion token')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Test and connect' })).toBeTruthy()
    expect(screen.getByText('Your week of listening')).toBeTruthy()
    expect(screen.getByRole('radiogroup', { name: 'How widely a week ranges' })).toBeTruthy()
    expect(screen.getByText('Same work, two perspectives')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Start again from nothing…' })).toBeTruthy()
  })

  it('holds no side-by-side pair unless the listener asked for one', async () => {
    render(<App repo={new Repo(memoryStore())} curator={curator()} />)
    await screen.findByText('Three directions for the week', {}, { timeout: 4000 })
    await userEvent.click(screen.getAllByRole('button', { name: 'Take this direction →' })[0])
    await screen.findByRole('heading', { name: 'La mer' }, { timeout: 4000 })
    expect(screen.queryByText('Same work, two perspectives')).toBeNull()
  }, 15000)

  it('starts again from nothing, keeping the listener’s settings', async () => {
    const repo = new Repo(memoryStore())
    await repo.savePreferences({ ...(await repo.preferences()), breadth: 5 })
    await repo.saveTaste({ observations: [], questions: [], notesToCurator: 'I know Brahms well.', updatedAt: 'x' })
    await repo.themes.put({ id: 't', title: 'T', summary: '', firstIntroduced: '2026-W41', explorationIds: [], openQuestions: [], adjacentTopics: [], nextDirections: [], updatedAt: 'x' })
    await repo.freshStart()
    expect(await repo.themes.all()).toEqual([])
    expect((await repo.taste()).notesToCurator).toBe('')
    expect((await repo.preferences()).breadth).toBe(5)
  })

  it('explains, without a stack trace, when the curator is locked', async () => {
    const locked: CuratorClient = { call: () => Promise.reject(new CuratorUnavailable('locked', 'The curator needs your Anthropic key — add it in Settings, then test it.')) }
    render(<App repo={new Repo(memoryStore())} curator={locked} />)
    // The first screen anyone sees without a key: what the app is, and what to set up — no error, no stack trace.
    expect(await screen.findByText('A curator for orchestral music')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open Settings' }).getAttribute('href')).toBe('#/settings')
    expect(document.body.textContent).not.toMatch(/Error|at \w+ \(/)
  })
})
