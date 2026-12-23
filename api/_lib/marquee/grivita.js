// Teatrul Grivița 53 — https://www.grivita53.ro/
//
// Rung 2 (embedded data), one request. The site is a Next.js app whose homepage
// calendar is drawn from a `"shows":[…]` array that Next serialises into the
// page as `self.__next_f.push([1,"…"])` strings. Each show carries every date it
// plays, with a full year and hour, its poster and its ticket link, so this reads
// that array rather than the rendered cards, which print no year.
//
// Tickets are sold on bilet.ro, which answers a server with a Queue-it waiting
// room (the reason CNDB is not read from there either). So the only ticket fact
// available is the theatre's own button: a link means on sale, a label that says
// sold out is believed, and there is never a seat count or a price.

import { TICKET, makeEvent, parseTime, absoluteUrl } from './shared.js'

const BASE = 'https://www.grivita53.ro/'
const CHUNK = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g
const SOLD_OUT = /sold[\s-]*out|epuizat/i
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** The page's data payload, its string chunks decoded and joined in order: one
 *  value may be split across two of them. */
function payload(html) {
  let out = ''
  for (const [, literal] of String(html ?? '').matchAll(CHUNK)) {
    try {
      out += JSON.parse(literal)
    } catch {
      // One malformed chunk is not worth losing the rest of the page for.
    }
  }
  return out
}

/** The JSON array that opens at `start`, or null. Brackets inside strings (a
 *  synopsis is free text) are not brackets. */
function arrayAt(text, start) {
  let depth = 0
  let quoted = false
  for (let i = start; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '\\') i++
      else if (c === '"') quoted = false
    } else if (c === '"') quoted = true
    else if (c === '[') depth++
    else if (c === ']' && --depth === 0) {
      try {
        return JSON.parse(text.slice(start, i + 1))
      } catch {
        return null
      }
    }
  }
  return null
}

function showsIn(html) {
  const text = payload(html)
  const at = text.indexOf('"shows":[')
  return (at === -1 ? null : arrayAt(text, at + '"shows":'.length)) ?? []
}

// Next replaces a long text with a reference ("$1d") to another part of the payload.
const prose = (text) => (typeof text === 'string' && !text.startsWith('$') ? text : null)

export default {
  id: 'grivita',
  label: 'Teatrul Grivița 53',
  rung: 'embedded-json',
  // Eleven dates when this was built. A small repertory house can honestly be
  // down to a couple, so only a near-empty calendar is suspicious.
  minItems: 2,

  // Always the homepage: it is the one page that carries the calendar, whichever
  // of the theatre's pages was pasted.
  requests: () => [{ url: BASE }],

  parse(pages, { venue } = {}) {
    const events = []
    for (const show of showsIn(pages[0]?.body)) {
      if (!show || show.is_archived) continue
      const tickets = /^https?:/.test(show.ticket_link ?? '') ? show.ticket_link : null
      const soldOut = SOLD_OUT.test(show.ticket_label ?? '')
      for (const showing of show.show_dates ?? []) {
        if (!ISO_DATE.test(showing?.performance_date ?? '')) continue
        events.push(makeEvent({
          venue: venue.name,
          title: show.title,
          date: showing.performance_date,
          time: parseTime(showing.time),
          link: show.slug ? absoluteUrl(`/spectacol/${show.slug}`, BASE) : null,
          image: show.show_posters?.[0]?.image_url ?? show.poster_url ?? null,
          description: prose(show.description),
          ticketState: soldOut ? TICKET.SOLD_OUT : tickets ? TICKET.OPEN : TICKET.NONE,
          ticketsUrl: tickets,
        }))
      }
    }
    return events.filter(Boolean)
  },
}
