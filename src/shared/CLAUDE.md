# `src/shared/` — cross-app logic

Loads when work touches this directory. The root `CLAUDE.md` keeps the rules that
apply from anywhere: extend what is here rather than copying it, Claude model ids
live only in `models.js`, the Findings schema changes in three places or none.

Any app, new or legacy, may import from here; it is not part of the `src/ds/`
styling boundary. **This file does not list who imports what.** Those lists went
stale every time an app adopted a module (R-038), and a grep answers the question
exactly: `grep -rnE "shared/<module>" src api | grep -v '^src/shared/' | grep -v '\.test\.'`.
What it does record is what a grep cannot tell you: the apps that **deliberately**
keep their own version, and why. Don't "fix" those.

When a module is promoted here, the old path stays as a thin re-export, so the
first app's tests prove the move was behaviour-preserving.

## Modules

- [`notify/`](notify/) — local notifications: Periodic Background Sync, IndexedDB
  state mirroring, a diagnostics reveal. Read
  [`NOTIFICATIONS.md`](../../NOTIFICATIONS.md) before adding notifications to an app.
- [`startApp.tsx`](startApp.tsx) — how every app's `main` starts: the install flag, the service worker (production
  only, on load, scoped to the page), `StrictMode`, the crash screen and the root. `onWorker` gets the registration,
  `ready` is waited for before drawing, `boundary` replaces the crash screen. What an app does before that
  (fonts, its theme, its providers) stays in its `main`.
- [`ics.ts`](ics.ts) — a calendar file made in the browser: `icsDays` for whole-day events, `icsHref` for the plain link that carries it,
  `icsText` and `icsFold` for an app that writes its own. InFlow uses the whole-day one. **Radar-B writes its own events** (an hour,
  a place, Bucharest's clock) and takes only the format from here. Wanderlist opens Google's editor instead (`calendar.js`), as the owner asked.
- [`installFlag.ts`](installFlag.ts) — `watchInstalled('<file>.html')`, called by `startApp`, so The Cabinet can detect install
  (CABINET.md, "Install detection, take two").
- [`weather.ts`](weather.ts) — Open-Meteo fetch and WMO mapping. Touch Grass wraps it
  to add its own prose.
- [`photo.ts`](photo.ts) — canvas downscale before upload (`isImageFile`,
  `resizePhoto`). **Journal keeps its own `photoFilename`**: it names files from a
  date key rather than slugifying (`src/journal/photo.test.js`).
- [`Medallion.tsx`](Medallion.tsx) — the lit round ground behind a drawn picture
  (KeyPath's avatars and emblems, WhereItWent's `NoraAvatar`). The art stays with its
  app; only the ground, the light and the inline sizing are shared.
- [`Dictated.tsx`](Dictated.tsx) and [`dictation.ts`](dictation.ts) — the microphone: `<Dictated>` puts it inside a
  text box, `<SpeakButton>` stands alone in a row that has its own buttons. One open at a time, each sentence added
  as it settles, nothing shown where the browser can't hear. In Daily Stoic, Sol Odyssey and InFlow it is part of
  the app's own text area, so a new box has it already. **Journal keeps its choices** (off until switched on,
  its own language setting, the words being heard shown beside the button), all passed in as props.
- [`storage.ts`](storage.ts) — localStorage/sessionStorage helpers that can't throw.
- [`kvStore.ts`](kvStore.ts) — the `KeyValueStore` seam: `indexedDbStore(dbName)`
  (one IndexedDB database per app, via idb-keyval) and `memoryStore()` for tests.
  Promoted from The Long Listen, whose `store/repo.ts` re-exports it. **KeyPath
  deliberately keeps its own `app/store.ts`**: it lives in idb-keyval's *default*
  database, and switching would orphan every profile already on the phone.
- [`notionId.ts`](notionId.ts) — parses a Notion id out of a pasted URL, dashed UUID
  or bare id. **WhereItWent deliberately keeps its own `extractNotionId`**: it keeps
  dashes and case, and returns unmatched input unchanged rather than `''`, which
  App.jsx's `hasNotionConfig` gate reads as still-configured. An unreconciled
  overlap, not a missed promotion; `Settings.notionId.test.jsx` pins the three
  differences (R-019).
- [`notionClient.ts`](notionClient.ts) — the `/api/notion` relay call (`notionProxy`,
  `PROXY_URL`). **WhereItWent, Fit Check and Sol Odyssey deliberately don't use it**:
  the first two are retrying client classes with backoff and a `NotionError`, and
  Sol Odyssey's `buildRelayInit` is a pure `RequestInit` builder whose caller does
  the fetch. They share about ten lines with it and differ everywhere else (R-003).
- [`useWakeLock.ts`](useWakeLock.ts) — keeps the screen awake through the Wake Lock
  API, degrading silently where it is unsupported. It also marks the app busy (`busy.ts`);
  `{ busy: false }` where the screen stays on for reasons other than something running (KeyPath).
- [`theme.ts`](theme.ts) — the theme **mechanism** only: `systemPrefersDark`, the
  `matchMedia` probe; `useThemeSync(key, {load, save, apply})`, the persist and
  cross-tab-sync pair; and `useSystemThemeFollow(active, onChange)`, the listener for
  following the OS while a preference is `system`.
  - **Tempo cannot use `useThemeSync`**: it applies one value and saves another
    (`applyTheme(resolved)`, `saveThemePref(pref)`), so it hand-writes its own
    `storage` listener.
  - **What to do when the OS flips stays with the caller.** The apps want different
    things: Tempo repaints, Daily Stoic re-syncs only the browser-chrome tint because
    its palette swaps in CSS, Law of the Day does both.
  - **Each app's own `theme.{js,ts}` keeps its vocabulary** — light/dark,
    three-way-with-system, palette presets — and those must not be flattened into
    one API (R-015, R-026).
- [`findings.js`](findings.js) — **the Findings/Wanderlist Notion schema**: property
  names, rich-text chunking, the Category/Tags lowercase rule, the Planned-Date
  offset, `toFindingsProps`. Promoted when Radar-B became a second writer to that
  database. Change it here, in WANDERLIST.md and in the `wanderlist` skill, or in
  none of them.
- [`share.js`](share.js) — the OS share sheet with a clipboard fallback; `shareFile` hands over a file (Mat Days' backup), reporting `unsupported` so the caller can download instead.
- [`anthropic.ts`](anthropic.ts) — the client-side Claude call: BYO key straight from
  the browser, the endpoint and API version, `anthropicHeaders()`, `requestAnthropic`,
  and `extractAnthropicText()`, which reads replies by block type. It re-exports the
  model ids, which is how most apps reach them.
- [`models.js`](models.js) — **the only place a Claude model id may be written**
  (`MODEL_HAIKU`, `MODEL_SONNET`), plus `noThinking(model)`, the per-model way to
  keep a model from thinking. `models.test.js` fails on an id written anywhere else,
  and on a file that calls Claude but is missing from the live API check
  (`npm run test:live`, needs `ANTHROPIC_API_KEY`). Upgrading a model:
  [`AI_MODELS.md`](../../AI_MODELS.md).
- [`apiUsage.ts`](apiUsage.ts) and [`ApiSpend.tsx`](ApiSpend.tsx) — what an app's Claude calls have cost on
  this device. Each app has one ledger (`lib/usage`: `createUsageLedger({app, key, since, categories})`), records every
  response that came back, kept or not (it was paid for), and shows it through `<ClaudePanel>`.
  `ApiSpend.test.tsx` fails on an app that calls Claude without it. The three static Touch Grass pages carry a copy.
- [`claudeKey.ts`](claudeKey.ts) and [`ClaudePanel.tsx`](ClaudePanel.tsx) — **one Anthropic key for every app**
  (`claude:key`; the owner's choice, 2026-12-22). `claudeKey(app)` is the key, or '' when Claude is off in that app;
  `useClaudeKey` follows it. The first read adopts whatever key an app had kept for itself (`OLD`). The panel says
  whether there is a key, and holds what the app does with it and the cost. The key is added, tested, replaced and
  removed only in the Cabinet ([`ClaudeKeyForm.tsx`](ClaudeKeyForm.tsx), `#all`). Anyone may give one app a key of its own
  in the panel (`claude:own:<app>`; the owner's ask, 2026-12-23): it wins in that app and no other sees it. `switchable` adds "Use Claude in this app", for an app that asks
  by itself and has no switch of its own. An app never stores, tests or masks a key itself.
- [`NotionPanel.tsx`](NotionPanel.tsx) — the Notion connection: token, links, one button that tests and then saves,
  and Test / Change / Disconnect once it works. What is tested and where it is kept are the app's; each app keeps its
  own token and databases.
- [`notionShared.ts`](notionShared.ts) — the Notion token kept in the Cabinet for all of them (`notion:token`; the
  owner's choice, 2026-12-23). **No app reads its connection from it.** The Cabinet writes it into each app's own place
  (`src/cabinet/lib/notionSetup.js`), so an app follows it only while its token is the same one, and a token entered in
  the app's Settings is its override. `NotionPanel` says which it is. **A new app that uses Notion joins `CONNECTIONS`.**
- [`notionCopy.ts`](notionCopy.ts) and [`NotionCopyPanel.tsx`](NotionCopyPanel.tsx) — an app that lives on the device, kept
  in Notion as well (the owner's ask, 2026-12-23): its own backup file, gzipped, on a page called "Backup" inside the app's
  page. Law of the Day, Lexi5, Mat Days and Daily Stoic each have a `lib/copy` (`app/copy.ts` in Mat Days) that says what
  the file is and how much is in it; `backupCopy` does it for `createBackup`. **One device at a time**: a device that didn't
  write or restore the newest copy writes nothing until the person has chosen (`CopyNotice` on the front screen, and in
  Settings). It never saves an empty app, and never removes a copy that holds more than the new one. The connection and the
  mark (`notion-copy:*`) stay out of every backup. The Long Listen has its own (`notion/copy.ts`), for its rooms.
- [`notionFiles.ts`](notionFiles.ts) — files into Notion and back through the relays, at the pace they allow (`pacedRelay`).
  `fakeNotion.ts` is the Notion the tests of both kinds of copy run on.
- [`ReminderPanel.tsx`](ReminderPanel.tsx) — the reminder switches and every message around them. It asks the
  browser itself, so an app's `onChange(true)` only schedules. **Wanderlist's email reminder stays apart**: it is
  sent by the server.
- [`SettingsLayout.tsx`](SettingsLayout.tsx) — the one order of Settings, as slots: `children` (the app's own),
  `reminders`, `notion`, `claude`, `backup`, `erase`. It draws nothing itself. `connected={false}` as Settings opens puts
  Notion first. The Long Listen's "Connections" keeps Spotify and Claude beside Notion in that slot, and Lexi5's own
  options sit above the layout. `settingsLayout.test.tsx` fails on a settings screen without it.
- [`notice.ts`](notice.ts) — the line that says what just happened, with Undo: 4 s for a plain one, 8 s for an Undo or a
  failure (they ran from 2.6 s to 8 s before). `useNotice` is one line at a time, except that a plain line never removes
  a failure. **The look is each app's.** The DS `useToastStack`, Daily Stoic, WhereItWent and Tempo keep their own list
  and take the times (`noticeMs`, `NOTICE_MS`). **Left alone**: Click Deck's stack (it has no Undo) and Lexi5's two-second
  asides, though its Undo takes the shared time. Fit Check's `useHeldDelete` sends a delete only once its Undo has gone.
- [`patient.ts`](patient.ts) — Notion's 429 waited out: `patientProxy` for `notionProxy`'s callers, `patientFetch` for a
  client of its own (Sol Odyssey, Daily Stoic, Click Deck). Not for an app that already retries.
- [`useComeBack.ts`](useComeBack.ts) — for an app left open for days: when you look at it again after half an hour, or the
  day turns, it draws itself anew and runs what you give it (a sync). An app that says "today" needs it.
- [`SyncBanner.tsx`](SyncBanner.tsx) and [`useOnline.ts`](useOnline.ts) — no connection, changes waiting, changes
  Notion refused: one line at the top. Each app keeps its own queue and says what each refusal means.
- [`useConfirm.ts`](useConfirm.ts) — "Are you sure?" as a promise. **Only the mechanism is shared: each app draws the
  question in its own dialog, on purpose** (`Ask.jsx` in Journal, Wanderlist and Click Deck, the DS `ConfirmModal`
  elsewhere). `noBrowserDialogs.test.js` fails on `window.confirm`, `alert` or `prompt`.
- [`spendLog.ts`](spendLog.ts) — one record per request, from every ledger, in one IndexedDB for the Cabinet's
  Spending page (CABINET.md, "Spending"). Counts and prices only: never a key, a prompt or an answer.
- [`backup.ts`](backup.ts) and [`BackupPanel.tsx`](BackupPanel.tsx) — Backup, for an app whose data is only on the
  device. **Every such app shows this panel**, so the title, the words, the order and the one question before
  anything changes are the same everywhere; an app passes what is kept (`what`), what never goes in (`without`)
  and a `BackupSource`. For localStorage, `createBackup({app, title, includes, check}).source()` is one: `includes`
  is an allowlist that keeps keys and tokens out of the file and safe on a restore. Touch Grass, Mat Days, InFlow,
  KeyPath and The Long Listen build their own source: theirs merge, or live in IndexedDB.
  `choose` and `canRestore` let the Cabinet's backup of every app pick what to put back; no other app needs them.
- [`GuideLink.tsx`](GuideLink.tsx) — an open-book icon to the app's guide, in the class of the buttons beside it.
  Apps that drew their own keep it. (A "Guide · All my apps" row at the end of every Settings came and went on
  2026-12-22: the owner found it awkward.)
- [`BackupReminder.tsx`](BackupReminder.tsx) — one line on an app's front screen after a month without a backup, saved
  from there or put off a fortnight. KeyPath (a week), Mat Days (practices) and The Long Listen (four weeks) pass
  their own `due`. Yoru has none: nobody wants it at bedtime. [`KeepData.tsx`](KeepData.tsx), once, on
  the Cabinet's All my apps, says whether the browser has promised to keep this site's data and asks it to.
- [`panelText.ts`](panelText.ts) — the words of every panel, in English and (for KeyPath and Radar-B) Romanian. Change a word
  here, not in an app. `panels.module.css` takes the app's ink, font and `--color-accent`, or `--panel-accent`.
- [`axisLockSlider.js`](axisLockSlider.js) — a touch-safe drag handler for range
  sliders inside a vertically scrolling list, where `touch-action: pan-y` on a native
  `<input type="range">` isn't reliably honoured.
- [`fullscreen.ts`](fullscreen.ts) — `fullscreenOnTap()`: on a touch device in a
  browser tab or Chrome shortcut, each tap that finds the page out of full screen
  puts it back, hiding Chrome's toolbar and Android's button bar the way an install
  would. A no-op when installed standalone, on desktop, or without the API. For apps
  Chrome won't install properly on the owner's phone (CABINET.md, "Update
  (2026-09-24)"). **KeyPath tried it and dropped it**: Chrome shows a "to exit full
  screen" toast on every entry, which no page can hide, and on KeyPath it sat over
  the keys (it came back as a setting on 2026-12-04 and was dropped again the same
  day; the owner wants the screen kept awake, not full screen). **Always behind a Settings switch**: never call it unconditionally at startup. Radar-B did,
  and on a phone the page went full screen a few taps in, unasked (2026-12-04); it
  now runs only behind Settings → "Full screen on tap", off by default.
  `fullscreenAvailable()` says whether to offer that switch, `enterFullscreen()` uses
  the tap that turns it on, `leaveFullscreen()` undoes it when turned off.
  [`useFullscreenOnTap.ts`](useFullscreenOnTap.ts) is the React side: `useFullscreenOnTap(on)`
  listens while `on` and leaves full screen when it turns off. Radar-B, off by
  default, is the only user. KeyPath, Yoru and Lexi5 had it for a day
  (2026-12-04) and the owner dropped it: no use for those apps.
- [`haptics.ts`](haptics.ts) — `triggerHaptic(type)` for a named intent (`light`,
  `heavy`, `success`, `transition`).
- [`mediaSession.js`](mediaSession.js) — `useMediaSession()`: lock-screen, headset and
  watch controls. `holdAudio` also loops a silent clip, which keeps Web Audio alive with
  the screen off but pauses music from other apps, so only Yoru asks for it.
- [`qrCode.ts`](qrCode.ts) — `appQrUrl(file)` and `renderAppQr()`, against the same
  hardcoded production origin as Cabinet's `installState.js`.
- [`useSwipeAction.ts`](useSwipeAction.ts) — the swipe-to-act gesture hook.
- [`useSwipePager.ts`](useSwipePager.ts) — previous/next from inside a detail page:
  `neighbours(ids, id, has)` over the order the reader came from (frozen at open), and
  `useSwipePager` for the page swipe (touch and pen only; `[data-no-swipe]` opts out)
  and the arrow keys. Each app draws its own pager footer.
- [`appMarks.js`](appMarks.js) — the drawn app marks (static SVG, keyed by
  `app.file`), the monogram fallback, and `appHue`/`hueStyle` for plate colour.
  Shared by The Cabinet (`components/marks.jsx` renders it in React) and the front
  page (`appMarkHtml` returns HTML). Marks are authored markup, never registry
  text, which is why they may go through `innerHTML`; a new app needs no mark.
- [`appFlake.js`](appFlake.js) — `renderFlake(app, id)`, the snowflake grown from an app's mark,
  as SVG markup: the front page's cards and the Cabinet's details sheet.
- [`ice.css`](ice.css) — the palette, display face and ice (`.ice`) of the front page and the Cabinet
  with its pages. **Only theirs**: every app keeps its own look. Change a colour there and
  `ice.test.js` says where else it is written.
- [`useBackToClose.ts`](useBackToClose.ts) — `useBackToClose(open, onClose)`: an in-page
  layer (detail, sheet, editor, modal) owns a history entry while open, so the phone's
  Back closes it instead of leaving the app. Layers stack by depth; an `onClose` that
  returns `false` refuses (unsaved changes). It sets `history.scrollRestoration` to
  `manual` — the browser restoring a popped entry's offset fought the apps' own restore.
  A layer that closes and then goes to another screen keeps that screen: the step back is
  skipped once a navigation sits on top of its entry. DS dialogs get this from
  `<BackCloses.Provider value>` at an app's root (`src/ds/components/backCloses.ts`); don't
  also call the hook for one of them, or it owns two entries.

- [`useDialog.ts`](useDialog.ts) — `useDialog(ref, onClose, {keysOn, initialFocus})`: what
  every in-page dialog shares — Back closes it (`useBackToClose`), focus goes in and
  returns to a still-connected opener, Tab is trapped, Escape closes, and `onClose` is
  read through a ref so a parent re-render never re-runs the focus. Promoted from
  Wanderlist's Modal and Lightbox; Journal of Delights' Modal and Lightbox use it too.
  Each app keeps its own markup and CSS.
- [`requestQueue.ts`](requestQueue.ts) — `createRequestQueue()`: serialises Notion
  calls through a token bucket (burst 12, ~1.6/s, inside the relay's 20-per-10 s and
  Notion's ~3/s) and retries 429/5xx, honouring `Retry-After` (`retryAfterMs`, or
  `notionProxy`'s `retryAfter` in seconds). Promoted from Silva (its
  `lib/requestQueue.ts` re-exports it). **Journal of Delights keeps its own retry in
  its Notion client**: it retries per call without pacing, and its outbox replay has
  its own "not now / no" rules; folding it in is not a mechanical change.
- [`CrashScreen.tsx`](CrashScreen.tsx) — the root error boundary: a render that throws
  shows Reload and *Copy details* instead of a blank page. Styled inline in the
  browser's system colours so it works when an app's CSS is what failed, and so legacy
  apps can use it. `dark` keeps it dark (Yoru). **Lexi5 and Daily Stoic keep their
  own**: Lexi5's can clear its saved data, Daily Stoic's is in the app's look. KeyPath
  has both: its own per screen, this one around the shell. It catches errors thrown
  while drawing, not ones in event handlers or failed requests.
- [`UpdateNotice.tsx`](UpdateNotice.tsx), [`freshness.ts`](freshness.ts), [`busy.ts`](busy.ts) — "A newer version is
  ready", with Reload, in every app through `CrashScreen` (Lexi5 and Daily Stoic draw it themselves). Production only.
  It compares the entry script of the page on the site with the running one, never reloads by itself, and stays quiet
  while anything is `useBusy`. Its colours are `--panel-surface`, `--panel-ink` and `--panel-accent`, falling back to
  the DS tokens: an app without those sets them on `body`. The Long Listen also reloads by itself while out of sight.
- [`text.ts`](text.ts) — `foldText` (lowercase, diacritics stripped, for search) and
  `paragraphs` (blank-line split). Promoted from Wanderlist (`search.js` and
  `sections.js` re-export them); Journal of Delights' search and entry view use them.

- [`kobo/`](kobo/) — a Kobo's database in the browser: `sqlite.ts` opens it (`sql.js`, loaded when needed), `wal.ts` puts its
  write-ahead log back first, `highlights.ts` is Silva's import of marks. Kobo publishes no schema, so ask which columns are there
  (`tableColumns`) before selecting any. `openDatabase` opens any SQLite file, Calibre's too. Marginalia reads whole books from the same file in its own `lib/kobo.ts`.
- [`drive.ts`](drive.ts), [`useDrive.ts`](useDrive.ts) and [`FolderButton.tsx`](FolderButton.tsx) — a drive the person let the
  browser read, remembered, looked for while the page is in view, and the plain picker where it can't be remembered. **Read only**: never
  ask for `readwrite` here. For Liner Notes and Marginalia, as are the next seven.
- [`DriveStatus.tsx`](DriveStatus.tsx) — the button that reads a drive, with its progress and Stop, and the sign in the top bar. It draws nothing of its
  own: each app passes its classes, its meter and its words. [`useReadsItself.ts`](useReadsItself.ts): read without being told to, once each time
  the drive is connected, never the first time and not within half an hour.
- [`useFolderWatch.ts`](useFolderWatch.ts) — look into a folder every few seconds while the app is open. What it looks for is the caller's: Liner Notes'
  music folder, Marginalia's Calibre library.
- [`zip.ts`](zip.ts) — what is in a zip, read a part at a time, so a large one isn't held in memory: Marginalia's EPUBs, End Credits' Trakt export.
  `fakeZip.ts` makes one for tests.
- [`notionTables.ts`](notionTables.ts) — an app's databases on one page, found by name, made when missing, read and written a row at a time;
  `fakeNotionTables.ts` is the Notion its tests talk to. How two devices agree is each app's own. [`oneTab.ts`](oneTab.ts): one tab sends at a time, and one a phone has put to sleep loses its turn (`tookOver`).
- [`FilterBar.tsx`](FilterBar.tsx) — search, filters and order above a list. On the screen: the search, at most one row of choices (`quick`) or one
  menu (`lead`), and what is chosen now, each with a cross. The rest waits behind *Filters*. It takes the design system's colours, and an app's class
  sets the `--fb-` properties for its own; it imports nothing of `src/ds/`, so a legacy app may use it. An app's own picker goes in as `draw`.
  In use: Marginalia, Liner Notes, InFlow (income, costs), Silva (the Forest). Radar-B, Marquee and Wanderlist share a sheet in `src/city/`; Mat Days,
  WhereItWent, Click Deck and Fit Check have a sheet or a row that already keeps to this, so they stay as they are.
- [`Found.tsx`](Found.tsx) — `<Finding query>` round a list, `<Found>` round each text in it: what the search found is marked, accents and case aside.
  The app styles `mark`.
- [`trail.ts`](trail.ts) — where you are in an app of lists and pages, by the hash, and what Back does.
- [`coverLight.ts`](coverLight.ts), [`coverLights.ts`](coverLights.ts) — the hue of a cover, and keeping it. How light or dark it is drawn stays with each palette.
- [`lightDark.ts`](lightDark.ts), [`useWidth.ts`](useWidth.ts), [`usePhone.ts`](usePhone.ts), [`words.ts`](words.ts) — the light, dark or system choice; a
  drawing's real width; a phone, where nothing is plugged in; dates, sizes and plurals as a person writes them.
- [`connections.js`](connections.js) — which of many short texts belong together, by people, tags and rare words, each with its reason. No model. Promoted from
  the Journal (`src/journal/connections.js` re-exports it); `{ days: false }` leaves out "the same day", which means nothing for a passage in a book.
- [`bookCover.ts`](bookCover.ts) — a cover from an ISBN, and `normalizeIsbn`. Promoted from Silva.

## Not tidy-ups waiting to happen

- **`haptics` is an unreconciled overlap, not a missed promotion.**
  `src/lexi5/lib/haptics.js`, `src/loom/lib/haptics.js`, `src/tempo/lib/haptics.js`
  and `src/wanderlist/haptics.js` each keep a local `tap(pattern)`, a raw vibrate
  pattern; the shared module takes a named intent. Genuinely different APIs — do not
  file this as a mechanical re-export like R-004.
- **There is no shared chime.** `audio.ts` had no importers and shadowed Tempo's
  richer `playChime(volume, variant)`, so it was deleted (R-025). Tempo's
  `lib/sound.js` was briefly promoted here for The Long Listen and moved back when
  that feature was removed (2026-10-09).
