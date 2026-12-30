# Wanderlist — app notes

🗺️ A friendlier second doorway to a Notion database of city things-to-do (events,
culture, art, movies, venues, ideas). A **triaged backlog** you browse and mark **Attended**
without losing anything, **plus a month calendar** (M2) plotting Planned Dates and
Expiring deadlines — and **one email reminder the day before an item's `Date Expiring`**
closes.

Lives at `src/wanderlist/`, entry `wanderlist-react.html`, guide
`public/wanderlist-guide.html`. React + Vite + Notion.

**Notion paperwork:** a de-personalized **Starter Template**
database lives under Dev → Starter Templates → Wanderlist, linked from the guide's
Connect-Notion section. The *live* database (`Findings`) is under Dev → App Databases → Wanderlist, Radar-B & Marquee
with the rest. It predates the app and sat under **My events** until 2026-12-23, when the
owner had it moved, with the same ID, so that one integration could be given every database.

**Journal of Delights follows (2026-12-04).** At the owner's ask, JoD took this app's
detail-view grammar, Previous/Next, Back-closes-every-layer and list-scroll restore.
The shared parts sit in `src/shared/` — `useSwipePager`, `useBackToClose`, and two
promoted from here: `useDialog` (Modal and Lightbox behaviour) and `text` (`foldText`,
`paragraphs`; `search.js` and `sections.js` re-export them). A change to one of those
reaches both apps; a change to a pager bar or its CSS reaches only the app it is in.

## The look (2026-12-22)

Wanderlist shares a design with Radar-B and Marquee, which feed it: [`src/city/`](src/city/CLAUDE.md).
Read that before restyling anything here. This app's own part is `palette.css` (a folded map: one
family of map blue, rose only for time running out) and `wanderlist.css`. The list is by day
(`byDay.js`), and the week row goes to a day in it. Only something planned has a stop beside it.

**Atlas · Day / Night** is the app's own pair and the default, following the phone until one is
picked. The six palettes from Journal of Delights stay as choices, in the same roles, with accents and
quiet inks moved along their hue to read at 4.5:1. Solarized was written down on every first visit, so
it was moved to Atlas once (`wanderlist_atlas`, in `theme.js` and the entry HTML); a later choice of
it stands. Colour no longer codes category, tag, place, cost or tickets: those are words.

The section below is how it got here; where it differs, this one wins.

## Design-system note (deliberate deviation)

The repo rule is "new apps build on `src/ds/`." Wanderlist **intentionally does not** — it
is self-styled with its own token vocabulary in `src/wanderlist/wanderlist.css`, mirroring
**Journal of Delights** (`src/journal/`), because the brief was to look and feel close to
JoD (which is a legacy, self-styled app) while staying distinct. It imports only from
`src/shared/` (never `src/ds/`), so it passes `src/ds/boundary.test.js`. The registry
`ds: true` flag is set only to suppress the "Legacy" badge (it's a current-gen app, not
legacy); it does **not** mean it consumes the design system.

Identity: Wanderlist keeps its **own typography and layout** (Fraunces / Inter / JetBrains
Mono, an "atlas" masthead) but uses **JoD's full theme system** — the same six palette
presets (Solarized dark/light, Octagon, Quiet Light, Spectrum, Sun) and the header
cycle button — brought over per request "as close to the original as possible"
(`theme.js` + the palette blocks in `wanderlist.css`). Default preset: Solarized dark.

## Architecture (mirrors Journal of Delights)

- **BYO Notion token + database**, stored only in the browser, relayed through the shared
  `/api/notion` proxy (classic API version `2022-06-28`). No token ⇒ **demo mode** on
  fixtures (`src/wanderlist/fixtures.js`).
- Clients: `notionClient.js` (live) wrapped by `offlineClient.js` (localStorage read-cache
  + write-outbox, flush on reconnect); `fixtureClient.js` for demo. `store.js` picks.
- `App.jsx` refetches on mount, on reconnect, and on regaining tab focus (`visibilitychange`,
  throttled to once per 10s) — the last one catches changes made outside this tab entirely,
  e.g. an entry added via Claude.ai's Notion connector while this tab sat in the background.
- Pure logic (tested): `notion.js` (Notion⇄model mapping), `search.js` (status/search/sort
  `triage`), `dates.js` (expiry + past/planned-slipped helpers), `stats.js` (forecast
  counts + Category/Tags/Place frequency ranking), `theme.js`.
- UI: `App.jsx` shell → `MenuBar` (List/Calendar switcher · search · To-do/Attended/All
  filter · sort · Add, left-packed and right-packed respectively around a spacer · ⋯ for
  Stats/theme/guide/settings) → `ListView` / `CalendarView` / `EntryView` / `EntryEditor`
  / `SettingsModal` / `StatsPage`. `ChipInput` (Category single, Tags multi), `PlaceInput`
  (Google autocomplete — sticks on re-edit, never re-searches an already-resolved saved
  value), `MetaChips` (Category/Place/Tags chips, tap to filter, Category carries a small
  type icon via `categoryIcons.js`), `share.js` (OS share sheet / clipboard fallback,
  text-only).

**List behaviour:** the last view, status filter, and sort persist across reloads
(`store.js`'s `loadViewPrefs`/`saveViewPrefs`). The default Expiring-first sort sinks
already-expired, unattended items below a **past** divider instead of floating them to
the top (`search.js`'s tiered `expRank`). Ticket/registration files on an item raise a
**tickets** indicator — shown in the list row's right rail: Photo · Link · Tickets · Going ·
Attended, top to bottom. (It's "tickets", not "paid": an attachment may be a free
registration/booking confirmation, not a purchase — the flag just means "I have proof I'm
in".) Photo/Link/Tickets are situational (only rendered when there's something to show);
Going (only once a Planned Date exists) and Attended are always-visible toggles — a second,
quick-tap path to the same fields the editor sets, distinct from the editor's own
controls. Each gets its own colour, matched everywhere it appears (this rail, the
list/detail/calendar pills, the calendar's dots): **green** = Attended, **blue** = Going
(hollow "still deciding" → filled once confirmed, same language as the calendar's planned
dot), **gold** = Tickets. Off states use `--muted` (not the near-invisible `--faint`) so
"not yet" reads clearly rather than blending into the row; a fixed bug had the calendar
agenda's undecided-planned pill rendering blue (identical to Going's blue) — it's neutral
gray now, matching the list/detail pill's own default. All four rail icons carry a
visibly thicker ring and bolder stroke than the app-wide default, and each fires a short
`navigator.vibrate` pulse on tap (`haptics.js`; a safe no-op where the Vibration API
doesn't exist, e.g. iOS). Tapping Tickets with more than one file opens `TicketsModal.jsx`
— a small list, each opening directly — instead of falling through to the full entry
(exactly one still opens directly via `links.js`'s `openTickets`).

**Every plain `:hover` rule in `wanderlist.css` is scoped to `@media (hover: hover)`.**
Touchscreens fake a persistent hover on tap (Chrome/Android in particular can leave it
"stuck" for several seconds before clearing), so an un-scoped hover rule reads as a
delayed/wrong colour after a real tap — this is what caused the row rail's Going icon to
flash the wrong colour for a few seconds after toggling on a phone. Real mouse/trackpad
devices are unaffected — they still get every hover exactly as before. Two rules mixed
`:hover` with `:focus`/`:focus-visible` (the place-pin icon, the date/time picker's
indicator glyph) and needed splitting so the focus-triggered half stays always-active.

## Notion database schema

**The write mapping now lives in [`src/shared/findings.js`](src/shared/findings.js)**, not
in `src/wanderlist/notion.js` — promoted there when **Radar-B** (`src/radar-b/`, the
Bucharest event radar) became a second writer to this same database, so the two apps
can't drift into writing `"Free"` where the other writes `"free"`. `notion.js` re-exports
every symbol (`toNotionProps` is `toFindingsProps` under its old name), so nothing in
this app's import paths changed and `notion.test.js` still covers it. The table below
stays the human-readable schema; change it here, in `src/shared/findings.js`, and in the
`wanderlist` skill together.

App model: `{ id, name, description, link, category, place, placeUrl, tags[], attended, skipped, going,
cost, paid, dateAdded, dateExpiring, plannedDate, plannedTime, photo, tickets[] }`. Notion properties:

| Property | Type | Notes |
|---|---|---|
| `Name` | title | |
| `Description` | rich_text | chunked to Notion's 2000-char limit |
| `Link` | url | the event page |
| `Category` | **select** | single, extendable inline, **always lowercase** (normalized on read + write) |
| `Place` | **rich_text** | resolved place name (see below) |
| `Map` | **url** | Maps pin link for the place |
| `Cost` | **number** | optional listed price of **one** ticket, in lei; hidden in-app for anything tagged `free`. Never read as money spent |
| `Paid` | **number** | what was spent in all, in lei, whoever it was for. 0 is nothing, empty is not noted. Only the app writes it |
| `Tags` | multi_select | freeform, **always lowercase** (normalized + deduped on read + write) |
| `Attended` | checkbox | you went |
| `Skipped` | checkbox | closed without going. Never on together with `Attended` |
| `Going` | checkbox | added M2.1 — "have I decided to go", separate from `Attended`'s "did it happen". Only meaningful once a `Planned Date` exists; the editor only shows the toggle then, and clearing the date clears `Going` too. Lets you track a concert's date/time while still undecided about attending. |
| `Date Added` | date | app stamps on create |
| `Date Expiring` | date | the deadline to act — drives the reminder, expiry pills, and the calendar's Expiring marker |
| `Planned Date` | date (optional) | the day you plan to go — drives the calendar's Planned marker (renamed from `When` in M2). Optionally carries a **start time** too (no end time) — the app model splits it into `plannedDate`/`plannedTime`, but on the wire it's one Notion date property: a bare day when no time is set, a full ISO datetime (this browser's UTC offset) when it is. `Date Expiring` never carries a time, deadline-only. |
| `Photo` | **files** (M3) | at most one picture — a poster, a photo you took |
| `Tickets` | **files** (M3), multi | ticket PDFs/screenshots, shown separately from Photo |

**Note:** the `Tags` option `going` (a leftover from an earlier, weaker attempt at this same
distinction) was removed from the multi_select vocabulary when the `Going` checkbox was added
— it was never applied to any page, so no data migration was needed.

**Migration from the original "Findings" DB:** `Place` was Notion's native geo/`place`
type, which the classic API can't write — it was converted to **rich_text**, and **`Map`
(url)** + **`Tags` (multi_select)** were added. `When` is optional. Category and Tags select
options were renamed to lowercase in place (Notion options are identified by id, not string,
so renaming an option retroactively re-labels every page that references it — no per-page
edits needed for existing data).

### Category/Tags casing (enforced in `notion.js`)

Both are normalized to lowercase on **every read and write** (`normalizeTag`/
`normalizeCategory` — currently the same function; kept as two names in case they ever
diverge). Tags are also deduped case-insensitively on write. This is a data-layer rule, not
just UI polish — it means a value typed in mixed case anywhere (the app, or directly in
Notion) settles to one canonical casing, so `"Free"` and `"free"` can never fork into two
separate filter chips.

## Place search (Google Places, optional)

`PlaceInput` → `/api/places` proxy (holds `GOOGLE_PLACES_KEY` server-side; Places API New).
`autocomplete` as you type, `details` on pick → stores name in `Place` + Maps link in
`Map`. **Degrades to a plain text field** (stores what you type) when the key is unset,
the request errors, or you're offline — Place is never a hard dependency.

## Email reminder (Vercel Cron + Resend + KV)

Unlike the other apps' *local* notifications, this is a **server-side** email so it lands
with the app closed.

- **Cron:** `vercel.json` runs `GET /api/wanderlist-remind` via **two** daily entries —
  `0 16 * * *` and `0 17 * * *` (UTC) — one per Bucharest DST offset (EEST/+3, EET/+2).
  Hobby-plan cron can't run more than once a day, and can't be told a timezone, so each
  invocation checks the actual local hour and no-ops unless it's genuinely evening there;
  only one of the two ever really sends on a given day. (Hobby cron also has up to ~59min
  of jitter within its scheduled hour, so this lands *around* 7pm, not the exact minute.)
- It reads prefs, queries Notion for unattended items whose `Date Expiring`, `Planned Date`,
  or (`Planned Date` + `Going`) fall on **tomorrow (Europe/Bucharest)**, and sends one digest
  via **Resend**, under the day itself: **You're going**, **Planned, not confirmed yet**, **Last chance**. An item is
  there once, under the first that fits, since a planned night nearly always "expires" that day too. Rows go by the
  hour and lead to the item, a map and any ticket link; "ticket saved" says there is one.
- **One layout** for the evening email, Marquee's part of it and the morning one: `api/_lib/emailLayout.js` (2026-12-25).
- It opens with a **warning when something planned is nearly sold out**: ten seats or fewer, not marked Going, at a
  venue Marquee watches that publishes seat counts. Once per item and date (`api/_lib/marquee/scarce.js`, MARQUEE.md §9.114).
- **The morning of a day you're Going** (2026-12-23): two more entries, `0 5` and `0 6`, reach 8am the same way. That
  run checks no venue and sends only what is Going today: hour, place, map, and the ticket files **attached**, since
  Notion's own links to them die within the hour. If Resend refuses a file, the email goes without it and says where
  the ticket is. Nothing on other days. `prefs.morning` switches it off; `?dryRun=1&morning=1` shows it.
- **Pure rule** in `api/_lib/reminders.js` (`selectDueTomorrow`, `statusesFor`, `zonedHour`,
  `zonedTomorrowKey`, `splitPlannedStart`, `formatTime12`, `buildReminderEmail`) —
  unit-tested in `api/_lib/reminders.test.js`.
- **Prefs** (`{ enabled, email, name, morning }`) live in **Upstash Redis** (`api/_lib/kv.js`, Upstash
  REST via fetch — no npm dep), written from Settings via
  `/api/wanderlist-remind?mode=prefs`, **gated by the Notion token** (only someone with the token can change where mail goes).
  Falls back to `REMINDER_EMAIL` / `REMINDER_NAME` env if KV is absent.

### One endpoint, two modes

`api/wanderlist-remind.js` holds **both** halves — the send and the prefs — separated by
`?mode=prefs`. They used to be two files; they were merged in Aug 2026 because Vercel
Hobby caps this whole repo at 12 serverless functions and it was sitting at exactly 12,
which blocked the next app from deploying at all. Same app, same KV key, same auth gate,
already sharing `api/_lib/reminders.js` — the obvious pair to fold together.

The mode check runs **before** the send path's env-var requirements, so reading prefs
still works on a setup that has KV but no Resend key.

### One-time server setup (env vars)

```
WANDERLIST_NOTION_TOKEN   integration token, shared with the DB (server-side copy for the cron)
WANDERLIST_DB_ID          database id to query
RESEND_API_KEY            Resend key
REMINDER_FROM             verified sender, e.g. "Wanderlist <onboarding@resend.dev>"
CRON_SECRET               (optional) Vercel adds `Authorization: Bearer <secret>` to cron calls
GOOGLE_PLACES_KEY         (optional) enables Place autocomplete
KV_REST_API_URL / _TOKEN  auto-added when you create a Vercel KV store
```

Dry-run (no send): `GET /api/wanderlist-remind?dryRun=1` (carry `?secret=<CRON_SECRET>` if
set) returns the composed email + matched items.

**Send test reminder** (Settings, next to Save) hits the same endpoint with `?test=1`
instead — gated like a prefs write (an `x-notion-token` header must
match the server's `WANDERLIST_NOTION_TOKEN`, so only whoever holds the token can trigger
it), bypasses the `enabled` toggle, and **actually sends** rather than dry-running. If
nothing is genuinely expiring tomorrow it emails one placeholder item instead, so the
button always produces a real message to check end-to-end.

## Calendar (M2, shipped; redesigned 2026-12-30)

`CalendarView.jsx` — a Monday-start month grid, laid out so **where you are reads first**: today is the one
**filled** day, its week a **band** across the grid (carried into the next month's first row), days gone are faint,
the chosen day is ringed. Under the month's name one quiet line says what it holds — "2 going · 1 planned · 7 ending"
— then its money, if any (below). **Two marks at most**, told apart by shape as well as colour: a **filled stop**
(something you're going to), an **open stop** (planned, undecided; drawn only when nothing that day is going), a
**rose dash** (a last day, from `dateExpiring`). Tickets and kinds are not marked on the grid (they were, until
2026-12-30, and it was noise): they are read in the day's rows. Days outside the month carry no marks. The legend
names only the marks the month shows. Each day's `aria-label` (`dayLabel`) still says everything in words,
tickets included.

Under the grid, the **chosen day, headed as the list heads a day** (`DayHead` from `src/city/`): with what Radar-B
and Marquee have on it, each a link landing on the same day. Its rows are the list's: the **time** (or "any time",
or "last day" in rose) and the state on the left, the **name** and **place** on the right, then Link and Tickets.
A day with nothing says so and offers **the next day that has something**. The calendar respects the status
segment and search but not the sort. **Attended items only ever mark a day already past**; a skipped one marks
none. Grid helpers are pure in `dates.js` (`monthGrid`, `stepMonth`, `entriesOnDay`, `rolesOn`); the marker rules
live in the component's `marks` memo since they need `today`. Arrow keys, Home/End and PageUp/PageDown walk the
grid (one day in the Tab order).

## Stats (redesigned 2026-12-30)

`StatsPage.jsx` (off the ⋯ menu; `stats.js` for the sums) is **a page like an item's**, not a dialog: Back at
the top, then parts under their headings in the order they are read. On a phone it covers the list and Back (or
the system back) returns to it; from 1080 px it is the right half beside the list. An item opened from it comes
back to it. The headings, rows and hairlines are the calendar's and an item's page's (`.ct-day`, `.ct-name`,
`.wl-lead`, `.wl-note`).

1. **This week** (`computeOverview`): what you are going to and have planned in the next seven days, by day,
   going first; then what ends in them that you haven't planned; a note on what is past its day and still open;
   and what **Marquee and Radar-B** hold for the same days that you haven't kept (from their ledgers), each a
   link there. Every row opens the item.
2. **Your list:** four figures (open, going, ideas, with tickets; the first three open their tab), then **by
   kind**, **where** (by the venue's name alone, folded, since one venue's address is written several ways) and
   **tags**, each the busiest few with the rest under one "All N" line, every row filtering the list.
3. **Where you've been** (`computeBeen`), only once something is attended: how many, by month, by kind, and the
   places gone back to.
4. **What you paid**, last and **folded shut**: its summary line says this month and the whole. Inside: this
   month (spent, and booked for the rest of it), by month, **one outing, on average** by kind (`perOuting`: what
   you went to with an amount noted, free ones at 0, kinds gone to at least twice), **already paid for, ahead**
   by the month it is planned in (`computeAhead`), what went on things skipped, and what you went to with no
   amount, with **Go through them**.

The sum is always `Paid`, never `Cost`. A visit belongs to the month of its planned day; without one it is in no month.

**The money, kept to the side (2026-12-30).** The app is about going, not spending, so money is never in the list,
the week or the masthead. Two quiet places, both from `Paid`: the calendar's month line ("380 lei spent · 240 lei
booked", `moneyForMonth`: spent is what was closed in that month, booked what is already paid for something still
open planned in it; the whole list, whatever kinds, nothing for a month with no money), and Stats' folded last part.

## Sharing (shipped)

`share.js` + a single **Share…** button in `EntryView`, on the same row as Open link /
Open in Maps. Uses `navigator.share()` where available (surfaces WhatsApp, Email, and
whatever else the device offers) and falls back to a clipboard copy — deliberately just
the one button, since the OS sheet already covers the per-channel cases a WhatsApp/Email
button pair would otherwise duplicate. Text only: name, note, place, links — no
attachments, no app metadata (dates/category/tags/attended aren't part of what
you're telling someone about).

## Photo + Tickets (M3, shipped)

Reuses Journal of Delights' file-upload pipeline almost verbatim (`photo.js`'s client-side
resize, `api/notion-upload.js`'s multipart relay — both already generic/shared, so no new
serverless function was needed) plus one new piece for the multi-file case:

- **Photo** (`PhotoField.jsx`) — at most one, mirrors JoD exactly: pick → resize (max 1600px
  edge, JPEG 0.82) → upload immediately → attach on Save. Shown as a poster panel in the
  detail view (tap → `Lightbox.jsx`, full size) and a small thumbnail in list rows.
- **Tickets** (`TicketsField.jsx`) — multiple files (PDF or image), kept as a **separate**
  field from Photo. Each pick uploads immediately (multi-select supported); the *whole* set
  is written to Notion in one PATCH on Save — Notion's Files & media property has no "append"
  verb, every write replaces the array. `notion.js`'s `toTickets`/`ticketWriteEntry` handle
  this: existing tickets carry a `fileUploadId` (the durable handle Notion's 2025-09-03 File
  Upload API exposes) that lets them be re-included without re-uploading bytes; anything
  without one (rare — e.g. attached outside the app) falls back to its just-fetched signed
  url as an `external` reference, safe only because the write happens within the same short
  editor session it was read in. Shown as a "tickets" section (linked, downloadable) in the
  detail view; having any also raises the **tickets** indicator everywhere else (list rail,
  calendar dot + agenda pill — see above). Named "tickets", never "paid": an attached file may
  be a free registration/booking confirmation, not proof of payment.
- Both require a live connection (same as JoD's photo) — no offline queueing for uploads.

## M4 (shipped)

- **Add to Calendar** on the detail view (`calendar.js`) — a Google Calendar template URL,
  prefilled; a planned date + time (going) arrives as a timed block, a vaguer entry opens
  with the date left to set.
- **Cost** (lei, optional Number property) — a gold chip leading the Category/Tags row in
  `MetaChips` (not a filter), hidden for anything tagged `free` (the editor field disappears entirely once `free` is tagged, and
  any value is dropped on save, so a free thing never carries a cost). No Stats surface, by request.
- **Compact cards (2026-11-12)** — `MetaChips` is at most two rows: Cost · Category · Tags,
  then the pin and Place on one line. With `compact` (list, calendar agenda, map) the place
  chip is a single ellipsized line, full address in its tooltip; the detail view lets it wrap,
  left-aligned, beside the pin. The list's planned pill drops the year when it's the current
  one (`formatMedium(key, today)`), and card padding/gaps are a notch tighter.
- **Ideas filter** (`search.js`'s `isIdea`) — unattended, dateless items, a **subset of
  Backlog**, in the status segment as **Backlog · Going · Ideas · Done · All** (Done was *Attended* until 2026-12-24; Going, what you are going to and haven't yet attended or skipped, joined on 2026-12-30) (the first option's
  value is still `'todo'` internally — only its label changed from "To-do" to "Backlog"); plus a
  **weekly stale-idea email nudge** (Sundays, ≥30 days old — `selectStaleIdeas` in
  `api/_lib/reminders.js`).
- **Map view** (`MapModal.jsx` + `mapView.js`, in the ⋯ menu above Stats) — a **keyless Google
  Maps embed** (`maps.google.com/…&output=embed`, no API key/CSP allowance), showing **one place
  at a time**, centred on the next-expiring entry with a place; a list beneath re-centres the
  map on any entry. A **deliberate reversal** of the earlier "never a map view" stance — and
  itself a second reversal: an interim Leaflet/OpenStreetMap version plotted *all* places as
  custom pins at once, but that was dropped (owner's call) in favour of the familiar Google map,
  accepting one pin at a time. Keep it that way unless asked — no Leaflet/geocoding dependency.
- **Theme picker in Settings → Appearance** (`SettingsModal.jsx`'s `ThemePicker`, swatches from
  `theme.js`'s `PRESETS`) — jump straight to any of the eight palettes; ⋯ → Next theme still
  cycles. The same picker was added to **Journal of Delights** (which had the palettes + cycle
  button but no Settings control) — see its `SettingsModal.jsx`.
- **24-hour time** — `dates.js`'s `formatTime` renders `HH:MM` (Romania uses military time, no
  am/pm); the reminder email's `formatTime24` matches.
- **New PWA icon** — a brass map-pin with a check (a place, ticked off), replacing the old
  compass rose that read too close to Sol Odyssey's. `public/wanderlist-icon.svg` (the manifest,
  favicon, and apple-touch-icon all point at this one SVG).

## Deep links from other apps (shipped)

`wanderlist-react.html#/entry/<notion-page-id>` opens that entry's detail view
directly. Radar-B uses it for its "Deschide în Wanderlist" button — previously
that pointed at the raw Notion page, which is both second-best and a duplicate of
the link its own provenance list already shows.

[`src/wanderlist/deeplink.js`](src/wanderlist/deeplink.js) is deliberately not a
router: the hash is read once at startup, resolved after the list loads, then
cleared with `replaceState` so a reload behaves like a normal visit. Ids are
folded (Notion gives a dashed uuid in `page.id`, a bare 32-char id in `page.url`);
anything that isn't a 32-hex id is ignored rather than guessed at. An id that is
real but absent from the list — filtered out, unsynced, or demo mode — shows a
note offering the Notion page, whose URL is reconstructed from the id alone.

## Swipe on list cards (shipped 2026-12-04)

The list rows use `src/shared/useSwipeAction.ts`, with the same directions as Marquee
and Radar-B: **right marks attended** (the row drops off the Backlog; a toast offers
Undo, as the ✓ rail now does too), **left opens Plan** (`PlanSheet.jsx`: Planned Date,
optional time, Going, with the editor's own "no date clears time and Going" rule).
(Attended doubled as "clear it, I'm not going" until 2026-12-24; see "Attended, Skipped, Paid".) A drag starting on a rail button, link or chip is a tap on that
control, and the click that follows a swipe is swallowed, so a swipe never also opens
the entry. Settings → Gestures turns it off; the choice is stored with the view prefs.
The calendar agenda has no swipes.

## Audit fixes (2026-12-04)

- **Quick edits write only what they change.** The ✓ and Going toggles, swipes and the
  Plan sheet pass `fields` to `updateEntry` (`notionClient.pickProps`). Writing the whole
  entry from this tab's copy overwrote anything Radar-B, Marquee or Claude had changed
  on the row since the list loaded. The editor still writes every property it shows.
  An edit queued offline keeps its field list and replays only those fields; two queued
  edits to one item merge their lists, and a full editor save in the mix makes it a
  full write. Ops queued before field lists existed replay in full, as they did.
- **Delete.** In the editor, two taps; the row goes to Notion's trash (`archiveEntry`),
  with Undo (`restoreEntry`). Deleting needs a connection, except an item that never
  left the outbox.
- **Back closes the layer**: the open item, the editor (back to its item, then the list),
  and every Modal and the Lightbox (`src/shared/useBackToClose`). Leaving an editor with
  unsaved changes asks first, by Back or by Cancel, and Cancel now returns to the item
  that was being edited instead of the list.
- **The list keeps its place.** Returning from an item restores the scroll offset, which
  is read at the tap that opens the item (after that the browser has already clamped
  it). A background refresh (tab regains focus, back online) no longer swaps the list for
  "Gathering your list…"; only the first load does.
- **Search ignores diacritics**: `carturesti` finds `Cărturești` (`search.foldText`).
- **Adding a duplicate says so**: a folded exact-name match shows a hint under Name.
- **Compact rows** (Settings → List, off by default): name, date badges and the
  Going/✓ rail only, nearly twice as many rows per screen; description, chips and the
  photo/link/ticket shortcuts stay on the open item.
- **Plan** is a button on the open item, not only a swipe; the masthead is hidden while an
  item or the editor is open; the editor's Save/Cancel/Delete row sticks to the bottom.

## Reliability, accessibility and quality pass (2026-12-04)

No schema change, no new dependency, no new serverless function; every localStorage key
kept (one added, below). Tests: `offlineSync.test.js`, `sync.ui.test.jsx`,
`a11y.ui.test.jsx`, `editor.ui.test.jsx`, `map.ui.test.jsx`, plus additions to
`dates`/`links`/`notionClient` tests.

### Offline sync (`offlineClient.js`, `SyncBanner.jsx`)

- **Errors are classified** (`classifyError`): network, rate-limited (429) and server
  (5xx/408/409) are **transient** and retried with backoff (15 s doubling, capped at
  10 min; reconnecting or Retry skips the wait). Auth (401), permission/missing (403/404),
  validation (other 4xx) and storage are **permanent**: the op is marked `blocked` and
  waits for the user, never retried in a loop and never dropped.
- **Sync goes op by op** and removes each op as Notion confirms it, so an interrupted sync
  never re-sends what already landed. A blocked op doesn't hold up the ones behind it;
  a transient failure stops the run (the network is down for all of them). One sync at a
  time per database.
- **Duplicate creates on timeout.** A create that fails with a network error may still
  have reached Notion. The op is marked `ambiguous`; before re-sending, `findCreated`
  looks for a row with the same Name created since the first attempt (−2 min). Read-only
  query, no new property. A create that is known never to have been sent skips the check.
- **Other writers stay visible.** A queued *field* edit lays only its fields over the
  fresh server row; a full editor save overlays the whole entry, as before.
- **Storage.** Writing the outbox is checked: if the device refuses (quota, private mode)
  the change is reported as **not saved** (`OfflineStorageError`) instead of looking
  queued. An unreadable outbox is copied once to **`wanderlist_outbox_corrupt:<db>`**
  (new key) and never overwritten; the cache is best-effort.
- **The banner** says what the outbox is doing: offline with the count of changes saved
  on this device; "Not synced yet" with Retry now; "N changes can't sync" with the reason,
  Retry, and Review → per-change **Discard** (confirmed; it's the only copy). A sync that
  lands toasts "Synced N changes". `client.status()` and `client.discardOp(id)` back it.

### Accessibility

- **List rows and agenda cards** are no longer `role=button` containers holding links
  and buttons. The name is the card's one open-button, its `::after` stretched over the
  card (the "card link" pattern), so a tap anywhere still opens it; the link, rail and
  chips sit above it as independent controls. Enter/Space work natively; focus is drawn
  around the whole card. Swipes still start anywhere on the card surface.
- **Calendar days** carry a full label ("Friday, 4 December 2026, today — 2 planned
  (1 going), 1 expiring, tickets on file"), `aria-current="date"` on today,
  `aria-pressed` for the selection, and a roving tabindex. Arrows move by day/week,
  Home/End within the week, PageUp/PageDown by month (clamped to the month's last day).
  Today also gets a bold, underlined number, and each marker its own shape, so nothing
  relies on colour alone.
- **Menus** (Filter, Sort, ⋯): `menuitemradio`/`menuitemcheckbox` with `aria-checked`,
  focus on open, arrows/Home/End, Escape and choosing return focus to the trigger, Tab
  and Back close. **Modal/Lightbox**: the focus trap no longer re-runs (and steals focus)
  on every parent re-render; focus is restored only to an element still on the page.

### Editor and attachments

- **Tickets upload one by one** and every file that lands is kept even if a later one
  fails; each failure (or over-8 MB skip) is named. Closing the editor mid-upload stops
  the batch and sets no state.
- **Object URLs**: a photo preview is made only after a successful upload; replaced,
  cancelled and unsaved previews are revoked, and a failed save re-arms that. Fresh
  ticket previews are revoked on remove and when the editor closes.
- **Save after the entry itself saved**: a failed photo/ticket attach says the entry *is*
  saved and what wasn't attached; Save again retries just that. A new entry appears in
  the list at once, so Cancel after such a failure lands on it. An offline save that
  carried files says the files were not saved.
- **Unattached uploads** (cancelled, closed, failed attach) can't be deleted through
  Notion's API; Notion expires unattached file uploads on its own.
- **Validation**: Link must be a full http(s) address; Cost a number ≥ 0 (it used to be
  dropped silently). Save stays pressable and takes you to the first field to fix; the
  form is `noValidate` so the browser's own bubbles don't compete. Tags pasted with
  commas split into separate chips (Notion rejects commas in select options); inner
  spaces collapse. Planned and Expires stay independent (no min/max between them).
- **Changed?** now notices "removed one ticket, added another" (same count).

### Links, map, toolbar

- **`links.safeHref`**: every stored link (Link, Place URL) goes through it before an
  href. Rows written by Radar-B or Claude can hold a bare `example.com` (made https) or
  something that isn't a web address (no button).
- **Map**: one tap selects (`aria-pressed`, plus an inset bar), the selected place and
  its **Open** button sit right under the map, and double-click no longer opens (it was
  invisible on touch). Says how many entries have no place.
- **Multi-marker map — evaluated, not built.** The keyless Google embed shows one pin by
  design. All pins at once needs either the Maps JavaScript API (API key, billing, CSP
  for `maps.googleapis.com`) or Leaflet + OSM tiles (a new dependency, tile-host CSP,
  and geocoding every free-text Place, which the Notion schema doesn't store). Worth it
  only if the map becomes a primary view; the list-plus-one-pin covers "where is it".
- **Toolbar** fits one row again at 360 px: it was 2 px too wide and wrapped the view
  switcher onto its own row.

### Item view sections (2026-12-04)

The open item follows The Long Listen's grammar, shared with Radar-B's detail view:
a **kicker** (the category, which filters) → **title** → dates → photo → **body**, one
paragraph per blank-line block → **sections**, each under its own small capitalised
label and shown only when it has something in it: **Source**, **Tags** (cost, tags),
**Where** (venue over address, opens Maps, "Everything here" filters by place),
**Tickets**. Presentation only; Notion still holds one Description and one Place.

**The source line** is the shared convention for where a row came from (Findings has
no Sources property): a last Description paragraph `📡 Via <app> — <detail>.`,
written by `withSourceLine` and read by `splitSourceLine` in `src/shared/findings.js`.
Radar-B writes it ("menționat de …"), Marquee writes it since 2026-12-04 ("listed by
<venue>"); Wanderlist shows it as Source, Radar-B strips it from a Findings row's
summary. The editor shows and saves it as part of the Description. `splitPlace` there
is the shared venue/address split (a first part that is a street or a number stays
whole). Rows saved before Marquee wrote the line have no Source section.

**Previous / Next (2026-12-04).** An open item steps to its neighbours in the order it
was opened from: the list as filtered and sorted, or the calendar by date (from the map,
or a deep link, there is no order and no pager). Swipe left for next, right for previous
(touch and pen only; a drag on the photo is left alone), the arrow keys, or the pager bar
fixed to the bottom of the screen, with the neighbour's name and "n / total". The order is frozen at open, so
marking an item attended doesn't shift the way forward. Moving replaces the item in
place, so Back still returns to the list in one step. Shared with Radar-B:
`src/shared/useSwipePager.ts`.

## Feedback and labels pass (2026-12-21)

- **Every action says what it did** in the one toast (`showToast` in `App.jsx`):
  added or saved (and "on this device" when queued offline), Going / Still deciding,
  Marked attended / Back on the Backlog (from the list rail, a swipe or the open item),
  Planned / Plan cleared, Deleted, Restored, a tag or place filter ("Showing everything
  with …"), theme changes, Notion connected or disconnected, and offline changes
  synced. Going, Attended, Plan and Delete carry **Undo**; Plan's Undo restores exactly
  the fields the sheet changed. Messages may take two lines; Undo is a 44 px target.
- **⋯ is grouped** under small captions: *See your list* (Map of your places, Stats),
  *Appearance* (Next theme, naming the current one), *Help & settings* (How Wanderlist
  works, Settings).
- **First visit**: `FirstRunHint.jsx` (`wanderlist_hint_seen` in localStorage) explains
  tap, the tag/place filters, the swipes and the right-hand icons, once.
- **Phones**: the masthead is the wordmark alone; a list card's Category/Tags chips stay
  on one line (fading at the edge; the open item shows them all); the count line never
  wraps; toolbar controls are 34–36 px tall and still fit one row at 360 px.

## The three city apps, closer (2026-12-22)

- **By day is the default order** (`byDay.js`), moved to once for a list saved in another order. The other
  orders are in the funnel's sheet, with Going and Tickets. Calendar is a "Show as".
- **"n more on your list here"** replaces "Everything here": only the backlog, counted before you tap, by
  the exact place, and without the search box or the keyboard (`filterByShared`).
- **Tags filter from the item's page**, not from the row, where the whole card is one target. Going is a
  tap on the stop.
- **The circle is the plan** (2026-12-23), the same in all three apps' lists and week rows: open is planned,
  filled is going, none is only on the list. It used to stand by every item, rose or grey as well, so it said
  little and most could not be tapped. The dashed line joins the planned items of a day, and a group with
  none has no line and no room kept for one.
- **Theme** is light, dark or as the phone, shared with the other two; the palette is this app's own.
- **Pictures in the list** (2026-12-23): the item's Photo, or the one Radar-B or Marquee has for the same event
  (`ledger.js`), or a tile. Since 2026-12-26 what is kept in either app arrives with its picture as the Photo. Plan (Change date, once there is one),
  Going (with a day still to come) and Attended are at the foot of the page: see "The buttons on an item".
- An item says when it is also in Marquee or on Radar-B. The rest is in `src/city/CLAUDE.md`.

## M5+ (parked)

- **Recurring events** — a monthly market, a weekly class currently must be re-added each
  time. Wants a recurrence rule on an entry (and the reminder/calendar logic to respect it).
  Deferred until the need is real; noted here and in project memory so it isn't forgotten.
- Richer reminders (configurable lead time, not just the evening-before, the morning and the weekly nudge);
  a week/agenda calendar layout.

## Still on, and pasting a link (2026-12-23)

- **Still on** (`byDay.js`, `isStillOn`): not attended, the planned day has passed, the last day hasn't. These sat under
  their closing day, weeks down the list. Now one group after the days ahead, the first to close first, each with
  *Pick a new date* (`PlanSheet`'s one-tap days). The week strip still marks the closing day, and a tap there goes to
  the row (`data-last`, read by `src/city/useDays.js`).
- **A new item can start from a link** (`fromLink.js`, `api/_lib/eventPreview.js` behind the photo proxy's
  `mode=link-preview&event=1`). Only what the page publishes as schema.org data is used, only empty fields are filled,
  and the form says which. Several dates, or a run, give the last day and leave the day to you. A price of 0 is
  ignored: sites write it for "not priced yet". An item already saved is never filled in.

## Attended, Skipped, Paid (2026-12-24)

There was one way to close an item and one figure for money. Attended also meant "I never went", so Stats, Radar-B's
and Marquee's "seen" and the places you go back to all counted evenings that didn't happen; and Cost, usually filled
in by an app with the cheapest ticket, was added up as if spent. Two questions now, asked apart:

- **What happened?** Open until it is Attended or Skipped, never both. `isClosed` in `src/shared/findings.js` is the
  one test for "done with" in the three apps; the email has its own copy of the rule (`api/_lib/reminders.js`).
- **What did you pay?** `Paid` is the total, whoever it was for. `Cost` stays one ticket's listed price and only
  offers the sums for 1, 2 and 3 tickets. Bought and not used is Skipped with a Paid; Stats counts it and says so.
  Paid for something still open is not in the sum, and is told apart.

At the foot of an item: the date, then Going until the planned hour and Attended from it (`hasStarted`; a day with no
hour counts from its morning), then Skip. Once closed: Attended and Skipped, a tap on the other moves it over, on the
same one reopens it. **Past** rows in the list have both answers and no round ✓.

The second look (2026-12-23) made the rest follow the same two questions:

- **A row says what its page says.** What is planned and hasn't started has no ✓, and a swipe right is Going; from the
  hour it starts, both are Attended.
- **An attended item keeps its date button**, for the day you went (never one to come). Most exhibitions had none, so they
  were in no month in Stats.
- **A ticket file says Going too**, in the editor, with the switch turned on in front of you; a plan with a ticket or any
  Paid is not warned about seats. Something paid for before it had a date is Going once it gets one.
- **A closed row shows no listed price**, only what was paid; the *Going* tab leaves closed things out, and the calendar
  no longer calls one "going".

- **Paying says Going**, the first time and only while it is ahead. Turned off after that (tickets for someone else),
  it stays off.
- **Paid is offered** on everything but what is free (tagged, or listed at 0). It asks for no ticket file, price or date.
- **Going through the old ones** (`ReviewSheet`, from Done and from Stats): what was attended before this can't be told
  apart by the app, so it asks and never guesses, the ones with a price first. Free ones from before are asked only whether you went
  (`SKIPPED_SINCE` in `stats.js`), and the answer is kept as Paid 0.
- **`skipped` and `paid` are left out of the model when the database has no such column**, and `toFindingsProps`
  writes only what is there. A copy made earlier keeps working, and the email leaves skipped rows out in code, since
  Notion refuses a query that names a missing column.
- In **Marquee** a skipped night reads *in Wanderlist · skipped*, and one skipped on another date says nothing. In
  **Radar-B** it goes with Attended (`hideAttended`). Seats are not warned about for what is skipped or paid for.

## The buttons on an item (2026-12-23)

The first version filled in the *next step*, so tapping Going lit up Attended, which reads as "you've been".

- **Solid with a tick is on, an outline is off, and nothing else at the foot is ever solid.** Going and Attended
  are toggles with `aria-pressed` and a name that doesn't change. The date button does something else, so it
  has a calendar icon. Widths don't change with what is on.
- **No message for a toggle on the item's own page**: the button and the line under the title answer, and the
  button takes it back. The list keeps its message with Undo, since the row may have left. A new plan has one
  everywhere, at once rather than when saved, so its Undo can't reach past a later tap. A failed save says so
  just above the buttons, and the button goes back.
- **Writes queue** (`updateFields`, `settle`): in the order tapped, and the list is read once after the last,
  with what Notion confirmed on top. It used to be read after each, so an older answer could undo a newer tap.

## Audit (2026-12-23)

- **Offline sync**: an item edited again while its change was being sent keeps the later edit (it goes next, as an
  update), a create whose answer was lost is looked up by the name it was sent with, and one deleted meanwhile is
  taken back out of Notion.
- **Planned times**: written with the offset of the planned day, not of the day you plan on. Read, one of this
  device's own offsets means the hour as it stands (older rows carry the wrong one), any other is converted, so an
  hour Claude wrote in UTC is right. `splitPlannedStart` in `src/shared/findings.js`; Radar-B and the email follow it.
- **Tickets**: a file Notion holds is sent back as the `file` it was read as. As `external` it was a link to a
  signed url that stopped within the hour.
- A calendar day lists plans by the hour, and a save no longer shows the old row when Notion is slow to catch up.
