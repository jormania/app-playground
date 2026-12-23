// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '../App'
import { demoCurator } from '../dev/demoCurator'
import type { ListeningEvent, Recording } from '../domain/types'
import { Repo, memoryStore } from '../store/repo'
import { bringBackListening, mayHaveLostListening } from './lostListening'

const rec = (id: string, albumId: string, over: Partial<Recording> = {}, artists = ['A', 'B']) => ({
  id, workId: 'w', soloistIds: [], character: [], verification: 'verified', albumId, checkedWith: 13, ...over,
  spotify: { albumId, albumName: albumId, albumUri: '', artistNames: artists, trackIds: [], trackUris: [], confidence: 'strong', matchedAt: 'x' },
}) as unknown as Recording
const play = (id: string, recordingId: string, over: Partial<ListeningEvent> = {}): ListeningEvent => ({ id, recordingId, workId: 'w', at: '2026-11-12T09:00:00Z', kind: 'heard', source: 'spotify-recent', playedAt: `p-${id}`, ...over })

let repo: Repo
let file: unknown
beforeEach(async () => {
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  repo = new Repo(memoryStore())
  await repo.recordings.putMany([rec('moved', 'a1'), rec('other', 'b1'), rec('refused', 'c1')])
  await repo.events.putMany([play('e1', 'moved'), play('e2', 'other'), play('e3', 'refused'), play('mine', 'moved', { source: 'manual' }), play('seen', 'moved')])
  file = await repo.exportAll()
  // What the re-check left: another release; other players; an album the listener refused.
  await repo.recordings.putMany([rec('moved', 'a2'), rec('other', 'b2', {}, ['A', 'C']), rec('refused', 'c2', { rejectedAlbumIds: ['c1'] })])
  for (const id of ['e1', 'e2', 'e3', 'mine', 'seen']) await repo.events.delete(id)
  await repo.events.put(play('seen-again', 'moved', { playedAt: 'p-seen' }))
  await repo.marks.put({ id: 'sweep:13', at: '2026-12-23T15:20:48Z' })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('adds back only the plays that were dropped by mistake, once', async () => {
  const before = (await repo.exportAll()).records
  expect(await bringBackListening(repo, file)).toEqual({ plays: 1, recordings: 1 })
  const after = (await repo.exportAll()).records
  expect(Object.keys(after).filter((k) => !(k in before)).sort()).toEqual(['ll:v1:event:e1', 'll:v1:mark:repair:listening-dropped'])
  for (const k of Object.keys(before)) expect(after[k]).toEqual(before[k])
  expect(await mayHaveLostListening(repo)).toBe(false)
  expect(await bringBackListening(repo, file)).toEqual({ plays: 0, recordings: 0 })
})

it('refuses the side room’s file, and isn’t offered where the look ran after the fix', async () => {
  await expect(bringBackListening(repo, { ...(file as object), room: 'side' })).rejects.toThrow(/side room/)
  await repo.marks.put({ id: 'sweep:13', at: '2026-12-25T00:00:00Z' })
  expect(await mayHaveLostListening(repo)).toBe(false)
})

it('is one button in Settings, and gone afterwards', async () => {
  window.location.hash = '#/settings'
  render(<App repo={repo} curator={demoCurator()} />)
  const input = await screen.findByLabelText('Backup file with the missing plays')
  fireEvent.change(input, { target: { files: [new File([JSON.stringify(file)], 'b.json')] } })
  await screen.findByText('Brought back 1 play of 1 recording. Nothing else changed.')
  await waitFor(() => expect(screen.queryByText('Choose the backup file…')).toBeNull())
})
