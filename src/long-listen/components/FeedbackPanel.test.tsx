// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from '../App'
import type { CuratorClient } from '../curation/api'
import { Journey } from '../curation/journey'
import { demoCurator } from '../dev/demoCurator'
import type { Feedback } from '../domain/types'
import { Repo, memoryStore } from '../store/repo'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  localStorage.setItem('long-listen:settings', JSON.stringify({ anthropicKey: '' }))
})
afterEach(cleanup)

const plain = (): CuratorClient => { const demo = demoCurator(); return { call: (op, payload) => demo.call(op, payload) } }

/** La mer, heard, with these said of it, on its programme's page. */
async function heard(said: (ids: { recordingId: string; workId: string }) => Partial<Feedback>[]) {
  const repo = new Repo(memoryStore())
  const j = new Journey(repo, plain())
  const p = await j.choose((await j.ensureWeek()).optionIds[0])
  const item = p.sections[0].items[0]
  await j.markListening(item, 'heard', p.id)
  await repo.feedback.putMany(said(item).map((f, i) => ({ id: `f${i}`, at: `2026-12-2${i}T20:00:00Z`, target: { type: 'recording', id: item.recordingId }, programmeId: p.id, ...f })))
  window.location.hash = `#/p/${p.id}`
  render(<App repo={repo} curator={plain()} />)
  const row = await screen.findByRole('region', { name: 'Your listening: La mer' }, { timeout: 4000 })
  return { repo, item, row: within(row) }
}
const edit = (row: ReturnType<typeof within>) => fireEvent.click(row.getByRole('button', { name: 'Edit what you said: This recording' }))
const lit = (el: HTMLElement) => el.getAttribute('aria-checked') === 'true'

describe('what was said of a work heard, and its Edit (1 January 2027)', () => {
  it('shows all of it: the reaction, the wish for more and every note', async () => {
    const { row } = await heard(() => [{ reaction: 'loved', more: 'yes', note: 'the low horns' }, { note: 'the close' }])
    expect(row.getByText(/Loved it · More like this/)).toBeTruthy()
    expect(row.getByText('the low horns')).toBeTruthy()
    expect(row.getByText('the close')).toBeTruthy()
  }, 15000)

  it('"Add a thought" asks only what hasn’t been answered, and asks it all of the work itself', async () => {
    const { repo, item, row } = await heard(() => [{ reaction: 'loved' }])
    fireEvent.click(row.getByRole('button', { name: 'Add a thought' }))
    expect(row.queryByRole('radiogroup', { name: 'How did this land?' })).toBeNull()
    expect(row.getByRole('radiogroup', { name: 'Want more of this?' })).toBeTruthy()
    fireEvent.click(row.getByRole('radio', { name: 'The work itself' }))
    expect(row.getByRole('radiogroup', { name: 'How did this land?' })).toBeTruthy()
    fireEvent.click(row.getByRole('radio', { name: 'This recording' }))
    fireEvent.change(row.getByLabelText('What stayed with you?'), { target: { value: 'the sea at dawn' } })
    fireEvent.click(row.getByRole('button', { name: 'Keep this' }))
    await row.findByText('the sea at dawn')
    expect(row.getByText(/Loved it/)).toBeTruthy()
    const all = await repo.feedback.all()
    expect(all).toHaveLength(2)
    expect(all.find((f) => f.note)).toMatchObject({ target: { type: 'recording', id: item.recordingId }, note: 'the sea at dawn' })
  }, 15000)

  it('opens everything for editing at once, and keeps an older note’s correction on that note', async () => {
    const { repo, row } = await heard(() => [{ reaction: 'liked', more: 'maybe', note: 'teh horns' }, { note: 'the close' }])
    edit(row)
    const form = within(row.getByRole('group', { name: 'Edit what you said: This recording' }))
    expect(lit(form.getByRole('radio', { name: 'Liked it' }))).toBe(true)
    expect(lit(form.getByRole('radio', { name: 'Maybe' }))).toBe(true)
    // One form at a time.
    expect(row.queryByRole('button', { name: 'Add a thought' })).toBeNull()
    fireEvent.change(form.getByLabelText('Your note, 1 of 2'), { target: { value: 'the horns' } })
    fireEvent.click(form.getByRole('radio', { name: 'Loved it' }))
    fireEvent.click(form.getByRole('radio', { name: 'More like this' }))
    fireEvent.click(form.getByRole('button', { name: 'Keep the changes' }))
    await row.findByText(/Loved it · More like this/)
    expect(row.getByText('the horns')).toBeTruthy()
    const all = await repo.feedback.all()
    expect(all.find((f) => f.id === 'f0')).toMatchObject({ note: 'the horns', reaction: 'liked' })
    expect(all.find((f) => f.id === 'f1')).toMatchObject({ note: 'the close' })
    expect(all).toHaveLength(3)
  }, 15000)

  it('takes a reaction back with a second tap, and says what becomes of a note left empty', async () => {
    const { repo, row } = await heard(() => [{ reaction: 'loved', note: 'the horns' }, { note: 'the close' }])
    edit(row)
    const form = within(row.getByRole('group', { name: 'Edit what you said: This recording' }))
    fireEvent.click(form.getByRole('radio', { name: 'Loved it' }))
    expect(lit(form.getByRole('radio', { name: 'Loved it' }))).toBe(false)
    fireEvent.change(form.getByLabelText('Your note, 1 of 2'), { target: { value: '' } })
    expect(form.getByText('Left empty, this note is removed.')).toBeTruthy()
    fireEvent.click(form.getByRole('button', { name: 'Keep the changes' }))
    await waitFor(() => expect(row.queryByText(/Loved it/)).toBeNull())
    expect(row.getByText('the close')).toBeTruthy()
    expect((await repo.feedback.all()).map((f) => f.id)).toEqual(['f1'])
  }, 15000)

  it('Cancel changes nothing and hands the focus back to Edit', async () => {
    const { repo, row } = await heard(() => [{ reaction: 'loved' }])
    edit(row)
    fireEvent.click(row.getByRole('radio', { name: 'Not for me' }))
    fireEvent.click(row.getByRole('button', { name: 'Cancel' }))
    expect(row.getByText(/Loved it/)).toBeTruthy()
    expect(document.activeElement).toBe(row.getByRole('button', { name: 'Edit what you said: This recording' }))
    expect(await repo.feedback.all()).toHaveLength(1)
  }, 15000)

  it('doesn’t put the question again once it was answered of the work itself', async () => {
    const { row } = await heard(({ workId }) => [{ reaction: 'loved', target: { type: 'work', id: workId } }])
    expect(row.getByRole('button', { name: 'Add a thought' })).toBeTruthy()
    expect(row.queryByRole('button', { name: 'Keep this' })).toBeNull()
  }, 15000)
})
