# Click Deck — product, UX and reliability audit (2026-12-09)

Scope: `src/click-deck/`, `public/click-deck-react.html`, `public/click-deck-guide.html`,
`api/notion.js`, `api/clickdeck-pricing.js` and `api/_lib/clickdeck*`, the VitePWA worker,
and the existing tests. Written against the code, not only [`CLICK_DECK.md`](CLICK_DECK.md).
Where the two disagreed, it says so below.

Labels used throughout:

- **[DEFECT]**: confirmed by reading the code and, where noted, reproduced in a test or a
  browser run.
- **[RISK]**: a failure mode the code allows but that wasn't observed.
- **[OPINION]**: a design judgement you are free to overrule.

Items marked ✅ were fixed in this pass. Items marked ⏸ need your decision (section J and
the final report).

**Decisions, 2026-12-09:** the owner approved J-1, J-2 (as a dry run), J-3, J-4 and J-11,
and all five are now implemented. J-16 was declined: offline use isn't wanted. The rest
of the roadmap stays open.

---

## A. Product assessment

Click Deck works because it has a point of view. The timeline reads like a terminal
scrolling back through a life of play. Bracket chips, the YEAR markers and the scan line
make a catalogue feel like an artefact. Six palettes and the CRT overlay are not options
for their own sake: each one is a coherent tribute to a strand of the genre. The Journal
field is treated as writing, not metadata, and the rich-text round trip protects it.

Behind the costume it is a serious data tool. It has a live Notion contract, a nightly job
that prices, flips release states and checks reviews, a discovery pipeline over followed
studios, and an export. That double nature is the thing to protect. Every fix in this
pass was made in the app's own vocabulary: `>` prompts, bracketed actions, uppercase
status words and the existing palette variables. None of it uses a new visual idiom.

**Preserve without negotiation:** JetBrains Mono, square corners, bracket notation, the
glowing timeline and scan line, the six palettes, the optional CRT, the Journal's
formatting, and the slightly eccentric voice ("QUERY EXECUTED... 0 RECORDS FOUND").

## B. UX assessment

**Timeline**

- ✅ **[DEFECT]** The empty and loading states were unstyled. Their CSS lived in
  TimelineView's inline `<style>`, which only renders when there are games. The terminal
  panel for "0 RECORDS" and "QUERYING DATABASE..." therefore never appeared as designed.
  The CSS moved to `theme.css`.
- ✅ **[DEFECT]** One empty state served three situations: an empty collection, a search
  with no hits, and a filter that excludes everything. There are now three states:
  - Collection empty: "COLLECTION EMPTY", a Watchlist hint and [+] NEW ENTRY.
  - Filtered to nothing: "0 OF N RECORDS MATCH", the active search, status and tags, and
    [CLEAR FILTERS].
  - Anything else: the original lines.
- ✅ Search had no clear control. It now has `[X]`, and Escape clears it.
- ✅ The [ALL] chip had no count while every other chip did.
- ✅ Several active tag filters had to be removed one by one. CLEAR ALL appears when more
  than one is active.
- **[OPINION]** Card hierarchy is good. The cover dominates, the title is the accent
  colour, and tags and the journal sit below.
- ⏸ **[OPINION]** The journal renders **in full** on every card, with no clamp. A
  multi-paragraph entry makes that card several screens tall on a phone and breaks the
  timeline's rhythm. A three-line clamp with a `[MORE]` toggle would keep the rich text
  intact; it is a display change only (J-18).
- **[OPINION]** The sort selector ("TIMELINE ▼") is clear enough on desktop. On a phone
  it shares the row with search at half width each. That is acceptable, though a narrower
  sort control would give search more room.

**Analytics**

- ✅ **[DEFECT]** The Timeline's status filter and search were silently carried into
  Analytics. With [T] set to COMPLETED, Analytics showed only completed games and nothing
  said why. It now shows "ALSO FILTERED FROM [T]: STATUS=… SEARCH=…" with [CLEAR].
- ✅ Results now read "MATCHING ENTRIES: N OF M", followed by a one-line `QUERY:` summary
  and [RESET ALL], which resets the eight filter rows, both clouds and the carried filters.
- ✅ Tag and studio cloud items were clickable `<span>`s. They are now `<button
  aria-pressed>`, focusable and announced as toggles.
- ✅/⏸ **[DEFECT, doc drift]** CLICK_DECK.md said the cloud filter is shared with the
  Timeline. That is true for tags. Studio selection is local Analytics state, and it is
  lost when you switch views. The doc now says so. Whether studios *should* be shared is
  J-12.
- ⏸ **[DEFECT, mobile]** Filter rows scroll horizontally with the scrollbar hidden.
  RATING "1★", COMPLETED "12MO" and STEAM "ACCLAIMED" are clipped at 375 px with no
  visible sign that there is more. See F.

**Stats**

- ⏸ **[OPINION/RISK]** "TOTAL VALUE" sums today's Steam prices. It is not money spent,
  and the label doesn't say so.
- ⏸ **[RISK]** Backlog hours count a missing length as 0, so an unknown length looks
  like a short backlog. It should say "N of M with known length".
- ⏸ **[RISK]** "PRICES LAST SYNCED" is the newest `priceUpdatedAt` across all games. One
  manually refreshed game makes the whole collection look freshly priced. The manual
  Coming Soon refresh also stamps Price Updated At without a price check (see E; fixed by J-11).
- The separation of personal rating (★) and Steam rating (%) is clear. Leave it.

**Watchlist**

- ✅ **[DEFECT]** ADD and IGNORE on a discovery candidate showed success and removed the
  candidate even when the Notion write failed. `handleSaveGame` swallowed the error. It
  now returns `true`/`false`, the candidate stays on failure, and the success toast says
  where the game went (Coming Soon or Backlog) and that its tags were inferred.
- ✅ **[DEFECT]** Un-ignore wrote raw Steam genres ("Action", "Early Access") as tags.
  That contradicts the doc, and an unregistered multi-select option makes Notion reject
  the whole PATCH. It now uses `buildInferredTags`, the same curated vocabulary the cron
  uses.
- ✅ A Coming Soon card without a Steam App ID now says it is never checked
  automatically. Previously it simply never updated.
- **[OPINION]** The distinctions between Coming Soon, Released, Ignored and Followed are
  sound. "Why is this suggested" is answered by the studio name on each candidate. Match
  confidence is not surfaced in discovery. A full review queue would be over-engineering
  for a personal catalogue; a "matched by developer name" line would be enough. See J-14.

**Game Editor**

- ✅ **[DEFECT]** CANCEL bypassed the unsaved-changes check, while [X] and Escape went
  through it.
- ✅ **[DEFECT]** `isDirty` ignored fetched fields: App ID, length, Steam review. Fetching
  HLTB and then pressing Escape discarded the result silently.
- ✅ **[DEFECT]** FETCH HLTB and FETCH RATING could stay on "FETCHING..." for good after
  a non-OK response, because the early `return` skipped the reset. Both now use `finally`.
- ✅ FETCH STEAM now says what it will do before you press it. Afterwards it shows the
  matched App ID and title, and marks the match ⚠ UNCERTAIN when the matched name differs
  from the entry's. A missing App ID is explained: no price tracking, reviews or store
  link.
- ✅ Tags are now buttons. At the 7-tag cap the rest are disabled and the label reads
  "FULL, remove one to swap", instead of failing silently on click.
- ✅ The delete confirmation names the game and the consequence: Notion trash for 30
  days, or permanent in demo mode.
- The rich-text warning ("Saving your edit here will replace it with plain text") was
  already correct and prominent. Unchanged.
- ⏸ **[OPINION]** The editor offers a rating for "Playing" games, but the card hides the
  rating for that status. Pick one behaviour.

**Settings**

- ✅ **[DEFECT]** Previewing a theme or CRT and then cancelling left the preview applied
  until reload. Cancel now restores both from storage.
- ✅ Pasting a full Notion database URL now works through `src/shared/notionId`. A
  well-formed id is kept exactly as typed, and the token is trimmed.
- ✅ Token help explains where it is stored, that the relay keeps no copy, where the
  collection actually lives, and how to disconnect.

## C. Messaging assessment

Before this pass, the app had one toast slot with one timer, two banners, and raw
`err.message` strings.

- ✅ **[DEFECT] Toast race.** Every `showToast` started a timeout that cleared *the*
  toast. A message shown at t=0 cleared a newer one shown at t=2.9 s. Toasts are now a
  stack of at most three, each with its own timer. Durations depend on tone: info 3.5 s,
  warn 6 s, error 8 s. Click to dismiss. The stack sits in an `aria-live="polite"` region.
- ✅ **Error vocabulary.** The new `lib/notionErrors.js` maps a failure to one of:
  `offline`, `network`, `auth`, `permission`, `not_found`, `rate_limited`, `validation`,
  `conflict`, `server`, `no_token` or `unknown`. It uses the HTTP status, Notion's
  `code`, and whether the fetch itself rejected. Each kind gets one plain sentence and a
  recovery route. Examples:
  - "Notion rejected the token… replace it in Settings."
  - "The database isn't shared with your integration…"
  - "Notion is rate-limiting… wait a moment."
  - "You're offline — not a problem with your token."
  Previously an offline phone was told its token was invalid.
- ✅ **Sync failure vs. stale data.** If a refresh fails while games are loaded, the
  banner says "Showing your collection as last loaded (HH:MM) — it may be out of date."
  It offers [RETRY] and, only for errors the user can fix there, [SETTINGS]. A failed
  first load shows the banner and no "0 RECORDS" panel, so a failed sync is never
  mistaken for an empty collection.
- ✅ **Write failures name the thing and the outcome.** Examples:
  - "UPDATE FAILED: Loom — rating/status change undone. Notion is rate-limiting…"
  - "SAVE FAILED: "X" was not added."
  - "⚠ Saved, but the cover didn't update…"
- ✅ **Batched nudges.** Price drops and "just released" now arrive as one toast on load,
  not two that raced.
- ✅ **Demo vs live.** The header shows `[NOTION]` or `[DEMO · LOCAL]` in dashed amber.
  Nothing before said which one you were writing to.
- ✅ **Last Sync panel** (Settings) now states its scope honestly:
  - The nightly job runs against the database configured on the server, which is not
    necessarily the one connected in this browser.
  - Only completed runs are recorded.
  - A run older than 30 h is flagged.
  - "Games checked on Steam: X of Y" is shown apart from "Written to Notion: P of X —
    N writes failed".
- ✅ The Coming Soon refresh toast reports failed saves and games skipped for having no
  App ID, instead of a flat "refreshed".
- Still missing: an "information not yet checked" vs. "checked, nothing found" distinction
  on Steam review fields. The data model has `reviewCheckedAt`, so this is a display
  change. See J-15.

## D. Reliability assessment

- ✅ **[DEFECT] Snapshot rollback clobbered concurrent edits.** Status and rating updates
  captured the whole `games` array and restored it on failure. Suppose you change game A
  and then game B, and A's request fails after B's has succeeded. B's change was rolled
  back in the UI while Notion kept it. Rollback is now per game, and only if no newer
  write to the same game has started (`writeSeqRef`). Tests: App.resilience
  "rolls back only the failed game", "does not roll back over a newer write".
- ✅ **[DEFECT] Load race.** `loadGames` can be fired by start-up, Settings save, [RETRY],
  Watchlist refresh and the editor. An older response could overwrite a newer one, and
  the older request's `finally` cleared the newer one's spinner. Each load now takes a
  sequence number, and stale responses are dropped. Test: "ignores a stale loadGames
  response".
- ✅ **[DEFECT] Cover failure rolled back the whole save.** Properties had already been
  written. The UI then showed the old record and invited a retry, while Notion held the
  new one. Now only the cover is reverted, with a warning.
- ✅ **[DEFECT] One failed write aborted the Coming Soon refresh.** Each game is now
  independent, and failures are collected and reported.
- ✅ **[RISK] Unreadable responses.** A 504 HTML page from the proxy made `res.json()`
  throw a SyntaxError, which surfaced as "Unexpected token <". The body is now read
  defensively and classified by status.
- ✅ **New game failure.** Deliberately no automatic retry: a create that timed out may
  have succeeded, and a retry could duplicate it. The message says it was not added.
  A refresh shows the truth.
- ✅ (J-1) **[RISK] Full-record writes overwrite fields the user never touched.** The editor and
  the refresh send every mapped property. Here is how that goes wrong. A tab stays open
  overnight. The cron then writes a new price, or flips the game to Released. You edit
  the journal in that stale tab. Your save writes back the old price and Release Status
  = Coming Soon. The fix is to send only the properties that differ from the record as
  loaded. This changes how canonical data is written, so it waits for your approval
  (J-1).
- ⏸ **[RISK]** There is no retry or backoff on Notion 429s. Users see a clear message
  now, but a burst of status taps can still fail. A small automatic retry for idempotent
  PATCHes only is the safe version (J-6).
- **[RISK, untested]** There is no request timeout on any client fetch. On a hung
  connection the spinner stays until the browser gives up.

## E. Data and integration assessment

**Notion.** Pagination is correct, both client side and in the cron (tested). The schema
stays presence-gated: a missing property is omitted from writes, not nulled, and that
behaviour is unchanged. The rich-text round trip (`journalRich` reused when the text is
unchanged) is intact, and the JSON export now carries `journalRich` too.

**Cron** (`api/clickdeck-pricing.js`). Nothing was changed here; all of it awaits your
decision.

- ✅ (J-2, now a dry run) **[DEFECT, security] `?test=1` skips the auth gate and runs a full live sync.** That
  means paginated Notion reads, Steam calls and real PATCHes. It is not a dry run.
  Anyone who knows the URL can make the job write to your database and burn its 300 s
  budget. The bypass is covered by a test, so it was deliberate. It should either
  require the secret or become a true dry run (J-2).
- ⏸ **[RISK] `?status=1` is readable without an Origin header.** `originAllowed`
  returns true when no Origin is sent, so any script outside a browser can read the last
  run summary, including game titles in `flippedGames`. The exposure is low. Worth
  knowing.
- ✅ (J-3) **[DEFECT] Failed runs leave no trace.** Only completed runs are written to KV. A
  timeout or a 502 leaves the previous success on display. The panel now says "only
  completed runs are recorded", which is honest but a workaround (J-3).
- ⏸ **[DEFECT] `checked` means "got a Steam response", not "considered".** The panel
  relabels it. The field name stays because it is stored data.
- ⏸ **[RISK]** There are no per-request timeouts on Steam, HLTB or Notion calls in the
  cron. One hung request can consume the 300 s budget. At about 121 App IDs with
  sequential Steam calls, the margin will shrink as the collection grows.
- ✅ (J-11) **[DEFECT]** The manual Coming Soon refresh stamps Price Updated At without
  checking the price. It now writes the price it reads from the same response.
- ✅ (J-4) **Scope.** The panel couldn't confirm that the server's database is the one in this
  browser. Exposing a short fingerprint (the last 4 characters of the configured DB id)
  from `?status=1` would let it say "this is your database" or "another database". That
  is a server change (J-4).

**Steam and HLTB.** Failures are now named in the editor. A missing price is shown as
missing, not as free: the card and stats already distinguished `null` from `0`, and that
was confirmed.

**Backup.** ✅ The JSON export was not enough to rebuild the collection. It lacked `id`,
`journalRich`, Release Status, Released At, Release Date, Price Updated At and the review
fields. All are now included. The HTML export now escapes every value: a title with `<`
or a journal containing markup previously broke the page or injected markup. There is
still no restore. With Notion as the canonical store, the export is a safety copy, not a
sync format. The doc should say that plainly.

**Token, threat model.** The token sits in `localStorage` (`cd_notion_token`) and travels
per request to a stateless proxy that neither logs nor stores it (confirmed in
`api/notion.js`). Who can read it:

- any script running on the origin. All playground apps share one origin, so an XSS in
  *any* of them is enough.
- browser extensions with page access.
- anyone holding the unlocked device.

Who can't: the network (HTTPS) and the server. For a single-user personal tool with an
integration scoped to one database, that is a reasonable trade. The blast radius is that
one Notion database, read and write. The shared origin is the real multiplier and the one
worth remembering. Moving the token server-side would need an auth layer this repo
doesn't have. It isn't recommended now. The proxy's rate limit is per serverless
instance and in memory, so it is advisory rather than a guarantee.

## F. Mobile and accessibility assessment

Runtime-checked at 1280×900 and 375×760 (Playwright, Chromium), in the demo and with a
deliberately failing Notion config. There was no horizontal overflow on any screen and no
console errors. Screens checked: Timeline, empty search, Analytics (plain, carried
filters, query), Watchlist, Stats, Editor, Settings, and sync failed.

- ✅ The sync banner squeezed its text into a one-word column at 375 px, with [SETTINGS]
  off-screen. Fixed in this pass: the banner wraps, and on narrow screens the actions sit
  on their own row.
- ✅ Toasts stretch to the full width on phones instead of a fixed 300 px box at the
  edge.
- ✅ Dialog semantics. Editor and Settings have `role="dialog"`, `aria-modal` and a
  label.
- ✅ Banner [VIEW] controls, cloud items and tag chips are now keyboard reachable.
- ✅ The `/` and `n` shortcuts no longer fire over open modals, inside editable text, or
  with modifier keys. `n` previously opened the editor on top of Settings.
- ⏸ **No focus trap or focus restore** in modals. Tab walks out to the page behind.
  `src/shared/useDialog.ts` already provides both, plus Back-to-close. Adopting it is
  the right fix and is low risk, but it touches every modal, so it is proposed (J-7).
- ⏸ Analytics filter rows clip their last options at 375 px, with the scrollbar hidden.
  Fix by wrapping the rows on narrow screens or showing an edge fade. This is a visual
  call (J-9).
- ⏸ Gallery hover overlays (title and year) never appear on touch.
- Reduced motion: the global block in `theme.css` already stops the scan line, the
  pulses and the timeline glow, and the CRT stays optional. That was confirmed, and the
  new blinking cursor in the empty state sits under the same rule.
- Contrast: the muted grey on the Noir and Sierra Nights panels is close to 4.5:1 for
  small text. That wasn't measured per palette. It is worth one pass with a checker.

## G. Quality-of-life opportunities (ranked)

1. ✅ Toasts that don't vanish early or clobber each other.
2. ✅ Errors that say what to do.
3. ✅ The "why is this empty" empty states, with one-click clear.
4. ✅ The demo/live badge.
5. ✅ Analytics query line plus RESET ALL; carried filters made visible.
6. ✅ The editor doesn't lose fetched data on Escape or CANCEL.
7. ⏸ Focus restore after closing a modal: you land back on the card you edited.
8. ⏸ Remember Analytics filters across view switches within a session.
9. ⏸ "Last checked" dates on the Steam review and HLTB values in the editor. The data
   exists.
10. ⏸ Undo for status taps: a 5 s [UNDO] in the toast instead of a confirm dialog. This
    is proportional, because a mis-tap on COMPLETED stamps a completion date.
11. ⏸ A "matched by developer name" line on discovery candidates.
12. ⏸ A cached last-loaded collection for offline viewing. This needs a new localStorage
    key, so it is flagged under the "don't silently change storage" rule.

## H. Technical assessment

- **`App.jsx` is the gravity well.** It runs to about 1,300 lines, holding state, write
  paths, keyboard handling, banners and roughly 300 lines of CSS. The write paths are now
  more coherent: `beginWrite`, `isLatestWrite` and `restoreGame` are shared by
  status/rating, save and delete. The CSS block could move to `theme.css` without risk.
  It wasn't moved, to keep this diff reviewable.
- **Inline `<style>` inside components** is how this app styles itself, and that is fine,
  except where the style is needed when the component renders an alternate branch. That
  is how the empty state lost its styling. The rule: state CSS that has to survive an
  early return lives in `theme.css`.
- **Client/server mirrors** (`watchlistResolver` ↔ `api/_lib/clickdeckWatchlist`, the
  tag vocabulary) are deliberate and protected by matching tests. Only the export of
  `buildInferredTags` changed; the logic did not.
- **Tests.** Coverage was good on pure libraries and thin on App-level behaviour. Added:
  - `App.resilience.test.jsx` (11): rollback, races, toasts, empty states, mode badge,
    shortcut guard.
  - `notionErrors.test.js` (6).
  - `watchlistActions.refresh.test.js` (1).
  - Extensions to the connector, editor, settings, watchlist and analytics suites.
- **Performance.** At around 130 games there is no measurable problem. Every timeline
  card is mounted. The IntersectionObserver only toggles the `in-view` glow class and
  doesn't virtualise. The Analytics and Stats aggregations are memoised. Virtualisation
  would fight the timeline's design and isn't justified at this size. The
  first real cost would be the gallery's full-size cover images at a few hundred
  entries. `loading="lazy"` is already on them. Nothing was optimised on speculation.
- **PWA.** The worker is scoped to `/click-deck-react.html`, registration is PROD only,
  and the cache prefix is owned. All of this matches repo rules (`pwa-scope.test.js`).
  Offline gives you the shell, not the collection. The sync banner now says "You're
  offline" instead of blaming the token, but nothing in the UI explains shell vs. data.
  That would arrive with item G-12.

## I. Proposed design direction

Fix clarity with the language the app already speaks:

- **Prompts for state.** `> QUERY EXECUTED... 0 OF 10 RECORDS MATCH.` explains a
  filtered view better than any illustration would.
- **Brackets for actions.** `[RETRY]`, `[CLEAR FILTERS]` and `[RESET ALL]` are
  consistent with `[E]DIT` and the nav.
- **Colour by meaning.** The accent marks identity and navigation, amber means attention
  or uncertainty, red means failure, and muted grey means explanation. This pass moved
  one informational note off amber for that reason. The demo badge uses dashed amber
  because it is a caveat, not an error.
- **Dashed borders mean "provisional".** They mark the demo badge, carried filters and
  CLEAR ALL: visible but not part of the collection.
- **Say the number.** Write "2 OF 10", "3 writes failed", "X of Y checked on Steam".
  Counts are honest and fit the terminal voice.

No rounded corners, no new font, and no new palette entries were introduced. Every
colour used is an existing variable or the existing failure red.

## J. Prioritised roadmap

**Impact** is H/M/L. **Risk** is the chance of a regression. **Complexity** is S/M/L.
**Data** marks whether the item touches canonical data, the schema, the cron or security
(✔ means it needs your approval). **Independent** means it can ship alone.

| # | Item | Type | Impact | Risk | Complexity | Data | Independent |
|---|------|------|--------|------|-----------|------|-------------|
| 1 | ✅ Diffed writes: send only changed properties from the Editor and refresh | DEFECT (stale-tab overwrite) | H | M | M | ✔ | yes |
| 2 | ✅ `?test=1` is now a real dry run (no PATCH, no KV) | DEFECT (security) | H | L | S | ✔ cron | yes |
| 3 | ✅ Record failed or unfinished cron runs in KV (`last-attempt`) | DEFECT | M | L | S | ✔ cron | yes |
| 4 | ✅ DB-id fingerprint in `?status=1`, so Settings can say whether the cron's DB is yours | RISK | M | L | S | ✔ cron | yes |
| 5 | Per-request timeouts in the cron and the client fetches | RISK | M | L | S | ✔ cron | yes |
| 6 | Bounded 429 retry for idempotent PATCHes | RISK | M | L | S | — | yes |
| 7 | Adopt `useDialog` (focus trap and restore, Back closes) in all modals | a11y | M | L | M | — | yes |
| 8 | Status-tap UNDO in the toast | QoL | M | L | S | — | after 1 |
| 9 | Analytics filter rows: wrap on mobile, or an edge fade | DEFECT (mobile) | M | L | S | — | yes |
| 10 | Stats labels: "current Steam value", known-length coverage, oldest price date | OPINION/RISK | M | L | S | — | yes |
| 11 | ✅ Manual refresh writes the price it reads, so its Price Updated At stamp is true | DEFECT | L | L | S | ✔ canonical | yes |
| 12 | Studio cloud: share with the Timeline (doc already corrected) | OPINION | L | L | S | — | yes |
| 13 | Rating availability for "Playing": align the editor and the card | OPINION | L | L | S | — | yes |
| 14 | "Matched by developer name" on discovery candidates | QoL | L | L | S | — | yes |
| 15 | Review/HLTB "checked on" dates; "not checked" vs "none found" | QoL | M | L | S | — | yes |
| 16 | ~~Offline read-only collection cache~~ (declined) | QoL | M | M | M | ✔ storage | yes |
| 17 | Move App.jsx CSS to theme.css | tech | L | L | S | — | yes |
| 18 | Clamp long journals on Timeline cards with `[MORE]` | OPINION | M | L | S | — | yes |

Recommended order for what remains: **7, 9, 10**, then the rest.
