# The Cabinet — the app-of-apps

**[coneofcold.vercel.app/cabinet.html](https://coneofcold.vercel.app/cabinet.html)**

A dashboard listing every app in this repo. The six Vite+React apps
(`kind: "react-vite"`) always show and try to hand off to each one's
*installed* PWA rather than just opening another browser tab. The
hand-authored legacy static-HTML apps (`kind: "static"` — the old Touch Grass
variants and Codex Alchymicus) always show too, with the same tile treatment,
but always read "Open" (never "Install"/"Launch") and just navigate to the
plain page — no manifest, no install detection, nothing to check. No toggle
hides either group. Reuses each app's name, icon, and blurb from
[`src/apps-registry.js`](src/apps-registry.js) — the same data `index.html`'s
card grid reads from, so there's exactly one place to update per app.

The sort bar also offers Manual (drag-reorderable, persisted), Recent
(by last-opened), Popular (by open count), and A–Z ordering — see
[`src/cabinet/App.jsx`](src/cabinet/App.jsx).

A tile's details sheet shows "Opened from the Cabinet Xm ago", with "· N
times" after more than one tap — the count and timestamp Recent/Popular sort by.
This only counts taps on the Cabinet's own tiles (`recordOpened` in
[`src/cabinet/lib/storage.js`](src/cabinet/lib/storage.js)); launching an
installed PWA from its home-screen icon bypasses the Cabinet and isn't
counted. Local to this browser/device only — there's no sync.

Source: [`src/cabinet/`](src/cabinet/). Entry shell: `cabinet.html`.
Built on `src/ds/`, like any new app — see the [design-system rule](CLAUDE.md).
Its palette, display face and ice are the front page's, in one file:
[`src/shared/ice.css`](src/shared/ice.css).

## The look (ice, since 2026-12-24)

- **The front page's material, for a different job.** The front page shows the apps off; this
  one is opened to leave it again. So no hero, nothing that plays on arrival, and still about a
  dozen apps on a phone's first screen. It replaced the cream and gold the two once shared.
- **One palette file.** `src/shared/ice.css`, on `:root` (the details sheet is a DS `Modal`, which
  portals to `<body>`) and unlayered, so it beats the DS's own colours. The two page colours are
  repeated in `lib/theme.js`, both pages' pre-paint scripts and the manifest;
  `src/shared/ice.test.js` holds them, and the contrast, together.
- **A tile is a block of ice** in the app's own hue: three facets from one conic gradient, cut at
  a point taken from the app's file name ([`lib/cut.js`](src/cabinet/lib/cut.js)), so each app keeps
  its cut wherever it is moved. Under a pointer the light turns round the cut. The ice is light in
  both themes, so its text is `--ice-ink` in both. The name has a pale strip of its own: set straight on
  the facets it met every contrast figure and was still hard to read. Set `--cut-from` inline, never `--cut`: an inline
  value would win over the hover.
- **Marks, not emoji.** Keyed by `app.file` in [`src/shared/appMarks.js`](src/shared/appMarks.js),
  with the hue from the registry's `iconBg` (`appHue`).
  [`components/marks.jsx`](src/cabinet/components/marks.jsx) and
  [`lib/appHue.js`](src/cabinet/lib/appHue.js) are thin wrappers over it. A new app needs nothing
  here: with no mark it shows its monogram. Drawing one later is optional — 24px box, 1.6 stroke,
  `currentColor`. The sheet's snowflake is grown from the same mark
  ([`src/shared/appFlake.js`](src/shared/appFlake.js)).
- **Spending and All my apps** are on the same ice: an app is always its chip
  ([`IcePlate`](src/cabinet/components/IcePlate.jsx)), a page name always opens letter by letter
  ([`Widening`](src/cabinet/components/Widening.jsx)), and Spending's bar of shards is each app's
  share of the sum (`pieces` in `lib/spending.js`), one flat colour a piece: two tones of one app read as
  two apps. Charts and progress bars stay in the one blue.
- **Changing the light** spreads from the button pressed, as a view transition
  (`wipe` in `lib/theme.js`, used by the front page too); without support, or under reduced motion, it just changes.
- **The sheet** hides the Modal's own `<h2>` visually (it stays the accessible
  name) because its head, the app's own ice, already shows the name; becomes a bottom sheet below
  480px; opens long descriptions clamped to five lines with a measured "More";
  keeps the launch button sticky at the bottom of its scroll area.
- **No category filter or pinning**, on purpose: with ~25 apps, search over
  names and tags already narrows the grid in a keystroke or two, and a filter
  row would cost the phone layout its fourth row of tiles. Manual order is the
  pinning.

## Spending

The coins in the header open **Spending** (`#spending`): what every app has asked of Claude
and what it cost. It is a page of the Cabinet's own, not an app: no registry entry, tile,
manifest or service worker. The code loads on the first tap
([`components/Spending.jsx`](src/cabinet/components/Spending.jsx)); Back returns to the grid
where you left it.

- **Where the figures come from.** Every ledger (`src/shared/apiUsage.ts`) also writes one
  record a request to a shared IndexedDB, `spend-log`
  ([`src/shared/spendLog.ts`](src/shared/spendLog.ts)): time, app, job, model, tokens,
  price; never a key, a prompt or an answer. Since 2026-12-22. What the monthly ledgers
  counted before that shows in months and years as a remainder with no day
  (`undatedRows` in [`lib/spending.js`](src/cabinet/lib/spending.js)), so nothing is lost or
  counted twice.
- **A new app that calls Claude** gives its ledger an `app` (its registry file, without
  `.html`) and joins [`lib/ledgers.js`](src/cabinet/lib/ledgers.js); `spending.test.js` fails
  until it does.
- **The GitHub check** spends from the same key, where no app can see it. Its workflow
  (`ai-models.yml`) adds each run's requests to `checks.json` on the branch **`spend-log`**,
  which shares no history with `main` and never deploys (its own `vercel.json` says so). The
  page fetches it from raw.githubusercontent.com, which works because the repository is
  public; so are those figures. Don't delete or prune the branch. The nightly refactor runs
  on the Claude subscription and has no per-request cost to show.
- **Two devices** are joined by a file: Save a backup on one, Restore on the other. Requests
  have ids, so restoring twice adds nothing twice.
- **Claims it won't make.** No forecast before three whole logged days; no comparison with an
  earlier stretch the log doesn't cover; no "unusual day" without a week of days to be unusual
  against. All of it is an estimate at list prices: the Console has the bill.
- **The forecast** is this month so far, plus the rest of today and every day after it at the
  last whole days' pace (today counts as what it has cost if that is already more).
- **The coins' figure** on the front of the Cabinet is the page's own month total, GitHub check
  and other devices included; this device's ledgers stand in only while that loads.
- **The static Touch Grass page** keeps its monthly total under `touch-grass-page:usage`. Until
  2026-12-28 it shared `touch-grass:usage` with the React Touch Grass, and each read the other's
  month as its own; both move a leftover total across on load (`src/touch-grass/usage.js`).

## All my apps

The sliders in the header open **All my apps** (`#all`), a page like Spending. First what there is, then what can be set
for all of them at once (the owner's ask, 2026-12-23: it had grown with no clear order):

- **The apps** ([`components/Glance.jsx`](src/cabinet/components/Glance.jsx), [`lib/glance.js`](src/cabinet/lib/glance.js)):
  one table, a row an app: Notion (its data, a full copy, or not connected here), the backup, Claude, light and dark,
  reminders. A row opens to say each in words. **Every cell is read** from `joins` in the registry, `CONNECTIONS`,
  `PARTS`, `THEMED` and the app's own settings on this device, so nothing about an app is written there.
  The "Show" filter above it is the design system's `ChoiceChips` (one choice, counts in the labels).
  "Only here" are the apps whose data is nowhere else: `Glance.test.jsx` holds each of them to the backup.
- **What they share**: the same the other way round, each shared thing and the apps on it.
- **Notion** ([`components/NotionSetup.jsx`](src/cabinet/components/NotionSetup.jsx),
  [`lib/notionSetup.js`](src/cabinet/lib/notionSetup.js); the owner's ask, 2026-12-23): one token for
  the seventeen apps that use Notion. It is tried on every app's databases first, and only the apps
  ticked are changed. As with light and dark, it *writes* each app's own stored token and links, so an
  app is on the Cabinet's connection while its token is that one, and on its own once someone enters
  another in its Settings; that one is never ticked again unasked. Moving an app keeps its databases,
  so a change waiting offline still goes where it was meant to. The databases come from **Cabinet
  setup**, a page under App Databases in Notion with links and never a token; the Cabinet finds it by
  its title, or among the apps' pages there (one page an app, its databases inside), and updates it on every connect. Daily Stoic, InFlow and The Long Listen may hold data on
  a device that isn't connected, so those are never ticked by themselves. The server's own tokens
  (Vercel) are separate. **A new app that uses Notion joins `CONNECTIONS`.**
  An app whose saved link won't open, when the setup page names a database that does,
  is offered that one instead: never ticked for you, all of its databases or none, and not while it has
  changes here to send (`queued` in `CONNECTIONS`; **an app with an offline queue must give one**). A laptop
  with an old Loom link was told to share a database that was already shared (2026-12-23).
  An app left out only because the token couldn't open its database is remembered (`notion:waiting`)
  and ticked by the next check that can open it. Under it, a line for each job on the server
  (Wanderlist's emails, Click Deck's prices, Marquee in the emails) says whether its token on Vercel
  works and is the one kept here: `GET /api/notion?mode=server-tokens` (`api/_lib/serverTokens.js`),
  which never returns a token or a database id.
- **What counts as only here** ([`lib/whereKept.js`](src/cabinet/lib/whereKept.js)): InFlow counts as Notion's though it can do
  either, unless it isn't using Notion on this device. Liner Notes and Marginalia work from the device and have
  every album and to-do, every book and note, in Notion once connected. End Credits keeps its diary in Notion and only a working copy on the device. The Long Listen, Daily Stoic, Law of the Day, Lexi5 and Mat Days
  work from the device and keep a full copy in Notion once connected. They stay in the backup as well, since a copy
  is made only while the app is open.
- **In Notion** the databases are under Dev → App Databases, one page per app with its databases and its Backup page
  inside, and one for the three city apps. The rules are at the top of that page. Moving a database keeps its ID.
- **The Claude key** ([`src/shared/ClaudeKeyForm.tsx`](src/shared/ClaudeKeyForm.tsx)): added, tested,
  replaced and removed here and nowhere else (the owner's ask, 2026-12-22). Each app's Settings says
  whether there is one and links here, and can hold a key for that app alone.
- **Backup** ([`lib/allBackups.js`](src/cabinet/lib/allBackups.js)): one file with each app's own
  backup in it, exactly as that app would save it, so its own rules decide what goes in, what
  counts as readable, and whether a restore replaces or adds. No key or token is ever in it. On a
  restore you pick the apps, and what they hold now is downloaded first. Apps that keep their data
  in Notion aren't in it. **A new app with data only on the device joins `PARTS`.**
- **Light and dark** ([`lib/appThemes.js`](src/cabinet/lib/appThemes.js)): writes each app's own
  stored choice; there is no shared setting, so an app changed later simply differs, and the page
  names it. Palette apps get the palette's other half. The Journal, Wanderlist, Sol Odyssey, Loom
  and WhereItWent can't follow the phone, so "As the phone" gives them what it shows now. Yoru,
  Click Deck, KeyPath, Touch Grass and Kettlebell have no such choice. **A new app with one joins
  `THEMED`.**

## How install-detection works (and why there's no "not installed" error)

The Cabinet asks the browser which of the react-vite sub-apps are already installed via
[`navigator.getInstalledRelatedApps()`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/getInstalledRelatedApps),
which matches against the `related_applications` list declared in
[`public/cabinet.webmanifest`](public/cabinet.webmanifest) — a list that
**deliberately no longer exists**; see "The Cabinet's WebAPK: a dead end" below. The primary install signal is now the per-app flag each sub-app writes
itself (`src/shared/installFlag.ts` → `checkInstalledFlags()`).

**Only a `true` result is trusted.** The original design also showed a hard
"Not installed" error on a `false` result, on the assumption that Chromium's
answer would be reliable either way. Real-device testing on Android Chrome
disproved that: a confirmed genuine install (verified in Android's own
Settings → Apps, not just a home-screen shortcut) still came back as an empty
result from `getInstalledRelatedApps()`. Most likely cause: Chrome throttles
this API to stop it being used to fingerprint a device's installed-app list,
so it doesn't reliably hand back real data even when asked correctly. Because
a *false* "not installed" is actively misleading — worse than not claiming
anything — every non-`true` result (including an explicit `false`, `null`,
and unsupported browsers) now renders identically: a plain "Open →" link,
never an error. See the comment atop
[`src/cabinet/components/AppTile.jsx`](src/cabinet/components/AppTile.jsx).

### The Cabinet's WebAPK: a dead end, recorded so nobody repeats it

**Don't spend time trying to make Android mint a WebAPK for the Cabinet.** It
has been tried thoroughly and the blocker is outside this repo.

The symptom: on Android, Chrome's install sheet answers **"This app is already
installed"** and offers no install. `chrome://webapks` lists all 15 sub-apps but
never the Cabinet, and Android's Settings → Apps has no entry for it either.
Tapping "open the app instead" does open a correct standalone PWA, so something
really is registered somewhere.

What was tried, in order, each verified on a real device, each changing nothing:

1. **Removed `related_applications`** from the manifest (it was the only manifest
   in the repo declaring one).
2. **Bumped the manifest `id`** to a new value.
3. **Moved the page** to a new path, with `start_url`, `scope` and the
   service-worker scope following it.
4. **Moved the manifest** to a new URL.
5. Off-device: removed the home-screen icon, Site settings → **Clear & reset**,
   and a full **Clear browsing data**.

Two observations settle it:

- Installing **this exact manifest from a Vercel preview origin minted a real
  WebAPK, first try.** So the manifest is sound; the fault is bound to the
  production origin, not to the app's configuration.
- **Edge reports the app installed too** — a separate browser, a separate
  profile, which never installed it. A record two independent browsers can both
  see is not in either browser. It is OS-level: the Android package manager
  and/or Google Play Services, which is what actually mints WebAPKs.

Nothing in this repository can reach that record. So the manifest's identity
fields are back to their plain original values (`/cabinet.html` throughout), and
the renames from attempts 3 and 4 were reverted.

`related_applications` stays removed, but note the reason changed: it was
removed on a theory that was never confirmed. It stays out because the one
configuration ever observed to mint successfully had no `related_applications`,
so that is the only known-good shape on record. The cost is described in
[`installState.js`](src/cabinet/lib/installState.js) — `getInstalledRelatedApps()`
always answers empty, so the secondary cleanup of stale "Launch" flags is inert.
The primary signal (each sub-app's own flag via `src/shared/installFlag.ts`) is
unaffected.

**Where this leaves the Cabinet, by choice:** a web-based hub that opens
web-based apps, reachable by bookmark or home-screen shortcut, handing off to
each sub-app's installed PWA where one exists. The sub-apps install and mint
normally — only the hub is affected. The Cabinet's own PWA still installs on a
device without the stale record (a phone reset, a fresh profile), so the
manifest is kept fully valid rather than abandoned.

### Update (2026-09-24): found it — a Radar-B WebAPK scoped to the whole origin

The same symptom then spread past the Cabinet: every app answered "already
installed", and KeyPath — no manifest, never installed — opened standalone.
`chrome://webapks` on the phone settled it. Every sub-app's WebAPK is scoped to
its own page except one:

```
Radar-B
Scope: https://coneofcold.vercel.app/
Manifest URL:            (empty)
Manifest Id: https://coneofcold.vercel.app/radar-b-react.html
Display Mode: minimal-ui
```

An empty manifest URL and `minimal-ui` are Chrome's defaults for a page it
installs **without reading a manifest**, and the default scope is the start
URL's directory, which here is the origin root. So that one install registered
Android intent filters for every URL on `coneofcold.vercel.app`. That explains
everything above: it is OS-level (Edge sees it), bound to the production
origin (a preview origin was clean), and no change to any manifest could touch
it — with no manifest URL on record, Chrome's update check has nothing to
fetch, and it had run that same morning without narrowing anything.

`public/radar-b.webmanifest` has been valid and narrowly scoped since the app
was created (2026-08-21), so why Chrome skipped it at install time is not
known — and it is not a one-off: **reinstalling reproduced it.** The second
install ("Radar-Bi", a new package) came back with the same bare-origin scope,
empty manifest URL and `minimal-ui`, and the Cabinet's launches flashed its
logo again (a Cabinet tap is resolved by URL, so the root-scoped app catches it
before Chrome hands it on; a home-screen icon launches its own package and is
unaffected). The repo cannot reach the record.

**What to do on the phone until the cause is known:** uninstall Radar-B
(Settings → Apps → Radar-B → Uninstall; removing the home-screen icon is not
enough), use it in a browser tab, and **don't reinstall it**. Next diagnostic:
remote-inspect the Radar-B tab from a desktop (`chrome://inspect`) and read
Application → Manifest → Installability, which states why Chrome won't install
from the manifest.

The same can happen to any page without a manifest, installed from the browser
menu — and it did: a KeyPath install then claimed the whole origin the same way,
and every Cabinet launch flashed the KeyPath logo instead. KeyPath has since
shipped as a proper PWA (#98) with a manifest scoped to its own page. The front
page and the guides still have none.

`scripts/pwa-scope.test.js` fails the suite on any manifest without an id or
with a root scope, and on any unscoped service-worker registration. It cannot
catch this failure — the manifest was fine — but it keeps the repo from
causing one.

## Launching into the installed app, not a browser tab (Android)

Every sub-app here shares one origin (`coneofcold.vercel.app`) with its own
exact-file manifest `scope` (e.g. `public/touch-grass.webmanifest`'s scope is
just `/touch-grass-react.html`). A plain same-origin `<a href>` tap from
inside the Cabinet's own page is ordinary in-page navigation — Android only
runs its "does an installed app own this URL?" check on an external
`ACTION_VIEW` intent (a tap from outside the browser: a notification,
another app, a home-screen icon), not on a same-tab link click. So even with
correct, non-overlapping scopes, tapping a Launch tile used to just open the
target inside the current Chrome tab/Custom Tab instead of the standalone
installed PWA — confirmed against
[Chrome's own "same-origin, multi-PWA" guidance](https://web.dev/articles/building-multiple-pwas-on-the-same-domain),
which calls this out as a known limitation and recommends separate origins
(subdomains) as the only fully reliable fix — too heavy a restructure for
this repo's one-Vercel-project, one-`main`-push-deploys setup.

The workaround: `pwaLaunchIntentUrl()` in
[`src/cabinet/lib/browserSupport.js`](src/cabinet/lib/browserSupport.js)
rewrites the target into a bare Android `intent://` URL (no `package=`,
`S.browser_fallback_url` set to the same https URL). Navigating to an
`intent://` URL always forces Android's package-manager resolution, which is
the same check an external tap gets — so it can find and launch the
installed WebAPK. `AppTile.jsx` uses this for every `react-vite` tile on
Android, **regardless of `installed` status**: if no WebAPK claims the URL,
the fallback just reopens the page in the browser, i.e. today's behavior, so
there's no downside to trying it even when install detection says false or
unknown (see the `installed` note below on why that signal can't be
trusted). `chromeIntentUrl()` (the Edge-for-Android → Chrome redirect) is
unrelated and still used only for that case.

**Confirmed working on a real device, 2026-07-03.** Android's "Open with"
chooser correctly lists the installed app now, where before it wasn't
offered at all — proof the hand-off itself works. If a specific app still
never shows up as a launch option (chooser or otherwise) even though it's
genuinely installed, the WebAPK's own Android-side verification may be
stuck — see the troubleshooting note right below.

### If a specific installed app won't launch: reinstall it

Two apps (Touch Grass, Journal of Delights — both older installs) initially
showed the browser chooser with no way to make it stick as a silent,
one-tap launch, while every other app opened straight through. Diagnostic:
on Android, Settings → Apps → *that app* → Set as default → "Supported web
addresses" shows a domain toggle **only** for an app whose Digital Asset
Link verification hasn't succeeded — a working, verified WebAPK doesn't
show this screen at all. On at least Samsung/OneUI, that toggle is
effectively read-only: switching it on doesn't persist, so there's no way
to force verification by hand. **The fix is a clean uninstall + reinstall**
of the affected app, which re-triggers verification from scratch against
the current manifest — this isn't a manifest or icon quality problem (Touch
Grass already had a full PNG icon set and still needed the reinstall).

## QR launch — "scan to open on phone"

Every app in the registry (both `kind: "react-vite"` and `kind: "static"`)
has a small QR button — next to `.btn-launch` on each `index.html` card, and
raised above the stretched link on each `AppTile`. Tapping it opens a dialog
with a client-side-generated QR code encoding
`https://coneofcold.vercel.app/<app.file>` — the same hardcoded production
domain already used by `related_applications` above and
`installState.js`'s `PROD_ORIGIN`, since a QR code is meant to be scanned by
a phone camera that has no notion of `localhost`.

The shared logic (`appQrUrl()` + a thin `QRCode.toCanvas` wrapper) lives in
[`src/shared/qrCode.ts`](src/shared/qrCode.ts) — a typed module in the
typechecked path, imported directly by both `index.html`'s inline module
script and `AppTile.jsx`. Both render lazily: the canvas is only drawn once
its dialog actually opens, not for every app up front.

Two things to keep in mind if you touch this:

- **The stretched-link z-index trap.** `AppTile` has a full-tile `<a>`
  behind everything so the whole card is tappable (see "Launching into the
  installed app" below and `.stretchedLink` in `AppTile.module.css`). The QR
  button (`.qrButton`) is deliberately raised above it (`position: relative;
  z-index: 1`, matching `.details`), and its `onClick` calls
  `preventDefault()`/`stopPropagation()` — without both, tapping it would
  also navigate the tile.
- **No `intent://` rewriting.** Unlike `pwaLaunchIntentUrl()` below, the QR
  code encodes the plain `https://` URL as-is. A code scanned by a phone's
  camera or QR-scanner app is already an external `ACTION_VIEW` intent — the
  exact case Android runs its "does an installed app own this URL?" check
  against — so the OS-level WebAPK hand-off happens on its own. The
  `intent://` rewrite exists only to force that same check for a same-tab
  link tap *inside* the Cabinet, which a QR scan was never going to be.

## Install detection, take two: each app reports its own install

`getInstalledRelatedApps()` (above) is Chrome's own answer and it's
unreliable in both directions — throttled false negatives, and per the
launch-intent section above, nothing stops a *stale* WebAPK reporting `true`
when it can no longer actually be launched. `checkInstalledFlags()` in
[`src/cabinet/lib/installState.js`](src/cabinet/lib/installState.js) reads a
second, much more direct signal: every `react-vite` app calls
`watchInstalled(file)` from
[`src/shared/installFlag.ts`](src/shared/installFlag.ts) in its own
`main.jsx`/`main.tsx`, which writes a `localStorage` flag the instant that
page is either running in standalone display mode (proof it's installed and
was opened as the app) or receives the `appinstalled` event. Same origin as
the Cabinet, so it's readable directly — no manifest matching, no async
call, no throttling. `App.jsx` seeds `installedByManifest` from this
synchronously at mount, then only ever *upgrades* an entry to `true` from
the slower `checkInstalledApps()` result — never downgrades one, per the
"only trust `true`" rule above. A new `react-vite` app needs one
`watchInstalled('<file>.html')` call added at the top of its entry point;
see any existing `main.jsx` for the pattern.

**Confirmed working on a real device, 2026-07-03**: tiles for apps already
installed (opened at least once in standalone mode since this shipped) now
correctly read "Launch" instead of "Install".

## Refreshing when you come back

A tile tap navigates away, but the Cabinet page itself often survives that —
the back button (Android and desktop alike) typically restores it from the
back/forward cache with whatever state it had before the tap, and an
installed Cabinet PWA just resumes rather than reloading. Without handling
this, the open-count/last-opened stats — and therefore the Recent/Popular
order — only ever caught up on a manual page refresh. `App.jsx` re-reads
`lastOpened`, `order`, and the install flags on `pageshow` (bfcache
restores specifically, via `event.persisted`), `visibilitychange` (tab/PWA
regaining visibility), and `focus`, so returning to the Cabinet updates
everything automatically.

## Search

The controls include a single `<input type="search">` (no chips, no
suggestions; full width on a phone, with a clear button and a `/` hint where
there's a keyboard) that filters the visible grid against `app.title` and
`app.tags` only — deliberately not the `description`/"More" text, so a
result only ever surfaces on a name or tag you'd actually recognize, not an
incidental word buried in the blurb. Logic lives in
[`src/cabinet/lib/search.js`](src/cabinet/lib/search.js)
(`matchesSearch`). It's hidden while reordering: `move()` and the
`disableUp`/`disableDown` bounds both walk the full manual order, so a
filtered view would desync a tap's target index from what's on screen.

## Adding a new app to the Cabinet

A new app only shows up in the Cabinet once it's **stable and ready** — don't
add it while still iterating. When it is:

1. In [`src/apps-registry.js`](src/apps-registry.js), add the app's entry (or
   edit its existing one) with:
   - `kind: "react-vite"` — this is what the Cabinet filters on
   - `manifest: "/your-app.webmanifest"` — must match the `<link rel="manifest">`
     the app's own HTML entry actually serves
   - `tags` — one to four from the closed list `TAGS` in the same file, chosen
     by the rules in [CLAUDE.md, "App tags"](CLAUDE.md#app-tags), and added to
     README's tag column. Never invent a new tag here: a new one follows that
     section's "Changing the list", including checking every other app against it
2. Make sure that app has a real webmanifest + scoped service worker. If it
   doesn't yet (see `LEGACY.md` for apps that predate this), copy the pattern in
   `public/law-of-the-day.webmanifest` + `public/law-of-the-day-sw.js` (a cache name and
   one call to the shared core). The manifest's `icons`
   are the shared Cone of Cold set (`/coneofcold-icon-192.png`, `-512.png`,
   `-512-maskable.png`), never the app's own: see CLAUDE.md, "PWA icon". An icon
   script is only for the app's favicon and logo.
3. Nothing to add to [`public/cabinet.webmanifest`](public/cabinet.webmanifest) —
   its `related_applications` list was removed on purpose (see "The Cabinet's
   WebAPK: a dead end"); the next step is what wires up detection.
4. Start the app with `startApp({ app, page, worker }, <App />)` from
   [`src/shared/startApp.tsx`](src/shared/startApp.tsx) in its own `main` — it
   registers the worker and writes the install flag ("Install detection, take two"
   says why).
5. `npm test` — the registry test (`src/apps-registry.test.js`) checks every
   `react-vite` entry has a manifest path, and `src/apps-registry.tags.test.js`
   checks the tags' shape (closed list, one to four, order, a purpose tag).

6. Say what it `joins` in its registry entry: where its data is kept, whether it has
   light and dark, whether it asks Claude, whether it reminds, where its guide opens from.
   `src/apps-registry.joins.test.js` then fails until it is in the backup, the theme
   and Spending wherever that applies ("All my apps", above, whose table then has it).
   In Notion, its databases go on a page of its own under App Databases, and an empty
   copy under Starter Templates (README, "Adding a new app").

That's it — the Cabinet's grid and index.html's card grid both update
automatically from the one registry entry.

## Adding a legacy static app instead

Hand-authored HTML apps that predate the design system (see `LEGACY.md`) use
`kind: "static"` instead. Set that — no `manifest` field, since there's
nothing to install. It gets the same tile (icon, subtitle, "More"
description) as a react-vite app, but the action always reads "Open" and taps
just navigate to `/<app.file>` directly.
