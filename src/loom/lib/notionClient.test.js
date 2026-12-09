import { describe, it, expect } from 'vitest'
import { createNotionClient, TRASH_VERSION, windowFilter } from './notionClient.js'

// A fake proxy that records calls and echoes a minimal page shape back.
function fakeFetch(calls) {
  return async (token, path, method, body) => {
    calls.push({ token, path, method, body })
    if (/\/query$/.test(path)) {
      return { results: [{ id: 'p1', properties: { Name: { title: [{ plain_text: 'a' }] }, Order: { number: 5 } } }], has_more: false }
    }
    // create/update echo: reflect the props sent back as a page.
    return { id: body?.parent ? 'new1' : 'p1', properties: body?.properties || {} }
  }
}

describe('notionClient', () => {
  it('lists via the query endpoint and maps to threads', async () => {
    const calls = []
    const c = createNotionClient('tok', { databaseId: 'db1', fetchImpl: fakeFetch(calls) })
    const list = await c.listThreads()
    expect(calls[0].path).toBe('databases/db1/query')
    expect(list[0]).toMatchObject({ id: 'p1', title: 'a', order: 5 })
  })

  it('creates a page under the database', async () => {
    const calls = []
    const c = createNotionClient('tok', { databaseId: 'db1', fetchImpl: fakeFetch(calls) })
    await c.createThread({ title: 'weave', skein: 'Work', day: '2026-07-17', order: 10, done: false })
    expect(calls[0].path).toBe('pages')
    expect(calls[0].body.parent).toEqual({ database_id: 'db1' })
    expect(calls[0].body.properties.Name.title[0].text.content).toBe('weave')
  })

  it('a reorder patch writes ONLY Order — never clobbers the title', async () => {
    const calls = []
    const c = createNotionClient('tok', { databaseId: 'db1', fetchImpl: fakeFetch(calls) })
    await c.updateThread('p1', { order: 250 })
    expect(calls[0].method).toBe('PATCH')
    expect(Object.keys(calls[0].body.properties)).toEqual(['Order'])
    expect(calls[0].body.properties.Order.number).toBe(250)
  })

  it('a done patch writes only Done', async () => {
    const calls = []
    const c = createNotionClient('tok', { databaseId: 'db1', fetchImpl: fakeFetch(calls) })
    await c.updateThread('p1', { done: true })
    expect(Object.keys(calls[0].body.properties)).toEqual(['Done'])
    expect(calls[0].body.properties.Done.checkbox).toBe(true)
  })

  it('remove archives the page', async () => {
    const calls = []
    const c = createNotionClient('tok', { databaseId: 'db1', fetchImpl: fakeFetch(calls) })
    await c.removeThread('p1')
    expect(calls[0]).toMatchObject({ path: 'pages/p1', method: 'PATCH', body: { archived: true } })
  })
})

describe('the trash', () => {
  const row = (id, over = {}) => ({
    object: 'page', id, in_trash: true, last_edited_time: '2026-12-06T10:00:00.000Z',
    parent: { type: 'data_source_id', data_source_id: 'ds', database_id: 'aaaa-bbbb' },
    properties: { Name: { title: [{ plain_text: id }] }, Skein: { select: { name: 'Focus' } } },
    ...over,
  })

  it('searches the trash at the current API version and keeps only this database’s rows', async () => {
    const calls = []
    const fetchImpl = async (token, path, method, body, version) => {
      calls.push({ path, method, body, version })
      return {
        results: [
          row('mine'),
          row('elsewhere', { parent: { type: 'database_id', database_id: 'other' } }),
          row('not-trashed', { in_trash: false }),
          { object: 'data_source', id: 'ds', in_trash: true },
        ],
        has_more: false,
      }
    }
    const c = createNotionClient('tok', { databaseId: 'aaaabbbb', fetchImpl })
    const list = await c.listTrashed()
    expect(calls[0]).toMatchObject({ path: 'search', method: 'POST', version: TRASH_VERSION })
    expect(calls[0].body.filter).toEqual({ property: 'object', value: 'page', in_trash: true })
    expect(list.map(t => t.id)).toEqual(['mine'])
    expect(list[0]).toMatchObject({ title: 'mine', skein: 'Focus', trashedAt: '2026-12-06T10:00:00.000Z' })
  })

  it('follows pagination', async () => {
    let n = 0
    const fetchImpl = async (token, path, method, body) => {
      n += 1
      return body.start_cursor
        ? { results: [row('two')], has_more: false }
        : { results: [row('one')], has_more: true, next_cursor: 'c2' }
    }
    const c = createNotionClient('tok', { databaseId: 'aaaabbbb', fetchImpl })
    expect((await c.listTrashed()).map(t => t.id)).toEqual(['one', 'two'])
    expect(n).toBe(2)
  })

  it('falls back to the classic version on a 400, still trusting only rows marked as trashed', async () => {
    const versions = []
    const fetchImpl = async (token, path, method, body, version) => {
      versions.push(version)
      if (version) throw Object.assign(new Error('bad version'), { status: 400 })
      return { results: [row('old', { in_trash: undefined, archived: true }), row('live', { in_trash: undefined, archived: false })], has_more: false }
    }
    const c = createNotionClient('tok', { databaseId: 'aaaabbbb', fetchImpl })
    expect((await c.listTrashed()).map(t => t.id)).toEqual(['old'])
    expect(versions).toEqual([TRASH_VERSION, undefined])
  })

  it('does not fall back on other failures', async () => {
    const fetchImpl = async () => { throw Object.assign(new Error('unauthorized'), { status: 401 }) }
    const c = createNotionClient('tok', { databaseId: 'aaaabbbb', fetchImpl })
    await expect(c.listTrashed()).rejects.toThrow('unauthorized')
  })

  it('restore un-archives the page', async () => {
    const calls = []
    const c = createNotionClient('tok', { databaseId: 'db1', fetchImpl: fakeFetch(calls) })
    await c.restoreThread('p1')
    expect(calls[0]).toMatchObject({ path: 'pages/p1', method: 'PATCH', body: { archived: false } })
  })
})

describe('windowed load (LOOM_AUDIT.md P0-9)', () => {
  it('asks for undated, recent or open threads only', async () => {
    const calls = []
    const now = () => new Date(2026, 11, 9) // Wed 9 Dec 2026
    const c = createNotionClient('tok', { databaseId: 'db1', fetchImpl: fakeFetch(calls), now })
    await c.listThreads()
    expect(calls[0].body.filter).toEqual(windowFilter(now()))
    const or = calls[0].body.filter.or
    expect(or).toContainEqual({ property: 'Day', date: { is_empty: true } })
    expect(or).toContainEqual({ property: 'Done', checkbox: { equals: false } })
    // 13 weeks back from Monday 7 Dec 2026
    expect(or).toContainEqual({ property: 'Day', date: { on_or_after: '2026-09-07' } })
  })

  it('still follows pagination', async () => {
    const calls = []
    let n = 0
    const fetchImpl = async (token, path, method, body) => {
      calls.push(body)
      n += 1
      return n === 1
        ? { results: [{ id: 'p1', properties: {} }], has_more: true, next_cursor: 'c2' }
        : { results: [{ id: 'p2', properties: {} }], has_more: false }
    }
    const c = createNotionClient('tok', { databaseId: 'db1', fetchImpl })
    const list = await c.listThreads()
    expect(list.map(t => t.id)).toEqual(['p1', 'p2'])
    expect(calls[1].start_cursor).toBe('c2')
    expect(calls[1].filter).toBeDefined()
  })
})

describe('pacing', () => {
  it('routes every call through the queue it is given', async () => {
    const seen = []
    const enqueue = task => { seen.push(task); return task() }
    const c = createNotionClient('tok', { databaseId: 'db1', fetchImpl: fakeFetch([]), enqueue })
    await c.createThread({ title: 'a' })
    await c.updateThread('p1', { done: true })
    await c.removeThread('p1')
    expect(seen).toHaveLength(3)
  })
})

describe('findCreated', () => {
  it('queries by exact title, day and creation time', async () => {
    const calls = []
    const c = createNotionClient('tok', { databaseId: 'db1', fetchImpl: fakeFetch(calls) })
    const hit = await c.findCreated({ title: 'Swim', day: '2026-12-09', since: '2026-12-09T08:00:00.000Z' })
    expect(hit).toMatchObject({ id: 'p1' })
    expect(calls[0].body.filter.and).toEqual([
      { property: 'Name', title: { equals: 'Swim' } },
      { property: 'Day', date: { equals: '2026-12-09' } },
      { timestamp: 'created_time', created_time: { on_or_after: '2026-12-09T08:00:00.000Z' } },
    ])
  })

  it('returns null when nothing matches; an undated thread asks for an empty Day', async () => {
    const calls = []
    const fetchImpl = async (t, path, m, body) => { calls.push(body); return { results: [] } }
    const c = createNotionClient('tok', { databaseId: 'db1', fetchImpl })
    expect(await c.findCreated({ title: 'x', day: null })).toBeNull()
    expect(calls[0].filter.and[1]).toEqual({ property: 'Day', date: { is_empty: true } })
  })
})
