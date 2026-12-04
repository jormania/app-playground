import { describe, test, expect } from 'vitest'
import { toIcs, canExport, exportBlocker, escapeText, foldLine, icsHref, icsFilename, officialUrl } from './ics.js'
import { normalizeEvent } from './model.js'

const NOW = new Date('2026-08-19T12:00:00Z')
const ev = (over) => normalizeEvent({ id: 'r-1', name: 'Concert', ...over })
const lines = (text) => text.replace(/\r\n /g, '').split('\r\n') // unfold
// Properties of the VEVENT itself (the VTIMEZONE has DTSTARTs of its own).
const prop = (text, name) => { const l = lines(text); return l.slice(l.indexOf('BEGIN:VEVENT')).find((x) => x.startsWith(name)) }

describe('what can be exported', () => {
  test('needs a date, a closing date when it is a run, and more than an uncertain mention', () => {
    expect(exportBlocker(ev({ start: null }))).toBe('undated')
    expect(exportBlocker(ev({ start: '2026-08-01', signals: ['long-run'] }))).toBe('openEnded')
    expect(exportBlocker(ev({ start: '2026-08-22', confidence: 'uncertain' }))).toBe('uncertain')
    expect(canExport(ev({ start: '2026-08-22' }))).toBe(true)
    expect(toIcs(ev({ start: null }), NOW)).toBeNull()
    expect(icsHref(ev({ start: null }), NOW)).toBeNull()
  })
})

describe('toIcs', () => {
  test('a timed event: Bucharest wall clock with TZID and the zone’s rules, no invented end', () => {
    const text = toIcs(ev({ start: '2026-08-21T19:30:00+03:00', hasTime: true }), NOW)
    expect(text.endsWith('\r\n')).toBe(true)
    expect(prop(text, 'DTSTART')).toBe('DTSTART;TZID=Europe/Bucharest:20260821T193000')
    expect(prop(text, 'DTEND')).toBeUndefined()
    expect(text).toContain('BEGIN:VTIMEZONE')
    expect(text).toContain('TZID:Europe/Bucharest')
    expect(prop(text, 'DTSTAMP')).toBe('DTSTAMP:20260819T120000Z')
    expect(prop(text, 'UID')).toBe('UID:r-1@radar-b')
  })

  test('a start stored in UTC is written as the Bucharest time it is, across DST', () => {
    const summer = toIcs(ev({ start: '2026-08-21T16:30:00.000Z', hasTime: true }), NOW)
    expect(prop(summer, 'DTSTART')).toBe('DTSTART;TZID=Europe/Bucharest:20260821T193000')
    const winter = toIcs(ev({ start: '2026-12-04T17:30:00.000Z', hasTime: true }), NOW)
    expect(prop(winter, 'DTSTART')).toBe('DTSTART;TZID=Europe/Bucharest:20261204T193000')
    // …and one after midnight lands on the next day.
    const late = toIcs(ev({ start: '2026-08-21T21:30:00.000Z', hasTime: true }), NOW)
    expect(prop(late, 'DTSTART')).toBe('DTSTART;TZID=Europe/Bucharest:20260822T003000')
  })

  test('a date-only event is all-day; a run spans its days (DTEND exclusive)', () => {
    const day = toIcs(ev({ start: '2026-08-22' }), NOW)
    expect(prop(day, 'DTSTART')).toBe('DTSTART;VALUE=DATE:20260822')
    expect(prop(day, 'DTEND')).toBe('DTEND;VALUE=DATE:20260823')
    expect(day).not.toContain('VTIMEZONE')
    const run = toIcs(ev({ start: '2026-08-21', end: '2026-08-31' }), NOW)
    expect(prop(run, 'DTSTART')).toBe('DTSTART;VALUE=DATE:20260821')
    expect(prop(run, 'DTEND')).toBe('DTEND;VALUE=DATE:20260901')
    // Month and year boundaries are calendar arithmetic.
    expect(prop(toIcs(ev({ start: '2026-12-31' }), NOW), 'DTEND')).toBe('DTEND;VALUE=DATE:20270101')
  })

  test('venue + address, the event’s own page, a description naming the sources', () => {
    const text = toIcs(ev({
      start: '2026-08-22', venue: 'Control Club', address: 'Str. Constantin Mille 4',
      summary: 'Improvizație liberă.', link: 'https://control.example/trio', tickets: 'https://tickets.example/trio',
      sources: [{ name: 'Recomandata', url: 'https://r.example' }, { name: 'Wanderlist', kind: 'saved' }],
    }), NOW)
    expect(prop(text, 'LOCATION')).toBe('LOCATION:Control Club\\, Str. Constantin Mille 4\\, București')
    expect(prop(text, 'URL')).toBe('URL:https://tickets.example/trio')
    expect(prop(text, 'DESCRIPTION')).toBe('DESCRIPTION:Improvizație liberă.\\n\\nhttps://tickets.example/trio\\n\\nRadar-B · Recomandata')
  })

  test('missing fields are left out, not written empty', () => {
    const text = toIcs(ev({ start: '2026-08-22' }), NOW)
    expect(prop(text, 'LOCATION')).toBeUndefined()
    expect(prop(text, 'URL')).toBeUndefined()
    expect(prop(text, 'DESCRIPTION')).toBeUndefined()
    expect(prop(text, 'SUMMARY')).toBe('SUMMARY:Concert')
  })

  test('an article in the source list is never used as the event URL', () => {
    expect(officialUrl(ev({ sources: [{ name: 'B365', url: 'https://b365.ro/x' }] }))).toBeNull()
  })
})

describe('escaping and folding', () => {
  test('escapes backslash, semicolon, comma and newlines', () => {
    expect(escapeText('a\\b;c,d\ne\r\nf')).toBe('a\\\\b\\;c\\,d\\ne\\nf')
    const text = toIcs(ev({ name: 'Rock; Roll, and\nmore', start: '2026-08-22' }), NOW)
    expect(prop(text, 'SUMMARY')).toBe('SUMMARY:Rock\\; Roll\\, and\\nmore')
  })

  test('long lines fold at 75 octets without splitting a Romanian character', () => {
    const long = `SUMMARY:${'ăîșțâ'.repeat(30)}`
    const folded = foldLine(long)
    const enc = new TextEncoder()
    for (const l of folded.split('\r\n')) expect(enc.encode(l).length).toBeLessThanOrEqual(75)
    expect(folded.replace(/\r\n /g, '')).toBe(long)
    expect(foldLine('SHORT:x')).toBe('SHORT:x')
  })
})

describe('the download', () => {
  test('is a data: URL a plain anchor can carry, with a readable filename', () => {
    const e = ev({ name: 'Festivalul Strada Armenească', start: '2026-08-21' })
    expect(icsHref(e, NOW)).toMatch(/^data:text\/calendar;charset=utf-8,BEGIN%3AVCALENDAR/)
    expect(icsFilename(e)).toBe('2026-08-21-festivalul-strada-armeneasca.ics')
  })
})
