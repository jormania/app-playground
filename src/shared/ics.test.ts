import { describe, expect, it } from 'vitest'
import { icsDays, icsFold, icsHref, icsText } from './ics'

const now = new Date('2026-12-30T10:00:00Z')
describe('a calendar file', () => {
  it('has one whole day for each event, the end being the day after', () => {
    const ics = icsDays('//Test//Days//EN', [{ uid: 'a@t', day: '2026-12-31', title: 'One' }, { uid: 'b@t', day: '2027-02-28', title: 'Two', alert: 'Two today' }], now)
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(ics).toContain('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101\r\n')
    expect(ics).toContain('DTSTART;VALUE=DATE:20270228\r\nDTEND;VALUE=DATE:20270301\r\n')
    expect(ics).toContain('DTSTAMP:20261230T100000Z')
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(1)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })
  it('escapes what the format uses for itself', () => expect(icsText('a;b,c\\d\ne')).toBe('a\\;b\\,c\\\\d\\ne'))
  it('folds by bytes, so that Romanian and emoji are neither cut nor too long', () => {
    const line = `SUMMARY:${'Așteptări și țări 🎬 '.repeat(12)}`
    const folded = icsFold(line)
    for (const l of folded.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75)
    expect(folded.replace(/\r\n /g, '')).toBe(line)
  })
  it('goes on a plain link', () => expect(decodeURIComponent(icsHref('A,B\r\n').split(',').slice(1).join(','))).toBe('A,B\r\n'))
})
