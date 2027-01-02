# app-playground — repo rules

A personal playground for standalone web apps: React + Vite apps under `src/`,
self-contained static HTML under `public/`. Every push to `main` deploys to Vercel.
In Notion, Dev holds only the live data (**App Databases**) and the empty copies
(**Starter Templates**); each page has its rules at the top. Documentation lives here.

This file is read at the start of every session, so it keeps to rules that apply
anywhere. Detail lives where it is used: `src/shared/`, `src/sol-odyssey/`,
`src/long-listen/` and `src/keypath/` have their own `CLAUDE.md`, loaded when you
work there; deploy and build-size detail is in [`DEPLOY.md`](DEPLOY.md); each app's
doc is linked in the table below.

## Before declaring any task done

Run **`npm test`**, **`npm run typecheck`** and **`npx eslint <changed paths>`**; all
three must pass. Run tests through `npm test` (narrow with `-- <path>`), not bare
`vitest`: the script sets `NODE_OPTIONS=--no-experimental-webstorage` and
`TZ=Europe/Bucharest`. Without the first, every storage test fails on
`reading 'clear'`; without the second, Radar-B's date fixtures shift three hours.
Both look exactly like real regressions.

## Deploy guardrail

- Pushing to `main` **auto-deploys via Vercel**. Never push with failing tests or
  type errors. **When a task is done and all three gates pass, push to `main`
  without asking. Still ask before rewriting history or deleting anything.**
- Once pushed, **don't poll GitHub Actions** — I'm emailed on failure and will follow
  up. Check a run's status only when explicitly asked.
- **At most 12 serverless functions**: every top-level `api/*.js` is one (not
  `api/_*`), and so is a `.test.js` placed directly in `api/` — handler tests go in
  `api/_tests/`. Count with `ls api/*.js | grep -v '^api/_'` before adding one, and
  prefer folding into an existing endpoint. `scripts/build-meta.test.js` enforces it.
- **Never import a `@fontsource` family by its bare name or a weight entry point**,
  and watch for a dependency's `new URL(…, import.meta.url)` emitting dead assets.
  Read [`DEPLOY.md`](DEPLOY.md) before adding or changing a font import — the right
  fix depends on how many subsets the app needs, and the wrong one is a regression.

## Daily refactor workflow

An agent takes **two** items, one PR each, off [`REFACTOR_BACKLOG.md`](REFACTOR_BACKLOG.md) on
every morning (Fridays are a
discovery run instead), opens a PR for each, and auto-merges every class, `qol` and
`visual` included, once its independent check passes (since 2026-12-10; the owner
reviews afterwards).
Backlog order is the priority. Read [`DAILY_REFACTOR.md`](DAILY_REFACTOR.md) before
changing the workflow, the skill (`.claude/skills/daily-refactor/SKILL.md`) or the
backlog's shape. Two things that look like noise and are not:

- Runs use the **Bucharest date** the workflow hands over — the runner's UTC date is
  a day behind, so nothing in a run may use bare `date +%F`.
- **A run that doesn't finish cleanly fails on purpose**, and every PR body opens with
  an `@jormania` mention. They are the reporting channel; don't tidy them away.

## Design-system boundary (one-way, enforced)

New apps build on [`src/ds/`](src/ds/). Legacy apps — `src/touch-grass/`,
`src/journal/`, `src/kettlebell/` — own their styling and **never import from
`src/ds/`**. Enforced by `src/ds/boundary.test.js`; full scope in
[`LEGACY.md`](LEGACY.md).

## Shared logic (`src/shared/`)

Joining the apps up further (a Today page, hand-offs) is written down and **not to be
started unasked**: [`INTEGRATION_ROADMAP.md`](INTEGRATION_ROADMAP.md).

**`src/city/` is the design Radar-B, Marquee and Wanderlist share**, and only theirs: read its
[`CLAUDE.md`](src/city/CLAUDE.md) before changing how any of the three looks. **`src/collection/` is the same for Liner Notes,
Marginalia and End Credits**, with Liner Notes as the parent: [`CLAUDE.md`](src/collection/CLAUDE.md).

Any app, new or legacy, may import from `src/shared/`; it is separate from the
`src/ds/` boundary. **Before writing a helper, look there, and extend what exists
rather than copying an app's local copy.** Today it has: `notify/`, `installFlag`,
`weather`, `photo`, `storage`, `kvStore`, `notionId`, `notionClient`, `notionShared`, `useWakeLock`, `theme`,
`findings`, `share`, `ics`, `startApp`, `notice`, `patient`, `SettingsLayout`, `anthropic`, `apiUsage`, `ApiSpend`, `claudeKey`, `ClaudePanel`, `spendLog`, `backup`, `BackupPanel`, `BackupReminder`, `GuideLink`, `UpdateNotice`, `busy`, `freshness`, `KeepData`, `NotionPanel`, `notionCopy`, `NotionCopyPanel`, `notionFiles`, `ReminderPanel`, `SyncBanner`, `useOnline`, `useComeBack`, `useConfirm`, `models`, `axisLockSlider`, `fullscreen`,
`haptics`, `dictation`, `Dictated`, `mediaSession`, `qrCode`, `useSwipeAction`, `useSwipePager`, `useBackToClose`,
`useDialog`, `text`, `words`, `lightDark`, `trail`, `drive`, `useDrive`, `DriveStatus`, `useReadsItself`, `useFolderWatch`, `FolderButton`, `connections`, `notionTables`, `oneTab`, `coverLight`, `coverLights`, `bookCover`, `kobo/`, `zip`, `useWidth`, `usePhone`, `FilterBar`, `Found`, `useFullscreenOnTap`, `appMarks`, `appFlake`, `ice.css`, `CrashScreen`,
`Medallion`. Several apps deliberately
keep their own version of one of these, so read
[`src/shared/CLAUDE.md`](src/shared/CLAUDE.md) before promoting, re-exporting or
reconciling anything. Rules that apply from any app:

- **Claude model ids are written only in `src/shared/models.js`**; `models.test.js`
  fails on one anywhere else. Upgrading a model: [`AI_MODELS.md`](AI_MODELS.md).
- **The Findings/Wanderlist Notion schema** lives in `src/shared/findings.js`. Change
  it there, in WANDERLIST.md and in the `wanderlist` skill, or in none of them.
- **Settings that every app has are shared panels, never a version of its own**: `<ClaudePanel>`
  (what the app does with Claude and has spent; the shared key is managed only in the Cabinet, `ClaudeKeyForm`, and an app can be given its own here), `<NotionPanel>`, `<ReminderPanel>`,
  `<BackupPanel>` (data only on the device; `<BackupReminder>` on the front screen), and
  `<SyncBanner>` for offline and unsynced changes. `Dictated` is the one microphone.
- **Settings come in one order**: the app's own options → Reminders → Notion → Claude → Backup →
  anything that erases, which `<SettingsLayout>` keeps. With `connected`, Notion leads until it is.
- **A line that says what just happened** (saved, deleted, Undo) takes its timing from `notice.ts`; the app draws it.
- **Search and filters over a list are `<FilterBar>`** (`Found` highlights what a search found): search, one row of choices at most, the rest behind *Filters*.
- **An app with a guide opens it from its own screen**: an open-book icon (`<GuideLink>`) or a menu
  line, never a row at the end of Settings. The registry's `joins.guide` says where each one is.
- **Restyling an app?** Read "What the redesigns taught" in [`src/ds/README.md`](src/ds/README.md) first: reading and
  touch rules every app follows, whatever its style.
- **`UpdateNotice`** ("A newer version is ready") comes with `CrashScreen`; add none. An app that
  runs something a reload would cut off says so with `useBusy` (`useWakeLock` does it already).
- **What an app takes part in is said once**, in `joins` in `src/apps-registry.js` (where its data is, a theme,
  Claude, reminders, its guide). `apps-registry.joins.test.js` holds the app's code and the Cabinet's lists (`PARTS`, `THEMED`,
  `LEDGERS`; `CONNECTIONS` in its own test) to it, so a new app can't be left out of the one backup.
- **No `window.confirm`, `alert` or `prompt`.** `useConfirm` asks; each app draws the question
  in its own dialog style. `noBrowserDialogs.test.js` enforces it.
- Every `react-vite` app starts with `startApp({ app, page, worker }, …)` from `src/shared/startApp.tsx`: the
  install flag, the service worker, the crash screen (Lexi5 and Daily Stoic pass their own) and the root.
  `CrashScreen.test.tsx` fails on an entry without it.

## Service workers

Every `react-vite` app has its own scoped service worker, registered by `startApp`. Caching is one shared script,
`public/shared-sw-core.js`: a worker names its cache and calls `sharedSwCore`, and holds only what is its own
(reminders, a share target). **Change caching there, for all of them, and nowhere else**; `scripts/sw-core.test.js`
runs every worker. Click Deck and Sol Odyssey get theirs from Workbox at build time.
**Registration is gated on `import.meta.env.PROD`**: under `vite dev` a worker serves the first-cached copy of unhashed URLs
forever (if one already has, unregister it and clear caches once in DevTools →
Application). All apps share one origin, so **nothing may claim the root**: each manifest
declares an `id` and a `scope` narrower than `/`, each worker registers with an
explicit `scope` (only Touch Grass's legacy `/sw.js` is root-scoped), and each
worker's `activate` deletes only caches under its own `CACHE_PREFIX`. A worker also leaves
`no-store` requests alone, or `UpdateNotice` compares a page with itself.
`scripts/pwa-scope.test.js` enforces all four; CABINET.md, "Update (2026-09-24)",
has the incident behind it.

**PWA icon:** every manifest (and Sol Odyssey's in `vite.config.js`) uses the shared
Cone of Cold snowflake, `/coneofcold-icon-192.png`, `-512.png` and `-512-maskable.png`,
including shortcut icons; a new app adds no icon of its own there. When an install
claims the whole origin, its splash shows on every launch, and one neutral icon keeps
that harmless. Favicons, logos and `apps-registry.js` card icons stay per app. Enforced
by `scripts/pwa-scope.test.js`.

## App tags

The front page filters on `tags` in [`src/apps-registry.js`](src/apps-registry.js),
and the Cabinet searches them. They are a **closed list**, `TAGS` in that file,
and each tag carries its own rule there. That rule text is the single source:
read it, don't paraphrase it from memory. `src/apps-registry.tags.test.js`
enforces the shape.

**Tagging an app** (a new one, or one whose purpose changed):

1. **Decide from the code and the app's doc, not its blurb.** Descriptions
   oversell. Radar-B's said "ai", but the app calls no model.
2. **Apply one test per tag:** would someone who taps this tag be glad to find
   this app? A tag fits what the app is *for*, or a *substantial* part of what
   it offers, such as a tab, a mode, a series or a library. A setting, a single
   button or an optional extra doesn't count. Mat Days gets `breathing` for its
   BREATH series and breathwork videos. Click Deck's random picker doesn't make
   it `curation`.
3. **Take one to four tags.** At least one must be a purpose tag, i.e. anything
   above `ai` in `TAGS`. `ai` and `notion` say how an app works and never stand
   alone.
4. **List them in `TAGS` order.** The test checks the order, so every card
   reads the same way.
5. **`ai` means Claude does the app's main work** (The Long Listen's programmes,
   Law of the Day's scenario, Touch Grass's finds), even if a fallback runs when
   Claude is unreachable. An optional helper on a key you bring doesn't count.
   **`notion` means the app reads or writes your own Notion workspace**, whether
   required or optional. A backup copy kept there (Lexi5, Mat Days, Law of the Day) doesn't count.
6. **Variants are tagged on their own content.** Touch Grass · Thrive is
   `mindfulness` and the other Touch Grass apps aren't. Legacy and static apps
   follow the same rules.

**Never a tag:** the stack (React, Vite, TypeScript) or platform traits
(offline, PWA, installable), which the card's tech line and the app's
features already cover. The same goes for a word only one app could ever
carry, such as yoga, piano or tarot: put it in the title, subtitle or
description, which search covers anyway.

**Changing the list:**

- Add a tag only when at least two apps fit it and no existing rule covers
  them. Write its rule. Then **check every app against it**, not just the one
  that prompted it. Missing that step is how `curation` ended up on one app
  while three fit.
- The list stays at **15 or fewer**. To add a 16th, merge or retire one first.
- Rewording a rule means re-checking every app it touches.
- A tag that drops to one app is retired, or its rule is widened honestly.
- Retired tags need no redirect: an old `?tag=` link shows every app and drops
  the parameter.
- Change README's tag column with the registry.

These rules cover **only the registry's app tags**. Tags inside apps, such as
Wanderlist/Findings, Journal of Delights, Click Deck or Fit Check, are those
apps' own data and follow their own docs.

## Apps

Read an app's doc before working in it. Card data for every app (name, icon, blurb,
tags) lives in [`src/apps-registry.js`](src/apps-registry.js); the new-app checklist
is in [`CABINET.md`](CABINET.md). `npm run typecheck` covers the strict-TS apps plus
`src/ds`, `src/shared` and `src/lexi5/lib` — `tsconfig.json`'s `include` is the list,
and its comment says why Lexi5's `lib/` alone is typed. The other apps are plain JSX
by design.

| App | Location | Notes |
|-----|----------|-------|
| Radar-B | `src/radar-b/` | JSX, DS — [`RADAR_B.md`](RADAR_B.md): read "the app does not scrape" and the two-pass dedupe first. Look: `src/city/` |
| Sol Odyssey | `src/sol-odyssey/` | strict TS — its own `CLAUDE.md` and `DESIGN.md` govern that directory |
| Daily Stoic | `src/daily-stoic/` | strict TS, DS — [`DAILY_STOIC.md`](DAILY_STOIC.md) |
| Tempo | `src/tempo/` | JSX, DS — [`TEMPO_AUDIT.md`](TEMPO_AUDIT.md) records the 2026-12-08 audit, what changed, and the look (one blue-green family, a rhythm line per practice; its last section); the engine's clock is sleep-corrected (`lib/sessionClock.js`), keep it. Any "check Tempo" includes the audit's *Pending device checks* (music interruption first) |
| Law of the Day | `src/law-of-the-day/` | JSX, DS — today's scenario is written in the browser by Sonnet on a BYO key (`lib/generate.js`), and Settings shows what that has cost (`lib/usage.js`); no server function, no cron. The look (one wine family, sealed letter) is ruled by the header of `palette.css`; each law's drawing is in `data/emblems.js`, mirrored to `public/law-of-the-day-emblems.svg` by its test |
| Yoru | `src/yoru/` | JSX, DS — [`YORU.md`](YORU.md) |
| The Cabinet | `src/cabinet/` | JSX, DS — [`CABINET.md`](CABINET.md); holds **Spending**, what every app's Claude calls cost (a page, not an app). Look: `src/shared/ice.css`, shared with the front page and only with it |
| Loom | `src/loom/` | JSX, DS — [`LOOM.md`](LOOM.md) |
| Marquee | `src/marquee/` | JSX, DS — reads venues through `api/marquee-scan.js` (adapters in `api/_lib/marquee/`). Read [`MARQUEE.md`](MARQUEE.md)'s health gate, §9.75 and §9.89 before touching an adapter. Look: `src/city/` |
| Click Deck | `src/click-deck/` | JSX, self-styled (not DS) — [`CLICK_DECK.md`](CLICK_DECK.md) |
| Wanderlist | `src/wanderlist/` | JSX, not DS; the look it shares with Radar-B and Marquee is `src/city/` — [`WANDERLIST.md`](WANDERLIST.md) |
| WhereItWent | `src/where-it-went/` | JSX, DS — the schema is load-bearing: [`WHERE_IT_WENT.md`](WHERE_IT_WENT.md) first |
| Lexi5 | `src/lexi5/` | JSX, DS, typed `lib/` — [`LEXI5.md`](LEXI5.md) |
| Fit Check | `src/fit-check/` | strict TS, DS — Notion options are a closed vocabulary; read [`FIT_CHECK.md`](FIT_CHECK.md) before touching `lib/vocabulary.ts` |
| Silva | `src/silva/` | strict TS, DS — [`SILVA.md`](SILVA.md) |
| KeyPath | `src/keypath/` | strict TS, DS — piano tutor, in progress; its own `CLAUDE.md`, and [`KEYPATH.md`](KEYPATH.md) |
| The Long Listen | `src/long-listen/` | strict TS, DS — orchestral curator; its own `CLAUDE.md`, and [`LONG_LISTEN.md`](LONG_LISTEN.md) |
| Mat Days | `src/mat-days/` | strict TS, DS — yoga library and practice companion; [`MAT_DAYS.md`](MAT_DAYS.md): never invent video metadata |
| InFlow | `src/inflow/` | strict TS, DS — freelancer income, optional costs/P&L and tax, Notion or device; [`INFLOW.md`](INFLOW.md): the look (one river-green family, a running line, hairlines) is ruled by the header of `styles/palette.css` and its test; tax rulesets are frozen per year, stored reserves are never recomputed. The Revolut CSV import (`lib/import/`, experimental, off by default, never switched on by "Everything") must never guess: an unknown column, decimal mark or date order goes to manual mapping, and its fixtures stay invented |
| Liner Notes | `src/liner-notes/` | strict TS, DS — what is on the music player and what still has to be done to it, companion of the `music-library` skill; [`LINER_NOTES.md`](LINER_NOTES.md): the app only ever **reads** (it asks the browser for `mode: 'read'` and never more; the skill does the work on files), calls no model, and asks Deezer and MusicBrainz only when a button is pressed (MusicBrainz at most once a second). The look (a listening room lit by the cover in front: a crate, a record, a fader, a meter, nothing in a box, and one orange that means "needs you") is ruled by the header of `styles/palette.css` and its test, and what Marginalia has too is in `src/collection/` |
| Marginalia | `src/marginalia/` | strict TS, DS — the books on the Kobo, how far each is read and every note in them, companion of the `book-library` skill (which does the work in Calibre; the message between them is a contract, *For the skill* in its doc); sibling of Liner Notes, whose plumbing it shares through `src/shared/`. [`MARGINALIA.md`](MARGINALIA.md): it only ever **reads** the Kobo, calls no model, never suggests or counts a book that is only in Calibre, asks Open Library only once told to, and never passes an edition's date off as when a book was written. Any "check Marginalia" includes its *Pending device checks*. Look: `src/collection/`; what is its own (warm paper, a serif only for what comes from a book, books only hinted at, and a red pencil that means "your hand") is ruled by the header of `styles/palette.css` |
| End Credits | `src/end-credits/` | strict TS, DS — the films and series the owner watched, when, and how far; the third in `src/collection/`. [`END_CREDITS.md`](END_CREDITS.md): **Notion is the record** (the owner: "not negotiable"), so nothing of theirs is taken in until it is connected, and an import is only called done once every row is there. Filled from Trakt's export and by hand; calls no model; asks Stremio's open catalogue, and Wikidata for the cast, by IMDb number only, and can be told not to; **fills in by itself** what the log lacks (`lib/infer.ts`: an episode nobody noted gets the day of the next one watched, the owner's rule), always says so and can be undone, and asks only what no rule can tell, `lib/doubts.ts`; Stremio is only ever **read**, when the app is opened, and what was watched since is added (`lib/caught.ts`: a day that isn't known is never made up); **its words are used wherever it has one**, and every page says of a title what `lib/shelf.ts` says, with a key that never leaves the device. The owner's real history never goes in the repo. Look: `src/collection/`; what is its own (a cinema's dark, posters, and a subtitle's yellow that means "something is missing") is ruled by the header of `styles/palette.css` |
| Journal of Delights | `src/journal/` | JSX, legacy, no typecheck — [`JOURNAL.md`](JOURNAL.md) first (sync, conflicts, the commonplace layer); takes Wanderlist's UI improvements at the owner's ask, see [`LEGACY.md`](LEGACY.md) |
| Kettlebell Training | `src/kettlebell/` | JSX, legacy, no typecheck |
| Touch Grass | `src/touch-grass/` | JSX, legacy, no typecheck |
| Static HTML apps | `public/*.html` | design-locked, hand-authored — edit in place |
| Front page | `index.html`, `src/front-page/` | the palette and ice it shares with the Cabinet are in `src/shared/ice.css` (held by `ice.test.js`), the rest is ruled by the header of `front-page.css`: a cone of ice with one facet per app (`cone.js`, laid out from the registry), a snowflake per card grown from the app's mark (`src/shared/appFlake.js`), frost that stops drawing once it settles (`frost.js`). The light/dark choice (`cabinet:theme`) is one with the Cabinet's. Cards and filter logic in `directory.js`; the footer's status line — see [`DAILY_REFACTOR.md`](DAILY_REFACTOR.md) |
