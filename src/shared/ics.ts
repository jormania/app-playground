/**
 * A calendar file (.ics, RFC 5545), made in the browser: nothing is sent anywhere, and the phone's or the computer's own
 * calendar opens it. Here is the format, and the whole-day event most apps need. An app says what its events are called;
 * Radar-B writes its own, as its events have an hour and a place.
 */
export interface CalendarDay {
  /** Stays the same for the same thing, so that adding it again moves it and doesn't double it. */ uid: string
  /** "2027-01-08". */ day: string
  title: string
  about?: string
  url?: string
  /** What the alert that morning says. Without it there is none. */ alert?: string
}

/** Text as the format takes it: backslash, semicolon, comma and line breaks. */
export const icsText = (s: unknown) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n')

/** A line is at most 75 bytes long, and goes on in the next one after a space. A letter of several bytes is never cut in two. */
export function icsFold(line: string): string {
  const enc = new TextEncoder()
  if (enc.encode(line).length <= 75) return line
  const out: string[] = []
  let [cur, bytes, most] = ['', 0, 75]
  for (const ch of line) {
    const b = enc.encode(ch).length
    if (bytes + b > most) {
      out.push(cur)
      // The space it begins with counts too.
      ;[cur, bytes, most] = ['', 0, 74]
    }
    cur += ch
    bytes += b
  }
  if (cur) out.push(cur)
  return out.map((l, i) => (i ? ` ${l}` : l)).join('\r\n')
}
export const icsStamp = (at: Date) => at.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const nextDay = (d: string) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10) }
const digits = (d: string) => d.replace(/-/g, '')

/** Whole days, one event each. `from` is who wrote the file: "//InFlow//Expected payment//EN". */
export function icsDays(from: string, days: CalendarDay[], now = new Date()): string {
  return `${[
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-${from}`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    ...days.flatMap((e) => [
      // The end of a whole day is the day after it.
      'BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${icsStamp(now)}`, `DTSTART;VALUE=DATE:${digits(e.day)}`, `DTEND;VALUE=DATE:${digits(nextDay(e.day))}`,
      `SUMMARY:${icsText(e.title)}`, ...(e.about ? [`DESCRIPTION:${icsText(e.about)}`] : []), ...(e.url ? [`URL:${e.url}`] : []), 'TRANSP:TRANSPARENT',
      ...(e.alert ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(e.alert)}`, 'TRIGGER:PT9H', 'END:VALARM'] : []),
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ].map(icsFold).join('\r\n')}\r\n`
}
/** For a plain `<a href download>`: an address made by a script when it is tapped is swallowed in some of Android's windows (RADAR_B.md §19). */
export const icsHref = (text: string) => `data:text/calendar;charset=utf-8,${encodeURIComponent(text)}`
