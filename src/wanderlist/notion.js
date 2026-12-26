// Pure mapping between Notion's wire shapes and Wanderlist's clean app model.
// No network, no React — the part that gets the heaviest test coverage, mirroring
// Journal of Delights' notion.js. Wanderlist reads/writes the "Findings" database
// (see WANDERLIST.md): a backlog of city things-to-do you triage and check off.
//
// PROMOTED: the Findings schema itself (property names, the rich-text chunking,
// the Category/Tags casing rule, the Planned Date offset handling) now lives in
// src/shared/findings.js, because Radar-B became a second writer to this same
// database and two independent copies of those property names would eventually
// drift. Re-exported here so every import path in this app — and the tests below
// that cover them — is unchanged.
import {
  RICH_TEXT_LIMIT, richTextToPlain, plainToRichText,
  normalizeTag, normalizeCategory, splitPlannedStart,
  toFindingsProps,
} from '../shared/findings.js'

export { RICH_TEXT_LIMIT, richTextToPlain, plainToRichText }
//
// App model for one item:
//   { id, name, description, link, category, place, placeUrl, tags[], attended, going,
//     skipped, cost, paid, dateAdded, dateExpiring, plannedDate, plannedTime, photo, tickets[], pending? }
// where `cost` is an optional number in Romanian lei (null when unpriced; hidden in the UI
// for anything tagged `free`), the listed price of ONE ticket; `paid` is what you spent in all, whoever it
// was for (0 is nothing, null is not noted); `skipped` closes an item you didn't go to, never with `attended`,
// where `plannedDate` is the day you plan to go (drives the calendar's Planned marker),
// `plannedTime` is an optional 'HH:MM' 24h start time for it (no end time — a fixed start
// is all the app tracks; Expires never carries a time, only a deadline day), `going` is a
// separate boolean from `attended` — it answers "have I actually decided to go" for an
// item with a Planned Date, distinct from "did it happen" (you can plan something and stay
// undecided; `going` only ever means something once a plannedDate exists), `dateExpiring`
// is the deadline to act (the Expiring marker), `photo` is `{ url, name } | null` (at most
// one picture, managed out of band via notionClient's uploadFile/attachPhoto/removePhoto
// rather than toNotionProps — same pattern as Journal of Delights), and `tickets` is
// `{ url, name, fileUploadId }[]` — ticket files/screenshots, also managed out of band via
// notionClient's setTickets.
// where every date is a 'YYYY-MM-DD' string | null, `category` is a single string
// | null, `place` is a resolved place name string, `placeUrl` is a Maps link, and
// `tags` is a freeform multi-select.
//
// Planned Date's Notion property carries the time too when set — the property's `start`
// is either a bare 'YYYY-MM-DD' (no time) or a full ISO datetime with this browser's UTC
// offset (see dates.js's localOffsetString). `splitPlannedDate` below is the one place
// that datetime gets pulled apart into the app's separate plannedDate/plannedTime fields;
// every day-key comparison elsewhere in the app (sort, calendar grid, search) keeps
// working against plain plannedDate, untouched by this.







// Read a Notion page object into our app model. Defensive throughout: a property can
// be missing or a different type if the schema drifts, and we'd rather render a
// half-empty item than throw on the whole list.
export function toEntry(page) {
  const props = (page && page.properties) || {}
  const titleProp = props.Name || props.Title || {}
  const planned = splitPlannedStart(props['Planned Date']?.date?.start ?? null)
  return {
    id: page?.id ?? null,
    name: richTextToPlain(titleProp.title),
    description: richTextToPlain(props.Description?.rich_text),
    link: props.Link?.url ?? '',
    category: props.Category?.select?.name ? normalizeCategory(props.Category.select.name) : null,
    place: richTextToPlain(props.Place?.rich_text),
    placeUrl: props.Map?.url ?? '',
    tags: (props.Tags?.multi_select ?? []).map(o => normalizeTag(o.name)),
    attended: Boolean(props.Attended?.checkbox),
    going: Boolean(props.Going?.checkbox),
    // Left out where the database has no such column, so the editor doesn't write one (shared/findings.js).
    ...(props.Skipped ? { skipped: Boolean(props.Skipped.checkbox) } : {}),
    ...(props.Paid ? { paid: props.Paid.number ?? null } : {}),
    cost: props.Cost?.number ?? null,
    dateAdded: props['Date Added']?.date?.start?.slice(0, 10) ?? null,
    dateExpiring: props['Date Expiring']?.date?.start?.slice(0, 10) ?? null,
    plannedDate: planned.date,
    plannedTime: planned.time,
    photo: toPhoto(props.Photo?.files),
    tickets: toTickets(props.Tickets?.files),
  }
}

// The Photo property is Files & media, but the app enforces "at most one picture" — so we
// only ever look at (or write) a single-element array. Notion-hosted files carry a signed
// `file.url` that expires roughly an hour after issue; we don't cache it, just re-read it
// on every fresh query (same as Journal of Delights).
function toPhoto(files) {
  const f = Array.isArray(files) ? files[0] : null
  if (!f) return null
  const url = f.file?.url ?? f.external?.url ?? null
  if (!url) return null
  // Kept with the event by Radar-B or Marquee, by its web address, and not a photo you put there.
  return { url, name: f.name ?? null, ...(f.external ? { borrowed: true } : {}) }
}

// Tickets is Files & media, multi-valued. `fileUploadId`, when present, is the durable
// handle Notion's 2025-09-03 File Upload API exposes for files attached via file_upload —
// it's what lets setTickets() below re-include an existing ticket in a later write without
// re-uploading its bytes. Files attached any other way (or on an older API surface) simply
// won't carry one; setTickets() falls back to their current signed url for those.
function toTickets(files) {
  if (!Array.isArray(files)) return []
  return files.map(f => ({
    url: f.file?.url ?? f.external?.url ?? null,
    name: f.name ?? 'ticket',
    fileUploadId: f.file_upload?.id ?? null,
    ...(f.file?.url ? { hosted: true } : {}),
  })).filter(t => t.url)
}

// Build one Tickets-array write entry for a ticket already known to the app (existing,
// possibly re-included, or freshly uploaded). Prefers the durable file_upload id; falls
// back, for a file Notion holds, to the `file` object it was read as, which keeps it: Notion reads every
// upload back that way, without its id. Sent as `external` instead, it would be a link to a signed url that
// stops working within the hour. Only a real outside link is `external`. Pure + exported
// so the write shape is unit-testable without a network call.
export function ticketWriteEntry(ticket) {
  const name = ticket?.name || 'ticket'
  if (ticket?.fileUploadId) return { type: 'file_upload', file_upload: { id: ticket.fileUploadId }, name }
  if (ticket?.hosted) return { type: 'file', name, file: { url: ticket.url } }
  return { type: 'external', name, external: { url: ticket.url } }
}

// Build the `properties` payload for a create/update call. The mapping itself is
// the shared Findings schema (src/shared/findings.js) — this is the app's name for it.
export const toNotionProps = toFindingsProps

// Pull a Notion database/page id out of whatever a user pastes: a full URL, a bare
// 32-char id, or a dashed UUID. The copy that used to live here was character-for-
// character the shared one; re-exported rather than deleted so this module's own
// tests still prove the move (R-004, the pattern Loom's notion.js already follows).
export { parseNotionId } from '../shared/notionId.ts'

// Unique, order-preserving option values pulled from a list of items — used to
// suggest existing Category / Place / Tags values inline without a closed list.
// `field` is 'tags' (array) or a scalar field like 'category' / 'place'.
export function collectOptions(entries, field) {
  const seen = new Set()
  const out = []
  for (const e of entries || []) {
    const raw = e?.[field]
    const values = Array.isArray(raw) ? raw : (raw ? [raw] : [])
    for (const name of values) {
      if (name && !seen.has(name)) { seen.add(name); out.push(name) }
    }
  }
  return out
}
