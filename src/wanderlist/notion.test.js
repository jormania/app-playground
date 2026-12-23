import { test, expect, describe } from 'vitest'
import {
  richTextToPlain, plainToRichText, toEntry, toNotionProps,
  collectOptions, parseNotionId, ticketWriteEntry, RICH_TEXT_LIMIT,
} from './notion.js'

describe('richTextToPlain / plainToRichText', () => {
  test('joins and falls back to text.content', () => {
    expect(richTextToPlain([{ plain_text: 'a ' }, { text: { content: 'b' } }])).toBe('a b')
    expect(richTextToPlain(undefined)).toBe('')
  })
  test('chunks long text at the 2000-char cap and rejoins losslessly', () => {
    const long = 'x'.repeat(RICH_TEXT_LIMIT * 2 + 5)
    const chunks = plainToRichText(long)
    expect(chunks).toHaveLength(3)
    expect(chunks.every(c => c.text.content.length <= RICH_TEXT_LIMIT)).toBe(true)
    expect(richTextToPlain(chunks.map(c => ({ plain_text: c.text.content })))).toBe(long)
  })
  test('empty clears the property', () => {
    expect(plainToRichText('')).toEqual([])
  })
})

describe('toEntry', () => {
  const page = {
    id: 'page-1',
    properties: {
      Name: { title: [{ plain_text: 'Anim’est closing' }] },
      Description: { rich_text: [{ plain_text: 'shorts + gala' }] },
      Link: { url: 'https://animest.ro' },
      Category: { select: { name: 'Event' } },
      Place: { rich_text: [{ plain_text: 'Cinema Pro' }] },
      Map: { url: 'https://maps.example/pin' },
      Tags: { multi_select: [{ name: 'ticketed' }, { name: 'film' }] },
      Attended: { checkbox: true },
      Going: { checkbox: true },
      Cost: { number: 80 },
      'Date Added': { date: { start: '2026-07-01' } },
      'Date Expiring': { date: { start: '2026-07-10' } },
      'Planned Date': { date: { start: '2026-07-11' } },
    },
  }
  test('maps every property into the app model', () => {
    expect(toEntry(page)).toEqual({
      id: 'page-1',
      name: 'Anim’est closing',
      description: 'shorts + gala',
      link: 'https://animest.ro',
      category: 'event',
      place: 'Cinema Pro',
      placeUrl: 'https://maps.example/pin',
      tags: ['ticketed', 'film'],
      attended: true,
      going: true,
      cost: 80,
      dateAdded: '2026-07-01',
      dateExpiring: '2026-07-10',
      plannedDate: '2026-07-11',
      plannedTime: null,
      photo: null,
      tickets: [],
    })
  })
  test('splits a Planned Date datetime into plannedDate + plannedTime', () => {
    const e = toEntry({
      id: 'x',
      properties: {
        Name: { title: [{ plain_text: 'x' }] },
        'Planned Date': { date: { start: '2026-07-11T19:30:00.000+03:00' } },
      },
    })
    expect(e.plannedDate).toBe('2026-07-11')
    expect(e.plannedTime).toBe('19:30')
  })
  test('a bare Planned Date (no time) reads plannedTime as null', () => {
    const e = toEntry({
      id: 'x',
      properties: { Name: { title: [{ plain_text: 'x' }] }, 'Planned Date': { date: { start: '2026-07-11' } } },
    })
    expect(e.plannedDate).toBe('2026-07-11')
    expect(e.plannedTime).toBeNull()
  })
  test('normalizes Category and Tags to lowercase on read', () => {
    const e = toEntry({
      id: 'x',
      properties: {
        Name: { title: [{ plain_text: 'x' }] },
        Category: { select: { name: 'CULTURE' } },
        Tags: { multi_select: [{ name: 'Free' }, { name: 'WITH-FRIENDS' }] },
      },
    })
    expect(e.category).toBe('culture')
    expect(e.tags).toEqual(['free', 'with-friends'])
  })
  test('is defensive about missing / empty properties', () => {
    const e = toEntry({ id: 'x', properties: { Name: { title: [] } } })
    expect(e).toMatchObject({ name: '', category: null, place: '', tags: [], attended: false, dateExpiring: null })
  })
})

describe('toNotionProps', () => {
  test('writes select, multi_select, checkbox, url and dates; nulls clear', () => {
    const props = toNotionProps({
      name: 'Jazz', description: '', link: '', category: 'Event', place: 'Uranus',
      placeUrl: '', tags: ['free', 'outdoor'], attended: false, going: false, dateAdded: '2026-07-01',
      dateExpiring: null, plannedDate: null,
    })
    expect(props['Planned Date']).toEqual({ date: null })
    expect(props.Category).toEqual({ select: { name: 'event' } })
    expect(props.Tags).toEqual({ multi_select: [{ name: 'free' }, { name: 'outdoor' }] })
    expect(props.Attended).toEqual({ checkbox: false })
    expect(props.Going).toEqual({ checkbox: false })
    expect(props.Link).toEqual({ url: null })
    expect(props.Place).toEqual({ rich_text: [{ text: { content: 'Uranus' } }] })
    expect(props['Date Expiring']).toEqual({ date: null })
    expect(props['Date Added']).toEqual({ date: { start: '2026-07-01' } })
  })
  test('going writes true only when explicitly set', () => {
    expect(toNotionProps({ going: true }).Going).toEqual({ checkbox: true })
    expect(toNotionProps({}).Going).toEqual({ checkbox: false })
  })
  test('cost writes a number, clears on blank/absent/NaN', () => {
    expect(toNotionProps({ cost: 80 }).Cost).toEqual({ number: 80 })
    expect(toNotionProps({ cost: 0 }).Cost).toEqual({ number: 0 })
    expect(toNotionProps({ cost: '' }).Cost).toEqual({ number: null })
    expect(toNotionProps({ cost: null }).Cost).toEqual({ number: null })
    expect(toNotionProps({}).Cost).toEqual({ number: null })
    expect(toNotionProps({ cost: 'not-a-number' }).Cost).toEqual({ number: null })
  })
  test('cost reads back as null when absent', () => {
    expect(toEntry({ id: 'x', properties: { Name: { title: [] } } }).cost).toBeNull()
  })
  test('empty category clears the select', () => {
    expect(toNotionProps({ category: null }).Category).toEqual({ select: null })
  })
  test('normalizes Category and Tags to lowercase + deduped on write', () => {
    const props = toNotionProps({ category: 'CULTURE', tags: ['Free', 'free', 'WITH-friends'] })
    expect(props.Category).toEqual({ select: { name: 'culture' } })
    expect(props.Tags).toEqual({ multi_select: [{ name: 'free' }, { name: 'with-friends' }] })
  })
  test('a Planned Date with no time writes a bare date', () => {
    const props = toNotionProps({ plannedDate: '2026-07-11', plannedTime: null })
    expect(props['Planned Date']).toEqual({ date: { start: '2026-07-11' } })
  })
  test('a Planned Date with a time writes a full ISO datetime with this machine’s offset', () => {
    const props = toNotionProps({ plannedDate: '2026-07-11', plannedTime: '19:30' })
    expect(props['Planned Date'].date.start).toMatch(/^2026-07-11T19:30:00[+-]\d{2}:\d{2}$/)
  })
  test('Planned Date + time round-trips through write then read unchanged', () => {
    const written = toNotionProps({ plannedDate: '2026-07-11', plannedTime: '08:05' })['Planned Date']
    const read = toEntry({ id: 'x', properties: { Name: { title: [] }, 'Planned Date': written } })
    expect(read.plannedDate).toBe('2026-07-11')
    expect(read.plannedTime).toBe('08:05')
  })
})

describe('toEntry — Photo / Tickets', () => {
  test('maps a single Photo file, preferring internal file.url over external', () => {
    const e = toEntry({
      id: 'x',
      properties: {
        Name: { title: [{ plain_text: 'x' }] },
        Photo: { files: [{ name: 'poster.jpg', file: { url: 'https://notion.so/poster.jpg' } }] },
      },
    })
    expect(e.photo).toEqual({ url: 'https://notion.so/poster.jpg', name: 'poster.jpg' })
  })
  test('no Photo files -> null; a file with neither url shape -> null', () => {
    expect(toEntry({ id: 'x', properties: { Photo: { files: [] } } }).photo).toBeNull()
    expect(toEntry({ id: 'x', properties: {} }).photo).toBeNull()
  })
  test('maps multiple Tickets files, capturing fileUploadId when present', () => {
    const e = toEntry({
      id: 'x',
      properties: {
        Tickets: {
          files: [
            { name: 'ticket1.pdf', file: { url: 'https://notion.so/t1.pdf' }, file_upload: { id: 'up_1' } },
            { name: 'ticket2.png', external: { url: 'https://elsewhere/t2.png' } }, // no file_upload id
          ],
        },
      },
    })
    expect(e.tickets).toEqual([
      { url: 'https://notion.so/t1.pdf', name: 'ticket1.pdf', fileUploadId: 'up_1', hosted: true },
      { url: 'https://elsewhere/t2.png', name: 'ticket2.png', fileUploadId: null },
    ])
  })
  test('a ticket with no readable url is dropped', () => {
    const e = toEntry({ id: 'x', properties: { Tickets: { files: [{ name: 'broken' }] } } })
    expect(e.tickets).toEqual([])
  })
})

describe('ticketWriteEntry', () => {
  test('prefers the durable file_upload id when known', () => {
    expect(ticketWriteEntry({ name: 'a.pdf', fileUploadId: 'up_1', url: 'https://stale' }))
      .toEqual({ type: 'file_upload', file_upload: { id: 'up_1' }, name: 'a.pdf' })
  })
  test('falls back to external + the freshest known url when no id is known', () => {
    expect(ticketWriteEntry({ name: 'b.pdf', fileUploadId: null, url: 'https://notion.so/b.pdf' }))
      .toEqual({ type: 'external', name: 'b.pdf', external: { url: 'https://notion.so/b.pdf' } })
  })
  test('defaults a missing name to "ticket"', () => {
    expect(ticketWriteEntry({ fileUploadId: 'up_2' }).name).toBe('ticket')
  })
})

describe('collectOptions', () => {
  const entries = [
    { category: 'Event', tags: ['free', 'outdoor'] },
    { category: 'Art', tags: ['free', 'ticketed'] },
    { category: 'Event', tags: [] },
  ]
  test('unique, order-preserving for arrays and scalars', () => {
    expect(collectOptions(entries, 'tags')).toEqual(['free', 'outdoor', 'ticketed'])
    expect(collectOptions(entries, 'category')).toEqual(['Event', 'Art'])
  })
})

describe('parseNotionId', () => {
  test('extracts a bare id, a URL id, and a dashed uuid', () => {
    expect(parseNotionId('41c42bc4dfb543f49051810b3c5880fe')).toBe('41c42bc4dfb543f49051810b3c5880fe')
    expect(parseNotionId('https://notion.so/me/Findings-41c42bc4dfb543f49051810b3c5880fe?v=1')).toBe('41c42bc4dfb543f49051810b3c5880fe')
    expect(parseNotionId('41c42bc4-dfb5-43f4-9051-810b3c5880fe')).toBe('41c42bc4dfb543f49051810b3c5880fe')
    expect(parseNotionId('nope')).toBe('')
  })
})

describe('what Notion may hold differently', () => {
  test('a ticket Notion holds is sent back as the file it is, an outside link as a link', () => {
    const [mine, link] = toEntry({ properties: { Tickets: { files: [
      { name: 'a.pdf', type: 'file', file: { url: 'https://signed/a.pdf' } },
      { name: 'b.pdf', type: 'external', external: { url: 'https://elsewhere/b.pdf' } },
    ] } } }).tickets
    expect(ticketWriteEntry(mine)).toEqual({ type: 'file', name: 'a.pdf', file: { url: 'https://signed/a.pdf' } })
    expect(ticketWriteEntry(link)).toEqual({ type: 'external', name: 'b.pdf', external: { url: 'https://elsewhere/b.pdf' } })
  })

  const planned = (start) => { const e = toEntry({ properties: { 'Planned Date': { date: { start } } } }); return [e.plannedDate, e.plannedTime] }
  test('an hour written in UTC is read on this clock, one with a local offset as it stands', () => {
    expect(planned('2026-12-29T19:30:00.000Z')).toEqual(['2026-12-29', '21:30'])
    expect(planned('2026-12-29T22:30:00.000+00:00')).toEqual(['2026-12-30', '00:30'])
    expect(planned('2026-12-29T21:30:00.000+02:00')).toEqual(['2026-12-29', '21:30'])
    expect(planned('2026-11-10T19:00:00.000+03:00')).toEqual(['2026-11-10', '19:00'])
  })
  test('a plan is stored with the offset of its own day', () => {
    const start = (date) => toNotionProps({ plannedDate: date, plannedTime: '19:00' })['Planned Date'].date.start
    expect(start('2027-01-15')).toBe('2027-01-15T19:00:00+02:00')
    expect(start('2027-07-15')).toBe('2027-07-15T19:00:00+03:00')
  })
  test('a deadline with an hour is still its day', () => {
    expect(toEntry({ properties: { 'Date Expiring': { date: { start: '2027-01-15T19:00:00.000+02:00' } } } }).dateExpiring).toBe('2027-01-15')
  })
})

test('Skipped and Paid are read and written where the database has them, and never named where it does not', () => {
  const old = toEntry({ id: 'x', properties: { Name: { title: [] } } })
  expect(['skipped' in old, 'paid' in old]).toEqual([false, false])
  expect(Object.keys(toNotionProps(old))).not.toEqual(expect.arrayContaining(['Skipped']))
  expect(Object.keys(toNotionProps(old))).not.toEqual(expect.arrayContaining(['Paid']))
  const now = toEntry({ id: 'x', properties: { Skipped: { checkbox: true }, Paid: { number: 0 } } })
  expect(now).toMatchObject({ skipped: true, paid: 0 })
  expect(toNotionProps(now)).toMatchObject({ Skipped: { checkbox: true }, Paid: { number: 0 } })
  expect(toNotionProps({ ...now, paid: null }).Paid).toEqual({ number: null })
})
