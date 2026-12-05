# Silva — audit, redesign and capability expansion (December 2026)

Working notes for review. Nothing here is committed. The design decisions
that will last are in [SILVA.md](SILVA.md), under "The December 2026 revision",
"What you have opened", the Things schema and "A preview is a server fetch".

Severity: **P1** is exploitable or loses data. **P2** is wrong behaviour a user
will meet. **P3** is friction or a maintainability risk.

---

## 1. Audit

### The live collection (read only, through the Notion MCP; nothing modified)

| Database | Rows | Notes |
|---|---|---|
| Things | 12 | 11 Kept and 1 Released ("Test", which duplicates the colossal cats URL). 10 of the 11 kept have a link. 7 have a note. All 11 have a source. None are Kobo imports and none have images. |
| Sources | 13 | 5 have no things (AI, Wordle, Online, Waking Up and one more). `Kind` is often unset. |
| Loci | 0 | No clearings have been coined. |
| Paths | 1 | Origin is Accepted. Its label is stale: "Leveraging your curiosity…" no longer matches the handles. |

Other observations:

- Two links are `share.google` shorteners. One link carries a `#:~:text=` fragment.
- A cross-database SQL query failed on a Notion plan limit (Business plan
  required). That is a Notion-side restriction. Each database was read separately instead.

What the data says: Silva is used as **a link keeper with notes**. The reading
surfaces were sound, but there was no way to *find* anything except
scrolling plates newest-first.

### Findings

| # | Area | Finding | Severity | Status |
|---|---|---|---|---|
| 1 | Security | **Link-preview SSRF.** `isPrivateHost` was a regex over the hostname. DNS was never resolved, redirects were followed automatically by `fetch`, and integer, hex, IPv4-mapped IPv6 and CGNAT forms all passed. A public URL that redirected to `169.254.169.254` would have been fetched. | P1 | **Fixed** |
| 2 | Reliability | **The service worker cached `/api/` responses** cache-first, so previews, relay reads and errors could be served stale indefinitely. | P2 | **Fixed** |
| 3 | Search | **ForageView's index signature used body length**, so an edit that kept the length unchanged never re-embedded. | P2 | **Fixed** |
| 4 | Seen history | **useDwell's fixed 50% threshold**: a plate taller than two viewports could never be 50% visible, so long passages were never recorded as seen. | P2 | **Fixed** |
| 5 | Capture | **`resolveSource()` ignored authors.** "Meditations — Marcus Aurelius" could attach to a different author's "Meditations". | P2 | **Fixed** |
| 6 | Offline | **Outbox not idempotent.** If a capture reached Notion but the response was lost, the next drain created a duplicate. | P2 | **Fixed** |
| 7 | Offline | **Draft ids restarted at 1 on every launch** and could collide with draft ids held in the outbox from an earlier session. | P2 | **Fixed** |
| 8 | Images | **Notion's signed image URLs expire after about 1 hour.** A plate left open showed a broken image. | P2 | **Fixed** (fallback text plus a refetch of the page) |
| 9 | IA | **Seven equal tabs.** Labels were 9.5px on a phone, settings sat beside reading, and three tabs (Clearings, Paths, Roots) are rarely-used views of the collection's shape. | P2 | **Redesigned** |
| 10 | Finding things | **No browse, filter, sort, domain or tag views**, and no detail view. A link's page was only reachable from inside a plate. | P2 | **Implemented** |
| 11 | Capture | **A pasted URL showed nothing until kept.** The duplicate check ran only for shares. | P3 | **Implemented** |
| 12 | Forage | **Results carried a lexical/semantic badge and were not clickable.** Tags and page descriptions were not searched. | P3 | **Implemented** |
| 13 | Data | 5 orphan sources, 1 duplicate released row, 1 stale path label. | P3 | **Reported only.** No production record was changed. |
| 14 | Onboarding | There was no explanation of the loop anywhere in the app. | P3 | **Implemented** (dismissible guide on Today, plus a one-line hint on each Map view) |

Also checked and found sound: optimistic write rollback with generation
guards; draft-to-real id reconciliation; the incremental and daily-full sync
of the IndexedDB mirror; request pacing; the client-side `linkPrivacy`
gate; the PROD-gated scoped service worker; and the model id appearing only
in `src/shared/models.js`.

## 2. Product direction

*Collect freely, organise lightly, rediscover often, connect deliberately.*

- **Essential (done):** the SSRF fix; Today as the opening view; the Forest as
  a library; one detail view; Forage results you can act on; capture preview.
- **Valuable (done, optional in Notion):** Tags and Favourite,
  feature-detected; "opened" history kept on the device.
- **Deferred:**
  - A Collections database. Clearings, tags and a narrowed Forest already cover it.
  - Saved filters. Easy to add later, and nothing needs them yet.
  - Bulk edit.
  - Reading progress or highlights inside a page. Silva cannot see the tab it opens.
  - Storing link metadata in Notion. It stays a device cache, so a
    preview failure can never touch the record.
  - An "underground pair" on Today. The one-provocation-per-session rule already covers this.
  - Archive.org fallbacks for dead links.

Two SILVA.md principles are **deliberately challenged**: the Forest now filters, and
"Not yet opened" and "Longest unvisited" are visible. SILVA.md records the
reasoning and a retreat if either feels wrong.

## 3. What was implemented

**Security and reliability (`api/`, `public/silva-sw.js`, `src/silva/lib`)**

- `api/_lib/linkPreview.js`:
  - Layered private-address detection covering IPv4 (with integer and hex
    literals) and IPv6 (mapped, compatible, NAT64, ULA, link-local,
    site-local, multicast, documentation and discard ranges).
  - `assertPublicHost` resolves every address and rejects the host if any
    answer is private, or if there are no answers.
  - `pageFavicon` returns the page's favicon.
- `api/notion-photo-proxy.js`:
  - Redirects are followed manually, at most 5 hops, and every hop is
    re-resolved and re-checked.
  - Credentials and non-http(s) schemes are refused at every hop, and
    non-HTML bodies are cancelled.
  - The response returns `finalUrl` and `favicon` and sets
    `Cache-Control: private, max-age=86400`.
  - No new serverless function was added; the function count is unchanged.
- `silva-sw.js`: the cache is now v2 (the old cache is deleted on activate),
  and `/api/` requests always go to the network.
- `indexer.indexSignature`: the index signature is the content hash of each body.
- `useDwell`: a plate counts as seen at min(50% of the plate, 60% of the viewport).
- `sourceCapture.authorsCompatible`: matches respect the author.
- `outbox.landedCopy`: before resending, the drain checks whether the
  capture already landed.
- Draft ids carry a per-launch session stamp.
- `store.getThing`: used to refresh an expired image.

**Data model (additive, feature-detected)**

- `notion.ts`:
  - Optional `tags` and `favourite` fields.
  - `capabilitiesFromSchema` checks each property's type as well as its name.
  - Creates never include Tags or Favourite.
  - Patches include them only when that is what is being edited.
- `store.thingCapabilities`: reads the Things schema to see which optional properties exist.
- App removes Tags and Favourite from any edit if the database lacks them.
- `lib/opened.ts`: device-local "opened" history, stored in IndexedDB and pruned.

**UI**

- `lib/library.ts`: pure functions for kind groups, domains (following
  shorteners through the preview's `finalUrl`), filters, sorts, facets, match
  reasons, highlighting, the "further back" pick and the collection sentence.
- `components/ThingCard`: the card and row presentation.
- `components/ThingDetail`: the detail sheet or panel.
- `components/HomeView`: the Today view.
- `components/ForestView`: rewritten as the library browser.
- `components/usePreviewMap`: the preview cache map.
- `App.tsx`: the new navigation, the detail, opened history, capabilities,
  image refresh and the Hearth button.
- `TabBar`: two new hand-drawn icons and 5 columns.
- `ForageView`: card results with highlighting and reasons; tags and page text are searched.
- `IntakeField`: link preview and the duplicate notice for typed links.
- `TodaysWalk`: one sentence updated, because the Forest is no longer directly below the walk.

## 4. Deferred, and why

See the deferred list in §2. In addition:

- The desktop segmented control's buttons are under 44px tall (the
  design-system `sm` size). This applies from 720px wide, which includes
  portrait tablets. Changing it would mean changing `src/ds`, which is
  shared, so it was left alone.
- The orphan sources, the duplicate "Test" row and the stale path label are
  left for you to clean up by hand. The brief forbade touching production records.

## 5. UI and mobile changes

Layouts were inspected in Chromium on the production build at 360, 390, 412,
768, 1280 and 1680 px wide.

- No horizontal overflow on any view at any width.
- The tab bar and header buttons meet 44px on phones.
- From 1100px the detail is a right-hand panel, with the header and list
  making room for it. This was caught and fixed during the check: the panel
  first covered the Forage and Map tabs.
- The Forest's kind chips scroll sideways on a phone rather than wrapping.
- Cards drop to a single column below 560px.

## 6. Notion schema changes

**None are required.** Two optional properties can be added by hand, and the
exact steps are in SILVA.md under Things:

- `Tags` (multi-select)
- `Favourite` (checkbox, British spelling)

Without them, Silva hides the two editors and behaves as before.

## 7. Security and reliability assessment

- **SSRF:**
  - Covered: private and reserved addresses in every literal form,
    hostnames resolving to them (any answer), redirect chains, credentials,
    schemes, size limit, timeout and content type.
  - **Residual risk:** DNS rebinding between the check and the connection.
    Closing it needs a pinned dispatcher, which needs a dependency the repo
    does not have. Only parsed fields are returned, which limits the exposure.
- **Caching:** API responses are no longer cached by the service worker.
  The preview response is `private` and expires after a day.
- **Data integrity:**
  - No schema is ever written.
  - Optional properties are never sent to a database without them.
  - The outbox no longer duplicates captures.
  - No migration was written.
- **Privacy:** the client-side `linkPrivacy` gate is unchanged and still
  applies to the new capture preview. "Opened" history stays on the device.

## 8. Tests

- Full `npm test`: **8,121 passed across 623 files** (repo-wide, with the
  repo's `TZ` and `NODE_OPTIONS`). An earlier run in this session gave the
  same totals.
- New or extended suites:
  - `api/_tests/notion-photo-proxy.test.js` and `api/_lib/linkPreview.test.js`:
    127 tests together, including the private-address forms, redirects and DNS.
  - `serviceWorker.test.ts`: 4 tests.
  - `useDwell.test.tsx`: 16 tests.
  - `sourceCapture.test.ts`: 5 new.
  - `outbox.test.ts`: 3 new.
  - `notion.test.ts`: 6 new.
  - `library.test.ts`: 20 tests.
  - `dates.test.ts`.
  - `ThingCard.test.tsx`: 4 tests.
  - `ForestView.test.tsx`: 6 tests.
  - `HomeView.test.tsx`: 5 tests.
  - `ThingDetail.test.tsx`: 5 tests.
  - `ForageView.test.tsx`: rewritten to 9 tests. The two tests of the
    in-place "Show more" expander were replaced, because results now open
    the detail instead.

## 9. Build, typecheck, lint

- `npm run typecheck`: clean.
- `npx eslint` on every changed JS/TS file: 0 errors. The one warning is
  that `public/silva-sw.js` is ignored by the repo's ESLint configuration.
- `npm run build`: succeeds. The Silva bundle is 214 KB JS (68 KB gzip) and
  60 KB CSS. The build warns that `/_vercel/insights/script.js` can't be
  bundled; this warning predates this work and applies to every app. The
  same script is the only 404 under `vite preview`, because it exists only on Vercel.
- `scripts/pwa-scope.test.js` and the serverless-function count test pass
  as part of the full suite.

## 10. Known limitations and outstanding risks

- **The demo forest contains no links.** Link cards and the link detail were
  checked in the browser by planting a link and keeping it in demo mode.
  Under `vite preview` there is no `/api`, so **no real preview (image,
  title, description) was seen in a browser.** The preview layout is
  covered by component tests only.
- The live Notion path (Tags and Favourite detection, image refresh) is
  tested against mocks only. No live write was made, by instruction.
- DNS rebinding remains a residual SSRF risk (see §7).
- "Opened" means opened *from Silva*. A link you read elsewhere stays marked "Not yet opened".
- Phone gestures (swipe-back on a real iOS or Android device) were not
  tested. `useBackToClose` was exercised only in happy-dom and Chromium.
- The desktop segmented control's buttons are under 44px (§4).

## 11. Changed files

`git status` gives the exact list. In summary:

- **api:**
  - `api/_lib/linkPreview.js`
  - `api/_lib/linkPreview.test.js`
  - `api/notion-photo-proxy.js`
  - `api/_tests/notion-photo-proxy.test.js`
- **public:** `public/silva-sw.js`
- **docs:**
  - `SILVA.md`
  - `SILVA_AUDIT.md` (new)
- **src/silva/lib:**
  - Changed: `indexer.ts` (and its test), `sourceCapture.ts` (and its test),
    `outbox.ts` (and its test), `notion.ts` (and its test), `store.ts`,
    `linkPreviewCache.ts`, `search.ts`.
  - New: `library.ts` (and its test), `dates.ts` (and its test),
    `opened.ts`, `serviceWorker.test.ts`.
- **src/silva/components:**
  - New: `ThingCard`, `ThingDetail`, `HomeView`, each with its CSS module
    and a test; `usePreviewMap.ts`; `useDwell.test.tsx`; `testThings.ts`; `ForestView.test.tsx`.
  - Rewritten: `ForestView` (and its CSS).
  - Changed: `useDwell.ts`, `SpecimenPlate` (and its CSS), `ForageView` (and
    its CSS and test), `IntakeField` (and its CSS), `TabBar` (and its CSS),
    `TodaysWalk`.
- **src/silva:** `App.tsx`, `App.module.css`.

Nothing outside Silva and its API endpoint was changed.

## 12. Status at a glance

| Fixed (bugs) | Implemented (new) | Proposed only | Could not verify |
|---|---|---|---|
| SSRF (P1); SW `/api` caching; index signature; dwell on long plates; author matching; outbox duplicates; draft-id collisions; expired images; link detail missing a title | Today; Forest library; detail sheet/panel; 5-tab navigation with Map; Forage cards and reasons; capture preview and typed-link duplicate check; Tags/Favourite (optional, detected); opened history; onboarding guide and hints | Collections DB (rejected); saved filters; bulk edit; dead-link fallback; cleanup of orphan sources, the duplicate row and the stale path label | Real link previews in a browser; live Notion schema detection and image refresh; DNS-rebinding behaviour; native back gestures on real phones |
