# Journal of Delights — audit, roadmap and decisions

`src/journal/` · served at `/journal-of-delights-react.html` · guide at
`public/journal-of-delights-guide.html` · legacy app (JSX, no typecheck, never imports
`src/ds/`; see [`LEGACY.md`](LEGACY.md)).

A practice of attention after Ross Gay's *The Book of Delights*: one small thing,
noticed and written down, one per day. The data lives in the owner's Notion database
(bring-your-own token through `/api/notion`); the app keeps a local cache and an outbox
so it reads and writes offline.

This file records the December 2026 audit: what was found, what was changed, the order
of what remains, and the decisions behind it. It is the place to read before changing
the journal's data flow, its sync, or the commonplace layer (connections, Rediscover).

## The rules this work kept

- **The Notion schema is unchanged.** Title, Date, Entry, Tags, People, Photo and Word
  Count are read and written exactly as before. No property was added, renamed or
  repurposed, no page is migrated. `last_edited_time` (always present on a page) is now
  read; nothing new is written.
- **No streaks, scores, ratings, completion percentages or guilt.** Every number in the
  UI says "how many", never "how well". Observations describe; they never grade a
  period.
- **Nothing leaves the device that didn't before.** Connections, motifs, echoes and
  observations are computed in the browser from the entries in memory. No AI service,
  no new API key, no new server function (the 12-function cap is untouched).
- **No new dependency.**
- **AI never rewrites an entry.** None was added; the roadmap keeps any future AI
  optional, consent-based and read-only over the text.

## Audit findings

Verified by reading the code and, where noted, by a test that failed before the fix.

### P0 — data loss, silent failure, or a promise the app broke (all fixed)

| # | Finding | Fix |
|---|---|---|
| P0-1 | A Notion date with a time (`2026-03-02T09:00:00.000+02:00`, which Notion produces when a time is added in its UI) broke date parsing everywhere: the entry vanished from Calendar/Heatmap, the one-per-day check missed it, On This Day skipped it. | `notion.js` `toEntry` keeps the day part only. Test: timed dates. |
| P0-2 | **The outbox stuck silently.** Any permanent refusal (a bad tag, a removed property) stayed first in the queue, and every later offline write waited behind it, forever, with nothing on screen. | `offlineClient.js`: "not now" (offline, 429, 5xx) stops the replay; "no" blocks that op only, with its reason, and the replay goes on. `status()`, `withdraw()`, `unblock()`. `SyncBanner.jsx` shows each blocked write with the choices that fit. |
| P0-3 | **Duplicate creates.** A create whose response was lost (timeout after Notion had written) was queued and sent again on sync: two pages for one day. An offline create could also land on a day another device had already filled. | Before replaying a create, sync asks Notion what is on that date (`findOnDate`). The same text: it landed, the op is dropped. Different text: blocked as `date-taken`, and the banner offers to add it to that day's delight (an editor opens with both texts; the queued copy goes only once that save succeeds) or to discard it. |
| P0-4 | **Edits overwrote changes made elsewhere.** An edit begun on the phone and saved after the same delight was changed on the laptop (or in Notion) replaced it without a word. | `notionClient.updateEntry(id, entry, { base, force })` reads the page first and throws `ConflictError` if it matches neither the copy the edit started from nor the new text. The editor shows what Notion now has, with *Save mine over it* (explicit) and *Read Notion's version*; the edit stays as an edit draft. Offline edits carry their base into the outbox, so a conflict on replay is caught too. |
| P0-5 | **Reminders worker used a stale snapshot.** It decided from state written when the app was last open: the day after writing, the nudge was suppressed ("already written today" was yesterday's), and On This Day announced the matches for the day the app was last opened. | `public/journal-reminders-core.js` (shared by the worker and the tests) decides from `lastWritten` and a by-day map of past delights, against the worker's own today. |
| P0-6 | **"Opens offline" was false.** The service worker handled notifications only; with no connection the installed app showed the browser's offline page. | `journal-sw.js` caches the app shell (own `journal-shell-` prefix, own scope, activate deletes only its own caches); navigations are network-first with the cached shell as fallback, `/api/` is never cached. Verified in Chromium: an offline reload renders the journal. |
| P0-7 | **Export lost photos silently.** It fetched every photo at once through the relay (20 requests / 10 s), so a journal with more than about 20 photos got 429s and those photos were dropped with no message, after a long freeze with no progress. It also used signed URLs that may have expired. | Photos are fetched two at a time, spaced, with a retry on 429; the list is refreshed first when online so the URLs are fresh; progress shows under the bar; the result says how many photos could not be fetched. |
| P0-8 | **Changing the date of a new delight left a stale draft** under the old date, which reappeared in "unfinished" after the delight was saved. | The draft moves with the date. |
| P0-9 | **Edits to a saved delight had no autosave**; a closed tab lost them. | Kept per page id (`jod_edit_drafts`) while dirty, offered back (never applied unasked), cleared on save or discard. |

### P1 — correctness and access (fixed)

- **Calendar and Heatmap were not keyboard-accessible** (divs with click handlers), and
  every cell scanned the whole journal (O(days × entries)). Now buttons with full labels
  and `aria-current`, one Tab stop, arrows/Home/End (`useRovingDays.js`), stepping to the
  previous/next month or year at the edge, and a `Map` lookup. **Future days were
  clickable** and opened an editor that refused to save; now inert.
- **List rows were `role="button"` with buttons inside** (chips, photo), which screen
  readers announce as one muddled control. Now an `<article>` with one open button and
  the chips and photo as separate controls.
- **Tags with commas** were rejected by Notion (option names can't contain them), and
  case variants (`Light` / `light`) created duplicate options. `TagInput` splits on
  commas and reuses an existing option's spelling.
- **Expired photo links** (Notion's signed URLs last about an hour; the offline cache and
  long-open tabs kept old ones) showed broken images. `PhotoImg` shows a quiet
  placeholder and asks for one refresh (throttled to a minute).
- **The open delight was a snapshot**: a refresh behind it (tab regained focus, a sync)
  didn't update it. It is now read from the current list by id.
- **Long journals**: the list rendered every row at once; now 150 at a time with
  "Show more". Pagination past about 2,000 delights could hit the relay's rate limit
  and fail the whole load; the Notion client now retries 429/502/503/504 with
  `Retry-After` or exponential backoff (3 tries).

### What was sound and is unchanged

One-delight-per-date enforcement in the editor; the draft-as-you-type model for new
delights; the offline cache keyed per database; descriptive Stats; the share and email
paths; the six-palette theming shared with the guide; the Back-closes-the-layer model
from the Wanderlist port.

## The commonplace layer (implemented)

A commonplace book is reread as much as written. The journal could only be searched by
what you already remembered; these give ways back that don't need that.

**Search** (`search.js`). Operators, combinable, whatever the scope: `#tag`,
`#"two words"`, `@person`, `"exact phrase"`, `-not`, `year:2025`, `after:2025-03`,
`before:2025-09-15`. Unknown `key:value` is a plain word, so nothing typed is ever
swallowed. Results show the matched words in context (`snippet`, diacritic-safe
offsets). Chips append their operator instead of replacing the search, so they combine.
A search that is exactly one tag or one person gets a **thread card**: how many, over
what stretch, and who/what most often comes with it, as chips that narrow further. This
is the "personal knowledge map", read as a list: a graph visualisation was considered
and rejected (see decisions).

**Connections** (`connections.js`, whose working-out is in `src/shared/connections.js`, shared with Marginalia). For an open delight, up to four related ones, each
with its reasons in words: *Also with Mara*, *Both tagged birds*, *Both mention
"swifts", "chimney"*, *The same day, 2024*. Scoring is fixed and plain: a shared person
0.45 (max two), a shared tag 0.12–0.3 by rarity, shared words as tf-idf cosine (counted
from 0.12; a single shared word only beside another reason; names already counted as
people excluded), the same calendar day in another year 0.25; a pair needs 0.3. Words
in one delight only or in more than a third of them carry no weight. English and
Romanian stopwords, folded diacritics. Candidates come from postings (terms, people,
tags, day), so it never scans the journal pairwise.

**Rediscover** (`RediscoverView.jsx`, `rediscover.js`) — a fourth view:
- a delight at random, seeded by the date (the same all day) with *Another*;
- this month in other years;
- not opened in a while (older than six months, not opened on this device in a year);
  "last opened" is kept locally only (`jod_seen`, capped at 4,000);
- **echoes**: pairs at least 120 days apart that still connect strongly (score ≥ 0.5),
  each delight in one echo at most, computed in slices after first paint and cached
  per entry list;
- what keeps coming back: your tags (≥ 2 delights) and words recurring in ≥ 3 delights
  across ≥ 2 months (one busy week isn't a theme), each a search;
- a few observations, each a sentence with the search that shows its evidence: a word
  newly frequent in the last 90 days, a person present across three or more seasons, a
  motif first noticed over a year ago and noticed again lately. Below eight delights it
  stays quiet;
- recently opened here.

## Saved searches and plain-text export (implemented, P1)

**Saved searches** (`store.js`, `SavedSearches.jsx`). *Save this search* on the hint
line while searching; saved ones sit above the list when no search runs, a tap to run,
× to forget. Stored as `{ query, scope, savedAt }` in `jod_saved_searches`, newest first,
capped at 24; case and spacing don't make a second copy, the scope does. Per device, like
drafts: a search is a way of reading, not part of the journal, so nothing goes to Notion.

**Export** now opens a choice (`ExportModal.jsx`): *Book · HTML* as before (photos baked
in, paced fetches), *Markdown* and *JSON* (`exportText.js`). The text exports are built
from the entries in memory: no requests, offline-safe, instant. Neither embeds photos:
Notion's photo links expire, and data URIs make a text file unreadable, so each delight
names its photo and the HTML export keeps the pictures. Markdown escapes only a line that
Markdown would reinterpret (`# `, `- `, `1. `, `>`, rules, fences) and inline markers in
titles and chips; the writing is otherwise byte-for-byte. JSON (`format: 1`) carries date,
title, entry, tags, people, word count, the photo's name, the Notion page id (null for a
delight still waiting to sync, which is marked `unsynced`).

## Motif to tag, dictation, deferred index (implemented, P2)

**A recurring word becomes a tag** (`bulkTag.js`, `TagMotifModal.jsx`). In Rediscover's
"What keeps coming back", each word motif has a **+#** button. It opens a review: every
delight that holds the word (counted as motifs count it: folded, plural-insensitive),
with the word marked in context, ticked except those already tagged; the tag name is
editable, comma-free, at most 100 characters, and an existing tag that folds the same
is reused so no near-duplicate Notion option is made. Nothing is written until the
button that names the count is pressed. Writes go one at a time, 1.1 s apart (a
conflict-checked update is two relay requests; the relay allows 20 in 10 s), each
against the copy it was planned from: a delight changed elsewhere is skipped and named,
never overwritten. Only Tags change; the writing is never touched. The run can be
stopped, undone at once, or undone later from Rediscover (the last run is kept as
`jod_last_tagging`); undo re-reads the journal first and takes the tag off exactly the
delights that run added it to. Offline, each write joins the outbox like any edit.

**Dictation** (`voice.js`, `Dictate.jsx`, Settings → Dictation). Off by default. When
on, and the browser has the Web Speech API (Chrome, Edge, Samsung Internet), a
microphone (`src/shared/Dictated`, 2026-12-22) sits beside the entry. Finished phrases are appended to the end of
the text; what is still being heard shows beside the button and is never written in.
Nothing is corrected or rewritten. The Settings text says plainly that the browser
sends the audio to its maker's online speech service; the app records and keeps
nothing. Language: device, English (UK/US) or Română. Disabled offline (the service is
online); errors (microphone blocked, no connection, unsupported language) are said in
words.

**Deferred index** (`useConnectionIndex.js`). Up to 1,500 delights the connections index
is built during render, so Related is there on an open delight's first paint. Above
that it is built at the next idle moment after the list paints; until then Related and
echoes don't show. An index built for an older list is never used for a newer one.

## Architecture decisions

1. **Local, deterministic, explainable over learned.** tf-idf with visible shared words
   beats embeddings here: a journal of a few hundred to a few thousand short texts is
   small, the reasons can be shown and checked, it costs nothing, runs offline, needs no
   model download (transformers.js + a multilingual MiniLM is ~25–120 MB and seconds of
   warm-up on a phone), and never sends a word anywhere.
2. **Nothing derived is stored.** The index is rebuilt in memory when the entries change
   (2,000 delights: ~130 ms for index + related in Node; 75 ms to open a delight with
   Related in Chromium). It can't drift from the journal, and there is no new storage to
   migrate or leak.
3. **Conflict detection without a schema change.** The edit's starting copy is the base;
   the page is re-read before writing and compared on content (title, date, text, tags
   and people, order-insensitive). Comparing `last_edited_time` alone was rejected: a
   photo upload or a formula recompute changes it without a conflicting edit.
4. **Ops are independent, so one refusal blocks one op.** Edits to the same delight are
   merged into one op, which is what makes skipping a blocked op safe.
5. **Echoes in slices**, yielding to the browser every 120 delights: 2,000 delights take
   ~3 s of work but the longest frame gap measured while computing was ~200 ms, and the
   rest of the page is usable from the first paint.
6. **No graph view.** A force-directed graph on a 360 px phone is unreadable past a few
   dozen nodes and invites fiddling over reading. Thread cards and Related give the same
   paths through the journal in a form that reads.
7. **Reminder decisions in one shared file** (`journal-reminders-core.js`), loaded by the
   worker with `importScripts` and by the tests, so the worker's logic is tested, not
   copied.
8. **Inactive view buttons show glyphs only** on desktop: a fourth view would otherwise
   wrap the 860 px bar. Each keeps its name as `aria-label` and tooltip.

9. **The service worker caches only what can't go stale under its name**: Vite's hashed
   `/assets/` files and the shell's own files, plus the app page itself after a good
   navigation (`journal-shell-v2`). The first version cached every same-origin GET, which
   would have frozen Vercel's unhashed analytics script at its first copy, and under
   `vite preview` stored the dev server's HTML fallback as a script.

## Feedback and labels (2026-12-21)

Brought in step with Wanderlist and Loom, without touching data flow or the schema:

- **A status line** (`showToast` in `App.jsx`, one `role="status"` region always
  mounted): Delight added / Saved (or "saved on this device" when queued offline),
  Kept as a draft, Draft discarded (**Undo** puts the draft back), Searching for a
  chip's `#tag`/person, Search saved / forgotten / removed (Undo), Synced N changes
  (after a load flushes the outbox), each sync-banner choice (keep mine, use theirs,
  keep as draft, discard), theme changes, Notion connected or disconnected. Export
  keeps its own progress banner.
- **The phone's ⋯ menu is grouped** under captions (*Your journal*: Stats, Export;
  *Appearance*: Next theme, naming the current one; *Help & settings*: How the journal
  works, Settings). The phone's view button names the view where there's room, and
  **+ Today** keeps its word; the scope select and paddings tighten so search keeps
  ~80 px at 360.
- **First visit**: `FirstRunHint.jsx` (`jod_hint_seen` in localStorage) explains
  Today, chips, the search operators and the swipe pager, once.
- **Phones**: the masthead is the wordmark alone.

## Roadmap — what remains, in order

| P | Item | Why | How / where | Cost · risk |
|---|---|---|---|---|
| P3 | Semantic related (embeddings) | Finds kinship without shared words ("fog" ~ "mist"). | transformers.js, multilingual MiniLM, on device, opt-in; reasons still shown as the tf-idf ones. | Large · 25–120 MB download, battery; adds a dependency |
| P3 | Ask the journal (Claude, BYO key) | Natural-language questions over the journal. | `src/shared/anthropic`, consent per question, quoting delights by date, read-only. | Medium · sends text to an API: explicit opt-in every time; never rewrites entries |
| P3 | Writing suggestions | — | **Not recommended.** It works against the practice: the point is the writer's own attention and words. | — |

## Verification (2026-12-04)

- `npm test`: 610 files, 7,944 tests, all passing at the time of writing. Journal suites:
  connections, rediscover, search, offlineClient, notionClient, reminders, export,
  `commonplace.ui.test.jsx` (rows, chips, snippets, thread card, Related, Rediscover,
  sync banner, conflict, calendar keys) and the existing pager tests.
- `npm run typecheck`, `npx eslint src/journal src/shared`, `npm run build`: clean (one
  pre-existing warning in `src/shared/useSwipePager.ts`, not touched here).
- Chromium against the production build at 360, 390, 412 and 1280 px: list, thread
  card, open delight with Related, Rediscover, Calendar with arrow keys; no horizontal
  overflow, no console errors other than `/_vercel/insights/script.js` (present on main
  too, only under `vite preview`). 2,000 synthetic delights: list painted in ~180 ms with
  150 rows in the DOM; Related in 75 ms; echoes found without freezing the page.
  Offline reload after the worker installed: the journal renders from cache.
- **Not verified against a real Notion database** from this environment (no token).
  The Notion paths are covered by tests against recorded response shapes; the first
  real sync after deploying should be watched: create offline, reconnect, edit the same
  delight on two devices.

## Limitations

- Conflict detection costs one extra read per edit when online.
- "Not opened in a while" and "recently opened" are per device.
- Echoes and motifs are English/Romanian-tuned (stopwords); other languages still work,
  with noisier motifs.
- The date-taken merge joins the two texts with a blank line; the writer edits the
  result before saving.
- A delight whose Notion date carries a time is read by its day; saving an edit to it from
  the app writes the day back without the time. Nothing else about the page changes.
