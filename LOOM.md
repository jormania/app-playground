# Loom — weave your week

**[coneofcold.vercel.app/loom-react.html](https://coneofcold.vercel.app/loom-react.html)**

A tactile five-minute weekly planner, and a tribute to LucasArts' **Loom** (1990)
and the SCUMM adventures. Source: [`src/loom/`](src/loom/). Entry shell:
`loom-react.html`. A `react-vite` app that **builds on the shared design system**
(`src/ds/`) — see the [design-system rule](CLAUDE.md) — but reskins it wholesale
to one committed "twilight loom" palette, exactly the way Yoru does.

The brief lives on the Notion page **App Ideas → Loom**. The mission is the
frictionless part; the LucasArts vibe is the paint. The paint must never get in
the mission's way — so the tribute lives in the palette, the lettering, the
verbs and the language, while the core loop (type a task, swipe it, drag it,
flip the view) stays fast and modal-free.

## The idea in one line

Every task is a **thread**. Spin it, warp it across a **day** of the week, gather
it into a **skein** (a project), and rank your threads by hand — the **Ivy-Lee
heatmap** dyes the top thread ember-hot and cools the rest.

## The three views are one dataset

There is a single array of threads (the app's source of truth). The views are
just different groupings/readings of it — toggling never moves data between silos:

- **Skeins** (List view) — threads grouped by skein (project/category). Each skein
  is its own ordered, heat-dyed stack. A skein-and-thread composer up top starts
  new work; each skein has its own inline adder. Skeins sort by first appearance
  plus whatever order you've dragged them into by hand (persisted as
  `prefs.skeinOrder`) — there's no separate sort-mode picker; rows within a group
  always stay manual by hand regardless. Drag the grip (always visible, not a
  hover reveal) to reorder skeins — a real pointer drag, the same technique as
  every other drag in Loom, not native HTML5 drag-and-drop (which never worked
  on touch).
- **The Warp** (Weekly view) — the same threads across the seven days of a
  week (Mon→Sun, with prev/next/"this week"), plus **the distaff** — the backlog
  of day-less threads — and a **Later: N** link for open threads dated after the
  shown week (`groupByWeek` returns `{columns, backlog, later}`; the distaff never
  shows another week's dated threads). The layout is sized to the screen in
  `WeekView.module.css`: one day at ~88% width on phones, changed by swiping
  the card's frame (one flick, one day; no weekday strip since 2026-12-21), three days per view from
  600 px, four from 900 px with a mirrored scrollbar above the columns
  (`.topScroll`, kept in lockstep with native `scroll` listeners and a
  `ResizeObserver`), and all seven side by side from 1200 px, where each row's
  trailing controls become a hover overlay so titles keep their width.
- **The Tapestry** (History view) — a descriptive read *across all weeks* (see
  below). It ignores the live search/focus filters by design.
- **Skeins as cards** (2026-12-21, in the Tapestry's style): each skein is a
  card on the distaff's surface with a small-caps gold title and its count in
  words ("5 threads"; a rhythm skein counts the threads you listed, not every
  daily copy). A rhythm's day picker is a segmented track (Every day /
  Weekdays / Weekends) over seven equal day cells, so no day is cut off.
- **Day cards** (2026-12-21) share the Skeins/Tapestry card heading: the day
  in small gold capitals ("MON 21"), "today" beside it when it is, and the
  count in words on the right ("8 threads"). The distaff's title matches.
- **Plan sheet steps** (2026-12-21) are cards in the same style: the number in
  a small gold ring, the title in small gold capitals, drafts separated by
  hairlines inside their card.
- **Drafts sheet** (2026-12-21): each draft and "Save this week" is a card in
  the same style, the name in small gold capitals with what it holds beneath.
  A draft with nothing to add says so as a plain italic line, not a disabled
  button in capitals.
- **Settings sheet** (2026-12-21): the Guild is four cards in the same style:
  Notion (status, fields, buttons), Your data, Appearance, Vocabulary. Each
  has a gold small-caps title over a hairline; hints are in the thread face.
- **Last sheets** (2026-12-21): Recently unravelled (one card, rows divided
  by hairlines, headed with the count), The past seven days (a card per rhythm
  skein), Re-warp (the thread's card, its skein in gold capitals, the days as
  a sunken segmented track, pill choices) and the first-run hint all use the
  shared card. Every Loom sheet and view now does; the inline pieces (thread
  rows, the quick-add field, the woven fold, menus, bars) are not cards.
- **Bars and menus** (2026-12-21): on phones the three views share the bottom
  row equally (no dead gap before ⚙), and tapping the view you're on scrolls
  to its top. Menu toggles show a switch, on or off (a bare ✓ left a gap when
  off and indented every other item); menus open with a short fade, scroll if
  tall, and show a focus ring. Away from this week, the week label says
  "↺ back to this week" under the dates (a tooltip never shows on a phone).
- **The ground** (`loom.css`): the vignette and warp/weft lines sit on a fixed
  `body::before` layer. As a body background the vignette repeated every screen
  height and drew a seam down long pages. The verb bar's backing runs edge to
  edge (2026-12-21).

## Beyond the core loop (added features)

All of these sit on the same one thread array; none needs a Notion schema change.

- **Plan** — [`components/PlanRitual.jsx`](src/loom/components/PlanRitual.jsx),
  the toolbar's one labelled ritual button (badge = loose ends). Four optional
  steps in one sheet: loose ends (→ Re-warp), rhythms (cast this week), drafts
  (cast one, with the number of new threads it would add) and the distaff count.
  Every line says what is true of the week in plain, friendly words: the
  rhythms step names the rhythm skeins, a draft's status sits under its name,
  and a draft that rhythms already cover says so and that it can be deleted
  (copy reworked 2026-12-21 at the owner's ask).
  It replaces four separate banners/buttons as the way in; the Warp's own rhythm
  and draft banners still appear on this and later weeks, never on past ones.
- **Re-warp (carry-over)** —
  [`components/RewarpRitual.jsx`](src/loom/components/RewarpRitual.jsx). One at a
  time over `carryThreads` (unwoven, dated before this Monday, **rhythm skeins
  excluded** — a missed routine is not debt). For each: a day of this week (its
  own weekday pre-lit), the distaff, weave, or leave. Batch: "all → their
  weekday" (stacked in order per day) / "all → the distaff". It restarts at the
  first thread each time it opens.
- **Drafts** — [`components/DraftsModal.jsx`](src/loom/components/DraftsModal.jsx)
  + [`lib/drafts.js`](src/loom/lib/drafts.js). The sheet works on one week,
  named at its top: the Warp's week, or this week when the Warp shows a past
  one (`planWeek` in App.jsx). Each draft has a single button that states its
  effect — "Add N threads to this week" (`newThreadsForDraftWeek`, which skips
  any item already on that day with the same title) or a disabled "Already on
  this week" (or where they already are when that isn't the days:
  "All in the distaff", "Covered by your rhythms" for a rhythm's day-less seed,
  which the distaff doesn't show, or a mix: `draftAlreadyLabel`). Using it adds the threads, closes the sheet, switches to the Warp
  on that week and says what was added (`applyDraft`). Rename, repeat, the
  thread list and delete (with Undo) sit in each draft's ⋯ menu. "Save this
  week" keeps its open **dated** threads, rhythm skeins excluded, distaff opt-in
  (`draftItemsFromWeek`). A **repeat** draft is offered on each fresh week (the
  cast log stops it nagging). Stored in localStorage; synced between devices
  only through the optional settings page (see "Data").
- **The Tapestry** — [`components/Tapestry.jsx`](src/loom/components/Tapestry.jsx),
  no chart library. Restyled 2026-12-21: a segmented range (This week / 4 / 8 /
  12 weeks, remembered in `loom:tapestry-range`; the old `week` value reads as
  1), a summary card in words (threads woven, other work vs. **routine threads
  counted apart** per rhythm skein, then still open · busiest skein · best day,
  and a note when past weeks left threads unwoven), the cloth, and the open
  week. **Only days that have come count** (`soFar` in `tapestryStats`): an
  upcoming day is drawn dashed and never gets the "still open" dot, and busiest
  skein / best day are ranked by what was *woven* (an untouched Tuesday full of
  future rhythm threads used to be "fullest weekday"). Weeks before the first
  one holding any thread are left out (`firstUsedRow`). Each week row ends in
  its woven total and opens that week: other work listed by name, rhythms as
  one line per day ("Body 5 · Focus 3"). The weekly bar chart was dropped: the
  row totals say the same in less room. No rate, no red, no streaks.
- **Find & focus** — the search field (`matchesQuery`, title + skein; Esc
  clears) and one **More** menu in captioned groups — Show (show woven, fold
  woven — [`WovenFold.jsx`](src/loom/components/WovenFold.jsx)), Plan ahead
  (Drafts, the past seven days), Recover (Recently unravelled) and Help (the
  guide) — built on
  [`components/Menu.jsx`](src/loom/components/Menu.jsx) (menuitem /
  menuitemcheckbox, arrow keys, Escape). No row sort: position is the priority.
  A skein's ⋯ menu renames it (onto an existing name = merge), moves it up or
  down, and sets it as a rhythm. A rename patches the loaded threads (the last
  13 weeks and everything undated) and saved drafts; finished threads older than
  the load window keep the old name in Notion.
- **Capture shorthand** — [`lib/capture.js`](src/loom/lib/capture.js):
  `#Skein` (underscores for spaces, matched case-insensitively to an existing
  skein) and `@mon…@sun`, `@today`, `@tomorrow`, `@next`, `@later`. Every
  QuickAdd goes through `actions.capture`; the hint shows while the field is
  focused and empty. The same parser takes `?add=…` and the share sheet
  (`share_target` in `loom.webmanifest`, `sharedText`); the parameters are
  stripped before the add so a reload can't repeat it.
- **Cross-column drag** — [`lib/dragContext.jsx`](src/loom/lib/dragContext.jsx).
  One drag controller for within-group, day-to-day, distaff and skein moves,
  resolving to one `Day`/`Skein` + `Order` write (plus a re-spacing when ranks are
  worn out, see the heatmap).
  **Against accidental drags** (2026-12-21): on touch the grip lifts only after
  a still hold (`HOLD_MS` 280 ms); moving first is a scroll, and the grip's
  `touch-action: pan-x pan-y` lets it be one. A lifted thread stops the page
  scrolling, buzzes once, and drops only after travelling `DROP_MIN` px. Every
  drop goes through `dropThread` (App.jsx): a reorder in place now says
  "Moved … up/down" with Undo, like a day or skein move.
- **Undo** — every unravel pushes a toast on a DS `useToastStack`, in one
  persistent `aria-live` region; several stack. Undo restores **the same row**
  (`unremove` in the demo, `restoreThread` live) — never a copy — waiting for the
  delete to land first. A delete still queued offline is simply discarded.
- **Recently unravelled** — [`components/TrashModal.jsx`](src/loom/components/TrashModal.jsx),
  More → Recently unravelled. See "Restoring from the trash".
- **Rhythms** — [`lib/rhythm.js`](src/loom/lib/rhythm.js) + model.js
  (`rhythmTemplates`, `rhythmThreadsForWeek`, `splitRhythmThreads`,
  `rhythmTemplateGroups`, `rhythmTemplateHeatRanks`, `rhythmHeatRankFor`,
  `rhythmLast7Days`). Any number of skeins can be rhythms
  (`loom_rhythm_skeins`, each with a `days` mask, `null` = every day), set from
  the skein's ⋯ menu. **The template is the set of titles from day-less undone
  seeds plus instances dated this week or later** (`rhythmTemplates(threads,
  skein, fromKey)`); past instances are history and never feed a cast, a count or
  an edit. Casting places each title on the allowed days, skipping a day that
  already has it. Rhythm threads sit at the top of each day in a tinted block,
  grouped by skein in Skeins-view order; their heat is fixed per (skein, title)
  from the template order. A template row in Skeins shows ×N and acts on its
  instances **from this week on**: a rename patches them, a removal asks first
  (`ConfirmModal`) and offers one Undo for the batch. Long-press a rhythm thread
  in the Warp → "Edit in rhythm". [`RhythmHistoryModal.jsx`](src/loom/components/RhythmHistoryModal.jsx)
  shows the last seven days, descriptive dots only.

  Original design rationale (historical, partly superseded):
  [`LOOM_RHYTHM_DESIGN.md`](LOOM_RHYTHM_DESIGN.md).

## Two voices (the terminology toggle)

Every SCUMM-flavoured word on screen is an **alias**.
[`lib/lexicon.js`](src/loom/lib/lexicon.js) holds two maps with identical keys —
the default **loom** voice (thread · skein · weave · the distaff · the warp · trace ·
the Guild) and a **plain** voice (task · project · complete · the backlog · the week ·
Search · Settings) — and [`lib/lexiconContext.jsx`](src/loom/lib/lexiconContext.jsx)
exposes `t(key)`. Nothing about behaviour changes with the voice; it's chosen in
Settings → Vocabulary and remembered in `loom:lexicon` (with a `storage`-event
sync, same as the theme).

## The heatmap (Ivy-Lee, no priority tags)

Within any group threads are sorted by a manual `order`; **position alone** sets
the heat. `heatRanks(group)` ranks the group's **open** threads (woven threads
take no slot, and search or hiding woven never recolours anything);
`heatVar(rank)` maps a rank to `var(--loom-heat-1…6)` or `var(--loom-heat-tail)`.
The six colours are defined per theme in [`loom.css`](src/loom/loom.css), each
≥4.5:1 against its own background, and the edge also narrows from 6 px to 2 px
with rank, the tail being a dashed hairline — so priority never rests on colour
alone. Each row also carries a screen-reader "Rank N of M".

Reordering rewrites only the moved thread's rank to the **midpoint of its new
neighbours** (`moveRanks` / `rankBetween`), one `Order` write. When the gap has
worn below `MIN_GAP` or two neighbours share a rank, `moveRanks` re-spaces the
group `ORDER_STEP` apart and returns the extra writes. Reorder by dragging the
grip, or focus it and use ↑/↓ (keyboard moves use the visible list, so hidden or
rhythm threads in the same day don't throw the target off).

## Tactile gestures (the "Clear"-app feel)

Per thread row ([`components/ThreadRow.jsx`](src/loom/components/ThreadRow.jsx)):

- **swipe right → weave** · **swipe left → unravel**. On touch the threshold is
  the larger of 72 px and 40% of the row, and the row shows an armed state, so a
  sideways scroll between days doesn't trigger either.
- tap the **knot** (44 px hit area) to weave/unweave · tap the **title** to edit
- the row locks to the horizontal axis only once a swipe clearly dominates
- tap the **title** to open the row: a labelled panel with the text, a **Day**
  field (this week's days plus the distaff), a **Skein** select, **Unravel
  (delete)** and **Done**. Day and skein apply at once through
  `actions.moveThread`; the collapsed row is one line (heat edge, knot, title,
  grip), with the title on a single line and an ellipsis. Wider than 1200 px it
  may take two lines.

## Feedback (the status line)

Every user action reports in one short toast at the foot of the screen
(`notify` in [`App.jsx`](src/loom/App.jsx)): added (and where), moved, woven or
reopened, renamed or merged, a draft or rhythm cast, a rhythm set or unset,
exported, restored, settings saved. Moves, weaves and adds carry **Undo**. A new
info toast replaces the last; deletions keep their own stacked Undo toasts.
Re-warp and other batches stay quiet per thread and report one summary. An
outbox that lands after being offline reports through `useLoom({ onNotice })`.
Errors keep the existing banner toast.

A first-run card ([`FirstRunHint.jsx`](src/loom/components/FirstRunHint.jsx),
`loom_hint_seen` in localStorage) explains tap, swipe, drag and Plan once.

## Data: local-first, Notion-backed

The thread array in React state is what the UI renders; the active client is
written through in the background ([`lib/useLoom.js`](src/loom/lib/useLoom.js)).

- **Demo** (no token) — [`lib/localClient.js`](src/loom/lib/localClient.js), a
  full board in `localStorage` seeded from `fixtures.js`.
- **Live** (token) — [`lib/notionClient.js`](src/loom/lib/notionClient.js) via the
  shared same-origin proxy `/api/notion` (BYO token in `x-notion-token`,
  Notion-Version 2022-06-28; `2026-03-11` for the trash search only). Every
  request goes through the shared token bucket in
  [`src/shared/requestQueue.ts`](src/shared/requestQueue.ts) (~3/s average,
  retries 429/5xx honouring `Retry-After`, which the proxy forwards). Loading
  asks only for the last `HISTORY_WEEKS` (13) of dated threads plus every
  day-less one (`windowFilter`).
- **Writes** — optimistic. A failure that means "not now" (offline, 429, 5xx,
  timeout; see [`lib/errors.js`](src/loom/lib/errors.js)) keeps the change in an
  **outbox** ([`lib/outbox.js`](src/loom/lib/outbox.js), `loom_outbox:<db>`) and
  replays it when the network returns; a refusal (4xx) reverts **only the fields
  that write touched**. A create is tracked until it lands: edits made meanwhile
  are held and sent after it, a delete made meanwhile archives the new page on
  arrival, and a replayed create first looks for its own row (`findCreated`) so a
  lost response can't make a duplicate. The last good board is cached
  (`loom_cache:<db>`) so a live launch offline still opens.
- **Refresh** — on focus after 60 s away and on `online`. The merge keeps rows
  that are temporary, pending, in flight or touched in the last `SETTLE_MS`
  (30 s), so a refresh never undoes what you just did.
- **Status** — the bottom bar says Demo / Notion / Saving… / Offline · N waiting
  and opens Settings.
- **Config sync (optional)** — [`lib/configSync.js`](src/loom/lib/configSync.js).
  Rhythms, drafts, cast logs and skein order are device-local; pasting a Notion
  page in Settings → "Settings page" keeps them in one code block on that page.
  Pulled on load, pushed 1.5 s after a change; the newer `savedAt` wins. No
  database property changes.
- **Your data** — Settings exports JSON or CSV
  ([`lib/portable.js`](src/loom/lib/portable.js)) and, once live, can move the
  demo threads into Notion (skipping any already there).

### Restoring from the trash

Notion keeps a deleted row in its trash for 30 days; Loom reads that trash and can
put rows back. No schema change, no new serverless function.

- **Listing** — `notionClient.listTrashed()`. A normal database query never returns
  trashed rows, so this uses Search with `filter.in_trash` (added to the API in
  July 2026), sorted by `last_edited_time` descending, paginated (capped at 10
  pages of 100). Search sees the whole workspace's trash, so results are narrowed
  to pages whose `parent.database_id` is Loom's database.
- **API version** — that filter is documented against Notion-Version `2026-03-11`
  only, so this one call asks the proxy for it (`TRASH_VERSION`; the proxy's
  allow-list in `api/notion.js` gained it). If Notion refuses it with a 400, the
  call is retried on the classic version. Either way **every result must itself be
  marked trashed** (`in_trash` or `archived`): a version that ignored the filter
  would otherwise return live rows as "deleted".
- **Restoring** — `notionClient.restoreThread(id)` patches `archived: false`, the
  same field the delete sets. It works for rows trashed in Loom or in Notion. The
  row keeps its Name, Skein, Day and Done.
- **Where it lands** — at the bottom of both its skein and its day
  (`orderForRestore` in model.js). While it was gone the others may have been
  reordered into the rank it left, so a restored row never takes back the top
  spot by accident. That is one extra `Order` write after the restore.
- **Search lag** — Search is indexed and can trail a delete or restore by a moment.
  A thread already back on the board is never offered again (the modal filters by
  the live ids); a row deleted seconds ago may not show yet, which is what the
  undo toast is for.
- **What it can't do** — the API can't permanently delete, so emptying the trash
  stays in Notion. After 30 days Notion drops a row and it disappears from the
  list on its own.
- **Demo store** — `localClient` keeps its own trash under `loom_trash` with a
  `trashedAt` stamp, purging anything older than 30 days on read, so the feature
  behaves the same without a token.

### Notion paperwork (per the "Building an App" playbook)

- **Live database** — the owner's "Loom" DB under Notion's **App Databases → Loom** page
  (database id recorded as `DEFAULT_DATABASE_ID` in `store.js`; not a secret — only the owner's integration can open it, so other users must paste their own).
- **Starter Template** — an empty, de-personalized copy under **Starter
  Templates**, documented as "duplicate this to start" in the guide (Notion's
  own one-click Duplicate).
- **Guide** — [`public/loom-guide.html`](public/loom-guide.html), a self-contained
  page in the Loom aesthetic (theme-synced to the app) that walks the whole setup:
  duplicate the template, create an integration, share the DB, paste the token.
  Linked from Settings and from the registry `guide` field.

### Notion schema (documented once, in the guide)

Five properties, names exact. This used to be duplicated in Settings too (a
`<details>` block); removed — the guide is the one place that documents it now,
linked from Settings' intro paragraph.

| Property | Type | App field |
|----------|------|-----------|
| `Name`   | title    | the thread's text |
| `Skein`  | select   | its project / category (List-view grouping) |
| `Day`    | date     | the day it's warped to (empty = backlog) |
| `Order`  | number   | its manual rank (drives the heat) |
| `Done`   | checkbox | woven |

The pure Notion↔app mapping lives in [`lib/notion.js`](src/loom/lib/notion.js)
(`toThread` / `toNotionProps` / `parseNotionId`), the most heavily tested piece.

## The look (two SCUMM-flavoured palettes)

Loom ships **two** committed, SCUMM-flavoured palettes — a dark **Twilight**
(deep petrol-teal dusk, aged Guild gold, candlelit-parchment ink) and a light
**Parchment** (aged daylight paper, brown ink, ochre-gold). Deliberately *not*
the six-palette Journal/Wanderlist system — just two moods for now. Both are set
as `[data-theme]` token overrides in [`loom.css`](src/loom/loom.css), loaded
after `ds/tokens.css`, so every DS component (Modal, Field, Button) adopts the
palette with no per-component special-casing. The theme lives in
[`lib/theme.js`](src/loom/lib/theme.js) + [`lib/themeContext.jsx`](src/loom/lib/themeContext.jsx)
(one `loom:theme` localStorage key shared with the guide, a `storage`-event sync,
and a pre-paint FOUC script in `loom-react.html`); Settings → Appearance picks
one (the guide page has its own ◐ toggle on the same key). The ember→slate heat
ramp keeps its hues in both themes but is tuned per theme for contrast
(`--loom-heat-*`).

Every "selected/on" pill (a rhythm badge, a day-preset/day chip, a filter icon,
a Tapestry range tab…) fills solid with `--color-on-accent` text over `--color-accent` — on
Parchment that pairing only clears ~4.8:1 contrast, noticeably weaker than
Twilight's ~7:1 for the same pattern. Rather than darken `--color-accent`
itself (used everywhere — links, icons, borders — where it already reads
fine), a dedicated `--color-accent-strong` / `--color-accent-strong-hover` pair
exists purely for solid on-accent fills; Twilight's just aliases the ordinary
accent (no change), Parchment's is a deeper ochre (`#6b4a10`, ~7.2:1). Every
solid-fill "on" state in the app uses it now, including the DS primary Button
in Settings (scoped via an inline CSS-custom-property override, no DS change).

Settings ("The Guild") opens from the bottom bar's ⚙ and its status chip. It
holds the Notion connection, the optional settings page, Appearance, Vocabulary
and Your data. Every Loom dialog goes through
[`components/Modal.jsx`](src/loom/components/Modal.jsx), the DS Modal; `<BackCloses>` in
`main.jsx` lets Android's back gesture close it, confirmations included.

- **Type:** Cinzel for the ceremonial lettering (the wordmark, section titles,
  the views); Alegreya for thread text; Inter for small UI and numbers.
- **One interface style.** The floating-pill and icon-tab variants and their
  picker were retired; the toolbar is search + Plan + More (View folded into More in 2026-12), the bottom
  bar is the view switch + status + ⚙. On phones (under 600 px) the header is
  compact and the tagline hidden (the wordmark stays: the owner wants it), the
  week arrows, day heading and thread rows are tightened (rows 40 px, the knot's hit area still 44), and the toolbar
  is sticky with headroom: it tucks away while you scroll down and slides back on
  any scroll up or at the top (`lib/headroom.js`; never while focused or while a
  search is typed). The day strip is gone: you change day by swiping
  a card's frame (20 px side padding on phones, since a sideways swipe on a
  thread weaves or unravels it), and `scroll-snap-stop: always` makes one flick
  one day (2026-12-21, at the owner's ask).
- **Language:** threads · skeins · the warp · the distaff · spin · weave · unravel
  · the Guild (all aliased to plain planner words by the Vocabulary toggle).

## Conventions checklist (all done)

- `kind: "react-vite"` + `manifest` in [`src/apps-registry.js`](src/apps-registry.js)
  (drives both `index.html`'s card grid and the Cabinet).
- `watchInstalled('loom-react.html')` in `main.jsx`; scoped SW registered PROD-only.
- `public/loom.webmanifest` + `public/loom-sw.js` + PWA icon set
  (`npm run gen:loom-icons` from `public/loom-icon.svg` / `loom-logo.svg`).
- `public/loom.webmanifest`'s absolute URL added to `related_applications` in
  `public/cabinet.webmanifest`.
- `loom-react.html` added to `vite.config.js`'s build inputs.
- Pure logic covered by `model.test.js`, `notion.test.js`, `notionClient.test.js`,
  `rhythm.test.js`, `drafts.test.js`, `capture.test.js`, `outbox.test.js`,
  `errors.test.js`, `configSync.test.js`, `portable.test.js`; the write layer by
  `useLoom.test.jsx`; undo and template edits by `App.test.jsx`; the trash by
  `notionClient.test.js`, `localClient.test.js`, `useLoom.test.jsx` and
  `components/TrashModal.test.jsx`. `docs.test.js` fails when the guide or this
  file names a control that no longer exists.
- The 2026-12 audit and what it changed: [`LOOM_AUDIT.md`](LOOM_AUDIT.md).

