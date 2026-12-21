// Dates as a person reads them. Everything is stored and compared as `yyyy-mm-dd`; only the page
// gets words.

function at(iso: string): Date | null {
  const d = new Date(`${iso}T12:00:00`)
  return iso && !Number.isNaN(d.getTime()) ? d : null
}

/** "Tuesday 22 December" in the reader's locale; the raw value if it isn't a date. */
export function dayAndDate(iso: string): string {
  return at(iso)?.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) ?? iso
}

/** "22 December 2026". */
export function longDate(iso: string): string {
  return at(iso)?.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) ?? iso
}

/** "Tue 22 Dec". */
export function shortDate(iso: string): string {
  return at(iso)?.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) ?? iso
}
