// Pure mapping between Notion's wire shapes and our clean app model.
// No network, no React — this is the part that gets the heaviest test coverage,
// the same way Touch Grass keeps its logic in plain modules (moments.js, place.js).
//
// App model for one entry:
//   { id, title, date, tags[], people[], entry, wordCount, photo }
// where `date` is a 'YYYY-MM-DD' string, `entry` is the plain essayette text,
// `wordCount` is Notion's read-only formula value (null until saved), and `photo`
// is `{ url, name } | null` — at most one picture, managed out of band via
// notionClient's uploadPhoto/attachPhoto/removePhoto rather than toNotionProps.

// Notion caps a single rich_text object's `content` at 2000 characters. A 500-word
// essayette runs past that, so any text we WRITE has to be split into a sequence of
// rich_text objects, each <= 2000 chars. Reading is the reverse: concatenate them.
export const RICH_TEXT_LIMIT = 2000

// Join an array of Notion rich_text objects back into one plain string.
export function richTextToPlain(richText) {
  if (!Array.isArray(richText)) return ''
  return richText.map(rt => (rt && rt.plain_text != null ? rt.plain_text : (rt?.text?.content ?? ''))).join('')
}

// Split a plain string into Notion rich_text objects, none exceeding RICH_TEXT_LIMIT.
// Empty string -> [] (Notion clears the property). We split on raw length, not words,
// because the cap is about characters; the boundary mid-word is invisible once rejoined.
export function plainToRichText(text, limit = RICH_TEXT_LIMIT) {
  const str = text == null ? '' : String(text)
  if (str.length === 0) return []
  const chunks = []
  for (let i = 0; i < str.length; i += limit) {
    chunks.push({ text: { content: str.slice(i, i + limit) } })
  }
  return chunks
}

// A word count that mirrors the *intent* of Notion's formula
//   length(Entry) - length(replaceAll(Entry, " ", "")) + 1   (i.e. spaces + 1)
// but behaves sanely on the edges the formula gets wrong: empty/whitespace -> 0,
// and runs of whitespace or newlines collapse to one separator. This is guidance
// shown live as you type; Notion's stored Word Count remains the source of truth.
export function wordCount(text) {
  if (text == null) return 0
  const trimmed = String(text).trim()
  if (trimmed === '') return 0
  return trimmed.split(/\s+/).length
}

// Read a Notion page object into our app model. Defensive throughout: a property
// can be missing or a different type if the schema drifts, and we'd rather render
// a half-empty entry than throw on the whole list.
export function toEntry(page) {
  const props = (page && page.properties) || {}
  const titleProp = props.Title || props.Name || {}
  return {
    id: page?.id ?? null,
    title: richTextToPlain(titleProp.title),
    // Day only. A Date edited in Notion can carry a time ("2026-06-23T10:00:00.000+03:00");
    // the app is one-delight-per-day, and every date helper reads YYYY-MM-DD, so a timed
    // date used to fall out of the calendar, the date clash check and every label.
    date: dayOf(props.Date?.date?.start),
    tags: (props.Tags?.multi_select ?? []).map(o => o.name),
    people: (props.People?.multi_select ?? []).map(o => o.name),
    entry: richTextToPlain(props.Entry?.rich_text),
    wordCount: props['Word Count']?.formula?.number ?? null,
    photo: toPhoto(props.Photo?.files),
    // When Notion last saw a change to the page. Read back before an update to spot an
    // edit made elsewhere since this copy was loaded (notionClient.updateEntry).
    editedAt: page?.last_edited_time ?? null,
  }
}

function dayOf(start) {
  if (typeof start !== 'string') return null
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(start)
  return m ? m[1] : null
}

// The Photo property is a Files & media column, but the app enforces "at most one
// picture per delight" — so we only ever look at (or write) a single-element array.
// Notion-hosted files carry a signed `file.url` that expires roughly an hour after
// it's issued; we don't try to cache it, just re-read it on every fresh query.
function toPhoto(files) {
  const f = Array.isArray(files) ? files[0] : null
  if (!f) return null
  const url = f.file?.url ?? f.external?.url ?? null
  if (!url) return null
  return { url, name: f.name ?? null }
}

// Build the `properties` payload for a create/update call. Word Count is a formula
// property — Notion rejects writes to it — so we never include it.
export function toNotionProps(entry) {
  const e = entry || {}
  return {
    Title: { title: plainToRichText(e.title) },
    Date: { date: e.date ? { start: e.date } : null },
    Tags: { multi_select: (e.tags ?? []).map(name => ({ name })) },
    People: { multi_select: (e.people ?? []).map(name => ({ name })) },
    Entry: { rich_text: plainToRichText(e.entry) },
  }
}

// Pull a Notion database/page id out of whatever a user pastes: a full URL like
// notion.so/workspace/Title-<32hex>?v=..., a bare 32-char id, or a dashed UUID.
// The copy that used to live here was character-for-character the shared one,
// boundary comment and all; re-exported rather than deleted so this module's own
// tests still prove the move (R-004). Legacy apps may import from src/shared/ —
// the one-way boundary covers src/ds/ only.
export { parseNotionId } from '../shared/notionId.ts'

// Unique, order-preserving option names pulled from a list of entries — used to
// suggest existing Tags/People values inline without ever forcing a closed list.
export function collectOptions(entries, field) {
  const seen = new Set()
  const out = []
  for (const e of entries || []) {
    for (const name of e?.[field] ?? []) {
      if (!seen.has(name)) { seen.add(name); out.push(name) }
    }
  }
  return out
}