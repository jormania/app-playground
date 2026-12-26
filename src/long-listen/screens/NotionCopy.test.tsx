// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '../App'
import { Repo, memoryStore } from '../store/repo'
import { demoCurator } from '../dev/demoCurator'
import { fakeNotion } from '../../shared/fakeNotion'
import { keepCopy, setDeviceFor } from '../notion/copy'

const PAGE = 'a'.repeat(32)
let N: ReturnType<typeof fakeNotion>
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  N = fakeNotion()
  N.blocks.set(PAGE, [])
  localStorage.setItem('long-listen:settings', JSON.stringify({ notionToken: 'ntn_all', notionPage: PAGE }))
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { body?: string }) => {
    if (String(url).startsWith('/api/notion-photo-proxy')) return new Response(await N.files.read(new URL(url, 'https://x').searchParams.get('url')!))
    if (String(url) !== '/api/notion') return new Response('{}', { status: 404 })
    return Response.json(await N.call(JSON.parse(init!.body!)))
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('a new device is offered the copy, and restores it after a question', async () => {
  const phone = new Repo(memoryStore())
  // Another device: its own id, not this browser's.
  setDeviceFor(phone, 'phone')
  await phone.weeks.put({ weekKey: '2026-W51', startsOn: '2026-12-14', endsOn: '2026-12-20', createdAt: '2026-12-14T00:00:00Z', optionIds: [], setAsideProgrammeIds: [], promptVersion: '1' } as never)
  await keepCopy(N.call, N.files, phone, PAGE, 'journal')
  N.writes.length = 0

  const laptop = new Repo(memoryStore())
  window.location.hash = '#/settings'
  render(<App repo={laptop} curator={demoCurator()} />)
  await screen.findByText(/with 1 week in the main hall/)
  expect(N.writes).toEqual([])
  fireEvent.click(screen.getByRole('button', { name: 'Restore the copy…' }))
  expect(await laptop.weeks.all()).toEqual([])
  fireEvent.click(await screen.findByRole('button', { name: 'Restore' }))
  await waitFor(async () => expect(await laptop.weeks.get('2026-W51')).toBeTruthy())
  await waitFor(() => expect(screen.queryByText('Waiting for you')).toBeNull())
  await screen.findByText(/Last copy saved/)
  expect(N.copies(PAGE)).toHaveLength(1)
})
