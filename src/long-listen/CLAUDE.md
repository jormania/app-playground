# The Long Listen — rules for working here

Moved from the root `CLAUDE.md`'s app map on 2026-10-25; loads when work touches
`src/long-listen/`. The app's full doc is [`LONG_LISTEN.md`](../../LONG_LISTEN.md),
and what comes after release one is [`LONG_LISTEN_ROADMAP.md`](../../LONG_LISTEN_ROADMAP.md).

- **Strict TS, DS.** An orchestral curator. BYO Anthropic key in Settings; Claude is
  called from the browser like every app (`curator/`, prompts versioned). The
  primary DB is IndexedDB; Notion is a one-way mirror through the shared relay. The
  user guide is a Claude Docs doc, like KeyPath's.
- **Read before touching:** LONG_LISTEN.md's "facts vs curation", and the rule that a
  returning theme expands, never restarts.
- **Release two** added concerts (a POST share target in its manifest and worker),
  "Live in Bucharest" through Marquee's one endpoint (no function of its own), and
  `npm run check:curation` — six listener profiles through the real prompts on the
  owner's key, **never in CI**.
- **Release three** (stamped 14 October 2026) added a sitting for tonight, the season
  in review (`#/season/<n>`, written only on request) and soloists placed per concert
  work (`domain/concertSoloists.ts`).
- **Release four** (§21) added your earlier hearing, words on tap (a closed term
  list, `domain/glossary.ts`), before and after a concert ("I'm going" on Live in
  Bucharest, `#/before/<key>`) and composer pages (`#/composer/<name>`).
- **The QoL audit** (23 October 2026, §26–§30) added performer pages
  (`#/performer/<name>`), a masthead way back to the work playing, and Library views.
  Read §26 before touching backup, waits or the listening view.
- **Release six** (stamped 12 December 2026) added the side room: a second room with
  its own IndexedDB database, weeks, taste, brief (`SIDE_VOICE`), palette, settings and
  glossary (`domain/sideGlossary.ts`), walled off one way (`curation/otherRoom.ts`).
  Read LONG_LISTEN.md's "Rooms" before touching anything a room could share; room-aware
  code takes a `Room`/`GlossaryRoom` and defaults to the main hall.
- **Stats** (`#/stats`, 24 December 2026, §44): a page to each room, and the only screen with counts or hours. Its
  figures read Spotify's history, so none may reach a prompt; a word on a *skipped* work is kept on the work, never the
  recording, which would read as heard.
- **The stabilisation pass** (§31) sets the vocabulary (a *direction*, *left open*,
  *how it landed*) and caps the curator at two references to the listener a
  programme. Read it before changing a prompt or the taste profile's shape.
- **What a skip or a love may teach** (§45, 24 December 2026): the listener's words go to the curator, no rates or figures.
  One skip is never a dislike (`temperSkips`), *not tonight* is never taste, and a love leads at most one direction in
  three. Read it before changing `READING` in the prompts, or what the context sends.
- **Two looks** (25 December 2026, LONG_LISTEN.md "The stage look"): Settings → Look, *Stage* or *Classic*, one setting
  for both rooms. Stage rules live only under `:root[data-look="stage"]` at the end of the stylesheets, so *Classic*
  stays the old look exactly; a new style for the stage goes there, never into a classic rule. Just the music never
  shows the cover or the drawing (`components/ScoreMark.tsx`).
- **Release seven** (stamped 26 December 2026) is the stage look across every page, with Where next, the record pages
  and Stats redone. Record pages mark their sections only through `components/MarginSection.tsx`: `arabic` for a
  sequence in time (Journal weeks, threads), `roman` for the parts of one portrait (Notebook), `letter` for an index
  (Library, Words, a performer's page, through `components/ComposerIndex.tsx`); the season review is roman too. A new
  record page takes one of the three there, never its own margin (`MarginSection.test.tsx` holds it).
- **Release eight** (stamped 26 December 2026) is the back room: a third room for records by bands and songwriters, with
  its own database, brief (`BACK_VOICE`), settings, words (`domain/backGlossary.ts`) and look, and no concerts. The
  side room sits between the other two (`neighboursOf`): the main hall and the back room never meet, and the main
  hall's `VOICE` never mentions it. Read LONG_LISTEN.md's "The back room" before touching a room wall, a brief or
  the album matcher.

