// Light capture syntax for every quick-add (LOOM_AUDIT.md §9, "faster capture").
// Two marks, both optional, anywhere in the line:
//   #Skein              — file it under a skein (use _ for a space: #Deep_work);
//                         an existing skein is matched case-insensitively
//   @mon … @sun, @today, @tomorrow, @next — put it on a day (@next = next
//                         Monday); @later sends it to the distaff
// The marks are taken out of the title. Anything else stays text, so "email
// bob@example.com" and "#1 priority" are left alone (a mark needs a letter
// after # and a known word after @, with a space or the line's edge before it).
import { addDays, dateKey, startOfWeek } from './model.js'

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const LONG = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

function dayFor(word, today) {
  const w = word.toLowerCase()
  if (w === 'today') return dateKey(today)
  if (w === 'tomorrow' || w === 'tmr') return dateKey(addDays(today, 1))
  if (w === 'next') return dateKey(addDays(startOfWeek(today), 7))
  if (w === 'later') return null
  let i = DAYS.indexOf(w)
  if (i === -1) i = LONG.indexOf(w)
  if (i === -1) return undefined
  // The coming such day: today counts, a weekday already past this week rolls
  // on to next week's.
  const todayIdx = (today.getDay() + 6) % 7
  return dateKey(addDays(today, (i - todayIdx + 7) % 7))
}

// → { title, skein?, day? }: `skein` / `day` are present only when marked
// (`day` may be null, for @later).
export function parseCapture(text, { skeins = [], today = new Date() } = {}) {
  const out = {}
  let title = ` ${text} `
  title = title.replace(/(\s)#([\p{L}][\p{L}\p{N}_-]*)(?=\s)/gu, (m, sp, name) => {
    const plain = name.replace(/_/g, ' ')
    const known = skeins.find(s => s && s.toLowerCase() === plain.toLowerCase())
    out.skein = known || plain
    return sp
  })
  title = title.replace(/(\s)@([A-Za-z]+)(?=\s)/g, (m, sp, word) => {
    const day = dayFor(word, today)
    if (day === undefined) return m
    out.day = day
    return sp
  })
  out.title = title.replace(/\s+/g, ' ').trim()
  return out
}

// A thread handed in from outside: `?add=Buy wool #Home @fri` (a bookmark, a
// shortcut, another app), or the share sheet, which sends `title`, `text` and
// `url` (see share_target in loom.webmanifest). Returns the text to capture, or
// '' when the URL carries none. The caller strips the parameters before adding,
// so a reload never adds the thread twice.
export const SHARE_PARAMS = ['add', 'title', 'text', 'url']
export function sharedText(search) {
  const q = new URLSearchParams(search || '')
  const add = (q.get('add') || '').trim()
  if (add) return add.slice(0, 500)
  const parts = ['title', 'text', 'url'].map(k => (q.get(k) || '').trim()).filter(Boolean)
  // Share sheets often repeat the title inside the text; keep one copy.
  const unique = parts.filter((p, i) => !parts.some((o, j) => j !== i && o.includes(p) && (o !== p || j < i)))
  return unique.join(' — ').slice(0, 500)
}
