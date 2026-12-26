// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'
import { enterRoom } from '../app/room'
import { statsSeed } from '../dev/statsSeed'
import type { StatsInput } from '../domain/stats'
import { Repo, memoryStore } from '../store/repo'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T12:00:00Z') })
  localStorage.clear()
  sessionStorage.clear()
  localStorage.setItem('long-listen:settings', JSON.stringify({ anthropicKey: '' }))
  enterRoom('journal')
  window.location.hash = '#/stats'
})
afterEach(() => { cleanup(); vi.useRealTimers() })

async function filled(room: 'journal' | 'side'): Promise<Repo> {
  const repo = new Repo(memoryStore())
  const data = statsSeed(room)
  for (const k of Object.keys(data) as (keyof StatsInput)[]) for (const v of data[k]) await (repo[k] as { put(v: unknown): Promise<void> }).put(v)
  return repo
}
const open = async (name: string) => userEvent.click(await screen.findByRole('button', { name }))

describe('the stats page', () => {
  it('is reached from the masthead’s icon, with no link back of its own: Back does that (26 December 2026)', async () => {
    window.location.hash = '#/journal'
    render(<App repo={await filled('journal')} />)
    await userEvent.click(await screen.findByRole('link', { name: 'Stats' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Your listening, looked back on' })).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Back' })).toBeNull()
    expect(await screen.findByRole('region', { name: 'Works worth keeping' })).toBeTruthy()
  }, 20000)

  it('says how it fills when nothing has been heard', async () => {
    render(<App repo={new Repo(memoryStore())} />)
    expect(await screen.findByText(/Nothing heard in this room yet/)).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Parts of the stats' })).toBeNull()
  }, 20000)

  it('keeps concerts to the main hall', async () => {
    const side = await filled('side')
    render(<App repo={await filled('journal')} sideRepo={side} />)
    await open('Concerts')
    expect(await screen.findByText('Heard live, not yet at home')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Side room' }))
    window.location.hash = '#/stats'
    // The room is the switch's to say, not the page's (26 December 2026): the side room's parts have no concerts.
    await waitFor(() => {
      const parts = screen.getByRole('navigation', { name: 'Parts of the stats' })
      expect(within(parts).getAllByRole('button').map((b) => b.textContent)).toEqual(['Overview', 'Listening', 'Taste', 'Missed'])
    }, { timeout: 4000 })
    expect(screen.queryByText('The side room')).toBeNull()
  }, 20000)

  it('names an eight-hour album once, apart, and asks nothing about it', async () => {
    enterRoom('side')
    render(<App repo={new Repo(memoryStore())} sideRepo={await filled('side')} />)
    await open('Missed')
    expect(await screen.findByText(/Richter’s Sleep, skipped .* runs longer than any sitting/)).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Sleep' })).toBeNull()
  }, 20000)

  it('takes a word on a work heard, there and then, and lets it go from the list', async () => {
    const repo = await filled('journal')
    render(<App repo={repo} />)
    const part = await screen.findByRole('region', { name: 'Heard, and nothing said yet' })
    const before = (await repo.feedback.all()).length
    expect(within(part).getByRole('link', { name: 'Sinfonietta' })).toBeTruthy()
    await userEvent.click(within(part).getAllByRole('button', { name: 'How did this land?' })[0])
    await userEvent.click(within(part).getByRole('radio', { name: 'Loved it' }))
    await userEvent.click(within(part).getByRole('button', { name: 'Keep this' }))
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Heard, and nothing said yet' })).queryByRole('link', { name: 'Sinfonietta' })).toBeNull())
    expect((await repo.feedback.all()).length).toBe(before + 1)
    expect(within(screen.getByRole('region', { name: 'Works worth keeping' })).getAllByText(/Loved it/).length).toBeGreaterThan(0)
  }, 20000)

  it('keeps a reason for a skip on the work, never on the recording, which would read as heard', async () => {
    const repo = await filled('journal')
    render(<App repo={repo} />)
    await open('Missed')
    const part = await screen.findByRole('region', { name: 'What you passed over' })
    await userEvent.click(within(part).getAllByRole('button', { name: 'What put you off?' })[0])
    expect(within(part).queryByRole('radio', { name: 'Loved it' })).toBeNull()
    await userEvent.click(within(part).getByRole('radio', { name: 'Not for me' }))
    await userEvent.click(within(part).getByRole('button', { name: 'Keep this' }))
    await waitFor(async () => expect((await repo.feedback.all()).find((f) => f.target.id === 'w-19')).toMatchObject({ target: { type: 'work' }, reaction: 'not-for-me' }))
  }, 20000)

  it('marks a skipped work as known, so it stops counting against anything', async () => {
    const repo = await filled('journal')
    render(<App repo={repo} />)
    await open('Missed')
    await userEvent.click((await screen.findAllByRole('button', { name: 'I knew it already' }))[0])
    expect(await screen.findByText(/^2 of the 5 skipped you knew already/)).toBeTruthy()
  }, 20000)

  it('sets a skip aside as the wrong evening, and says so', async () => {
    const repo = await filled('journal')
    render(<App repo={repo} />)
    await open('Missed')
    await userEvent.click((await screen.findAllByRole('button', { name: 'Not tonight' }))[0])
    expect(await screen.findByText(/^1 of the 5 skipped wasn’t for that evening/)).toBeTruthy()
    expect((await repo.feedback.all()).filter((f) => f.skip)).toEqual([expect.objectContaining({ skip: 'not-tonight', target: expect.objectContaining({ type: 'work' }) })])
  }, 20000)

  it('opens the Library on what is still to hear', async () => {
    render(<App repo={await filled('journal')} />)
    await open('Missed')
    await userEvent.click(await screen.findByRole('link', { name: 'See them all in the Library' }))
    expect((await screen.findByRole('radio', { name: 'Still to hear' })).getAttribute('aria-checked')).toBe('true')
    expect(screen.getAllByRole('link', { name: /Saariaho/ }).length).toBeGreaterThan(0)
  }, 20000)

  it('shows hours by week or by month, each column in words', async () => {
    render(<App repo={await filled('journal')} />)
    await open('Listening')
    expect(await screen.findByRole('group', { name: 'Listening week by week' })).toBeTruthy()
    await userEvent.click(screen.getByRole('radio', { name: 'Months' }))
    const months = await screen.findByRole('group', { name: 'Listening month by month' })
    expect(within(months).getAllByRole('button').map((b) => b.getAttribute('aria-label')?.split(':')[0])).toEqual(['Oct 2026', 'Nov 2026', 'This month so far'])
  }, 20000)
})
