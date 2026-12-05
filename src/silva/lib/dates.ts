const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "20 Aug" this year, "20 Aug 2025" otherwise — a label, not a timestamp.
 *  Anything that does not read as YYYY-MM-DD is returned as it was. */
export function formatShortDate(iso: string, today: Date = new Date()): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return iso
  const [, y, mo, d] = m
  const day = `${Number(d)} ${MONTHS[Number(mo) - 1] ?? mo}`
  return Number(y) === today.getFullYear() ? day : `${day} ${y}`
}
