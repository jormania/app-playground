// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { hiddenLines, mergeHidden, parseHidden } from './hidden.js'
import { createNotionClient } from './notionClient.js'
import App from './App.jsx'

const ACT = 'Teatrul ACT', ID = 'teatrul act::de profundis', KEYED = 'teatrul act::ab12'
const venue = (hidden) => ({ id: 'v', name: ACT, hidden })

describe('a venue’s hidden shows as text', () => {
  it('is a title a line, and reads back the same', () => {
    const text = hiddenLines(ACT, { [ID]: 'De Profundis', [KEYED]: 'Concert simfonic', 'teatrul act::piaf': '' })
    expect(text).toBe('De Profundis\nConcert simfonic │ key ab12\npiaf')
    expect(parseHidden(ACT, text)).toEqual({ [ID]: 'De Profundis', [KEYED]: 'Concert simfonic', 'teatrul act::piaf': 'piaf' })
  })
})

describe('mergeHidden', () => {
  it('takes Notion’s, brings back one shown again elsewhere, and sends one it was never told of', () => {
    const local = { [ID]: 'ignored', 'teatrul act::told': 'ignored', 'gone venue::x': 'ignored' }
    const out = mergeHidden(local, ['teatrul act::told'], [venue('Piaf')])
    expect(Object.keys(out.triage).sort()).toEqual(['gone venue::x', ID, 'teatrul act::piaf'].sort())
    expect(out.push).toEqual([ID])
    expect(out.told).toEqual(['teatrul act::piaf'])
  })
  it('goes by what was pressed here while Notion was being read', () => {
    const stale = [venue('Piaf')]
    const out = mergeHidden({ [ID]: 'ignored' }, [ID, 'teatrul act::piaf'].slice(0, 1), stale, new Set([ID, 'teatrul act::piaf']))
    expect(out).toEqual({ triage: { [ID]: 'ignored' }, told: [ID], push: [] })
  })
  it('leaves everything alone in a database without the column', () => {
    expect(mergeHidden({ [ID]: 'ignored' }, [ID], [venue(null)])).toEqual({ triage: { [ID]: 'ignored' }, told: [ID], push: [] })
  })
})

describe('in Notion', () => {
  afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })
  let column = ''
  const page = () => ({ id: 'v', properties: {
    Name: { title: [{ plain_text: ACT }] }, Status: { select: { name: 'active' } }, 'Programme URL': { url: 'https://act.ro' },
    Hidden: { rich_text: column ? [{ plain_text: column }] : [] },
  } })
  const write = (body) => { if (body?.properties?.Hidden) column = body.properties.Hidden.rich_text.map((r) => r.text.content).join('') }

  it('adds to what the row holds now, and takes off it', async () => {
    column = 'Piaf'
    const client = createNotionClient('t', { fetchImpl: async (_t, _p, method, body) => { if (method === 'PATCH') write(body); return page() } })
    await client.setHidden('v', { [ID]: 'De Profundis' })
    expect(column).toBe('Piaf\nDe Profundis')
    await client.setHidden('v', { 'teatrul act::piaf': null })
    expect(column).toBe('De Profundis')
  })

  const device = ({ down = false } = {}) => {
    const events = ['De Profundis', 'Piaf'].map((title) => ({ key: title, title, venue: ACT, date: '2999-01-05', time: '19:00', ticketState: 'open' }))
    localStorage.setItem('marquee_token', JSON.stringify('ntn_x'))
    localStorage.setItem('marquee_last_scan', JSON.stringify({ scannedAt: new Date().toISOString(), venues: [{ venue: ACT, status: 'ok' }], events, changes: [], hadSnapshot: true }))
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
      const { path, method, body } = JSON.parse(init.body)
      if (down && method === 'PATCH') return { ok: false, status: 400, headers: new Headers(), json: async () => ({ message: 'no' }), text: async () => '{"message":"no"}' }
      if (method === 'PATCH') write(body)
      const answer = path.includes('query') ? { results: path.includes('7c2ed57e') ? [page()] : [], has_more: false } : page()
      return { ok: true, status: 200, headers: new Headers(), json: async () => answer, text: async () => JSON.stringify(answer) }
    }))
    return render(<App />)
  }
  const hidden = () => Object.keys(JSON.parse(localStorage.getItem('marquee_triage') ?? '{}'))
  const told = () => JSON.parse(localStorage.getItem('marquee_hidden_told') ?? 'null')?.ids ?? []

  it('a show hidden on one device is hidden on the next, and one brought back there comes back here', async () => {
    column = ''
    localStorage.setItem('marquee_triage', JSON.stringify({ [ID]: 'ignored' }))
    device()
    await waitFor(() => expect(told()).toEqual([ID]))
    expect(column).toBe('De Profundis')
    expect(screen.queryByText('De Profundis')).toBeNull()

    // The other device knows nothing yet.
    cleanup(); localStorage.clear(); device()
    await waitFor(() => expect(hidden()).toEqual([ID]))
    await waitFor(() => expect(screen.queryByText('De Profundis')).toBeNull())
    expect(screen.getAllByText('Piaf').length).toBeGreaterThan(0)

    // Brought back elsewhere.
    column = ''
    cleanup(); device()
    await waitFor(() => expect(hidden()).toEqual([]))
    await waitFor(() => expect(screen.getAllByText('De Profundis').length).toBeGreaterThan(0))
  })

  it('what was hidden elsewhere meanwhile is hidden when you come back to the app', async () => {
    column = ''
    device()
    await waitFor(() => expect(localStorage.getItem('marquee_hidden_told')).toBeTruthy())
    column = 'Piaf'
    const later = Date.now() + 61_000
    vi.spyOn(Date, 'now').mockReturnValue(later)
    document.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(hidden()).toEqual(['teatrul act::piaf']))
    vi.restoreAllMocks()
  })

  it('another database is sent everything, not believed to have forgotten it', async () => {
    column = ''
    localStorage.setItem('marquee_triage', JSON.stringify({ [ID]: 'ignored' }))
    localStorage.setItem('marquee_hidden_told', JSON.stringify({ of: 'another:one', ids: [ID] }))
    device()
    await waitFor(() => expect(column).toBe('De Profundis'))
    expect(hidden()).toEqual([ID])
  })

  it('Hide and Undo both reach the row', async () => {
    column = ''
    device()
    await waitFor(() => expect(localStorage.getItem('marquee_hidden_told')).toBeTruthy())
    fireEvent.click((await screen.findAllByText('De Profundis'))[0])
    fireEvent.click(await screen.findByRole('button', { name: /hide/i }))
    await waitFor(() => expect(column).toBe('De Profundis'))
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(column).toBe(''))
    expect(hidden()).toEqual([])
  })

  it('one that couldn’t be brought back says so and stays hidden', async () => {
    column = 'De Profundis'
    device({ down: true })
    await waitFor(() => expect(told()).toEqual([ID]))
    localStorage.setItem('marquee_prefs', JSON.stringify({ showIgnored: true }))
    cleanup(); device({ down: true })
    fireEvent.click((await screen.findAllByText('De Profundis'))[0])
    fireEvent.click(await screen.findByRole('button', { name: /show again|unhide|bring back|hidden/i }))
    expect(await screen.findByText(/still hidden/)).toBeTruthy()
    expect(hidden()).toEqual([ID])
  })
})
