// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { mergeWatches, parseWatches, watchLines } from './watch.js'
import { createNotionClient } from './notionClient.js'
import { watchedIds } from '../../api/_lib/marquee/serverVenues.js'
import App from './App.jsx'

const ID = 'teatrul act::de profundis'
const w = (title, over) => ({ title, venue: 'Teatrul ACT', watchedAt: '2026-12-23T10:00:00.000Z', missedDate: '2026-12-27', ...over })

describe('a venue’s watches as text', () => {
  const list = [[ID, w('De Profundis')], ['teatrul act::ab12', w('Piaf', { missedDate: null })]]
  const text = watchLines('Teatrul ACT', list)
  it('is a line a person can read, and reads back the same, here and in the evening check', () => {
    expect(text).toBe('De Profundis │ missed 2026-12-27 │ since 2026-12-23\nPiaf │ since 2026-12-23 │ key ab12')
    const back = parseWatches('Teatrul ACT', text)
    expect(Object.keys(back)).toEqual(list.map(([id]) => id))
    expect(back[ID]).toEqual({ title: 'De Profundis', venue: 'Teatrul ACT', watchedAt: '2026-12-23', missedDate: '2026-12-27', synced: true })
    expect(watchedIds('Teatrul ACT', text)).toEqual(Object.keys(back))
  })
})

describe('mergeWatches', () => {
  const venue = (watching) => ({ id: 'v', name: 'Teatrul ACT', watching })
  it('takes Notion’s, drops one called off elsewhere, and sends one it was never told of', () => {
    const local = { a: w('Gone', { synced: true }), [ID]: w('De Profundis'), z: w('Elsewhere', { venue: 'No such venue' }) }
    const { list, push } = mergeWatches(local, [venue('Piaf')])
    expect(Object.keys(list).sort()).toEqual([ID, 'teatrul act::piaf', 'z'])
    expect(push).toEqual([ID])
  })
  it('leaves everything alone in a database without the column', () => {
    const local = { a: w('Gone', { synced: true }) }
    expect(mergeWatches(local, [venue(null)])).toEqual({ list: local, push: [] })
  })
})

describe('in Notion', () => {
  afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })
  const page = (watching) => ({ id: 'v', properties: { Name: { title: [{ plain_text: 'Teatrul ACT' }] }, Watching: { rich_text: watching ? [{ plain_text: watching }] : [] } } })

  it('one watch is added to what the row holds now, or taken off it', async () => {
    const fetchImpl = vi.fn(async (_t, _p, method) => (method === 'GET' ? page('Piaf │ since 2026-12-01') : page('')))
    const written = () => fetchImpl.mock.calls.at(-1)[3].properties
    const client = createNotionClient('t', { fetchImpl })
    await client.setWatch('v', ID, w('De Profundis'))
    expect(written()).toEqual({ Watching: { rich_text: [{ type: 'text', text: { content: 'Piaf │ since 2026-12-01\nDe Profundis │ missed 2026-12-27 │ since 2026-12-23' } }] } })
    await client.setWatch('v', 'teatrul act::piaf', null)
    expect(written()).toEqual({ Watching: { rich_text: [] } })
  })

  it('a watch made before this was kept in Notion is sent when the app opens', async () => {
    localStorage.setItem('marquee_token', JSON.stringify('ntn_x'))
    localStorage.setItem('marquee_watchlist', JSON.stringify({ [ID]: w('De Profundis') }))
    const patches = []
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
      const { path, method, body } = JSON.parse(init.body)
      if (method === 'PATCH') patches.push(body.properties)
      const answer = path.includes('query') ? { results: path.includes('7c2ed57e') ? [page('')] : [], has_more: false } : page('')
      return { ok: true, status: 200, headers: new Headers(), json: async () => answer, text: async () => JSON.stringify(answer) }
    }))
    render(<App />)
    await waitFor(() => expect(JSON.parse(localStorage.getItem('marquee_watchlist'))[ID].synced).toBe(true))
    expect(patches).toHaveLength(1)
    expect(patches[0].Watching.rich_text[0].text.content).toMatch(/^De Profundis │ missed 2026-12-27/)
  })
})
