import { test, expect, describe, vi, beforeEach } from 'vitest'
import { createNotionClient, DEFAULT_DATABASE_ID, PROXY_URL } from './notionClient.js'

// We inject a fake `fetchImpl` matching the proxy(token, path, method, body)
// signature, so we assert exactly what the client asks the proxy to do.
function makeClient(handler) {
  const calls = []
  const fetchImpl = vi.fn((token, path, method, body, version) => {
    calls.push({ token, path, method, body, version })
    return Promise.resolve(handler(path, method, body))
  })
  return { client: createNotionClient('secret-token', { fetchImpl }), calls, fetchImpl }
}

const pageFor = (id, title, date) => ({
  id,
  properties: {
    Title: { title: [{ plain_text: title }] },
    Date: { date: { start: date } },
    Tags: { multi_select: [] },
    People: { multi_select: [] },
    Entry: { rich_text: [{ plain_text: 'note' }] },
    'Word Count': { formula: { number: 1 } },
  },
})

describe('listEntries', () => {
  test('queries the data source, sorted by Date descending, and maps results', async () => {
    const { client, calls } = makeClient((path, method, body) => {
      expect(path).toBe(`databases/${DEFAULT_DATABASE_ID}/query`)
      expect(method).toBe('POST')
      expect(body.sorts).toEqual([{ property: 'Date', direction: 'descending' }])
      return { results: [pageFor('a', 'one', '2026-06-24')], has_more: false }
    })
    const entries = await client.listEntries()
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ id: 'a', title: 'one', date: '2026-06-24' })
    expect(calls[0].token).toBe('secret-token')
  })

  test('follows pagination via has_more / next_cursor', async () => {
    let nth = 0
    const { client } = makeClient((path, method, body) => {
      nth += 1
      if (nth === 1) {
        expect(body.start_cursor).toBeUndefined()
        return { results: [pageFor('a', 'one', '2026-06-24')], has_more: true, next_cursor: 'CUR' }
      }
      expect(body.start_cursor).toBe('CUR')
      return { results: [pageFor('b', 'two', '2026-06-23')], has_more: false }
    })
    const entries = await client.listEntries()
    expect(entries.map(e => e.id)).toEqual(['a', 'b'])
  })
})

describe('createEntry', () => {
  test('POSTs a page parented to the database with mapped props', async () => {
    const { client } = makeClient((path, method, body) => {
      expect(path).toBe('pages')
      expect(method).toBe('POST')
      expect(body.parent).toEqual({ database_id: DEFAULT_DATABASE_ID })
      expect(body.properties.Title.title[0].text.content).toBe('new delight')
      expect(body.properties).not.toHaveProperty('Word Count')
      return pageFor('new', 'new delight', '2026-06-24')
    })
    const saved = await client.createEntry({ title: 'new delight', date: '2026-06-24', tags: [], people: [], entry: 'x' })
    expect(saved.id).toBe('new')
  })

  test('honours a custom databaseId so any user can point at their own copy', async () => {
    const fetchImpl = vi.fn((_token, _path) => Promise.resolve({ results: [], has_more: false }))
    const client = createNotionClient('t', { databaseId: 'mydb', fetchImpl })
    await client.listEntries()
    expect(fetchImpl).toHaveBeenCalledWith('t', 'databases/mydb/query', 'POST', expect.any(Object))
  })
})

describe('updateEntry', () => {
  test('PATCHes the page by id with properties only', async () => {
    const { client } = makeClient((path, method, body) => {
      expect(path).toBe('pages/abc')
      expect(method).toBe('PATCH')
      expect(body).toEqual({ properties: expect.any(Object) })
      return pageFor('abc', 'edited', '2026-06-24')
    })
    const saved = await client.updateEntry('abc', { title: 'edited', date: '2026-06-24', tags: [], people: [], entry: 'x' })
    expect(saved.title).toBe('edited')
  })
})

describe('photo', () => {
  test('uploadPhoto creates a file_upload (at the newer version) then sends bytes via the dedicated relay', async () => {
    const { client, calls } = makeClient((path) => {
      if (path === 'file_uploads') return { id: 'file-upload-1', status: 'pending' }
      throw new Error(`unexpected proxy call: ${path}`)
    })
    const sendSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true, json: async () => ({ id: 'file-upload-1', status: 'uploaded' }),
    })
    const blob = new Blob(['x'], { type: 'image/jpeg' })

    const result = await client.uploadPhoto(blob, 'delight-2026-06-24.jpg')

    expect(calls[0]).toMatchObject({ path: 'file_uploads', method: 'POST', version: '2025-09-03' })
    expect(calls[0].body).toMatchObject({ mode: 'single_part', filename: 'delight-2026-06-24.jpg', content_type: 'image/jpeg' })
    expect(sendSpy).toHaveBeenCalledWith(
      expect.stringContaining('/api/notion-upload?id=file-upload-1'),
      expect.objectContaining({ method: 'POST' })
    )
    expect(result).toEqual({ ref: 'file-upload-1', name: 'delight-2026-06-24.jpg' })
    sendSpy.mockRestore()
  })

  test('attachPhoto PATCHes the page with a file_upload reference at the newer API version', async () => {
    const { client, calls } = makeClient((path, method, body) => {
      expect(path).toBe('pages/abc')
      expect(method).toBe('PATCH')
      expect(body.properties.Photo.files).toEqual([{ type: 'file_upload', file_upload: { id: 'file-upload-1' }, name: 'x.jpg' }])
      return pageFor('abc', 'one', '2026-06-24')
    })
    await client.attachPhoto('abc', { ref: 'file-upload-1', name: 'x.jpg' })
    expect(calls[0].version).toBe('2025-09-03')
  })

  test('removePhoto PATCHes an empty files array', async () => {
    const { client, calls } = makeClient((_path, _method, body) => {
      expect(body.properties.Photo.files).toEqual([])
      return pageFor('abc', 'one', '2026-06-24')
    })
    await client.removePhoto('abc')
    expect(calls[0].version).toBe('2025-09-03')
  })
})

describe('error handling', () => {
  beforeEach(() => { vi.restoreAllMocks() })
  test('a failed proxy response rejects with the Notion message', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false, status: 401,
      json: async () => ({ message: 'API token is invalid.' }),
    })
    const client = createNotionClient('bad') // real proxy path, mocked fetch
    await expect(client.listEntries()).rejects.toThrow('API token is invalid.')
    expect(globalThis.fetch).toHaveBeenCalledWith(PROXY_URL, expect.objectContaining({ method: 'POST' }))
  })
})

describe('resilience', () => {
  const err = (status, retryAfter) => Object.assign(new Error(`HTTP ${status}`), { status, ...(retryAfter ? { retryAfter } : {}) })

  test('a rate-limited page of a long journal is retried, honouring Retry-After', async () => {
    const sleep = vi.fn(() => Promise.resolve())
    let n = 0
    const fetchImpl = vi.fn(() => {
      n++
      if (n === 2) return Promise.reject(err(429, 3))
      if (n === 1) return Promise.resolve({ results: [pageFor('a', 'one', '2026-06-24')], has_more: true, next_cursor: 'c2' })
      return Promise.resolve({ results: [pageFor('b', 'two', '2026-06-23')], has_more: false })
    })
    const client = createNotionClient('t', { fetchImpl, sleep })
    const entries = await client.listEntries()
    expect(entries.map(e => e.id)).toEqual(['a', 'b'])
    expect(sleep).toHaveBeenCalledWith(3000)
  })

  test('a refusal is not retried', async () => {
    const sleep = vi.fn(() => Promise.resolve())
    const fetchImpl = vi.fn(() => Promise.reject(err(400)))
    const client = createNotionClient('t', { fetchImpl, sleep })
    await expect(client.listEntries()).rejects.toThrow('HTTP 400')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(sleep).not.toHaveBeenCalled()
  })

  test('gives up after the retry budget', async () => {
    const sleep = vi.fn(() => Promise.resolve())
    const fetchImpl = vi.fn(() => Promise.reject(err(503)))
    const client = createNotionClient('t', { fetchImpl, sleep, retries: 2 })
    await expect(client.listEntries()).rejects.toThrow('HTTP 503')
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })
})

describe('updateEntry conflict check', () => {
  const base = { title: 'one', date: '2026-06-24', entry: 'note', tags: [], people: [] }

  test('writes when Notion still holds the copy the edit started from', async () => {
    const { client, calls } = makeClient((path, method) => (method === 'GET' ? pageFor('a', 'one', '2026-06-24') : pageFor('a', 'one!', '2026-06-24')))
    await client.updateEntry('a', { ...base, title: 'one!' }, { base })
    expect(calls.map(c => c.method)).toEqual(['GET', 'PATCH'])
  })

  test('refuses with the remote copy when the page changed elsewhere', async () => {
    const { client, calls } = makeClient(() => pageFor('a', 'changed on the phone', '2026-06-24'))
    const p = client.updateEntry('a', { ...base, title: 'mine' }, { base })
    await expect(p).rejects.toMatchObject({ code: 'conflict', remote: expect.objectContaining({ title: 'changed on the phone' }) })
    expect(calls.map(c => c.method)).toEqual(['GET'])
  })

  test('force writes without looking; no base means the old behaviour', async () => {
    const { client, calls } = makeClient(() => pageFor('a', 'x', '2026-06-24'))
    await client.updateEntry('a', base, { base, force: true })
    await client.updateEntry('a', base)
    expect(calls.map(c => c.method)).toEqual(['PATCH', 'PATCH'])
  })

  test('findOnDate asks for exactly that day', async () => {
    const { client, calls } = makeClient(() => ({ results: [pageFor('a', 'one', '2026-06-24')] }))
    const found = await client.findOnDate('2026-06-24')
    expect(found[0].id).toBe('a')
    expect(calls[0].body.filter).toEqual({ property: 'Date', date: { equals: '2026-06-24' } })
  })
})
