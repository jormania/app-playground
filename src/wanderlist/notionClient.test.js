import { test, expect, describe, vi } from 'vitest'
import { createNotionClient, pickProps } from './notionClient.js'

const page = (id) => ({ id, properties: {} })

describe('notionClient.updateEntry', () => {
  test('a quick edit writes only the fields it changed', async () => {
    const fetchImpl = vi.fn(async () => page('a'))
    const c = createNotionClient('tok', { databaseId: 'db', fetchImpl })
    await c.updateEntry('a', { name: 'Stale name', tags: ['stale'], attended: true }, ['attended'])
    const [, path, method, body] = fetchImpl.mock.calls[0]
    expect([path, method]).toEqual(['pages/a', 'PATCH'])
    expect(Object.keys(body.properties)).toEqual(['Attended'])
    expect(body.properties.Attended).toEqual({ checkbox: true })
  })

  test('the Plan sheet writes Planned Date (with its time) and Going, nothing else', async () => {
    const fetchImpl = vi.fn(async () => page('a'))
    const c = createNotionClient('tok', { databaseId: 'db', fetchImpl })
    await c.updateEntry('a', { name: 'x', plannedDate: '2027-01-15', plannedTime: '19:30', going: true }, ['plannedDate', 'plannedTime', 'going'])
    const props = fetchImpl.mock.calls[0][3].properties
    expect(Object.keys(props).sort()).toEqual(['Going', 'Planned Date'])
    expect(props['Planned Date'].date.start).toMatch(/^2027-01-15T19:30/)
  })

  test('without fields the editor still writes every property', async () => {
    const fetchImpl = vi.fn(async () => page('a'))
    const c = createNotionClient('tok', { databaseId: 'db', fetchImpl })
    await c.updateEntry('a', { name: 'x' })
    expect(Object.keys(fetchImpl.mock.calls[0][3].properties)).toContain('Name')
    expect(Object.keys(fetchImpl.mock.calls[0][3].properties).length).toBeGreaterThan(5)
  })

  test('an unknown field is a bug, not a silent no-op', () => {
    expect(() => pickProps({}, ['nope'])).toThrow(/Unknown field/)
  })
})

describe('notionClient delete and restore', () => {
  test('archive and restore toggle the page into and out of the trash', async () => {
    const fetchImpl = vi.fn(async () => page('a'))
    const c = createNotionClient('tok', { databaseId: 'db', fetchImpl })
    await c.archiveEntry('a')
    await c.restoreEntry('a')
    expect(fetchImpl.mock.calls.map(c => [c[1], c[2], c[3]])).toEqual([
      ['pages/a', 'PATCH', { archived: true }],
      ['pages/a', 'PATCH', { archived: false }],
    ])
  })
})

describe('notionClient.findCreated', () => {
  test('looks for a row with this exact Name created since the first attempt (minus clock skew)', async () => {
    const fetchImpl = vi.fn(async () => ({ results: [page('landed')] }))
    const c = createNotionClient('tok', { databaseId: 'db', fetchImpl })
    const since = Date.parse('2026-12-04T10:00:00Z')
    const hit = await c.findCreated({ name: '  Concert  ' }, since)
    expect(hit.id).toBe('landed')
    const [, path, method, body] = fetchImpl.mock.calls[0]
    expect([path, method]).toEqual(['databases/db/query', 'POST'])
    expect(body.filter.and[0]).toEqual({ property: 'Name', title: { equals: 'Concert' } })
    expect(body.filter.and[1].created_time.on_or_after).toBe('2026-12-04T09:58:00.000Z')
  })

  test('no row, or nothing to search by: null', async () => {
    const fetchImpl = vi.fn(async () => ({ results: [] }))
    const c = createNotionClient('tok', { databaseId: 'db', fetchImpl })
    expect(await c.findCreated({ name: 'x' }, 1)).toBeNull()
    expect(await c.findCreated({ name: '' }, 1)).toBeNull()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
})
