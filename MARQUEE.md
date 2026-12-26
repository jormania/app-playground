# Marquee — venue watcher

**The venues you actually go to, checked for new shows and newly-opened tickets.**

Lives at `src/marquee/`, entry `marquee-react.html`. React + Vite + `src/ds/`.
Reads venue programme pages through one serverless endpoint; writes nothing but
saves, and those go to **Wanderlist Findings** like everything else.

> Sections 1–8 are the specification agreed before implementation. Sections 9+
> describe what actually shipped (added as it does).

---

## 1. What this is, and what it deliberately is not

Marquee watches a **small, hand-picked list of venue programme pages** and tells you
what changed since you last looked: a show that wasn't there before, tickets that
just went on sale, a night that just sold out.

It is **not** a discovery engine and shares no machinery with `/recommend in
Bucharest`. Radar-B answers *"what's happening in this city?"* by reading event
intelligence a skill produced. Marquee answers *"did Excelsior put anything new up?"*
by reading Excelsior's own page. Different question, different failure modes,
different cost profile.

| | Radar-B | Marquee |
|---|---|---|
| Sources | 8 editorial publications | the venue sites you chose (10 today, 9 readers) |
| Ingest | the `/recommend in Bucharest` skill (Claude parses) | a serverless HTML parser (no AI at all) |
| Wire format | Notion 📡 Radar | none — the scan result is transient |
| Judgement | taste-filtered by the skill | none; the venue's programme is the truth |
| Cost per run | 0 (the skill already ran) | a handful of HTTP GETs |

**No LLM is involved anywhere in Marquee's pipeline.** No web search. That is the
whole point: a venue's programme page is authoritative and structured, so parsing it
is cheap, exact, and needs no judgement.

**The two circles never overlap, on purpose (2026-08-26).** Both apps eventually save
into the same Wanderlist Findings, so a venue covered by both would mean the same night
turning up from two directions. Rather than a dedupe check at save time, the boundary is
drawn at the source: the `recommend-in-bucharest` skill's **Step 1c** queries this repo's
Marquee — Watched Venues Notion database live, every run, and excludes any venue Marquee
is actively reading (`Status: active` *and* a working `Adapter` — matching exactly the
same filter `api/_lib/marquee/serverScan.js` applies before treating a venue as covered).
Nothing is hand-synced: add, pause, or remove a venue here and the skill's exclusion set
changes on its very next run, since the skill fetches its own body from this repo's
`main` at run time (`.claude/skills/README.md`). The one deliberate carve-out is
long-lead bookings at a `movie`-horizon venue (§9.8) — Marquee's 10-day window means a
festival announced weeks out won't be there yet, so the skill still allows those through
rather than dropping them into a gap neither system covers.

---

## 1b. Adding a venue — the checklist (read this FIRST)

Adding a venue is the single most repeated job in this app and the one that has
gone wrong the most ways. Every item below is a mistake that has actually
happened here, not a hypothetical. Work down it in order.

**1. Read the venue's real markup before deciding anything.** Fetch the
programme page and look at what it actually serves — not what its domain
implies. Two failures came from skipping this: Teatrul Odeon's JSON-LD emits
un-padded dates (`2026-9-12T20:00`), which the generic reader misparsed into
nothing; and Quantic sits on iabilet.ro with the exact URL shape Cinema Europa
uses, but carries complete per-event JSON-LD directly rather than the
weekly-bundle structure the `iabilet` two-hop reader exists for. **The URL
never tells you the page structure.**

**2. Pick the rung, and prefer an alias to a new module.** If the page already
publishes usable schema.org Events, register it as an alias of `jsonld` in
`api/_lib/marquee/registry.js` (`expirat` and `quantic` are) — that is a
two-line change, not an adapter. Write a module only when the site genuinely
needs parsing. Either way apply §3's "no source left behind" rule: poster,
price and description, checked against the venue's OWN pages.

> An alias is a starting point, not a verdict. `odeon` began as one and
> outgrew it within the day (§9.45): its JSON-LD turned out to carry no
> `offers` and no `location`, so every showing read as no-price, no-hall,
> no-tickets until a real module joined the LD blocks to the prices in the
> surrounding HTML. If step 7's live check shows a field empty across the
> board, the alias is the thing to question first.

**3. Register the id in all FOUR places, or it breaks silently:**

| Place | What happens if you miss it |
|---|---|
| `api/_lib/marquee/registry.js` | The endpoint reports `unsupported` — visible, at least |
| `src/marquee/adapters.js` | The Venues tab shows "no reader"; `ADAPTER_IDS` is derived from this, so it also feeds the next row |
| The Notion `Adapter` select | The write 400s the ENTIRE patch, silently taking unrelated fields with it |
| `src/marquee/fixtures.js` | Demo mode drifts out of step with reality — twice now |

`src/marquee/notion.js` used to be a fifth place and is no longer: its
vocabulary is derived from `ADAPTER_IDS`. That fix exists because it was
missed, and `tnb`/`mystage` spent a day silently blanking their own
`Adapter` on every edit (§9.29).

**4. If the URL's host would auto-match the WRONG reader, pin it.** Give the
alias `hosts: []` so `matchAdapter` never suggests it, and set the row's
`Adapter` by hand. `validateVenue` protects a pinned row from being
re-resolved on an unrelated edit, but only while its URL is unchanged — see
§9.37.

**5. Fill `Address` and `Area`, always.** `Address` is what makes a saved
Wanderlist finding drop its map pin first try (`placeFor` in `wanderlist.js`);
without it the Place is a bare venue name and geocodes badly. `Area` is a
**closed vocabulary** in exactly the way `Adapter` is: `AREAS` in
`src/marquee/venues.js` must match the Notion select exactly, or
`normalizeVenue` blanks the value the next time that venue is edited. Adding
an area is a three-place change — `venues.js`, the Notion select, and
`venues.test.js`'s pinning test. `CATEGORIES` works the same way.

**6. Set `Category Default` deliberately.** It decides the Wanderlist Category
a save lands under AND the scan horizon: `movie` gets 10 days, everything else
120 (§9.8). A concert venue tagged `movie` quietly loses most of its calendar.

**7. Verify against the live site, not just a fixture.** Run `scanVenue`
end-to-end and check the event count, dates, times, prices and posters look
like the real page. A trimmed fixture in `__fixtures__/` plus a test is the
record; the live run is the proof.

**8. Update the guide only if a CAPABILITY changed.** `public/marquee-guide.html`
deliberately describes what kinds of site can be read, never a roster of which
venues use which reader — a list that has to be kept in sync with Notion is
not what a guide is for (§9.35).

**9. Never write implementation notes into a venue's `Notes` field.** The
Venues tab displays `Notes` to the user verbatim — it's "anything you want to
remember about this venue," not a place for adapter internals. This has now
happened twice: four venues in §9.10, then ARCUB and Teatrul Metropolis
(§9.66). Put reader details — which rung, what the site's quirks are, why a
field reads a certain way — in THIS file, under the venue's own adapter
section, never in Notion's `Notes`.

---

## 2. The one-function constraint (read this before adding files to `api/`)

Vercel Hobby caps the **whole repo** at 12 serverless functions, and it was already
at 12 when Marquee was designed. Marquee therefore ships **exactly one** new
top-level endpoint:

```
api/marquee-scan.js          ← the only new function
api/_lib/marquee/            ← adapters; files under api/_* are NOT functions
```

The slot was freed (2026-08-26) by merging `api/wanderlist-reminders.js` into
`api/wanderlist-remind.js` behind `?mode=prefs` — the same app, same KV key, same auth
gate, already sharing `api/_lib/reminders.js`. `api/marquee-scan.js` spent it: the repo
is back at **12 of 12**, and the next app to want an endpoint has to free its own.

Note that a `.test.js` file placed directly in `api/` counts as a function too — the
tests for this endpoint live in `api/_tests/`, and that is why.

**Consequence, and the core architectural idea:** *one function, N adapters.* A new
venue never costs a function. Never add a per-venue endpoint; it cannot deploy.

**A second caller (2026-10-10):** The Long Listen's "Live in Bucharest" line POSTs
the same `{ venues }` body for two venues — Filarmonica George Enescu (`filarmonica`)
and Sala Radio (`salaradio`) — at most once a day per device, and matches the events
against its programme (`src/long-listen/live/live.ts`). It sends venue rows of its
own, not Marquee's Notion list, so a change to either adapter's id or event shape
reaches it too.

---

## 3. The parse ladder

Each venue adapter uses the highest rung that works for that site:

1. **JSON-LD `@type: Event`** — structured, free, near-zero maintenance. Preferred
   wherever a site emits it.
2. **A machine feed** — ICS, or `/wp-json/wp/v2/<post-type>` where a WordPress venue
   models shows as a custom post type.
3. **CSS-selector adapter** — a saved fixture, a `parse(html)` function, a test.
   ~30 lines. This is where Teatrul Excelsior lands.

**A rung the original three didn't anticipate: framework-embedded JSON.** Some sites are
server-rendered by a JS framework that embeds its OWN full data model in the page rather
than schema.org — a mystage.ro venue page (Teatrul Unteatru) ships its whole event list,
richer than JSON-LD, inside `<script id="__NEXT_DATA__">`. Same one-request cost as rung 1,
same "read once, trust it" shape, just not schema.org — see §9.20. Not to be confused with
Filarmonica's Next.js page, which bails out to client-side rendering and has NO data in the
server response at all (§3's survey below) — the difference is whether `getServerSideProps`
actually ran, which only inspecting the raw HTML tells you.

**Rule: if a listing page is missing a field the adapter wants (a poster is the
recurring case), fetch each production's own detail page for it** — the same
`follow()` mechanism eventbook's pagination and iabilet's bundle pages already
use, one hop deeper. This is only worth doing when the field is actually THERE
in the detail page's static HTML; it is not a licence to add a headless browser.
An early investigation into Teatrul Excelsior's poster concluded this was
impossible (its listing carried `src="#"` and the custom REST route that might
expose it requires auth) — that conclusion was wrong, corrected in §9.14: the
poster IS on the detail page's static HTML, just not where that first look
checked (`og:image`, via the canonical URL, not the listing's own `src`
attribute). The real lesson isn't "Excelsior can't be done" — it's **check the
detail page's actual response before concluding a field is unreachable**, not
just the listing page's.

**A hop after the hop: `enrich()` (§9.68).** Where `follow()` asks for pages
discovered in the first response, `enrich()` asks for what only the SECOND
response can tell you exists — Excelsior's per-showing seat counts, which are
keyed on ids and on an open/sold-out state that live on the detail pages
`follow` just fetched. It runs after the health gate's inputs are settled and
its failures cost only what it went to get, so it is the right place for a
nicety and the wrong place for anything a venue's programme depends on. Its
requests may carry `method`/`body` (the one POST in the app) and a `tag`,
which is how `parse()` tells one identical-URL response from another.

**Rule: a new adapter picks up every field this app already knows how to use,
not only the minimum that lists a showing.** No source left behind — poster,
price and a real description (§9.25) are as much a part of "reading a venue's
programme" as title, date and ticket state, and skipping them because the
listing alone doesn't carry them is the same mistake the Excelsior
investigation above made once already. Before shipping a new adapter, check
each of these against the venue's OWN pages (not just its listing):

| Field | Where it usually hides | Cost if the listing doesn't have it |
|---|---|---|
| `image` (poster) | The production's own detail page, or already-absolute on the listing (eventbook) | One `follow()` hop per distinct production — reuse it for `description` too, don't fetch the same page twice for two fields |
| `price` | Inline on the listing (eventbook's `price:` span), a feed's own price field (Oveit), or absent entirely (mystage's own occurrence price is routinely a genuine 0 before a date goes on sale — never report that as free) | Usually free once you look; skip only if genuinely nowhere |
| `description` | A detail page's own synopsis wrapper (Excelsior's `the-content`, TNB's `content` div — `proseParagraphs` in `shared.js` handles both), a feed's own description field (mystage, Filarmonica's Strapi blocks), or schema.org's `description` property (any JSON-LD source) | Same detail-page hop as the poster when there's already one; otherwise leave it null rather than inventing one |

Cinema Europa (iabilet) and the four Eventbook cinemas are the current, honest
exceptions — iabilet's bundle pages carry no synopsis at all short of a THIRD
hop layer (venue → bundle → per-film page), and Eventbook's own per-film page
has real content (director/cast/genre/duration) but adding it needs a NEW
`follow()` hop this adapter doesn't have yet. Both are open, not abandoned —
see MARQUEE.md's Open section — not a precedent for skipping this check on the
next venue.

An adapter is a module, not config:

```js
// api/_lib/marquee/excelsior.js
export default {
  id: 'excelsior',
  name: 'Teatrul Excelsior',
  url: 'https://teatrul-excelsior.ro/program/',
  rung: 'selector',
  minItems: 4,          // health assertion — see §6
  parse(html) { /* → RawEvent[] */ },
}
```

### The ten venues, as inspected 2026-08-26

One adapter per SITE, not per venue — `eventbook` alone covers four of them, and now `tnb`
covers all 7 halls of one site under a single venue row too.

| Venue | Site | Rung | What the reader gets |
|---|---|---|---|
| **Filarmonica George Enescu** | filarmonicaenescu.ro | **2 · feed** | A public Strapi API: `fgestrapi.filarmonicaenescu.ro/api/events`. 87 upcoming events with `startDateAndTime`, `venue`, `room`, `ticketUrl`, `categories`, and — the gift — `buyLabel` (`Cumpără bilete` / `Sold Out`) plus `disableBuy`. |
| **Expirat Halele Carol** | tickets.expirat.org | **3 · selector** | An iabilet.ro whitelabel. Was rung 1 until iabilet removed its listing JSON-LD on 2026-10-18 (§9.94); now read off the same `event-list-item` rows as the rest of the host. Its cards state their own hour, so it costs one request a scan — and carry no price, so its events have none. |
| **Cinema Union**, **Elvira Popescu**, **Muzeul Țăranului**, **Club Control** | eventbook.ro | **3 · selector** | Server-rendered, one `id="performance"` block per showing, date *with* year, title in `.event-title`. Ticket state = presence of the `add_in_cart` button. |
| **Teatrul Excelsior** | teatrul-excelsior.ro | **3 · selector** | See below. |
| **Filarmonica**, again | oveit.com | **2 · feed** | `membership-api.oveit.com/v1/vendor/<id>/events` — the platform it actually sells through. Same concerts, plus prices, from a host that does not refuse us. **This is the source the app uses**; the Strapi one is kept documented because it is richer if it ever becomes reachable. |
| **Cinema Europa** | iabilet.ro | **3 · selector, two-hop** | The venue page lists single screenings directly and names each weekly themed bundle, whose own child page holds that weekend's showings as an accordion of tariff rows. Added 2026-08-26 (§9.8); rebuilt on row markup 2026-10-18 (§9.94). |
| **Teatrul Național București** | tnb.ro | **3 · selector, two-hop** | One page, 7 halls sharing this one venue row — the hall comes off each row, not off the venue. ~108 showings across ~35 days as inspected; no pagination, so this IS the whole forward calendar. A second hop per distinct production (61 of them) for its poster, same rule as Excelsior. Added 2026-08-26; see §9.20. |
| **Teatrul Unteatru** | mystage.ro | **new · embedded-json** | Every mystage.ro venue page is server-rendered Next.js embedding its full event model — title, date, hall, ticket state, poster — as JSON in `<script id="__NEXT_DATA__">`. No HTML parsing, no follow() hop. Added 2026-08-26; see §9.20. |

Three things the survey turned up that the adapters have to respect:

- **Filarmonica's own listing page is unparseable.** It is a Next.js App Router page
  that emits `BAILOUT_TO_CLIENT_SIDE_RENDERING` — the HTML a server fetch receives
  contains no events at all. The feed above is the *only* server-side route in.
- **Filarmonica's feed rate-limits.** A short burst of requests starts returning
  `403 ForbiddenError` from an origin that answered moments earlier. One request per
  scan is well inside it, but a 403 must be read as **throttled, not broken** — it
  must not trip the parser-broken alarm in §6.
- **eventbook paginates**, ten showings per `?page=N` (Elvira Popescu had 8 pages).
  The adapter walks pages until it passes the horizon or runs out, with a page cap.

### Teatrul Excelsior, in detail

Server-rendered WordPress 7.1, no hydration, no login wall, 24 items on the page.
Every item is one anchor with stable classes:

```html
<a href="https://teatrul-excelsior.ro/spectacol/marile-sperante/" class="el-agenda-item">
  <div class="el-column-date"><span class="day">Sâm</span><span class="month">5 Sep</span></div>
  <div class="el-column-time"><span class="time">19:00</span></div>
  <div class="el-column-title"><h3 class="serif">Marile speranțe</h3></div>
  <div class="el-column-location"><span class="location">SPECTACOL ITINERANT</span></div>
  <div class="el-column-tickets"><span class="soText">SOLD OUT</span></div>
</a>
```

The tickets column carries exactly two values across all 24 items — `Cumpără bilete`
and `SOLD OUT` — which *is* the ticket signal, already in the markup. The page also
carries Yoast JSON-LD, but only `WebPage`/`Organization`, **no `Event` objects** —
so rung 1 does not apply here. Don't be fooled by the `application/ld+json` tag.

**Dates carry no year** (`27 Aug`). Year inference is real logic, not a detail — §5.

---

## 4. The event model

Field names deliberately track Radar-B's vocabulary so a save into Wanderlist is
lossless and the two apps could share a reader later.

| Field | Type | Notes |
|---|---|---|
| `key` | string | `venue-slug:YYYY-MM-DD:title-slug` — the identity everything diffs on |
| `title` | string | The show, without the venue (Wanderlist's `Name` rule) |
| `when` | ISO date + optional time | Local Bucharest time |
| `venue` | string | From the adapter, not the page |
| `hall` | string? | The location column, when it says something (`SPECTACOL ITINERANT`) |
| `link` | url | The show's own page |
| `ticketState` | enum | `open` · `sold-out` · `none` (announced, no ticket link yet) |
| `seatsLeft` | number? | Free seats, where a venue's ticketing exposes a count (Excelsior only — §9.68). **Null is "unknown", never "plenty"**; 0 is a real, different answer |
| `listingSoldOut` | bool | The venue's own programme page calls this showing sold out while its ticketing still answers with seats (§9.82). A caveat beside the state, never a state of its own |
| `ticketsUrl` | url? | When it differs from `link` |

Derived by the client, never parsed: `firstSeen`, `ticketsOpenedAt`, `lastSeen`.

**Productions, not rows.** Excelsior lists *Marile speranțe* twice and *Familia
Addams* twice. The card is a **production** (`venue` + `title`) with its dates
nested; a save can be the whole run or one specific night.

---

## 5. Pure logic that must be tested

Everything here is a pure function in `src/marquee/lib/`, with its own test — the
same split as the rest of the repo.

- **`inferYear(dayMonth, today)`** — `27 Aug` → 2026-08-27. Rolls forward when the
  month is behind the current one (a programme showing `10 Ian` in December means
  next January). Must be tested across the year boundary; it is the piece of this
  app most likely to be quietly wrong for two weeks a year.
- **`eventKey(venue, date, title)`** — slug, diacritics stripped (`speranțe` →
  `sperante`), so a title tweak on the venue's side doesn't fake a new event.
- **`groupIntoProductions(events)`**
- **`diff(previousSnapshot, currentScan)`** — §7.
- **`toFindingsProps(...)`** — reused from `src/shared/findings.js`, not rewritten.

---

## 6. Adapter health — the thing that kills scrapers

A parser that silently returns zero is worse than one that throws. Every adapter
declares `minItems`, and the endpoint asserts, per venue:

- HTTP 200 and a non-trivial body, **and**
- `parse()` returned ≥ `minItems`, **and**
- at least one item has a parseable date.

**Except fewer than `minItems` but more than none (§9.100):** those events are kept,
the result is `ok` with `kind: 'below-floor'`, and the venue is judged a suspect
partial read: shown with an amber warning above the programme, never taken as a
full answer, so nothing it no longer lists is called cancelled.

Any other failure returns `{ venue, status: 'parser-broken', detail }` and the app shows
**"Excelsior's page changed — the parser needs updating"** in Settings. Never an
empty list, never a silent no-op. With a handful of venues this is cheap to maintain, and
it is the difference between a tool you can trust and one you stop believing.

**Politeness:** identifying User-Agent, one request per venue per scan, and — since
§9.75 — a cache of extracted detail-page records for TNB, Metropolis and ARCUB, so a
production's own page is read about once a week rather than on every scan. **What may
be cached and what must stay ephemeral is a rule, not a judgement call each time** —
it is stated at the top of `detailCache.js` and enforced by a boundary test (§9.76). Stale records are re-read
conditionally (`If-None-Match` / `If-Modified-Since`); listing pages never are,
because there a 304 means an empty body and an empty body means no programme.

---

## 7. The diff is the product

```
diff(previous, current) → Change[]
  'new-event'      key never seen before
  'tickets-opened' ticketState: none → open        ← the one you actually want
  'sold-out'       open → sold-out
  'cancelled'      seen last scan, absent now, date still in the future
```

**v1 holds no server state.** The client posts its venue list, the endpoint returns
parsed events, and the client diffs against a snapshot in `localStorage` — exactly
the shape of `api/clickdeck-studio-search.js` (client owns the list, endpoint is
stateless, client owns dedupe). Nothing to configure, nothing to back up.

**Deferred (build only when asked):** mirror the venue list into Vercel KV, add one
`vercel.json` cron line, run the same `diff()` server-side, and hand changes to the
existing `wanderlist-remind` email path or `src/shared/notify/`. The diff function is
written to be callable from either side so this stays a small change.

---

## 8. The app

Radar-B's presentation layer, its own data.

- **What changed** — a strip at the top that is the `diff()` output and nothing else.
  Its empty state says "nothing new since Tuesday", which is a real answer.
- **Programme** — DS cards grouped by date, one per production, dates nested.
  Signal chips: `nou`, `bilete disponibile`, `sold out`.
- **Filters** — by venue, and hide-past.
- **Detail sheet** — dates, hall, ticket state, link out.
- **Save** — Radar-B's `SaveSheet` → Wanderlist Findings via `src/shared/findings.js`
  through the existing `/api/notion` relay with a BYO token. **No new Notion
  database.** Category defaults to `play` for theatres, editable.
- **Triage** — seen / ignored / saved in `localStorage` (Click Deck's Anteroom idea).
  Ignoring a production silences it permanently, including future dates.
- **Venues** — the list of what gets read. Paste a URL → the reader resolves from it → the
  app **shows you what it found**, or tells you plainly that this venue needs an adapter.
  Sorted **alphabetically by name**, paused venues in place rather than sunk to the bottom:
  the list is short and you look things up in it by name.
- **Settings** — theme (system/light/dark, where system keeps following the OS), the three
  view toggles (hide sold-out runs, show what you've ignored, keep today's started
  showings), the Notion token and database, and a link to the guide.

### The honest caveat about adding venues

Adding a venue is **not always pure config**. If the site has JSON-LD Events or a
feed, the generic adapter handles it and Settings really is just "paste a URL".
Otherwise the venue needs a ~30-line adapter file — a small commit, not a UI action.
Settings must say so rather than failing vaguely. With a target of a handful of venues this
is the right trade; it would be the wrong one at fifty.

---

## Repo paperwork (per CABINET.md's new-app checklist) — done

- `marquee-react.html` entry + `vite.config.js` input, and the dev relay for the endpoint
  (`devBodyRelay`, not `devApiRelay` — the scan is a POST)
- `watchInstalled('marquee-react.html')` at startup
- `src/apps-registry.js` card entry, pointing at `marquee-guide.html`
- `public/marquee.webmanifest`, PNG icons at 192/512/512-maskable/32 (generated from
  `public/marquee-icon.svg` with sharp), and `public/marquee-sw.js`
- Service-worker registration gated on `import.meta.env.PROD`
- `public/marquee-guide.html` — the user guide
- A row in `CLAUDE.md`'s per-app map pointing here

## 9. What shipped (2026-08-26)

Both halves are built, verified against the live sites, and complete as specified.

### 9.1 The venue manager

**The store:** Notion database **Marquee — Watched Venues**, under Dev → App Databases → Wanderlist, Radar-B & Marquee
(`7c2ed57e41b74660868f014e9965ff19`), seeded with the seven venues above.

Marquee **owns** this database — unlike Radar-B, which is a guest in a table the skill
writes. Every column is the app's to write and the app is its only writer, which is why
removing a venue archives the page rather than flagging it.

| Property | Type | Why |
|---|---|---|
| `Name` | title | As it should read on a saved Wanderlist finding. |
| `Programme URL` | url | The exact page fetched. The listing page, never the homepage. |
| `Adapter` | select | `excelsior` · `eventbook` · `filarmonica` · `expirat` · `jsonld` · `unsupported`. Resolved from the URL, never typed. |
| `Adapter Config` | text | The per-venue parameter its site needs — today only the eventbook hall slug, derived from the URL. |
| `Status` | select | `active` · `paused`. **User intent only.** A broken parser is a runtime fact and is never written here. |
| `Category Default` | select | Wanderlist's Category for saves from this venue. Keeps a save lossless. |
| `Area` | select | Neighbourhood. |
| `Address` | text | So a saved finding drops its map pin first try. |
| `Watching` | text | The sold-out shows watched here, one a line (§9.116). Written by the watch button only; editing a venue leaves it alone. Optional: without the column, watches stay on the device. |
| `Hidden` | text | The shows hidden here, one a line (§9.120). Written by Hide only. Optional: without the column, hides stay on the device. |
| `Last Checked` / `Last Result` | date / text | Written by a scan and by nothing else — editing a venue cannot blank its history. |
| `Notes` | text | |

Two rules the code enforces and the tests pin down:

1. **Selects stay inside their closed vocabulary.** Notion rejects an unregistered select
   name by failing the *entire* patch, silently taking unrelated fields with it.
   `toVenueProps` drops or defaults an out-of-vocabulary value instead.
2. **Narrow patches for narrow jobs.** Pausing writes one column (`statusProps`); a scan
   writes two (`scanResultProps`); neither can disturb the rest of the row.

### 9.2 The scan

```
api/marquee-scan.js            the one endpoint — no Notion, no secret
api/_lib/marquee/
  ├── registry.js              id → adapter
  ├── shared.js                inferYear, eventKey, slug, entities, makeEvent
  ├── scan.js                  fetch → parse → assess → horizon filter
  ├── detailCache.js           remembered detail-page records, over KV (§9.75)
  ├── excelsior.js             rung 3
  ├── eventbook.js             rung 3, four venues, self-discovering pagination
  ├── filarmonica.js           rung 2 (Strapi feed)
  ├── jsonld.js                rung 1, generic — also serves Expirat
  └── __fixtures__/            markup as actually served on 2026-08-26
```

The client owns the venue list and the diff; the endpoint holds no PROGRAMME state
between calls. Since §9.75 it does keep one thing: a cache of detail-page records,
which is an optimisation of how a page is read and never a fact about what is on —
lose it and the next scan is slower, not wrong.

### 9.3 Things the real markup taught us

Every one of these was found by running the readers against pages the sites actually
served, and every one is now a test:

- **Two showings of one production on one day are two events.** Excelsior lists Tomcat at
  17:00 *sold out* and at 20:00 *on sale*, same date. A key of venue+date+title collided,
  dedupe dropped the second, and the survivor reported SOLD OUT for both — the app lying
  about a show you could still get into. The time is part of the identity.
- **eventbook's listing is not all showings.** Each hall page opens with ticket-carnet rows
  whose "date" is prose (*"Valabil 6 luni de la data achizitiei"*). No date means no
  identity, so they are dropped — which is also the general rule, not a special case.
- **A length-capped regex silently lost every eventbook time.** The time sits as bare text
  behind ~40 spaces of template indentation; a `[\s\S]{0,40}` window ran out before
  reaching it. Match to the next tag, not to a character budget.
- **Filarmonica's `ticketUrl` is not the ticket signal.** Rows labelled *"Cumpără bilete"*
  routinely carry no `ticketUrl`, so trusting the URL reported concerts with tickets on
  sale as having none. `buyLabel` + `disableBuy` lead.
- **A hall that repeats the venue is noise.** Expirat's JSON-LD names its location "Expirat
  Halele Carol", rendering "Expirat Halele Carol · Expirat Halele Carol" on every card.
  Containment, not equality — "Sala Mare" at "Ateneul Român" is a real hall.
- **The keep sheet crashed the app right after a successful save.** `showing` is cleared one
  render before `draft`, and the JSX read `showing.venue` on that render. White screen at
  the worst possible moment.

### 9.4 Dedupe against Wanderlist

"In Wanderlist" started as a flag Marquee wrote to localStorage after a save it had made
itself. That was wrong in three directions at once:

- a row added from Wanderlist, or from another device, never showed here;
- a row deleted there stayed flagged here forever;
- nothing stopped the same night being kept twice.

**Findings is now the source of truth.** `src/marquee/findings.js` reads the database on
load and indexes it twice — by `title::date` for "is this night kept?", and by title for
"is this show kept at all?" — with the venue checked at lookup time by containment, because
a Findings `Place` is one string holding venue AND street AND city.

Consequences that are each a test:

- **Per-date, not per-production.** Keeping one night of a three-date run shows *"1 of 3
  dates kept"* and ticks that date, rather than implying the whole run was saved.
- **Containment is one-directional.** A `Place` of just "București" must not match every
  venue in the city — which would flag the entire programme as already kept.
- **A duplicate is refused once, then allowed deliberately.** The sheet swaps its save
  button for *"Keep a second copy"*; submitting the form directly does nothing until that
  is pressed.
- **A different date, or the same title at another venue, is not a duplicate.** Both save
  normally; the first says a sibling exists.
- **A Findings read failure is not fatal, but it is not cosmetic either.** The programme
  still works; keeping does not, because the database Marquee reads for dedupe is the one it
  writes saves to. The message says so — an earlier version mentioned only the dedupe, which
  would have let someone find the real problem by losing a save. Settings probes the two
  databases **separately** for the same reason, and both ids are overridable.

  This is a live setup step, not a hypothetical: an integration created for Marquee has
  access to Watched Venues and nothing else until Findings is shared with it too
  (Notion → the database → ••• → Connections).
- **`triage` now only stores `ignored`.** Stale `saved` entries from the old scheme are
  dropped on read rather than migrated.

### 9.5 Moving a venue to a different source (2026-08-26)

Filarmonica's own feed refuses non-browser clients from some IPs, so the venue was pointed
at **Oveit** — the ticketing platform it sells through — instead. That exposed two things
worth keeping written down:

- **An Oveit hub page is a 2.5KB JavaScript shell**, so the generic reader finds nothing on
  it. `api/_lib/marquee/oveit.js` reads the platform's public API instead, taking the vendor
  id out of the hub URL. It never reports `sold-out`: the feed has no such flag, and an
  absent price means "none published", not "gone". *(Superseded for seated events by
  §9.71 — the feed still has no flag, but the seats behind it can be counted, so
  `sold-out` is now said when it has been measured.)*
- **Changing a venue's URL used to leave the OLD site's reader in place.** `validateVenue`
  fell back to the adapter already on the row whenever the new URL matched nothing — so the
  form said *"no built-in reader for this site"* while the row quietly kept `filarmonica`,
  and the next check went on failing against a site that was no longer being watched. A
  carried-over adapter now only stands if it could actually read the new URL (same host, or
  a generic reader claiming none). **What the form says is what gets saved.**

And one UX consequence, fixed at the same time: the programme on screen is always the LAST
check, never a live view, so a failure notice outlived the problem it described. Editing a
venue now marks the results stale and says so, and every trouble line is dated.

**Adding an adapter is a three-place change:** the module and `api/_lib/marquee/registry.js`,
the client's `src/marquee/adapters.js`, and the `Adapter` select in Notion.

That third place is the one to check by eye rather than assume, in either direction. The
closed-vocabulary rule §9.1 states is one **the app** enforces — `toVenueProps` refuses to
send an out-of-vocabulary value at all, which is what §9.29 got bitten by. Whether Notion
would also have refused it was never actually tested here: when this was finally looked at
on 2026-08-27, `tnb` and `mystage` were already present as options, so the 400 that rule
was written to prevent never had a chance to happen. Don't rely on either side catching it
for you.

> It was really a FOUR-place change until 2026-08-27, and the fourth was the one nobody
> remembered: `src/marquee/notion.js` kept its own hand-typed copy of the same vocabulary,
> and `tnb`/`mystage` never reached it — so editing either venue wrote `Adapter: null`
> back to Notion and silently stopped it being read. That copy is now DERIVED from
> `adapters.js` (`ADAPTER_VOCABULARY`) and cannot drift again; the three places above are
> the whole list once more. See §9.29.

### 9.6 Decisions worth keeping

- **The diff is the product, and the first scan is not news.** With no snapshot every event
  is "new"; reporting a hundred of them says nothing. The baseline is established silently.
- **`cancelled` is only claimed for a venue that actually answered.** A throttled venue
  contributes no events, and treating that absence as cancellation would empty the app on
  every hiccup and refill it next time as if everything were brand new. Its last-known
  programme is carried forward instead.
- **Throttled ≠ broken.** Filarmonica's feed refuses bursts with a 403 seconds after
  answering happily. Calling that "parser broken" would send someone hunting a markup change
  that never happened.
- **Silence is loud.** A page that loads and parses to nothing is reported as *"the markup
  has probably changed"*, never as an empty programme. Three assertions per scan: a real
  body, the adapter's declared floor, and at least one parseable date — that last one is
  what catches a date-format change, which is otherwise invisible.
- **"Nothing upcoming" is a claim.** Filtering to a venue that could not be read says so,
  rather than implying its programme is empty.
- **The URL leads.** Paste a programme URL; the adapter resolves from it and the name fills
  itself in. Which of six readers can read a site is the one thing a person cannot know.
- **Pause is not a soft delete**, and **remove archives** — Notion's trash is the undo.
- **Nothing is ever kept as "Going".** Marquee never claims you have committed to anything.

### 9.7 Cinema Europa — a two-hop iabilet.ro reader (2026-08-26)

Added on request, and structurally unlike anything else Marquee reads. A venue page
(`iabilet.ro/bilete-<slug>-venue-<id>/`) never lists a single showing: it carries exactly
one schema.org `Event` block per **weekly themed bundle** ("Asian Spotlight Vol. 2", seven
films across one weekend), each pointing at a **child page of its own**. The actual
showings — one film, one date, one time — live only in that child page's HTML, as an
accordion of bookable tariff rows:

```html
<div data-is-tariff="1" data-tariff-id="346966"
     data-tariff-name="Vineri, 28 august - 18:15 — Chungking Express - Bilet preț întreg"
     data-tariff-sell-price="30" data-tariff-sell-currency="RON" …>
```

`api/_lib/marquee/iabilet.js` reads the venue page for its bundle links (`follow()`), then
reads each bundle page for the showings inside it (`parse()`) — the same two-step shape as
eventbook's pagination, just one level deeper. Three things this markup forces the reader
to get right, each now a test:

- **A showing sells at more than one price** (full / discounted), so tariff rows are
  grouped by `(date, time, title)` and the CHEAPEST tariff still on sale becomes the
  event's price — the same convention as Oveit's `minPrice`.
- **A subscription to the whole weekend ("Abonament") is its own tariff row**, with no date
  or time of its own. It is dropped by name before the date/time parser ever sees it — not
  filtered out afterward, which would have let a malformed one slip through as a dateless,
  identity-less "event".
- **A showing sells out per price tier, not per showing.** `"Stoc epuizat"` can mark the
  discounted tariff while the full-price one is still open; the showing itself only reads
  as sold out once every one of its tariffs says so — the health-gate reasoning applied one
  level down from the usual production/showing split.

The tariff text carries no year (`"28 august"`), same as Excelsior — but here `inferYear`
is anchored on the **bundle's own JSON-LD `startDate`**, not on "today", so a bundle that
happens to straddle a New Year still reads correctly regardless of when the scan runs.

`Category Default: movie` on this row is what puts it under the horizon rule below.

### 9.8 Per-category horizon — movies get 10 days, everything else 120 (2026-08-26)

A cinema lists weeks of showings nobody plans a trip to the pictures around this far out —
Cinema Elvira Popescu alone returned 78 events across 8 paginated pages the first time it
was scanned. `api/_lib/marquee/scan.js` exports `horizonFor(venue)`: `movie` gets
`MOVIE_HORIZON_DAYS` (10), everything else keeps `HORIZON_DAYS` (120). `api/marquee-scan.js`
calls it per venue in its scan loop, and the client's `scanPayload()` (`programme.js`) now
sends `category` along with each venue precisely so the endpoint has it to key on.

This is a blanket rule on the category, not a per-venue setting — add a fifth cinema next
year and it is limited automatically, without anyone remembering a checkbox. Nothing else
about a movie venue changes: it is still scanned, still diffed, still shows what changed;
only how far ahead its listing is trusted to matter.

### 9.9 "What changed": dismiss, and jump to the row it's about (2026-08-26)

Two requests from actually using it. **Dismiss** (`Changes.jsx`'s `×`) hides the strip until
the *next* check produces a fresh one — deliberately not persisted, and not a way to bring
it back for the current check: once read, the point is it gets out of the way, and a new
check makes its own un-dismissed strip regardless.

**Clicking a row scrolls to and focuses the card it's about.** `programme.js`'s `domIdFor`
turns a production id into a DOM id (folding diacritics through `findings.js`'s `fold` —
`productionId` itself only lowercases, so "speranțe" would otherwise collapse to a run of
hyphens); `App.jsx`'s `handleOpenChange` clears the venue filter (a change can point at a
production the current filter is hiding) and, after a deferred tick, scrolls, flashes and
focuses the matching card.

That deferral is a `setTimeout`, not a double `requestAnimationFrame` — rAF is paused
whenever a tab isn't actually compositing frames (a backgrounded tab, and incidentally this
project's own browser-preview pane), so a click made right before switching away would
otherwise silently never scroll. A macrotask still runs when backgrounded; browsers throttle
it, they don't stop it.

### 9.10 Bugs a first real look-over caught (2026-08-26)

- **A bare `<button>` has no text colour tied to this app's theme.** The UA default,
  `color: buttontext`, resolves against `color-scheme` — which defaults to *light*
  regardless of Marquee's own dark palette unless something says otherwise. Under
  **System** theme with the OS in dark mode, no `data-theme` attribute is ever set, so
  `.change` (a plain button with no `color` rule of its own) rendered light-mode black text
  on the dark surface — unreadable. Fixed two ways: `color-scheme: light` / `dark` added to
  all three of Marquee's own theme blocks, and — the actual fix — `button { color: inherit }`
  as a base reset, so every plain button reads the surrounding text colour unless a more
  specific rule (`.tab`, `.linkbtn`, `.change__kind`) says otherwise.
- **A venue card on a phone reserved ~288px of height it never used.** `.venue__main` /
  `.prod__main` carry `flex: 1 1 18rem` for the desktop ROW layout, where 18rem is a
  wrap-width. The phone breakpoint flips the card to a COLUMN, and that same 18rem now
  binds to the vertical axis instead — a flex item grows to at least its own basis
  regardless of how short its content is. Fixed by resetting `flex: 1 1 auto` on both
  classes inside that breakpoint, so height comes from content again.
- **The Settings button used to sit on its own row below the title on a phone**, because
  the desktop text button ("Settings") plus "Check venues" didn't fit beside "Marquee" at
  375px, and `.topbar__actions{width:100%}` forced them onto a second line. Settings is now
  an icon-only `IconButton` (lucide-react's `Settings`, matching the convention already used
  in Lexi5) and sits LAST — after Check venues — inside a `.topbar` that no longer wraps:
  `.topbar__heading`'s `min-width: 0` is what actually makes the title shrink first instead.
- **A Notion "Notes" field held developer commentary, not a note to self.** Four venue rows
  (Excelsior, Expirat, Elvira Popescu, Filarmonica) were seeded with technical explanations
  of how their adapter reads them — appropriate for this file, wrong for a field the app
  displays in the Venues list. Cleared in Notion. `Notes` is user-facing ("anything you want
  to remember about this venue") and nothing written into it from here should read like an
  implementation note.

### 9.11 §7 built: scheduled checking (2026-08-26)

The deferred half, done exactly as §7 sketched it: no new cron entry, no new serverless
function — `api/wanderlist-remind.js`'s existing evening cron (already DST-adjusted, already
gated on the reminder being enabled) now ALSO runs `api/_lib/marquee/serverScan.js`'s
`runScheduledCheck()` and appends whatever changed to that same email, rather than sending a
second one. The one new requirement is `MARQUEE_NOTION_TOKEN` — the browser's BYO token never
reaches a cron, so scheduled checking needs its own server-side credential; absent, the
section is silently skipped and the reminder behaves exactly as it did before Marquee existed.

Three things worth knowing:

- **A second, independent snapshot.** The server keeps its own KV history
  (`marquee:server-snapshot`) rather than sharing the client's localStorage one — they answer
  different questions ("what changed since the last scheduled check" vs "since I last opened
  the app"), and one shared history that either side could write to first is a race the two
  don't need to have.
- **The server's own diff is a deliberate duplicate**, not an import of
  `src/marquee/changes.js` — `api/_lib/marquee/diff.js` copies `diff`/`toSnapshot`/
  `sortChanges`/`summarize` verbatim. Reaching from a serverless function into the Vite source
  tree is a boundary nothing else in this repo crosses; the adapter registry already draws the
  same duplicate-on-purpose line for the same reason. Both sides' tests exercise the same
  cases, so a rule drifting between them shows up as a test failure, not a silent difference
  between what the app says and what the email says.
- **`?mode=cron` on `api/marquee-scan.js`** is a manual diagnostic — run the scheduled check
  right now and see what it found, gated the same two ways as wanderlist-remind's own cron
  path (`CRON_SECRET`, or a caller carrying the real Notion token). It is not where the check
  actually runs from; that's still only inside the reminder send.

Also writes back: each venue's `Last Checked`/`Last Result` gets updated on a scheduled run,
best-effort, the same as a manual "Check venues" press — so §9.13's health list stays current
even on a night nobody opens the app.

### 9.12 Posters on cards (2026-08-26)

Every reader already returned an image where its source had one — nothing was capturing it.
`ProductionCard` now renders one (a 56×80 thumbnail, `Poster` swallowing a 404 into "render
nothing" rather than a broken-image icon), and the card's left border/chip picks up the same
colour language as "what changed" when one of its showings is part of this scan's diff
(`primaryChangeKind`, ordered the same way the strip already is) — so scrolling the programme
itself shows what's new in place, not only at the top.

Fixing this surfaced two adapters that never extracted an image at all, despite the source
data being right there:

- **Eventbook** (`api/_lib/marquee/eventbook.js`) has a poster on every real showing, in its
  own `event-image-hall` block, already hosted on eventbook's own CDN — the `IMAGE` regex
  simply hadn't been written.
- **Teatrul Excelsior is different, not broken.** Its LISTING page (`/program/`) carries no
  image at all, on any row — confirmed by re-reading the real markup, not assumed. A show's
  poster only exists on that show's OWN detail page, as Yoast's `og:image` meta tag — and only
  when the post actually has a featured image set; some genuinely don't ("Marile speranțe" has
  none, at the time this was checked, and that absence is a real answer, not a parsing gap).
  Fixing this made Excelsior a two-hop adapter (§9.14) instead of one-shot.

### 9.13 Rule: fetch a production's own detail page when the listing doesn't have what's needed

Generalised from Excelsior's poster problem, and worth stating as policy for the next adapter
that hits the same shape: **if a field an adapter wants isn't on the listing page, `follow()`
each production's own detail page for it** — the same mechanism eventbook's pagination and
iabilet's bundle pages already use, one hop deeper, keyed by a self-identifying field on the
detail page (a canonical URL, an id) rather than by request order, so a handful of failed
fetches degrade to "that one field is missing" instead of misattributing data between shows.

This is a rule with a real limit, and Excelsior's own poster investigation is the proof: a
field that is genuinely absent from every static HTML response — populated only by
client-side JS after load, or gated behind an authenticated API — stays absent. The rule earns
its keep exactly once per adapter, on whatever field the listing is missing; it is not licence
to keep fetching further in search of something that was never there to find.

### 9.14 Teatrul Excelsior becomes two-hop, for its poster (2026-08-26)

`follow()` reads the listing for each DISTINCT production's own URL — one request per
production, not per showing, since a run's several dates all share one detail-page link.
`parse()` then scans EVERY page (listing and detail pages alike) for two independent things —
agenda rows, and a `<link rel="canonical">` + `<meta property="og:image">` pair — and
cross-references by that canonical URL rather than by which page arrived in which order. A
detail page that fails to fetch simply contributes nothing to the poster map; the production
it belonged to is posterless, not broken.

Verified against the live site across eight distinct productions: 7 have a working `og:image`
(Mickey Mouse, Familia Addams, Solaris, Mândrie și prejudecată, Tomcat, Metamorfoza, Două ore
cu pauză), 1 genuinely doesn't (Marile speranțe) — and the app shows exactly that, not a
guess for the eighth.

### 9.15 "New since last check" on the cards themselves (2026-08-26)

`programme.js`'s `changedKeyMap` turns `scan.changes` into a lookup by event key; each
production looks itself up (`primaryChangeKind`, same priority order as the strip) for its own
card-level badge and border, and each individual date button in a multi-date run looks itself
up too — so a run where one date just opened and another just sold out shows both, on the
exact dates they happened to, not only as one entry in the strip above.

### 9.16 A venue health list in Settings (2026-08-26)

Last checked, last result, current reader, paused or not — all of it already lived on the
Notion row, and nothing put it side by side until now. `SettingsModal`'s new "Venue health"
section is a read-only list over the SAME `venues` state the Venues tab already holds — no
new fetch, sorted alphabetically regardless of the order Notion returns them in.

### 9.17 Search across the programme (2026-08-26)

`programme.js`'s `searchProductions` folds the same diacritic-insensitive match `findings.js`
already uses for dedupe, against both title and venue. Squeezed onto the tabs row rather than
given its own — a pill-shaped box pushed to the far right by `margin-left: auto`, visible only
on the Programme tab (searching venues by name is what the Venues tab already shows, in full,
alphabetically). An empty query is a no-op filter, not "nothing", so a blank search box
behaves exactly like no search box.

### 9.18 A readability bug this write-up would have missed without a screenshot

Two client-only fixes worth recording precisely because neither would show up in a code
review — they only exist as pixels: `.tabs`'s `flex-wrap` was left over from before the search
box existed, and the combined width of the title, the tabs and the new search pill wrapped the
whole actions row onto its own line at a phone's width — fixed by `flex-wrap: nowrap` plus
`min-width: 0` on the heading, so the TITLE'S text shrinks first rather than the whole row
breaking. And `Programme`/`ProductionCard`'s new poster + change-badge props needed a default
(`changedKeys = new Map()`) so a caller that doesn't pass one — a future test, most likely —
gets an empty lookup rather than a crash on `.get()`.

### 9.19 Verified

`npm test` (3736 tests), `npm run typecheck`, `npx eslint`, and `npm run build` all pass. Beyond
the fixtures: the scheduled check was exercised end-to-end against a mocked Notion + KV
(baseline, then a tickets-opened detection across two runs, then a write-back to the venue's
own row); the wanderlist-remind splice was proven to append rather than replace, to override
the subject only when Wanderlist itself has nothing due, and to leave the reminder working
exactly as before when Marquee is unconfigured or throws. Excelsior's and Eventbook's posters
were confirmed against the LIVE sites, not only the fixtures — 7 of 8 real Excelsior
productions returned a working cover, the one that didn't genuinely has none set. Search,
the venue health list, and the new per-card change marks were all driven in the running app.

### 9.20 Teatrul Național, Teatrul Unteatru, and a filter that scales past a flat list (2026-08-26)

Adding the National Theatre exposed a real scaling problem before it exposed a parsing one:
TNB runs 7 halls (Sala "Ion Caramitru", Sala Mică, Sala Studio, Sala Atelier, Sala Pictura,
Sala Media, Amfiteatru) out of one building. Registering each as its own Marquee venue would
have taken the venue-filter chip row from 8 entries to 14+ from this one addition alone, and
every future multi-hall venue would repeat it.

**The fix is at the data model, not the UI: one Marquee venue row, one adapter, one page.**
`tnb.js` reads `tnb.ro/ro/bilete-online` — every hall's whole calendar on one page, no
pagination, sliding forward day by day (~108 showings across ~35 days as inspected; nothing
to cap, the default 120-day horizon already exceeds what the page itself shows). The hall
comes off each row's own `<td class="c2">`, into the `hall` field every adapter already
carries — nothing new to build there, just the first adapter that actually populates it with
more than one distinct value per venue. Posters follow §3's detail-page rule: one hop per
DISTINCT production (61, not per showing), each production's own page carrying
`<img class="article-image">`, matched by request URL rather than a canonical tag (TNB's
listing link and its detail page's own URL are already the same one).

**Teatrul Unteatru (mystage.ro) needed no HTML parsing at all** — see §3's new embedded-json
rung. `mystage.js` regexes out `<script id="__NEXT_DATA__">` and reads
`pageProps.initialEvents` directly: title, date, time, hall, ticket availability (mystage's
own `isAvailable`) and a poster, all in the one response. The one gap: mystage's own
`eventIds` list can be longer than what's hydrated inline (13 vs 10 seen on Unteatru's page)
— a handful of further-out occurrences load only through mystage's private API on scroll,
which this adapter does not chase. They surface on a later scan once mystage itself renders
them inline — self-healing, not a permanent blind spot, same shape as any horizon edge.

**The venue filter became three tiers, none of them new UI components** — `FilterRow` in
`Programme.jsx` is the same "All + one chip per option" shape rendered three times:

1. **Category** (`Theatre`/`Cinema`/`Concert`/…, from the venue's existing `Category Default`
   — nothing new to maintain, the field was already there) — shown only when more than one
   category is actually in use (`categoriesInUse` in `programme.js`). Picking one reveals that
   category's venues and filters the programme immediately.
2. **Venue** — in category mode, only ever the handful of venues in the picked category, never
   the full list. With one category (or too few venues to bother grouping), this falls back to
   exactly the old flat row — nothing changes for a small setup.
3. **Hall** — only for a single selected venue whose OWN productions span more than one hall
   (`hallsInUse`), so TNB gets one and every single-hall venue gets none, automatically.

Each tier gates on its own condition rather than a shared "more than one venue" guard
specifically so a first-time single-venue-but-multi-hall setup still gets its hall row — a
bug caught by the render test (`Programme.test.jsx`) before it shipped, not after.

### 9.21 Dismiss persists across a re-check that finds nothing new (2026-08-26)

"What changed" used to reset its dismissal on every successful scan, unconditionally —
including a re-check that found the exact same nothing new, which resurfaced an
already-read, already-dismissed list for no reason. `store.js` now persists dismissed
entries as `kind:key` signatures (`loadDismissedChanges`/`saveDismissedChanges`, capped at
300 — a signature is one-shot, so nothing that old is ever consulted again). `App.jsx`
filters `scan.changes` against that set on every render (`visibleChanges`) rather than
resetting a boolean on every scan; the strip only reappears once a check turns up a
signature that isn't already dismissed. Distinct from "this check found nothing" (`scan.
changes` itself empty), which still shows its own "nothing new since…" message exactly as
before — only "there WAS something and all of it is already dismissed" is now the
persistent, silent state.

### 9.22 Hide what's already in Wanderlist (2026-08-26)

*Replaced by the fold in §9.119; the switch is gone.*

A fourth Programme toggle in Settings, same shape and same "only when ALL of it" rule as
"hide sold-out": `visibleProductions`' new `hideKept` filters out a production only once
`savedAll` is true — every date of the run already kept — so a run with one night saved and
others still undecided stays visible. Reuses `findings.js`'s existing `savedAll` computation;
nothing new to derive.

### 9.23 Trimming two screens that had drifted into over-explaining (2026-08-26)

A first real look at the Keep sheet on a phone found two paragraphs that had accumulated at
the bottom — a Cost field hint ("left blank unless the venue published a price") and a
standing note that nothing saves as `Going` — sitting as permanent UI weight for something
worth saying once, not on every single keep. Both are removed from `KeepSheet.jsx`; both are
now in the guide instead (§04), which is where an explanation belongs once it stops being
something you need to read every time. The duplicate-entry warning itself stays in the sheet
— that one is contextual and only appears when it's actually true, which is a different
thing from a paragraph that was always there regardless of context.

`SettingsModal.jsx` got the same pass: the Findings-connection troubleshooting paragraph
("open the database → ••• → Connections…") shrank to a one-line pointer at the guide, which
already carried the full version in its own Connecting Notion section (§08) — a genuine
second copy, not new content.

### 9.24 Verified

`npm test` (3762 tests across 296 files), `npm run typecheck`, `npx eslint` on every changed
path all pass. Beyond the fixtures: `tnb.js` and `mystage.js` were dry-run against real
captures of both live sites (not just the trimmed test fixtures) before the fixtures were
even written, to confirm the parse logic against the actual current pages first. The
category/venue/hall filter tiers were driven in the running app at both desktop and mobile
viewport widths.

### 9.25 Real descriptions, into Wanderlist only (2026-08-26)

`toDraft`'s description used to be built ENTIRELY from computed facts (date count, hall,
price, sold-out) — never the venue's own words, because nothing read any. `makeEvent`
gained an optional `description`, carried through `toProductions` the same way `image`/
`link`/`hall` already are, and `toDraft` now leads with `production.description` ahead of
those computed facts rather than replacing them.

Five of the ten active adapters now populate it, each from whatever it already had reason
to fetch — no new requests beyond what posters already cost:

- **`tnb.js`, `excelsior.js`** — both already fetch each production's own detail page for
  its poster; the synopsis comes off that SAME page. `shared.js`'s new `proseParagraphs`
  (first `max` `<p>` tags past a length floor, not a real synopsis parser) is what both
  adapters share, since both sites mix the actual blurb with short label lines and credits
  in no fixed order — see the helper's own doc comment for why 2 paragraphs is the number
  that works for both without over-fitting to either page.
- **`mystage.js`** — already plain prose in the `__NEXT_DATA__` JSON. No extraction at all,
  one field access.
- **`jsonld.js`** (Expirat) — schema.org's own `description` property, already on every
  Event block that has one.
- **`filarmonica.js`** — the Strapi feed's `description` is a block-editor AST (headings,
  paragraphs, each an array of text runs), flattened to plain text. Not currently the ACTIVE
  reader for Filarmonica (Oveit is, per §9.7 — its feed carries no description field at
  all), but kept honest for whenever the Strapi feed becomes reachable in production.

Eventbook (4 active venues) and iabilet/Cinema Europa stay without one — both would need a
NEW `follow()` hop this session didn't add, not a missing field on an existing fetch. See
the new rule in §3 and the Open section below.

**This only ever reaches Wanderlist's `Description` field, via the Keep sheet's editable
draft.** Nothing renders it on the programme cards themselves — the listing stays exactly
as light as it was, title/venue/dates/chips, and adding a real description to what Marquee
already fetches was never a reason to add a paragraph of prose to a screen meant to be read
in ten seconds.

### 9.26 Two real Club Control bugs, caught from a phone screenshot (2026-08-26)

A "Two Wrongs" card showed "2 dates · Thu 3 Sept – 3 Sept" and one of its two date buttons
had no time at all. Both traced to eventbook.js, and both were live-verified against
`eventbook.ro/hall/club-control`, not just reasoned about:

- **`LINK` only ever matched `/film/`** — the pattern this adapter was written against, using
  the four cinemas' own listing pages. Club Control's real listings all link to `/music/`
  instead, so every one of them has been getting `link: null` since the adapter shipped. Now
  matches either.
- **Some Club Control rows have no dedicated `schedule` icon span at all** — the date line
  folds every time into itself instead: "3 septembrie 2026, Open doors: 19:30 | Concert:
  20:30 | Club night: 22:00". `fallbackTime` (new) reads the LAST time mentioned when the
  usual `schedule` span is missing — confirmed against a second, normally-formatted listing
  for the exact same night, which agrees at 22:00.

The fix to the second bug had a side effect worth naming: eventbook's own page lists this one
night as TWO separate `id="performance"` blocks (same title, same link, different price —
likely a per-room or per-tariff split on their end). Before the time fix, the two blocks had
different keys (`...T22:00...` vs `...Tnull...`) and both survived as separate showings. Once
both resolve to 22:00, they share a key and `scan.js`'s own dedupe collapses them into one —
which is what actually should have been happening the whole time this bug existed.

**`formatRun` got its own fix, independent of the above**, for defence in depth: "N dates ·
first – last" is wrong twice over for two showings on the same calendar date — it isn't a
range (nothing to span) and it isn't really "dates" (plural) either. Now reads "N showings ·
[date]" when `firstDate === lastDate`, whether or not a future case like this one dedupes away
cleanly.

### 9.27 Keep and Ignore look like buttons now (2026-08-26)

Both were `.linkbtn` — a bare underlined text link, the same treatment Settings' Pause/Edit/
Remove use. On a card full of chips and dates, "the two things you actually DO here" reading as
the quietest, most skippable text on the screen was worth fixing on its own. New `.action-keep`/
`.action-ignore` (Programme.jsx only — `.linkbtn` stays exactly as it was for Venues' three
actions, not touched here): pill-shaped, bordered, bold. Keep borrows the app's own accent (the
same colour "tickets"/"on sale" chips already use); Ignore stays quiet until hovered, then leans
toward the same danger tone Remove uses elsewhere — both are "take this away" actions, just at
different levels of permanence.

### 9.28 Search rejoins the tabs row at every width, and a doubled separator stopped being a second hall (2026-08-26)

Two more real bugs, both caught on a phone:

- **Search drifted back onto its own row.** §9.18's phone-only column stack (built to kill
  the original "Venues" width-change dance) over-corrected — it also undid the later request
  to share the row on desktop, and on a phone it just brought the drifting-away complaint
  back in a different shape. The actual fix was never "give search its own row" — it's
  **`.tabs` never shrinking or wrapping** (`flex-shrink: 0`), so its width is stable the
  instant it renders regardless of what "Venues" grows to. `.search-row` is the only thing
  that gives up width, down to a ~6.5rem pill on a phone; `.tabs-row` shares a row with
  `flex-wrap: nowrap` at every width now, phone included. Verified stable (no jump across
  three checks 300ms and 1200ms apart) at both 375px and a narrower 320px.
- **A doubled separator in a hall name read as a second hall.** Oveit's own `location` field
  is free text typed per event, not a fixed value — "Ateneul Roman / sala mare" and "Ateneul
  Roman // sala mare" are the same real hall at Filarmonica, just typed with a stray extra
  slash on some rows, and `hallsInUse` groups by exact string. `makeEvent`'s hall cleanup
  (already the place that drops a hall repeating the venue name) now also collapses any run
  of slashes to one, with consistent spacing — folding every spelling of the separator into
  one hall, for any adapter, not just Oveit's.

Also reconfirmed live: the Club Control link/time fixes from §9.26 were reported as still
broken, but re-running the adapter against the CURRENT live page (not the fixture) shows every
one of its 8 listings resolving a real link correctly. Marquee's programme is always the last
check, not a live view — a code fix doesn't retroactively repair an already-stored scan, and a
fresh **Check venues** press is what actually picks it up.

### 9.29 A full audit, and the drift it found (2026-08-27)

A pass over every path through the app — UI, client logic, endpoint, adapters,
integrations — rather than a fix for a reported symptom. Ten findings, each now
a test.

**The one that mattered.** `notion.js`'s `toVenueProps` carried the `Adapter`
select's vocabulary as a hand-typed array, and §9.20's two new readers never
reached it: `tnb` and `mystage` were not in the list. `selectOf` refuses an
out-of-vocabulary value by design (§9.1's rule 1), so **editing either of those
two venues wrote `Adapter: null` back to Notion** — the venue silently dropped
out of `scannable`, stopped being read, and, because the `recommend-in-bucharest`
skill's Step 1c exclusion keys on exactly the same "active AND has an adapter"
filter, quietly re-entered the skill's own coverage as well. Correcting a
venue's address was enough to do it. §9.5 called adding an adapter a
"three-place change"; it was really four, and the fourth was the one nobody
remembers. Fixed by **deriving** the vocabulary from `adapters.js`'s
`ADAPTER_IDS` (plus `unsupported`, which is a row state rather than a reader),
so the list cannot drift again, and pinned by a test that round-trips **every**
registered adapter.

> **Checked in Notion afterwards: nothing to do there.** The `Adapter` select
> already offers `tnb` and `mystage`, and all ten venue rows carry the right
> reader. Both options are colourless, unlike the seven seeded by hand — so they
> were created by whatever wrote those two rows last round, not through the UI.
> The failure was entirely on Marquee's side: `toVenueProps` refused to SEND a
> value Notion was perfectly willing to accept.

**The rest, in the order they'd bite:**

- **`savedAll` was unreachable for a same-day double bill.** It compared the
  count of kept DATES against the count of SHOWINGS, and Excelsior's Tomcat at
  17:00 and 20:00 is two showings on one date. "Hide what's already in
  Wanderlist" could never hide such a run, and its chip read "1 of 2 dates kept"
  for a date that was entirely kept. Counted in distinct dates now (`dateCount`)
  — the unit a keep actually works in, since a Findings row carries one Planned
  Date.
- **A JSON-LD offer priced `null` or `""` rendered as "Free"** — and tagged the
  Wanderlist row `free` — because `Number(null)` and `Number('')` are both 0.
  Both are common placeholders for "no price published". Only a real number, or
  a string that is one, counts now; a genuine `0` still reads as free.
- **Nothing bounded a single fetch.** Every request in a scan is sequential and
  a scan runs to ~80 of them (TNB's poster hop), so one site that accepts a
  connection and then goes quiet held the whole function until the platform
  killed it — taking every venue after it in the loop, and, on the scheduled
  path, **Wanderlist's evening email** with it. `REQUEST_TIMEOUT_MS` (15s) per
  request; a timeout is a value like any other, so that venue reads
  "unreachable" and the scan carries on.
- **"What changed" offered a Dismiss control that did nothing.** Dismissal
  records the *signatures* of the entries on screen (§9.21), so a strip with
  none — the baseline, or "nothing new since Tuesday" — had nothing to record
  and the × was inert. Offered only where it does something.
- **"Nothing new since…" lost its earlier end on reload.** `previousScanAt`
  lived in component state and never reached the saved scan, so after a reload
  the strip reported the gap as ending at the very check being looked at
  ("nothing new since earlier today", after a week's gap). Carried on the scan
  itself now.
- **A change row cleared the filters but not the search**, so clicking one while
  a query was active scrolled to a card that wasn't rendered — and did nothing
  at all. The search narrows the programme exactly as the filters do.
- **A matinee read "Tonight".** `formatDay` takes an optional `time` and says
  "Today" before 17:00; a whole-day heading, which has no single time behind it,
  keeps "Tonight".
- **Settings tested the credentials you had, not the ones you'd typed.** "Test
  connection" went through `getClient()`, so pasting a token and pressing Test
  reported on the OLD one — a fresh token read as broken and a revoked one as
  fine, at exactly the moment someone is trying to find out which
  (`clientFor`). And an unparseable database id was silently *dropped*
  (`idSetting.set` clears on bad input), falling back to the built-in default:
  pasting the wrong thing looked exactly like pasting the right thing. Refused
  with a message now.
- **Demo mode had drifted to two thirds of the app.** Still the original seven
  venues and a banner saying "seven", three readers after TNB, Unteatru and
  Cinema Europa shipped — so the demo exercised neither the embedded-json rung
  nor either two-hop adapter. Back in step.

**Redundancy removed:** `localParts` — the UTC-instant-to-Bucharest-wall-clock
helper — was duplicated *verbatim* in `oveit.js` and `filarmonica.js`. Promoted
to `shared.js`, where every other cross-adapter helper already lives. (The two
deliberate duplications, `api/_lib/marquee/diff.js` and the split adapter
registry, are unchanged — both are documented boundary decisions, not drift.)

**Coverage the audit added, having found none:** `src/marquee/scanClient.js`
(`runScan` — which venues count as answered, what carries forward when one
doesn't, what the saved scan remembers) and `src/marquee/App.test.jsx`, a
demo-mode smoke test over the whole app. The keep sheet crashed the app to a
white screen once already (§9.3) and nothing would have caught it.

### 9.30 Verified

`npm test` (3808 tests across 298 files), `npm run typecheck`, `npx eslint` on
every changed path, and `npm run build` all pass. The browser preview pane
refused localhost in this session, so the render-level checks were driven
through the new `App.test.jsx` instead of by hand.

### 9.31 Five QoL features, proposed and built the same session (2026-08-27)

A follow-up to §9.29's audit: five features proposed against the app's actual
scope — "does this serve the diff, or the decision to keep, without a new
data store, a new endpoint, or a second screen to read" — and built in the
order that unblocked the most for the least: undo first (small, and #5 needs
it to be safe), then the gesture, then the one genuine gap (push), then the
two visual passes.

**Undo on a keep.** The app's only write had no way back short of finding the
row in Wanderlist itself. `src/ds/` gains `ToastStack` + `useToastStack` — the
fourth toast implementation in the repo (after Daily Stoic, Fit Check, Click
Deck, Lexi5), promoted to an app-agnostic primitive so Marquee is its first
consumer rather than a fifth copy. Keeping a showing now offers **Undo** for a
few seconds; pressing it archives the just-created Findings row the same way
removing a venue already does — Notion's trash is the real undo either way.
`notionClient.js`/`fixtures.js` both gained `unsaveFromWanderlist`.

**Swipe left to Ignore.** `src/shared/useSwipeAction.ts`, generalized out of
Loom's `ThreadRow` (swipe right to weave, left to unravel) — same axis-lock,
same elastic-past-threshold feel, available to a second app instead of being
rewritten for it. `ProductionCard` wraps its content in a sliding `.prod__body`
over a `.prod__behind` reveal, the same two-layer shape `ThreadRow.module.css`
uses. Loom's own copy is untouched: no test proves a refactor there is
behavior-preserving, so this is the "extract the reusable shape" half of a
promotion — the same restraint `notionId.ts`'s header describes, leaving
Wanderlist and Journal's older copies in place rather than forcing an unproven
migration. `data-noswipe` marks the taps-not-drags exemption (Keep/Ignore
buttons, date buttons, the title link) — Loom's `[data-loom-controls]` under
another name.

**Push notifications when tickets open.** A fifth app wired into
`src/shared/notify/`'s cross-app foundation (see NOTIFICATIONS.md), and the
first whose worker does real work of its own rather than only reading a
snapshot the page already computed — `public/marquee-sw.js`'s `periodicsync`
handler POSTs to `/api/marquee-scan` **itself**, because "did tickets just
open" can only be answered by re-reading the venue pages, and a worker woken
while the app is closed has no snapshot that already knows. `notify.js`
mirrors the venue list and prefs into IndexedDB whenever either changes; the
worker diffs the fresh scan against its OWN independent snapshot — a THIRD
one, alongside the client's localStorage (§7) and the server cron's KV
(§9.11), each answering a different "changed since when" question, same
reasoning as the existing two. Defaults to `tickets-opened` only; a second
Settings toggle adds `new-event`/`sold-out` — never `cancelled`, which needs
the full before-set rather than a single forward pass, more state than a
background worker should hold onto. The notification title reuses
`marqueeOnlySubject`'s exact convention, so a ticket opening reads the same by
push or by the evening email. `notify.sw.test.js` extracts the worker's
duplicated pure functions with `new Function` and runs them against the
page's copy — the same technique `where-it-went-sw.js`'s own test already
established — so a rule drifting between the two fails a test rather than
silently disagreeing. A Settings section covers permission, the
blocked/unsupported cases, and the same seven-tap diagnostics reveal Touch
Grass/Sol Odyssey/Journal already use.

The one real cost, documented rather than solved: a busy venue list (TNB's
own ~61-request poster hop) can outrun a periodic-sync wake's execution
budget, which the browser enforces, not this code. A run cut short simply
doesn't reach `set(SNAPSHOT_KEY, ...)`, so the next wake compares against the
same old snapshot — a slow check costs a delay, never a wrong notification.

**A poster wall.** `Poster` (the fallback-aware cover component) moved out of
`Programme.jsx` into its own `Poster.jsx` so `PosterGrid.jsx` could use it
without a circular import. Same productions, same `Keep`/`Ignore` actions as
the list — a second LAYOUT, not a second feature: a `List`/`Posters` toggle
(persisted in `prefs.viewMode`, so it survives a reload — see below) swaps
`ProductionCard`'s rows for a wall of covers at a real theatre-poster
proportion (2:3, not the list's compact 56×80), a box-office diagonal
"Sold out" band across the corner instead of another chip, and the same
change-colour language on the frame's border. The toggle only appears once
there's a programme to switch between — nothing to switch when the app is
empty or unread.

**A week strip.** "Am I free Thursday, and is anything on?" — this app's own
answer to Loom's rhythm heatmap. Seven cells, today first, density-shaded
over the SAME filtered productions the day list below already shows (search,
category/venue/hall filters all apply here too — `App.jsx` now computes one
`visibleProductionsFlat` that both the day list and the strip read from, so
the two can never disagree). `programme.js` gains `densityForDays` — counting
a production on EVERY date it shows, not only its first the way `byDate`'s
own grouping does, so a three-night run lights up all three cells — and
`nextDayKeys`/`domIdForDay` for the day-anchor ids a tap scrolls to (both
`Programme.jsx`'s and `PosterGrid.jsx`'s day `<section>`s now carry one). An
empty day is shown, not hidden (a quiet Tuesday is a real answer), but isn't
clickable — nowhere to jump to.

**QoL note, from a question asked while this was being verified:** the view
toggle persisting across a reload wasn't a separate feature to build —
`viewMode` lives in the same `prefs` object every other Settings toggle
already round-trips through `localStorage` (`marquee_prefs`), so it was
already correct.

Every new pure function got its own test rather than relying on the
integration suite alone: `programme.test.js` (new — `densityForDays`,
`nextDayKeys`, `domIdForDay`), `PosterGrid.test.jsx`, `WeekStrip.test.jsx`,
`notify.test.js` + `notify.sw.test.js`, plus extensions to `Programme.test.jsx`
(the swipe gesture, the view toggle), `SettingsModal.test.jsx` (the Notify
section), `App.test.jsx` (the full keep → toast → undo round trip), and DS's
own `ToastStack.test.tsx`/`useToastStack.test.ts`/`useSwipeAction.test.tsx`.

### 9.32 Verified

`npm test` (3866 tests across 306 files), `npm run typecheck`, `npx eslint` on
every changed path, and `npm run build` all pass. The browser preview pane
again refused localhost in this session (same limitation §9.30 hit); render
and interaction checks were driven through the render/integration tests
listed above rather than by hand.

### 9.33 A real screenshot, and a round of feedback against it (2026-08-27)

The first live look at §9.31's work, from an actual phone/desktop screenshot
rather than the render tests alone — worth recording since the two caught
different things.

**Three icon actions, not a text button plus two.** `Check venues` moved off
`Button` onto `IconButton`'s own `selected` state, which already carries the
identical `--color-accent`/`--color-on-accent` pair the text button used, so
the primary action keeps its visual weight icon-only (spins via a CSS
animation while a scan runs, replacing the "Checking…" text cue it lost). The
List/Posters switch — previously its own row inside `Programme.jsx`, freed by
this move — is now the middle icon, tinted `--color-success` (already this
palette's "positive" token) specifically so three icons in a row read as
three different things rather than one cluster: accent for the primary
action, success for the toggle, plain ink for Settings. `Programme.jsx` no
longer renders the switch itself, only reads `viewMode` to decide the layout.

**Swipe right now opens Keep, mirroring swipe left's Ignore** — asked
after the one-directional version shipped, and cheap: `useSwipeAction` already
took `onSwipeRight`. Keeps the first showing, same as tapping the Keep button
(which date is genuinely ambiguous mid-swipe for a multi-date run, and the
sheet itself lets you change it). `.prod__behind` now reveals whichever hint
matches the drag direction — Keep's accent-tinted, in the gap a rightward
drag opens on the left; Ignore's danger-tinted, unchanged, on the right.

**Poster grid: 4 across on desktop, not 5.** The original `minmax(7.5rem,
1fr)` filled the app's own capped content width (`.app`'s `max-width: 46rem`)
with 5 columns, too small to read anything on. Tuned to `10rem` — computed
against that same 46rem, not guessed — which lands on exactly 4. The phone
breakpoint gets an explicit `repeat(N, 1fr)` (3, after checking the real
phone screenshot — 2 read as oversized once seen live) rather than trusting
auto-fill's own threshold not to flip unpredictably around an untested
viewport width.

**Search, restyled to stop reading as a stray default input.** Every other
pill on this page — filter chips, week-strip cells — sits on `--color-surface`
with `shadow-card`, the same weight a `.prod`/`.venue` card has; Search was
the one piece of chrome still transparent-on-canvas. Filled to match, plus a
warm accent glow on focus in this palette's own accent rather than a generic
blue ring.

**The Venues tab count is gone.** `Venues (10)` is exactly the dynamic label
§9.18/§9.28 fought two separate wrap bugs over — a static `Venues` doesn't
just avoid a third round, it makes the whole class of bug structurally
impossible, since there's no longer a width change on load for `.tabs-row`'s
`flex-shrink: 0` to have to defend against.

**Three more Settings toggles**, each answered from "what else fits this
app's actual scope" rather than proposed unprompted:

- **Swipe to Keep or Ignore** (Programme section, on by default) — the
  gesture is convenient, not mandatory; turning it off falls back to the
  Keep/Ignore buttons only, which still work regardless (`useSwipeAction`
  already took a `disabled` flag, so this was one prop threaded through
  `App.jsx` → `Programme.jsx` → `ProductionCard`).
- **Compact list** (Programme section) — smaller poster, tighter padding, one
  size step down on the title. Scoped to `.main--compact .prod*` only — the
  poster grid keeps the sizing §9.33 just tuned above, untouched.
- **Quiet hours (11pm–8am)** (Notify section, only shown once notifications
  are already on) — `notify.js` gains `isQuietHours` (device-local clock, not
  configurable start/end: the point of the toggle is a fast decision, not a
  second pair of time pickers), duplicated into `public/marquee-sw.js` per
  the established pattern and pinned by `notify.sw.test.js`. The real design
  choice: during quiet hours the worker still scans and diffs, but **holds
  the snapshot rather than advancing it** — a ticket that opens at 2am is
  still "new" to the FIRST check after quiet hours end, turning a night's
  worth of changes into one morning digest instead of either pinging
  overnight or silently losing them once the old snapshot got overwritten
  with nothing shown for it.

### 9.34 Verified

`npm test` (3874 tests across 306 files), `npm run typecheck`, `npx eslint`,
and `npm run build` all pass. Live verification was, again, through the
render/integration suite rather than the browser preview pane, which refused
localhost in this session too.

### 9.35 List-card poster +30%, mobile poster grid to 3, and the guide catches up (2026-08-27)

Two small follow-ups from actually using the pushed build, plus a genuine
gap: the user-facing guide (`public/marquee-guide.html`) had gone stale
across this entire session's work — §9.31–9.34 shipped undo, swipe, push
notifications, the poster wall, the week strip and three Settings toggles,
and none of it had reached the one document meant to explain the app to a
person rather than to the next session.

**Poster mockups, then a pick.** Given three mocked-up sizes (+10%/+15%/+30%,
built faithfully against the app's own tokens) against the real "Bug" card
from a phone screenshot, +30% won. `.prod__poster` is now `73×104` on
desktop (was `56×80`) and `60×86` on the phone breakpoint (was `46×66`) — the
same 46:66 aspect ratio preserved at each step. The poster grid's own mobile
column count, set to 2 in §9.33, became 3 after seeing it live: 2 read as
oversized once actually on a phone. `.main--compact`'s poster (Settings →
Compact list) is untouched by either change — that mode's whole point is
fitting more on screen, not a bigger cover.

**The guide, brought current.** New content for everything shipped since
§9.30: swipe gestures and the Settings toggle to disable them, the topbar's
List/Posters switch and what the poster wall actually is, the week strip, the
Undo confirmation after a keep, and a new "Notify" subsection under Settings
covering permission, the two extra kinds, quiet hours, the
installed-app-on-Chromium limitation, and the seven-tap diagnostics reveal
(matching how WhereItWent's own guide documents the identical trick — not
actually undocumented, just not surfaced in the UI itself). "Honest limits"
now names BOTH ways a check can happen without pressing the button — the
email-riding server cron (already there) and Notify's own on-device
background check (new) — rather than only the first.

**Also asked for, separately: stop naming or counting specific venues in the
guide.** Two spots did — a "seven real Bucharest venues" demo-mode count
that would go stale the next time a demo venue is added or removed (as it
already had — ten, by this session), and a warnbox naming every reader by
the specific venue it happens to read today (Excelsior, Filarmonica, Cinema
Europa, the National Theatre, Unteatru, Expirat). Both rewritten to describe
what KINDS of sites Marquee can read — one reader per site or platform, some
covering several venues at once, a multi-hall venue as one row — without
asserting which real venues currently use which reader. The guide describes
the capability, not a roster that has to be kept in sync with Notion.

### 9.36 Verified

`npm test` (3874 tests across 306 files), `npm run typecheck`, `npx eslint`,
and `npm run build` all pass. The guide itself has no test coverage (it's
static HTML, like every other app's guide in this repo) — checked by reading
it end to end and confirming tag balance rather than by a render test.

### 9.37 Teatrul Odeon and Quantic, and a real bug each turned up (2026-08-27)

Two venues added on request, both aliases of the generic `jsonld` reader —
each already publishes complete schema.org Event JSON-LD directly on its
listing page, no dedicated adapter module needed. Neither addition was
"paste a URL and done," though; investigating each live page's actual markup
(not assumed from its domain) surfaced a real bug apiece.

**Teatrul Odeon read as dateless — `jsonld.js`'s date extraction assumed
zero-padding that isn't there.** Odeon's own JSON-LD emits `startDate` as
`2026-9-12T20:00+0:00` — no leading zero on the month, day or hour. The old
extraction (`/^\d{4}-\d{2}-\d{2}/` for the date, `start.slice(11, 16)` for the
time, both assuming a fixed-width `YYYY-MM-DDT` prefix) silently failed both:
the date regex simply didn't match a single-digit month, and the time slice —
computed from a position that shifts left by one character per missing
digit — read garbage instead of the clock. Every Odeon event would have
health-gated as parser-broken. Fixed with a new `shared.js` export,
`parseIsoDateTime`, that reads date/time components by capture group rather
than by position, tolerant of missing padding; `jsonld.js` now calls it
instead of the two ad-hoc extractions. Backward-compatible by construction —
capturing `\d{1,2}` matches a correctly zero-padded string exactly as before,
so Expirat's own dates parse identically to how they always did (confirmed:
its existing tests still pass unchanged).

**Quantic's URL would have auto-detected the WRONG reader.** It sits on
iabilet.ro at `bilete-quantic-venue-1705/` — structurally identical to Cinema
Europa's own URL shape, which `matchAdapter` (adapters.js) already routes to
the two-hop `iabilet` reader (venue page → weekly-bundle child page →
tariff-row accordion). Reading Quantic's actual page found something
different: it already carries one real, complete Event block per SHOW —
name, its own url, a date, a poster, and (for about half of them, confirmed
against the live page) real `offers` with a price — directly on the venue
page. No bundle, no second hop; running the `iabilet` reader against it would
fetch each show's own ticket page hunting for a multi-showing tariff
accordion that was never there, and find nothing. Registered as its own
alias (`quantic`, `hosts: []` — same "only ever chosen explicitly" shape the
bare `jsonld` fallback already uses) so `getAdapter('quantic')` still
resolves a real label, but `matchAdapter` never suggests it automatically —
the row's `Adapter` was set to `quantic` directly, not through the add-venue
form's own guess, which would have gotten it wrong.

**That mismatch turned up a second, latent bug in `validateVenue`**
(`venues.js`): editing Quantic's row through the app — even something
unrelated, like fixing a typo in Notes — without touching the URL would have
silently re-run host-matching, gotten `iabilet` again (matched is truthy for
that URL, so the `??` in `resolved = matched ?? (carriedFits ? … : null)`
never even looks at the carried adapter), and overwritten `quantic` back to
`iabilet` on save. Not hypothetical — this is the exact venue that exists to
prove URL-shape auto-detection can be wrong, so it would eventually get
edited and silently break. Fixed by comparing the draft's URL against this
same venue's OWN previously-saved one (via `existing`, already a parameter):
when the URL genuinely hasn't changed, the carried adapter now wins outright
rather than being re-derived — a real URL change still goes through the
original matched-vs-carried logic unchanged (the Filarmonica-moved-to-Oveit
case §9.5 fixed is still covered; pinned to a test).

Both venues verified against their live pages end to end
(`scanVenue`, not just fixtures): Odeon returned 15 real events with correct
dates and times; Quantic returned 24, with real prices and images throughout
and an honest mix of `open`/`none` ticket states matching which shows had
published `offers` and which didn't.

### 9.38 Verified

`npm test` (3886 tests across 306 files), `npm run typecheck`, `npx eslint`,
and `npm run build` all pass. Both new adapters were verified against their
live pages via `scanVenue`, not only the trimmed fixtures — see above.


### 9.39 A second audit, weighted to the same day's work (2026-08-27)

An audit run over the ten commits above, hours after them. Everything was
green — tests, typecheck, lint, build — and ten findings still stood, which
is the useful part: all of them live in behaviour the suite doesn't reach.

**The notification feature was defeated by its own snapshot handling.**
`runNotifyCheck` persisted `toSnapshotMap(data.events)` straight, and a venue
that was throttled, unreachable or parser-broken contributes NO events — so
its keys silently dropped out of the stored snapshot. Both halves of the
damage matter, and the quieter one is worse:

- with "notify about everything" on, the venue's whole programme re-read as
  `new-event` the next time it answered;
- **on the DEFAULT tickets-only setting, a genuine `none → open` across that
  gap was misclassified as `new-event`** — `kindFor` short-circuits a missing
  `before` — and therefore never notified. The feature silently failing at
  the one job it exists for, against Filarmonica, whose feed §3 already
  documents as routinely 403-ing.

`src/marquee/scanClient.js` and `api/_lib/marquee/serverScan.js` have both
always carried a silent venue forward; the worker was the third copy of that
rule and the one without it — and it never even read `data.venues`, which the
endpoint has returned all along. Fixed with `nextSnapshot(previous, events,
scannedVenues)` in both halves. The snapshot now also stores `venue` per
entry (it has to, to know whose keys to carry); a legacy entry without one is
carried rather than dropped, since carrying an unknown too long costs nothing
— nothing here notifies on removal — while dropping one recreates the bug.

**A failed venue load wiped the worker's venue list.** One effect mirrored
both prefs and venues, and `venues` is `[]` on first render and stays `[]`
when Notion can't be reached. Writing that empty list made the worker's own
"nothing to scan" guard a permanent no-op — invisible, for a feature that
only matters while the app is closed. Split into `writeNotifyPrefs` (always,
so a toggle flipped off still reaches a wake that started earlier) and
`writeNotifyVenues` (only once a read actually succeeded — a stale list beats
an empty one).

**Why both got through, and what changed about that.** `notify.sw.test.js`
pinned every pure helper in the worker against the page's copy — and not
`runNotifyCheck`, the function that orchestrates them. The worker's only
untested function was its only buggy one. It now has tests for the
carry-forward, for both failure directions, for the legacy-entry case, and
two that assert the worker's own source orchestrates in the right order.

**The rest:**

- **`useSwipeAction` never handled `pointercancel`** — the browser taking the
  pointer mid-drag left `dx` frozen and the row visibly shoved sideways until
  something else touched it. `axisLockSlider.js`, this repo's earlier take on
  the same axis-locked-drag problem, has always cleared on cancel; the
  promotion out of Loom didn't bring it across.
- **The poster wall showed what you'd MISSED and nothing you could still
  get.** It rendered the sold-out band but had no tickets-on-sale mark and no
  kept mark at all (`production.saved` was unused), while `hideKept` went on
  silently filtering on it. Both now sit on the tile.
- **The List/Posters toggle rendered where it did nothing** — over the Venues
  tab and before the first check. Moving it into the topbar (§9.33) lost the
  `days.length > 0` gate the inline version had.
- **Quiet hours scanned and then threw the result away.** The check sat after
  the fetch, so ~80 requests against other people's servers were made nightly
  for nothing. Identical behaviour, decided before the fetch now.
- **A busy day was painted `--color-danger`** — the app's own sold-out/remove
  colour — so a full Saturday read as a warning. Accent throughout now,
  gaining border weight instead of hue.
- Demo mode had drifted again (Odeon and Quantic missing), `touch-action:
  pan-y` was claimed even with the gesture switched off, and `PosterGrid`
  lacked the defensive `changedKeys = new Map()` default §9.18 added to
  `ProductionCard` for exactly the same reason.

### 9.40 "Venue health" removed; the Venues tab answers the question instead

Asked during the audit, and correct: the Settings section was a strict SUBSET
of what the Venues tab already rendered for every venue — name, paused chip,
reader label, last-checked date, last result — minus the host, the adapter
config, the category, the notes and the three actions. Nothing to port
field-for-field.

What neither screen actually did was answer the question the section was
NAMED for. `Last result` carries a failure reason (`summarize()` returns the
detail for any non-ok status) in exactly the same grey as "24 events". So the
list is gone and the Venues tab gained a real marker — **not readable**, or
**rate-limited** for a throttled venue, since §6's rule is that those are not
the same thing — driven by `troubleByVenue(scan.venues)`, the last check's
own per-venue status, rather than by parsing that text. A venue the check
didn't cover is unmarked: unknown is not the same as fine.

### 9.41 Verified

`npm test` (3905 tests across 307 files), `npm run typecheck`, `npx eslint`,
and `npm run build` all pass.


### 9.42 The venue-management surface, audited (2026-08-27)

The audit above covered the programme and notification screens; this is the
half it didn't reach — Edit Venue, the vocabularies, and the venue row.

**`Area` and `CATEGORIES` are the same trap `Adapter` was, unguarded.** Both
are hand-typed lists in `venues.js` that must match a Notion select exactly,
and the failure is silent in both directions: `toVenueProps` refuses to send a
value that isn't in the list, and `normalizeVenue` blanks one it doesn't
recognise — so a venue edited in the app quietly loses an Area that was added
only in Notion. `Adapter` got fixed by derivation in §9.29; these two can't be
derived (there is no registry of neighbourhoods), so they are now pinned by a
test that fails if either side moves alone.

**Address and Area were editable and then invisible.** Both are on the Edit
form and neither appeared anywhere afterwards — you could set an address and
never see it again outside Notion, despite it being the thing that decides
whether a saved Wanderlist finding geocodes (`placeFor`). Now on the venue row.

**All twelve venues now carry both.** Four had no address at all (Excelsior,
Club Control, Cinema Elvira Popescu, Cinema Muzeul Țăranului) — each read off
the venue's own page rather than recalled. Seven had no Area. Three
neighbourhoods had to be added to the vocabulary to describe the venues
honestly rather than forcing them into the nearest existing one: `mosilor`
(Cinema Europa), `victoriei` (Cinema Muzeul Țăranului, on Monetăriei behind
Piața Victoriei) and `grozavesti` (Quantic). `src/marquee/fixtures.js` was
brought in step at the same time — demo mode had also been carrying a stale
Cinema Europa venue id (`3419` vs the real `5877`).

> One casualty worth recording: extending the Notion `Area` select through the
> DDL cleared that field's own description text in Notion ("Neighbourhood.
> Cheap geography without a map."). The DDL has no syntax for setting it back;
> it is a Notion-UI-only annotation, and re-typing it there is a manual step.

**A sold-out run no longer offers a Keep it can't honour.** Asked for
directly, and it reverses an earlier decision — a sold-out night used to stay
keepable "in case a return shows up", with the date button reading "Sold out —
keep it anyway?". In practice that offered an action on the one card state
where the answer is already settled. The card's Keep button, each sold-out
date button, and a fully-sold-out poster tile are all disabled now;
`allSoldOut` still means EVERY date, so a run with one night gone keeps its
button. The guide's §03 line about keeping a sold-out date has been corrected
rather than left contradicting the app.

**§1b, the new-venue checklist, is the other output of this audit.** Eight
steps, every one of them a mistake that actually happened in this repo rather
than a hypothetical — read the real markup before trusting the domain,
register the id in all four places, pin an adapter whose host would auto-match
wrongly, fill Address and Area, and verify live rather than only against a
fixture.

### 9.43 Verified

`npm test`, `npm run typecheck`, `npx eslint` and `npm run build` all pass.
The twelve venue rows were re-read from Notion after writing to confirm every
one carries both an address and an area, and `fixtures.js` was checked against
`AREAS` programmatically rather than by eye.


### 9.44 Search on both tabs (2026-08-27)

The box was Programme-only, which made it the one screen with a way to narrow
itself and left the row's height changing on every tab switch. It now sits on
both, searching whatever the tab in front is actually showing:
`searchVenues` (new, in `venues.js`) matches a venue's name, area, address or
programme URL — worth having only because §9.42 just filled the first three in
on every row, so "academiei" finds Excelsior and "grozavesti" finds Quantic.
Folded through the same diacritic-insensitive `fold` the programme search and
the dedupe matcher already share.

**Each tab keeps its own query.** Sharing one looked tidier and behaved badly:
a leftover "Tomcat" would carry onto the Venues tab and empty the list with no
visible cause — the same shape as the bug where a "What changed" row scrolled
to a card the search was hiding. And a venue search that matches nothing says
so ("Nothing matches …") rather than falling through to "No venues yet", which
is a different claim entirely — the same distinction `emptyMessage` already
draws on the programme side, worded the same way.


### 9.45 Five sources were under-reading their own pages (2026-08-27)

Reported from real use, one screenshot at a time, then swept systematically
across every source. Each was the same shape: the data was on the page and
the reader wasn't looking in the right place.

**eventbook, for a hall with ASSIGNED seating.** Cinema Muzeul Țăranului's
Studio Horia Bernea sells numbered seats, and eventbook renders that
completely differently — a `choose-seats` link instead of `add_in_cart`, the
price as an `<h5>` heading instead of the `price:` span. **7 of its 10
listings carried neither signal**, so each reported no tickets and no price,
while Cinema Elvira Popescu — same adapter — was 10-for-10 because it sells
free seating. Both shapes are read now, and the seat picker is carried as
`ticketsUrl`, since for a numbered hall that IS the buy path.

**TNB's second detail-page template.** A one-off event uses
`<img class="article-image">`; a repertoire production — most of the calendar
— uses a different layout with no such class, and its poster is reachable
only through the page's own `og:image`. The two existing fixtures were both
the first kind, so the gap was invisible. Verified against /ro/secundar,
/ro/perplex and /ro/orchestra-titanic. **TNB also publishes its prices** on
that same already-fetched page, in a `price_box` the reader never looked at:
0% → 100% price coverage, at no extra request.

**Teatrul Odeon outgrew being a `jsonld` alias.** Its JSON-LD carries no
`offers` and no `location` at all, so every showing read as no-tickets,
no-price, no-hall. The hall and the tier list are in the surrounding HTML
(`data-event_id` ↔ the LD block's `@id`), so `odeon.js` now joins the two by
id — the same "key a second source by something self-identifying, never by
document order" rule §9.13 states for Excelsior's posters. Cheapest tier is
reported, matching Oveit and iabilet; a published price reads as on sale,
matching Oveit's own call for a feed with prices and no availability flag.

**A festival summary is not a night out.** Quantic's QFest publishes nine
Events for one festival: seven "Ziua I–VII" days, a whole-festival summary
and a season pass, the last two both spanning 28 Sep – 4 Oct. The summary
sorted to the top of the first day, ahead of the day it duplicates.
`dropUmbrellaListings` drops a multi-day event whose span contains a
single-day event at the same venue — structural, not by name, so Quantic's
own "iubim 2ROTI" (4–6 Sep, no per-day entries) survives, and two umbrellas
over one span can't cancel each other out.

**Coverage after, swept live across all twelve venues:** posters 98–100%
everywhere; prices 100% at seven venues; tickets 93–100% everywhere.

### 9.46 "No tickets listed", and a correction about Excelsior's prices (2026-08-27)

**The third ticket state finally shows.** `ticketState: 'none'` — announced,
nothing on sale — has existed since the first release and rendered NOTHING on
a card, so "the venue hasn't put tickets up" looked exactly like "we haven't
checked". It is also the state a show sits in both BEFORE a release and while
quietly going stale, and the page never says which. So the chip reports only
what was seen and offers no reason: *no tickets listed*, in the quietest
treatment on the card, since it reports an absence and must not compete with
the chips that report something real.

Explicitly NOT parsed from any venue's wording. mystage writes "Momentan nu
sunt bilete disponibile", eventbook simply drops its buy button, Odeon
publishes an empty price list — each adapter already normalises its own site's
phrasing into `ticketState`, which is exactly the layer that makes one chip
possible without matching anyone's language. The poster wall is left alone: a
tile shows the "Tickets" pill when there are tickets, so its absence already
carries the same meaning without an overlay on every un-ticketed cover.

**Correction: Excelsior DOES publish prices — §9.45 was wrong to say
otherwise.** That claim came from checking the listing and a production page
for the string "lei" and finding none. The prices are real, and behind the
"Alege locurile" seat picker: Cat I 100 RON / Cat II 75 / Cat III 50, on a
per-showing seat map. What that would actually cost, traced through the live
site rather than guessed:

- The buy controls are **client-rendered**, so nothing about them is in the
  static HTML the reader sees.
- They call a custom WordPress plugin's endpoint,
  `POST /wp-admin/admin-ajax-ticketsys.php`, which takes **no nonce and no
  auth** — so it is reachable in principle, and would be a rung-2 feed rather
  than scraping.
- The `eventInstance/new` response is 34KB of **seat-map geometry with no
  price or category field in it at all**, so the prices come from a further
  call still to be found.
- The instance id is per SHOWING, not per production — 24 of them at
  Excelsior, so this would be a THIRD hop, ~24 extra POSTs per scan on top of
  the ~8 detail pages.

Left undone deliberately, not because it can't be done: §9.13's rule is that
the detail-page hop earns its keep once per adapter, and this would be a
third layer against a private endpoint whose price payload hasn't even been
located yet. Recorded here so the next person starts from the endpoint rather
than from "Excelsior has no prices", which was simply untrue.

### 9.47 mystage's `isAvailable` flag doesn't mean available (2026-08-27)

**Reported bug:** "MASS" at Teatrul Unteatru showed a *tickets* chip with
nothing actually on sale
(`https://www.mystage.ro/spectacole/mass-3591/date/43556`).

`mystage.js` read `ticketState` straight off the JSON's top-level
`isAvailable` boolean. Live on Unteatru's venue page (2026-08-27), that flag
read `true` on all ten hydrated events — including MASS and two other
showings sitting at `seating.available: 0` in every category with a
placeholder `price.min.value: 0`. It isn't a per-event signal worth trusting;
mystage's own page renders "Momentan nu sunt bilete disponibile" for exactly
these, going by the seating map, not the flag.

Fixed to sum `available` across every seating category instead: seats left
reads `open`; zero seats with a real price reads `sold-out` (what actually
selling out looks like); zero seats with no real price reads `none` (not on
sale yet — exactly the case the §9.46 "no tickets listed" chip exists for).
`mystage-unteatru.html` rebuilt from the live payload (Masacrul: 8 seats
left, real price; MASS: the reported bug, now `none`) plus one constructed
sold-out case, since no genuinely sold-out mystage page was observed live —
same honesty note as before, now against the seating shape rather than the
flag.

**Also, while looking at the same card:** a production showing both the
"tickets on sale" change chip and the plain "tickets" state chip was reporting
the same fact twice — the change chip already implies open tickets. The state
chip is now suppressed whenever the change chip is `tickets-opened`.

### 9.48 Top bar redesign — search moves up, category takes the prominent row (2026-08-27)

From a mockup: search moved out of its own row below the tabs and into the
top bar itself, beside Check venues / view toggle / Settings — one row for
the title and every top-level control rather than search getting a row to
itself. The old "search shares a row with the tabs, never wraps mid-render"
trick (§9.20-era) moves up a level with it: `.topbar__bar` (search + the icon
cluster) is what wraps onto its own full-width row on a phone now, not
`.tabs-row`, which no longer exists as a class — `.tabs` renders directly
under the header.

The category filter tier — the first, most-picked-once-per-visit one — moved
up to sit right beside the tabs too, out of `Programme.jsx` where it used to
render below a "stale" banner and a Trouble list that might not even be
there. `FilterRow` (now exported from `Programme.jsx`) gained optional
`icon`/`allIcon`/`className` props so this one call can look distinct — bigger
pills, a solid accent fill on the selected one (`.category-filters` in
marquee.css) — while the venue and hall tiers still rendered inside
`Programme.jsx` stay the plain outlined style they always were. One icon per
real category (`play`→Drama masks, `movie`→Clapperboard, `concert`→Music,
`event`→Ticket, `art`→Image, `culture`→Landmark), not the mockup's own
"Exhibitions"/"Kids & Family" labels — those aren't in this app's category
vocabulary (`venues.js`'s `CATEGORIES`), so the icons key off what's actually
here, not what happened to be in the reference image.

The mockup's crop didn't show the Programme/Venues tabs at all — kept as
their own row, unchanged in behaviour, since removing app navigation wasn't
what was asked for. The week strip (day pills) the mockup also omitted stays
exactly where it was, on the Programme tab below the category row — the
mockup was a reference for the top bar's look, not a spec to cut features
against.

### 9.49 Category pills go nowrap-and-scroll instead of wrapping (2026-08-27)

Two follow-ups to §9.48, both from a phone screenshot: the four category
pills wrapped to a second line on a real phone width (the desktop sizing
didn't shrink for it), and — separately — "if I add more categories later, I
want this row to scroll like a ticker, not wrap." `.category-filters` switched
from `flex-wrap: wrap` to `nowrap` + `overflow-x: auto` (no visible
scrollbar; `.filter` gained `flex-shrink: 0` so a pill scrolls out of view
whole rather than getting squeezed thin), plus a phone-width size tightening
so today's four pills still fit one row everywhere without needing to
scroll at all. Both mechanisms now do the same job at different sizes: fit
now, ticker later.

### 9.50 The whole top-of-screen area, reworked (2026-08-27)

§9.48/9.49 patched the top bar piece by piece; this pass is the "step back
and look at the whole thing" the user asked for, from three separate pieces
of feedback on the same area in one sitting.

**Search collapses to an icon.** A permanently-open, mostly-empty search pill
was real width spent on nothing most of the time. It now renders as an icon
button matching Check venues / view toggle / Settings — `selected` (the same
prop Check venues already used for its accent fill) whenever there's a live
query, so collapsing the box never hides the fact that a filter is applied.
Tapping it opens the same input as before, auto-focused; the trailing button
does double duty — clears the text while there's any, closes the box once
there isn't, so it's always the obvious next tap rather than two separate
controls. Blur only auto-closes an EMPTY box — a box with a live query stays
open regardless of where focus goes next, because collapsing it out from
under an active filter (a tap on a category chip, a tab switch) would read
as "did my search just get cleared?" even though the underlying query
survives either way. Escape closes it immediately without waiting for blur.
`.topbar__bar` went back to its pre-§9.48 content-sized shape (`justify-content:
space-between` on `.topbar`, no forced flex-basis) now that its resting
content is four small icons again, not a wide box — the earlier `flex: 1 1
20rem` was sized for the box that no longer exists by default.

**The week strip is now the fixed anchor.** It used to render between
"Changes" and the day list, BELOW the category/venue filter tiers — meaning
picking a different category (venue row appearing, disappearing, changing
size) visibly shifted the one piece of chrome meant for orienting by DAY, not
by filter. It now renders first, directly under the tabs, before any filter
tier — nothing below it can ever move it, whatever gets picked.

**Category, venue, and hall now stack as one connected control**, directly
under the week strip, instead of category alone sitting up top (§9.48) while
venue rendered two sections further down inside `Programme.jsx`, under a
"stale" banner and a Trouble list that might not even be there — and hall
rendered lower still, with its OWN spacing rules. On a wide-enough screen to
show all three at once, that mismatch was visibly uneven gaps between tiers.
All three tiers moved up into `App.jsx` (the venue and hall `FilterRow` calls
Programme used to own), all three get the venue tier's smaller/outline
styling and the same nowrap-scroll ticker treatment as category (§9.49), and
a single generic rule — `.category-filters:has(+ .category-filters)` — tights
the gap between whichever tiers happen to be adjacent, however many are
actually showing. `Programme.jsx` no longer renders or receives any filter
tier at all; it's the stale banner, the Trouble list, and the day list now,
nothing else. `Programme.test.jsx`'s tier-rendering tests moved to
`App.test.jsx`, proven against the real stacked block rather than Programme
in isolation.

### 9.51 Excelsior's sold-out shows read as buyable (2026-08-28)

**Reported bug:** "Metamorfoza" at Teatrul Excelsior showed a TICKETS chip and
four clickable dates, none marked sold out; the real site
(`teatrul-excelsior.ro`) showed every one of those same four dates as "Sold
out".

Root cause: the listing page's own tickets column — `excelsior.js`'s ORIGINAL
signal, "already in the markup, nothing has to be inferred" per its own header
comment — is a static call-to-action, "Cumpără bilete", printed for every row
regardless of real availability. It is not a live signal at all; the site
never renders a "SOLD OUT" label there for a genuinely sold-out night, only
ever the buy button. The real per-date state lives on each production's own
detail page instead — already fetched, every scan, for the poster and
synopsis — as a real button per showing: `style="cursor: not-allowed;"` and
the text "Sold out" versus `class="select-method-button"` and "Alege
locurile", each paired with its own "24 septembrie 2026 Ora: 19:00" header a
short way above it.

> **Superseded in part by §9.81 (2026-09-16):** the claim above that the site
> "never renders a SOLD OUT label there" stopped being true — the listing now
> prints one per showing, and an explicit SOLD OUT wins. The finding about the
> BUY button being a static call-to-action still stands, and still governs.

Fixed by reading that instead: `detailTicketStates(html)` walks a detail
page's own showing headers, keyed by date+time (so a partly sold-out run —
the ordinary case — still reads correctly per date, not as one flag for the
whole production), bounded to the text between one showing and the next so a
showing with no button of its own can't borrow the next one's state. The
listing's own column stays the fallback, reached only when a production's
detail fetch never came back — worse than nothing, the ORIGINAL behaviour,
would have been reading it as the primary signal it never actually was.
`excelsior-detail-metamorfoza.html` rebuilt with the real four "Sold out"
buttons (verbatim, from the live page); `excelsior-detail-tomcat.html` gained
real "Alege locurile" showings for both its dates, deliberately contradicting
its own listing row's "SOLD OUT" for 17:00, to prove precedence — the detail
page wins when the two actually disagree, which is the whole point.

### 9.52 Expirat shows "Tonight" with no time at all (2026-08-28)

**Reported bug:** an Expirat card read "Tonight" with nothing after it, for
an event the real ticket page showed starting at a specific time (21:30).

Every event on Expirat's own listing (`tickets.expirat.org`, the iabilet
whitelabel `jsonld.js` was written against) publishes `startDate` as a bare
date — `"2026-08-27"`, no time component at all, on EVERY row checked live,
not just the reported one. The real start time exists only as plain visible
text on the SAME listing page, a short way after that event's own JSON-LD
block: `<p>joi, 27 august, ora 21:30 acces de la 20:00</p>`.

`jsonld.js` now falls back to that text when `startDate` carries no time:
after parsing a script block, if the resulting `time` is null AND that block
held exactly one event (never for an `@graph`/array block — there is no
single "the card right after this one" to read from when several events
share a block), it searches a bounded window after the block for `ora
HH:MM`, capped at the next JSON-LD script tag so a showing with none of its
own can't borrow a neighbour's. Generic, not Expirat-specific — any other
iabilet-whitelabel venue riding the same template benefits the same way, and
a site with no such text nearby simply keeps reading `time: null` as before.
`expirat.html` rebuilt with the real surrounding card markup for two of its
three events (including "Phunk B, Macanache, Dilimanjaro" itself, the exact
event the bug was reported against) and none for the third, proving the
fallback is additive rather than required.

### 9.53 Two small ones from the same round: an unstyled button, an unwanted keyboard (2026-08-28)

**The "What changed" dismiss button rendered as a boxy, shadowed native
button** — grey background, 3D border, nothing like the quiet icon control it
was meant to be. This file's global `button { color: inherit; font: inherit
}` reset never touches `background`/`border`/`padding`, and `.changes__dismiss`
was the one custom button here that never set those itself, so the browser's
own default chrome showed through. Fixed, and the raw `×` glyph swapped for
the same `X` icon `search__clear` already uses, for the same reason every
other dismiss/clear affordance in the app is an icon and not a character.

**Tapping the Search icon on a touch device slammed the on-screen keyboard up
immediately**, covering most of the screen the instant a small icon was
tapped — `autoFocus` on the box's `<input>` doesn't distinguish "opened by a
mouse click, there's room to spare" from "opened by a tap, a keyboard is
about to eat half the viewport". Now conditional on `matchMedia('(pointer:
fine)')`: a real pointer still focuses the box the moment it opens (matching
the desktop behaviour this had before), a touch device just reveals the box
and its existing query, and tapping INTO it is what asks for the keyboard —
the same as any other field on the page already works.

### 9.54 Search moves back beside the tabs, un-collapsed (2026-08-28)

§9.50 collapsed search to an icon (a permanently-open box was "real estate
spent on nothing most of the time") and §9.53 conditioned its autofocus on
pointer type. Explicit follow-up request: move it back to sharing a row with
the tabs, to the right of Venues, as a real always-visible bar wide enough
to actually type into — not collapsed to an icon.

`.topbar` goes back to `nowrap` (the action cluster is three icons again,
nothing that needs `.topbar__bar`'s old wrapping allowance — that class is
gone). Tabs and search share a revived `.tabs-row`: `nowrap`, `.tabs` at
`flex-shrink: 0` (two short words, nothing worth shrinking), `.search` at
`flex: 1 1 auto` with a `min-width: 8rem` floor and a `max-width: 16rem`
ceiling — it grows to fill whatever the row has left beside the tabs, and is
the only thing in the row allowed to shrink, down to that floor, so the row
itself can never wrap regardless of screen width. The collapse/expand state
(`searchOpen`), its focus-management effect, and the dual-purpose clear/close
button all removed with it — back to the simpler always-open box, still
searching BOTH tabs (`searchProductions`/`searchVenues`, each tab's own
query) exactly as before.

### 9.55 Search sat too low in `.tabs-row` (2026-08-28)

Follow-up to §9.54: `.tabs-row`'s `align-items: center` centred `.search`
against `.tab`'s FULL box height — and `.tab` carries its underline as
bottom padding (0.6rem, so the border sits under the text rather than
hugging it), making that box taller below the text than above. Centring
against it pulled `.search` down toward the border line, visibly lower than
"Programme"/"Venues" themselves. Switched to `align-items: flex-start`, which
aligns top edges close enough to read as one row instead of tabs sitting
above and search hanging off the bottom of it.

### 9.56 ARCUB — the first interdisciplinary venue, and per-production category (2026-08-29)

Every venue up to this point is genuinely single-discipline: a cinema is a
cinema, a concert hall is a concert hall, so one `Category Default` on the
venue row was always an honest description of everything it would ever list.
**ARCUB** (Centrul Cultural al Municipiului București, arcub.ro/agenda)
breaks that: theatre, exhibitions, guided tours, concerts and street
festivals, often in the same week, and its own markup already says which is
which — each card carries a `.tags` label (`Teatru`, `Muzică`, `Arte
vizuale`, `Festival`).

**Category became a property of the production, not only the venue.**
`makeEvent` (`shared.js`) gained an optional `category`, validated against
the same vocabulary `venues.js`'s `CATEGORIES` uses (duplicated rather than
imported — `api/_lib` stays self-contained from `src/`, the boundary every
other adapter already respects). `programme.js` gained `categoryFor(production,
venueCategoryMap)` — a production's own category if its adapter could read
one, else the venue's Category Default, the fallback path every existing
single-discipline venue already relied on entirely and now continues to,
byte-identical. Every place that used to read `venue.category` directly now
goes through it instead: `visibleProductions`'s category filter,
`categoriesInUse` (now also unions in whatever category a CURRENT production
carries, so ARCUB's own art/theatre/concert nights each earn their chip
without needing a matching venue default), `App.jsx`'s `venuesInCategory`
(a venue qualifies for a category tab either by its own default OR by
actually having a current production tagged with it — without this half,
picking "Theatre" would never reveal ARCUB, whose venue row defaults to
`event`), and `wanderlist.js`'s `toDraft`/`tagsFor` (a saved ARCUB concert now
defaults to Wanderlist's `concert` category and gets the `music` tag, rather
than whatever ARCUB's own single Default happened to be).

**Multi-hall was already solved, not a new problem.** TNB set the precedent
(§9.20): hall lives on the event, not a separate venue row. ARCUB's `.meta`
line is sometimes an in-house hall (`ARCUB - Sala Mare` → hall `Sala Mare`,
venue name stripped the same way every other multi-hall reader here does it)
and sometimes a bare public location (`Calea Victoriei`, `Piața
Constituției`) for a street event ARCUB organises but doesn't own — kept as
`hall` verbatim, the exact "touring show" case Excelsior's `SPECTACOL
ITINERANT` already established: venue stays ARCUB either way, since that's
who published the listing.

**Dates are sometimes a RANGE** ("3 aprilie - 30 august", "26 - 29 august"),
never a single ISO value, and this app's event model has no end date — only
a per-showing one. A short range (≤7 days, the same order of magnitude as
Radar-B's own `isLongRun` floor) becomes one showing per day, reusing the
existing multi-showing production model with no schema change — a guided-tour
series named across four consecutive days reads as "pick a day", exactly what
it is. A longer range becomes a single showing on its opening day: an
**acknowledged simplification**, since Marquee has no `isLongRun`/
`isRunningNow` concept the way Radar-B does, so a five-month exhibition is
only ever shown on the day it opens rather than staying visible throughout.
Worth building only if this turns out to matter in practice, not before.

One real correctness bug caught before shipping: naively running `inferYear`
on a cross-month range's START independently of its END rolled a
still-genuinely-running exhibition ("3 aprilie - 30 august", live on the day
this was built, 29 August) a full year into the future — April reads as
"behind" August by four months, past `inferYear`'s same-month slack. The fix
anchors on the END date instead (the one actually close to `now` on a
listing of current/upcoming things) and derives the start's year from it,
one earlier only across a New Year wrap. `datesFromMeta`'s own tests guard
this explicitly.

**No time is ever parsed from the listing.** ARCUB sometimes bakes a time
into the TITLE itself (`Tur ghidat cu Dan Perjovschi | ora 15:00 & 17:00` —
two showtimes named in one string), which is exactly the kind of thing this
reader declines to guess at rather than mis-split. It stays visible to a
human reading the title; it just isn't structured data — the same honest
"we don't know" every untimed event already renders as elsewhere in this app.

Unlike Excelsior/TNB, no `follow()` hop is needed for poster or ticket link —
both are already on the listing. The one field genuinely missing is a real
description, read off each production's own `/eveniment/<slug>` detail page
in a single `<div class="content">` wrapper — not bounded by its own closing
tag (the wrapper nests other divs before it closes), so this reads a
generous fixed window and lets `proseParagraphs` find the real sentences.

15 new tests (`api/_tests/marquee-arcub.test.js`) against the live page as
inspected 2026-08-29, plus coverage in `programme.test.js`, `wanderlist.test.js`
and one full `App.test.jsx` scan proving ARCUB surfaces under both "Theatre"
and "Concert" from one scan result, each tab showing only its own showing.

### 9.57 A second source for ARCUB — prices from iabilet, enrichment only (2026-08-29)

ARCUB's own agenda page (§9.56) never publishes a price at all, for anything.
Its "Sala Mare" hall also sells through **iabilet.ro**
(`iabilet.ro/bilete-sala-mare-arcub-venue-863/`) — and, unlike Cinema
Europa's iabilet listing (a JS shell fanning out into weekly-bundle child
pages, the reason `iabilet.js`'s two-hop reader exists), ARCUB's own iabilet
venue page carries a **complete schema.org Event directly**, the same shape
Quantic already reads with no bundle hop: real price, poster, description, a
canonical ticket link.

**Wiring it in as its own venue row was rejected first.** Every showing
would duplicate under two names ("ARCUB" from the agenda, "ARCUB — Sala
Mare (iabilet)" or similar from the second row) — Marquee has no
cross-venue dedupe, by design (§ the two-circles-never-overlap rule, and
`productionId`'s `venue::title` key). Consolidating had to mean ONE venue,
reading a SECOND source.

**The second URL rides in `Adapter Config`** — Notion's existing "Optional
adapter parameter" field, used elsewhere for an eventbook hall slug or an
oveit vendor id. Here it holds a full URL rather than a short parameter,
which the field's own description already allows ("e.g." is not "always");
this adapter is the only consumer of its own config value, same as every
other one. `requests(venue)` fetches the agenda first and this second page
second when configured, so `follow()`'s `pages[0]` keeps meaning "the
agenda" unchanged; `parse()` finds the secondary page by matching
`page.url === venue.config` rather than assuming a fixed index, since
`follow()`'s own detail-page fetches can land anywhere after it.

**Enrichment only, never a new showing, never a downgrade.** `secondaryDetails`
returns a `Map` keyed by `slug(title):date`, and a match only ever FILLS a
gap the agenda left — `price` (always, since the agenda never has one),
`ticketsUrl`/`description` only when the agenda's own read came back empty.
Nothing from iabilet is ever added as its own standalone event, and nothing
it says overrides a value the agenda already published. This was a
deliberate scope cut: the user's own framing was "you have some ticket
prices and other details," not "discover more events," and skipping
new-showing discovery kept the change small, its risk contained to enrichment,
and its tests exhaustive rather than speculative.

Two things iabilet's own markup does that `secondaryDetails` has to survive,
both caught before shipping rather than assumed:

- **Subscription/bundle products are listed as their own "Event".**
  `ABONAMENT/ 10 & 11 Septembrie: Teodora Brody…` is a season-pass product
  covering two nights at once. Its price is not any single night's price —
  anything with "abonament" in the title is dropped outright, never matched
  to an individual showing.
- **A price-less umbrella block can share a real showing's key.** Alongside
  Teodora Brody's two real, individually-priced nights (09-10, 09-11),
  iabilet ALSO emits a third, unpriced summary block spanning both dates as
  one listing, whose `startDate` collides with the first real night's
  `slug(title):date` key. A later, price-less block for a key that already
  has a price is never allowed to overwrite it — verified with a test that
  encodes the exact live block order.

Also: iabilet's own price format is a Romanian decimal COMMA (`"53,03"`),
which plain `Number()` reads as `NaN` — the reason this isn't simply routed
through `jsonld.js`'s existing reader, whose price parsing assumes a dot.

The live ARCUB row's `Adapter Config` was set to the iabilet URL directly
(Notion MCP, not part of the code diff) — code alone would have left the
field blank and this whole path dormant.

11 new tests (`secondaryDetails`'s own suite, plus `requests()`/`parse()`
integration coverage: the real price landing on both matched showings, zero
added events, an existing value surviving untouched, and the page-not-fetched
degrade path scan.js's own failure handling can produce).

### 9.58 The category ticker actually wrapped, and a venue now shows everything it offers (2026-08-29)

Two reported from live use, both ARCUB-shaped.

**The category row was never actually a one-line ticker.** `.category-filters`
(marquee.css) set `flex-wrap: nowrap` and `overflow-x: auto` — the whole
point, per §9.48/9.49, was a horizontal-scroll strip that never grows a
second row as categories are added. It never had `display: flex` in its own
rule, though — the base `.filters` class carries that, but `className` on
this row is `"category-filters"` alone, never `"filters category-filters"`.
Without `display: flex`, the buttons inside are ordinary inline content:
`flex-wrap`/`gap` do nothing, and they wrap like text once their combined
width passes one line — invisible while four categories fit any width, wrong
the moment Event and Art (§9.56) pushed the row past it. One missing
declaration, added back.

**Picking a venue kept whatever category filter got you there, hiding the
rest of what it does.** The three-tier design (§9.50) is a strict drill-down —
category narrows venue, venue narrows hall, and picking a venue never used
to reset category, only hall. That was fine when every venue was
single-discipline (there was only ever one category to have picked). ARCUB
broke the assumption: reach it via "Theatre" and the category filter stayed
active, so its own page kept showing only its play, silently hiding the
concerts and exhibitions running the same week — exactly the opposite of
what selecting a specific venue should do.

Fixed by having venue and category swap roles once a venue is the active
filter, rather than trying to make one hierarchy serve both directions:

- `handleVenueFilter` now clears `categoryFilter` when a specific venue is
  picked (not when backing OUT to "All" venues, which is a different action
  and leaves it alone) — clicking ARCUB means "show me everything here."
- The category row itself re-scopes: `categoriesForVenue(venue, venues,
  productions)` (programme.js) replaces the global `categoriesInUse` list the
  moment a venue is selected, so it becomes a sub-filter of THAT venue's own
  offerings — a single-discipline venue then has only one category and the
  row simply doesn't render (nothing to add over what's already showing);
  ARCUB gets a real Theatre/Concert/Art/Event row to narrow within.
- The venue row stays reachable for switching to any other venue once one is
  already selected, rather than requiring a trip back through category first.

**And once a venue is selected, the list is flat — no day headings.** A
venue's own view is already a small, curated list, not a calendar to browse;
date headings exist to orient across a whole programme's worth of venues and
add nothing once you're looking at just one. Multidisciplinary or multi-hall
doesn't change this — category and hall stay filters WITHIN the view, never
reasons to split it into sections. `days` (`byDate`'s output) is already
sorted date-then-showtime, so `Programme.jsx` and `PosterGrid.jsx` just
flatten it (`days.flatMap(d => d.productions)`) and drop the `<h2>`/section
boundary when `venueFilter` is set — no re-sorting, no new data shape.

3 new/updated tests (`programme.test.js`'s `categoriesForVenue`, and two
`App.test.jsx` end-to-end scans: picking ARCUB via Theatre shows both its
play and its concert with a working Concert sub-filter, and a two-date ARCUB
scan renders with zero `<h2>` headings). Verified live in a real browser too
— a scan response stubbed at the network layer (Playwright route
interception) rather than assumed from the unit tests alone: the ticket row
measured all five chip tops equal (one line, not wrapped), and the ARCUB view
showed both dates back to back with no heading between them.

### 9.59 Cinema Europa's tariff separator changed, and a thirteenth venue — Teatrul Metropolis (2026-09-01)

**Cinema Europa reported "no events could be read."** iaBilet dropped the em
dash it used to print between a tariff row's date/time and its title
(`data-tariff-name="Vineri, 28 august - 18:15 — Chungking Express - Bilet
preț întreg"`) at some point after §9.7 was written — every separator in the
string is now a plain hyphen (`"Vineri, 4 septembrie - 18:00 - Dr.
Strangelove - Bilet pret intreg"`). `iabilet.js`'s `parseTariffName` used to
split on the em dash specifically, so every tariff row failed to parse and
the health gate (§6) correctly refused to report an empty programme as real.
Fixed by matching all three separators with one `[-—]` character class
instead of splitting on the em dash — both the old and new separator styles
now parse, so a reversion on iaBilet's side won't break this again. Confirmed
against the live venue and bundle pages, not just a fixture; a new fixture
(`iabilet-bundle-hyphen.html`) pins the hyphen-only format alongside the
existing em-dash one.

**Teatrul Metropolis was added as a thirteenth venue, and it is the second
site (after Filarmonica, §9.5) where the obvious URL is the wrong one to
read.** The theatre's own ticketing app, `bilete.teatrulmetropolis.ro`, is
what anyone lands on first — but its server response is a bare `<div
id="root">` with a create-react-app bundle behind it, the same
client-rendered-only shape as Filarmonica's Next.js page (§3's survey); its
`/api/` backend 401s a plain request regardless of the app's own hardcoded
`T` header, so there's no static or lightly-authenticated route in either.
Reading the venue's real markup (§1b's rule #1) turned up the actual source:
`teatrulmetropolis.ro` — a separate WordPress install — publishes its own
`/program/` listing, fully server-rendered, one row per showing, with poster,
description, hall and ticket state ALL already on the listing. No `follow()`
hop needed at all, unlike Excelsior or TNB.

Two things the real markup forces the reader to get right:

- **A co-produced night's own ticket link can point off-domain entirely.**
  Metropolis stages work with other companies — "Hedwig and the Angry Inch"
  is a Teatrul Stela Popescu production, and both its `link` and its ticket
  anchor point at `teatrulstelapopescu.ro`, not Metropolis's own site. The
  venue stays "Teatrul Metropolis" regardless, the same SPECTACOL
  ITINERANT/touring-event precedent Excelsior and ARCUB already established —
  that's who published the listing.
- **Two halls (Sala Mare, Sala Mică) share one listing**, read straight off
  each row's own `.show-sala`, the same shape as TNB's `hall` field — no
  per-hall URL to configure.

No price is published anywhere on this page (confirmed by reading it, not
assumed), so every Metropolis showing's `price` stays null — a fourth venue
in the same honest-gap company as Filarmonica/Oveit, Eventbook and iabilet
(§3, Open section below).

Registered in all three code places (`api/_lib/marquee/metropolis.js` +
`registry.js`, `src/marquee/adapters.js`) plus the Notion `Adapter` select
and `Area` — `centru` fit honestly (the address is ~700m from Piața Romană,
in the ultra-central zone) with no new option needed. `adapters.js`'s own
entry carries a note flagging the trap for anyone tempted to paste the
`bilete.` URL into Settings instead.

`npm test` (3994 tests), `npm run typecheck`, `npx eslint` on every changed
path all pass.

### 9.60 The filter cascade, rebuilt from the ground up (2026-09-01)

Reported from a phone, looking at the venue row under a "Theatre ›" label:
*"Currently I see all the venues in this Theatre view and that is not OK."*
Three cinemas were sitting in it. This is the fourth round on this feature in
one session (§9.58 shipped it, §9.59 patched the reveal, then a compact pass
was shipped and reverted on request), and the churn is the tell: each round
fixed a symptom of a model that had two incompatible halves stapled together.

**The old arrangement drew a hierarchy the state underneath had abandoned.**
Three separate mechanisms, each defensible alone, each pulling against the
hierarchy the rows were drawing:

1. `handleVenueFilter` **cleared `categoryFilter`** whenever a venue was
   picked (§9.58's "clicking ARCUB should show everything ARCUB offers"), so
   the "Theatre ›" label described a filter that was no longer applied.
2. `venueOptions` became **every active venue** the moment one was selected
   ("switching venues shouldn't require backing out first"), which is what
   actually put cinemas under a Theatre label.
3. `categoryOptions` **re-scoped to the selected venue's own categories**, so
   a single-discipline venue like TNB collapsed it to one option and the row
   hid itself — the top of the chain vanishing exactly when you were deepest
   in it, with no way back up but the browser's Back.

A display-only `categoryBreadcrumb` had already been added to paper over (1):
a second variable remembering the category the real one had thrown away.
That was the signal to stop patching.

**Two rules replace all three, and the rest falls out of them.** They live in
`src/marquee/FilterCascade.jsx`, which is one component rather than three
rows assembled in App.jsx — the old bug was precisely three rows each
deciding their own scope:

1. **A level is scoped by its parents and by nothing else.** `venuesForCategory`
   (programme.js, promoted out of App.jsx's old inline `venuesInCategory` and
   now tested directly) is the venue row's only source, whether or not a venue
   is selected. What the label says is what the row contains.
2. **A child never clears its parent.** Picking a venue leaves the type
   selected, visible and highlighted. `categoryBreadcrumb` is gone: the path
   line reads `categoryFilter` itself, because there is no longer a moment
   where the two would disagree.

What that buys, in the terms the request asked for — traceability up and
down, with full visibility:

- **Every level is on screen at once**, top to leaf, each in its own labelled
  row (TYPE / VENUE / HALL). The venue row no longer waits to be unlocked by
  a type: with no type picked it lists every active venue, which is the
  honest answer to "All".
- **The path line** (`Everything › Theatre › Teatrul Național București ›
  Sala Atelier`) says where you are, and each crumb drops the levels *below*
  it and keeps its own — the ordinary breadcrumb contract. `Everything`
  clears the chain in one tap.
- **Counts on every chip**, computed at that chip's OWN level's scope — the
  type counts over the whole pool, a venue within the chosen type, a hall
  within the chosen venue. Counted that way a number never moves because of
  something picked below it. This is what makes an absence legible: a venue
  reading `0` is watched-and-empty, which stops being confusable with
  not-listed-at-all.
- **Changing a type keeps a venue the new type still contains**, and drops
  one it doesn't. That single rule is what makes an interdisciplinary venue
  browsable through the ordinary hierarchy instead of the special "clear the
  type" mode §9.58 invented for it: ARCUB is in both Theatre and Concert, so
  flipping between them leaves you standing at ARCUB.

Smaller things the rebuild got right that the old rows didn't:

- **The level label sits in a gutter, not sticky inside the scroller.**
  Sticky keeps it visible too, but chips slide underneath and get sliced
  mid-word at its edge (`…olis 0`), which reads as a rendering fault. A
  `grid-template-columns: auto minmax(0, 1fr)` row gives the label its own
  lane and the chips a clean one.
- **The count is `aria-hidden`.** Left in the accessibility tree it fuses
  into the chip's name — "Theatre 12" — which is not what anyone calls that
  filter, and made every name-based query in the tests ambiguous too.
- **Path crumbs are labelled "Back to …"**, because a button reading
  "Theatre" a few pixels above a chip reading "Theatre" is two actions under
  one name.
- The whole-section reveal animation (§9.58) and the scroll-the-active-chip-
  into-view fix (§9.59) both survive the rebuild, in `useReveal` and
  `CascadeLevel`'s own effect.

**Three tests changed rather than broke**, and they are worth naming because
each pinned a behaviour this deliberately reverses: picking a venue no longer
clears the type (so ARCUB under Theatre shows its play, not its concert), the
venue row is no longer hidden until a type is picked, and the type row no
longer re-scopes to one venue. `categoriesForVenue` — the helper that
existed only for that third behaviour — is deleted along with its tests.
New in their place: the cinemas-under-Theatre case, the keep-or-drop rule for
a venue when the type changes, the path crumbs, and `FilterCascade.test.jsx`
for the presentation contract.

`npm test` (4006 tests), `npm run typecheck` and `npx eslint` all pass.
Verified in a real browser at 390px in both themes, against a stubbed scan
shaped like the real roster: under Theatre the venue row lists six theatres
and no cinemas, before and after picking one.

### 9.61 A status line is a claim; the health gate is a measurement (2026-09-01)

Reported: *"Teatrul Metropolis — The page answered 500 … https://teatrulmetropolis.ro/program/
works for me in the browser, I can see the events and engage on buying tickets.
So I do not understand why the error."*

Both statements were true at once, which is the whole finding.

**The site serves its complete programme under an HTTP 500.** Not an error page
— 73,589 bytes containing all 18 showings, posters, ticket links, the right
`<title>`, no visible PHP error (display_errors is off; the error still flips
the status line). A browser renders the body and never mentions the status, so
nobody at the theatre notices. Marquee's `fetchOne` discarded the body on
`!res.ok` and reported the status, losing a venue that was, in every way that
matters here, publishing.

**The fix is to let the health gate judge the content instead of trusting the
status line.** §6's gate already asserts a real body, the adapter's declared
floor, and at least one parseable date — assertions a 500 error page could
never satisfy for a venue-specific reader. So `fetchOne` now keeps the body on
a non-2xx (HTML only: a feed that errors returns an error document, and
`res.json()` would throw on it), and `scanVenue` parses it, with the gate as
arbiter. Three things keep that honest rather than merely permissive:

- **Throttling is never parsed through.** A rate-limit page is not a programme,
  and a busy venue must not be reported as a broken one — the 403/429 path is
  checked first and short-circuits, exactly as before.
- **A salvaged page that then FAILS the gate reports the HTTP status**, never
  "its markup has probably changed". That message would send someone to
  rewrite a reader that is fine.
- **Success carries `servedStatus` through to `summarize`**, so the venue's own
  `Last Result` reads `18 events · 6 sold out · served under HTTP 500`. The
  site's bug stays on the record instead of being silently papered over — it is
  the theatre's to fix, and a site one PHP error from a 500 is one more from a
  blank page.

**And a second, separate thing the investigation turned up.** The same URL, the
same headers, a different network path:

| From | Status | Body |
|---|---|---|
| this app's egress (and the reporter's browser) | **500** | the real programme |
| a direct fetch from the dev container | **200** | an 11KB bot check, "One moment, please…" |

The bot check parses to nothing, and the gate's ordinary verdict for nothing is
"the markup has probably changed" — a lie that costs an afternoon. It is the
same category as a rate limiter (the site is fine, we are being held at the
door), so it now reports as `throttled` with wording that says so.
`looksLikeBotCheck` is deliberately generic rather than one vendor's signature,
and is consulted **only** when the parse already came back empty, so a show
actually called "Just a moment" can never take its venue down.

This is the second time a Marquee failure turned out to be a true statement
about the request rather than about the venue (§9.6's "throttled ≠ broken" was
the first), and the rule generalises: **when a signal and the content disagree,
believe the content and record the signal.**

`npm test`, `npm run typecheck` and `npx eslint` all pass. Verified against the
live site through both network paths: the 500 path reads 18 events and records
the status, the challenge path reports a bot check.

### 9.62 Prices for Metropolis, from two sources that don't overlap (2026-09-02)

Asked for: mystage.ro's Metropolis page as a **secondary URL**, "so that you
can also extract availability and ticket prices" — the ARCUB join (§9.57)
applied to a second venue. Then, mid-build: *"And also from the main source
you can get ticket prices from here"*, with a screenshot of a production page
reading **Preț bilet: 59,40 lei**.

Both are right, and they turn out to be exactly complementary, which is worth
stating precisely because it is the reason this venue ends up fully priced:

| | productions | price from |
|---|---|---|
| hosted on the theatre's own site | **14** | its own `/spectacol/<slug>/` page |
| co-productions linked off-domain | **2** | mystage, which sells them |

The two co-productions (Teatrul Stela Popescu's) are the ones whose links
leave `teatrulmetropolis.ro` entirely — so they have no detail page here to
read, and they are precisely the two mystage lists. **18 of 18 showings now
carry a price**, verified against the live site.

**The theatre's own pages: a `follow()` hop, one per distinct production.**
`<span class="show-pret">` sits in the same `show-*` class family as the
programme rows' own fields. One request per production rather than per
showing, so Liber Volatilium's two nights cost one fetch and share one price;
capped at `MAX_DETAILS` so a markup change can't turn one venue into a hundred
requests. The theatre is not consistent with itself about how it writes a
price — `84,24 lei`, `69,12` with no unit, `49.68 lei` with a **dot** — so
`parseDetailPrice` takes comma and dot alike and treats zero or free text as
no price rather than a free show.

**mystage: an optional second request, read through the existing reader.**
`mystageEvents`/`mystageTicketing` were lifted out of `mystage.js` rather than
copied into `metropolis.js`, so the §9.47 rule — trust the seating map, never
the `isAvailable` flag — has exactly one implementation whichever role mystage
is playing.

**Two deliberate restraints, both about being wrong in the recoverable
direction:**

- **mystage never overrides the programme's own ticket state**, only fills it
  where the row said nothing. It sells those two nights, but nothing
  establishes that its allocation is the whole house, so zero seats there
  would not prove a sell-out. The errors are not symmetrical: a wrong "sold
  out" greys out Keep and quietly removes a show you could still have seen,
  while a wrong "tickets" costs one click to discover.
- **An enrichment source must never be able to take its venue down.** The
  secondary request is marked `optional`, and `scanVenue` now excludes
  optional pages from both the "did anything fail" check and §9.61's
  "is this readable anyway" check. mystage having a bad afternoon costs two
  prices, not the programme — the second exclusion was a real bug the test
  caught: an optional page that came back empty vetoed the salvage of a main
  page that had arrived whole. ARCUB's own secondary inherits the same
  protection.

`npm test`, `npm run typecheck` and `npx eslint` all pass. Verified live: 18/18
priced, the two mystage prices (87.17, 75.95) landing on exactly the two
showings with no detail page of their own.

### 9.63 Watching a sold-out show, and knowing when it comes back (2026-09-02)

Asked for: *"for the sold out events I want to track those more closely for a
possible return. If they return and new events with same or close names and
locations and categories are uncovered by a future scan, I want that
highlighted"* — then, choosing between an automatic rule and an explicit one:
watch **only shows I mark**, the button called plainly **Watch**, plus *"I
would need to be able to filter the Sold Out events somehow and check what's on
the watch list, easily."*

**What was already there, and what genuinely wasn't.** A sold-out night that
goes back on sale was *already* reported — the same key, `sold-out` →
`open`, is `tickets-opened`. Three things were missing:

1. A **new date** for that production carries a key nothing has ever seen, so
   it arrived as an anonymous `new-event` among fifty others.
2. Once the sold-out date **passed**, the production left the snapshot
   entirely and nothing remembered you had wanted it.
3. The sold-out card was a **dead end** — a disabled Keep and a shrug.

**A watch is held on the production, not the showing.** `productionId`
(`venue::title`, lowercased) is the identity that survives a date change, so
`toSnapshot` now carries `production` alongside the showing's own fields and
`diff` takes a `watching` set. When a watched production reappears — new key
or old key back on sale — the change is emitted as `returned` **instead of**
the kind it would otherwise have had, rather than as a second row: one thing
happened, and "the show you wanted is back" is the more useful way to say it.
`returned` sorts above everything else and gets the filled accent chip.

That is a deliberately narrower reading of "same or close names" than the
request allows. Fuzzy matching across near-titles was the alternative, and it
buys its extra recall with false positives on a venue that runs *Hamlet* and
*Hamlet — matineu* as different productions. Marking the show yourself makes
the match exact and the report trustworthy. (`productionId` only lowercases
and does not fold diacritics — so a source that starts writing `Speranțe` as
`Sperante` would look like a different production. That is a latent bug shared
with the rest of the app, noted rather than fixed here.)

**Finding them again — a facet, not a chip.** Sold out and Watching cut
*across* the type/venue/hall chain rather than narrowing within it, so putting
them in that chain would break the one rule §9.60 established (a level is
scoped by its parents and nothing else). They sit below it as a small row —
Everything / Sold out *n* / Watching *n* — and compose with whatever the
cascade and search already chose.

**The Watching view has to answer for what is not there.** A watch earns its
keep exactly when the production has dropped out of the programme, and a
filter over the programme can only ever show you nothing. So Watching also
renders **"Watching · nothing listed yet"** above the list, built from the
watchlist itself: what you marked, where, and the night you missed. It is
computed against the *whole* scan rather than the filtered view — a production
hidden by an active venue filter is still listed, and saying "nothing listed
yet" about it would be a lie the filter caused.

**Storage, and one thing deliberately left alone.** The watchlist is
`marquee_watchlist` in localStorage — `{ title, venue, watchedAt, missedDate }`
per productionId, enough to render a row for a production that has vanished
from every venue. Which means **notifications behave exactly as before**: the
scheduled check and the service worker have no watchlist to consult, so a
return still emails and notifies as `tickets-opened` or `new-event`. The
server's `diff` carries the same `watching` parameter and the same branch — it
can simply never be passed one. That keeps the two copies of the diff the same
function, which is the one thing `api/_lib/marquee/diff.js`'s header asks for.

`npm test`, `npm run typecheck` and `npx eslint` all pass.

### 9.64 The watchlist, audited (2026-09-02)

Asked for a pass over §9.63 end to end. Seven findings, all shipped together;
none of them was in the diff logic, which is worth noting on its own — every
one was in the seam between the new feature and something that already
existed.

**1. A watch you could never call off.** The Watch button lives in the
sold-out branch of the card, and a watch outlives the sell-out that started
it. So a production that came *back* rendered the Keep branch, with no way to
stop watching — and being listed, it never appeared in "nothing listed yet"
either. The mark was permanent, and every future date of it kept reporting as
a return. The card now carries a "eye Watching" toggle beside Keep whenever
the production is watched.

**2. "Hide sold out" made the Sold out facet a dead button.** That preference
is applied to `pool`, upstream of everything; with it on, the facet read 0 and
showed nothing, and Watching lost every card still sold out — which is most of
what a watchlist holds. A standing preference and an explicit press are the
same person disagreeing with themselves, so the press wins: `hideSoldOut` is
now `prefs.hideSoldOut && statusFilter === null`.

**3. "Clear all filters" didn't clear the facet.** The cascade's root crumb
says exactly that, and the facet is a filter. Pressing it cleared the chain
and left you looking at the same short list.

**4. The facets could take away their own undo.** They rendered only when
something was on screen, so pressing Sold out with nothing sold out removed
the control you needed to undo it. Now they also render whenever a facet is
active.

**5. An empty view blamed the wrong thing.** With a facet on, "Nothing upcoming
at any of your venues right now" is false — there is plenty on, none of it
sold out. It sent you looking for a failed check instead of at the button you
pressed. `emptyMessage` answers the facet first.

**6. The waiting list ignored the cascade.** §9.63 argued the "nothing listed
yet" group must be computed against the whole scan, and that is still right —
but it conflated two questions. Whether a production is *listed* is a fact
about the scan; which rows to *show* is a question about scope. Browsing one
venue surfaced watches held at another. Now: listed-ness from the whole scan,
display scoped by the active venue or type, and by the search box. A venue
since removed has no category to test and is shown rather than hidden — an
unreachable row is a watch you can never call off (see 1).

**7. Counts that changed the moment you pressed them.** `soldOutCount` was
counted off the sold-out-filtered pool, and `watchedCount` off the whole
watchlist regardless of scope. Both now come from `facetScope` — the same
scope, with the preference the facet overrides already lifted — so each number
is what pressing it would actually show.

Two smaller things found in the same pass: `.date--changed-returned` had no
styling at all, so the one date you actually asked about was the only one to
lose its highlight (`returned` REPLACES the kind it would have had); and
`CARD_CHANGE_ORDER` never listed `returned`, which worked only because
`indexOf` returns -1 and -1 sorts first. Both fixed properly. The card chip
also now reads **back** rather than the strip's full sentence —
`CHANGE_CHIP_LABEL` — because a chip sits beside "sold out" and "tickets" and
has to keep their shape.

`npm test`, `npm run typecheck` and `npx eslint` all pass; verified at 390px in
both themes.

**Not changed, deliberately:** the watchlist is uncapped. Every other stored
list here has a bound, but this one is hand-curated a show at a time and
prunes itself the moment you press Stop watching — a cap would only ever fire
on someone using the feature exactly as intended.

### 9.65 One facet per state a card can be in (2026-09-02)

Asked for: a **Kept** filter, "and any other which would be useful for
completeness". Completeness is the useful word — the honest answer is the set
of states a card can actually be in, so the row is now:

**Everything · Changed · On sale · Sold out · Kept · Watching · Ignored**

Three of those are the venue's business (changed since the last check, on
sale, sold out) and three are yours (kept, watched, ignored), which is also
the order they are drawn in.

**Two that earn their place beyond the ask.** *Changed* answers "just show me
what this check turned up" against the programme itself rather than through
the strip at the top — the strip lists showings, this lists the cards.
*Ignored* is the only way to see what you dismissed without going into
Settings and turning "show ignored" on, which then applies to every view until
you turn it off again; as a facet it lasts exactly as long as you're looking.

**The facets are a table now** ([`facets.js`](src/marquee/facets.js)), not a
chain of `if`s. Each entry carries three things:

- `test` — what belongs in it.
- `lifts` — which of Settings' "hide this" preferences it switches off. §9.64
  found this for Sold out; it generalises: **Kept has to show kept runs even
  with "hide what I've kept" on**, or the button does nothing at all for the
  one person whose settings make it worth pressing. The exception is
  `hideIgnored`, lifted by **Ignored alone** — ignoring is a decision about
  that show, not a display preference, so a question about ticket state must
  not quietly undo it.
- `empty` — what to say when it selects nothing, beside the rule that selects
  it, so a new facet cannot ship with the wrong explanation.

`applyFacet` is the single definition of what a facet shows, used for both the
list on screen and the number on the chip — which is what makes §9.64's
seventh finding structurally impossible to reintroduce rather than merely
fixed once.

**Every facet is always drawn, including at 0** — the same rule the cascade
keeps: a venue reading 0 is a real answer ("watched, nothing on"), and so is
Kept reading 0. The row got the cascade's own layout to go with it: the label
in a grid gutter, only the chips scrolling, so "SHOW" stays put instead of
sliding out of view — which with seven chips it otherwise always would (the
same fix, and the same reason, as §9.60's).

One number is not just a filtered length: **Watching adds the shows with no
date anywhere**, which live above the programme rather than in it and are the
whole reason the watchlist exists.

`npm test`, `npm run typecheck` and `npx eslint` all pass; verified at 390px in
both themes, including the row scrolled to its end.

### 9.66 Notes is user-facing, again (2026-09-02)

Caught from a screenshot of the Venues tab: ARCUB's card was showing "Reads
its own per-event category tag (.tags on the listing), not a single default
for the whole venue. See MARQUEE.md §9.56" as its `Notes`. Teatrul Metropolis
had the same thing — a paragraph about its SPA ticketing app, the WordPress
fallback, the HTTP 500 bug, and the mystage.ro price join. Both cleared in
Notion.

This is §9.10 again, on two venues added since: `Notes` is "anything you want
to remember about this venue," and the app shows it to the user verbatim —
whatever gets typed into it while adding or editing a venue ends up on
screen, unfiltered. §9.10 fixed the four venues it found; nothing changed
about how a venue gets added, so the same slip was free to happen again on
the next two. §1b's checklist now has its own line for this (item 9), so it's
checked at the point a venue is added rather than caught later from a
screenshot.

### 9.67 Apollo111 Cinema — a fourteenth venue, no code (2026-09-02)

Added at `apollo111.eventbook.ro/hall/apollo111-cinema` — the `eventbook`
adapter already reads this shape, so this was a Notion row, not a change:
`Adapter: eventbook`, `Adapter Config: apollo111-cinema`, `Category Default:
movie`, `Area: centru`. Verified live: 5 real showings, each with a title,
time, price and poster; the two `Apollo111 Cinema Pass` carnet rows dropped
correctly (no date, same as every other eventbook hall's carnet rows).

Two things worth recording rather than assuming:

- **The venue's own subdomain and the bare `eventbook.ro/hall/…` URL serve
  byte-identical programme content** — confirmed by diffing both fetches.
  `matchAdapter`'s subdomain-suffix check (`hostMatches`) already resolves
  `apollo111.eventbook.ro` to the `eventbook` host pattern, and the adapter's
  own pagination always targets `eventbook.ro` regardless of which host the
  venue's `Programme URL` uses — so this one row didn't even need the
  subdomain question answered differently than any other eventbook venue.
- **Apollo111 also runs a theatre/club side** (`apollo111.ro/parties/`,
  `/teatru/`) on a different site entirely, deliberately not added — asked
  for explicitly: the cinema only.

### 9.68 "Tickets on sale" meant one seat (2026-09-07)

**Reported from a phone**, against a Familia Addams card at Teatrul Excelsior:
*"This says tickets on sale, has just been updated, but no tickets exist."*
Then the same for Mickey Mouse trebuie să plece, two cards down.

**Both cards were right, and both were useless.** Checked against the venue's
own ticketing back-end rather than its page text:

| Showing | The site's button | Free | Sold | Held in carts |
|---|---|---|---|---|
| Familia Addams, 8 Sept 19:00 | Alege locurile | **1** | 175 | 4 |
| Familia Addams, 9 Sept 19:00 | Sold out | 0 | 174 | 6 |
| Mickey Mouse, 10 Sept 17:00 | Alege locurile | **2** | 31 | 3 |
| Mickey Mouse, 10/11 Sept ×3 | Sold out | 0 | 32 | 4 |

One seat out of 180; two out of 36. §9.51's reader was doing exactly its job —
and its job was to copy a boolean. `select-method-button` renders identically
for one returned ticket and for a full house, so a night that sold out, had a
single seat released, and flipped back produced a genuine `tickets-opened`
change, a "TICKETS ON SALE" chip, and a tap through to nothing. The signal was
true and the message was wrong, which is worse than a broken parser: nothing
looks like it needs fixing.

**The number exists and is public.** The ticketsys plugin Excelsior runs
answers `POST /spring/web/section/eventInstance/new` with a whole seat map,
per-seat status included, for any event-instance id — and each showing's id is
already in the detail page this adapter fetches anyway, as `<input
type="hidden" id="eiId">`, ~550 bytes above its own date header. So the count
is one request per buyable showing, on top of a hop that already runs. This
also settles what the Open list below called "Excelsior's prices need a third
hop": the same response carries `pcds`, the price categories. Deliberately not
taken in this change — it would alter what a Wanderlist save writes, which is
a separate decision from correcting a misleading label.

**A third hop, and a third rung of the ladder for it.** `scan.js` gained two
small capabilities, both opt-in and both used by exactly one adapter:

- **`request.method` / `request.body`**, so a GET-only pipeline can make the
  one POST this needs, and **`request.tag`**, carried through `fetchOne` onto
  the page. The tag is load-bearing: every seat request goes to the same URL
  and the response carries no id of its own, so nothing else could keep one
  showing's seats off another's card.
- **`adapter.enrich(pages)`**, run after `follow`, for a question that can
  only be asked once the second hop has answered — which showings are on sale
  is a fact of the detail pages `follow` just fetched. It is defended as an
  enrichment, not a source: it runs *after* every health decision, a page that
  fails is dropped, and an adapter that throws in there loses its counts
  rather than its venue. `marquee-adapters.test.js` pins that with a 503 from
  the ticketing API — the venue still reports `ok` with all 6 events, just
  with no numbers.

**What the reader does with it.** `enrich()` asks only about showings the
detail page itself called open (a sold-out night's state already says
everything, which is what keeps the hop small: 10 requests for Excelsior's
whole 120-day programme, ~4s), and `freeSeats()` counts only status `0`.
A seat sitting in someone else's basket (`20`, `40`) is not one you can have,
and counting it would recreate the exact overcount this exists to fix.

Three distinctions the code holds and the wording follows:

1. **Null is not zero.** Null is "we didn't measure"; 0 is "the button is up
   and the house is gone". Both are real answers and neither is rounded into
   the other. A count is attached only to a state the *detail page* called
   open — pairing a live number with the listing's static column (§9.51 again)
   would read far more confident than either half deserves.
2. **A partial total is worse than none.** `production.seatsLeft` sums the
   open nights only when every one of them reported; one unknown night and the
   whole thing goes null. The error would always be in the same direction, and
   this label exists to warn, never to reassure.
3. **A big number is not news.** `formatSeatsLeft` says nothing above 10
   (`SEATS_SCARCE`) — generous for a 36-seat studio, stingy for a 500-seat
   house, which is the right way round: what matters is how many tickets
   exist, not what fraction of the room they are. "175 seats left" is noise;
   "1 seat left" changes what you do.

**Where it shows.** The scarce count *replaces* the "tickets" chip — and,
unlike that chip, is **not** suppressed next to "tickets on sale". The two
together are the whole point: "on sale" is what the venue's button says, "1
seat left" is what it means. Each date button carries its own (`· 2 left`),
because a run's nights differ, which is what lets the card's own figure be a
sum. Asked for explicitly: **one ticket left is still worth showing, said in
those words** — so the change fires as it always did, and gets qualified
rather than suppressed. Same qualifier on the poster tile's band, in the
"what changed" strip, in the push notification and in the evening email, so
no surface says "on sale" where another says "1 seat left".

The two duplications this adds are both deliberate and both pinned by a test:
`seatsNote` in `api/_lib/marquee/shared.js` (api/_lib stays self-contained
from src/, as `CATEGORIES` already does) and the worker's ES5 copy in
`public/marquee-sw.js`, which `notify.sw.test.js` now runs against the same
cases as the module's.

**Verified live**, not only against fixtures: a real `scanVenue` over
teatrul-excelsior.ro returns `1` for Familia Addams' 8 Sept, `2` for Mickey
Mouse's 10 Sept matinée, and null for every sold-out night — the same numbers
counted by hand off the seat map above.

**One thing worth recording that this didn't fix.** Excelsior's listing calls
Mickey Mouse's hall `SPECTACOL ITINERANT` and its detail page calls it `Sala
Studio`, so the same production files under two hall names in the cascade.
That is the venue's own inconsistency, not a parsing error, and picking a
winner between two things the site genuinely says is a bigger decision than it
looks.

### 9.69 A "Free" facet (2026-09-07)

Asked for against an eventbook listing — [BSFF 2026's *Film
românesc*](https://eventbook.ro/film/bilete-bsff-2026-film-romanesc?hall=cinema-muzeul-taranului-studio-horia-bernea)
— and placed, as asked, immediately before `Ignored`: last of the facts about
the venue's own listing, before the three marks that are yours.

**The whole design is in one distinction: free is not the same as unpriced.**
Several sources publish no price at all (Filarmonica's Oveit feed, most of
Metropolis), and a facet that swept those in would select half the programme
and mean nothing. So `p.free` (programme.js) is the strict reading — **every
price published for the run is 0, and at least one was published**. That is
also deliberately stricter than `p.price === 0`, which takes the first priced
showing and would call a run free on the strength of one gratis night among
paid ones; both readings are pinned by their own test.

What the venue actually prints for one of these is `0 lei (Acces pe bază de
bilet cu valoare 0)` — free entry, ticket still required — which is why the
chip's title says a ticket may still be needed rather than promising you can
walk in.

Nothing is lifted (`lifts: {}`). Free says what a run costs, not what you did
about it or whether it is still going, so a free run you have hidden stays
hidden — same reasoning as `On sale`, and the opposite of `Kept`, where the
press has to override the preference or the button does nothing (§9.64).

**Verified live** against `cinema-muzeul-taranului-studio-horia-bernea`: 32
productions, 4 free — the linked *Film românesc*, two Tibo Pinsard
masterclasses and a traditional-music concert — with the hall's `Festival
Pass` (190 lei) and every 30-40 lei screening correctly left out.

### 9.70 A heading is not a title (2026-09-12)

Reported from the app: *Recital cameral* showed as one card spanning four dates
— 29 Sept, 3 Oct, 28 Oct, 31 Oct — with Martha Argerich's poster and a 150 lei
price. They are four unrelated concerts, and the 3 October one is a wind quintet
at 70 lei.

The cause is one line, and it had been right until this venue arrived.
`productionId` (programme.js) is `venue + title`, on the assumption that the
title identifies the show. **Filarmonica prints a programme CATEGORY where every
other venue prints a name**: four separate concerts this autumn are all headed
*Recital cameral*, two more *Stagiunea de marți seara*, two *Recital vocal*. So
the grouping that usefully folds a fortnight of *Tomcat* into one card also
folds a season of unrelated concerts into one — and then, because a production
takes its poster, price and link from whichever showing carried them first
(`??=`), the survivor wears the first concert's face. It doesn't merely crowd
them together; it says false things about the other three.

**The first attempt fixed the wrong adapter.** `filarmonica.js` is the obvious
place to look and the wrong one: the app reads this venue through **Oveit**
(§9.7, and the source table in §3 says so outright — the Strapi feed 403s every
non-browser client). The tell was in the screenshot all along: the card's hall
read `Ateneul Roman / sala mare`, Oveit's free-typed spelling, where the Strapi
reader would have produced `Ateneul Român · Sala Mare`. **Check which reader a
venue actually uses before fixing what it shows** — the adapter named after the
venue may not be the one running.

**Fixed per-adapter, not globally.** `makeEvent` takes an optional
**`productionKey`** (shared.js), null everywhere else, and `productionId` uses
it in the title's place when present — so every other venue keeps grouping by
title exactly as before.

What that key is derived from is a per-source judgement, and the two readers for
this venue reach it differently:

- **`oveit.js` keys on the POSTER**, not on the row id. Each Oveit row is one
  ticketed night, so an id-keyed identity would split any vendor selling a
  genuine multi-night run as one event per night — precisely the case grouping
  exists for. Artwork tracks the programme instead: across Filarmonica's whole
  season no two concerts share a cover (each gets its own upload, down to the
  `-2`/`-3` variants of a series template), while a run repeated across nights
  is one poster reused. A coverless row keys to null and falls back to title
  grouping — silence is not evidence that two nights are different concerts.
- **`filarmonica.js` (Strapi, still unreachable) keys on the PROGRAMME TEXT**,
  falling back to the poster and then the slug. That feed carries descriptions,
  and it needs them: its own fixture holds two *Concert vocal-simfonic* rows on
  1 and 2 October with different slugs, identical descriptions and the same
  poster — one programme played on consecutive evenings, which a slug-keyed
  identity would have split.

Either way the key travels as a **digest** (`digest`, FNV-1a 32-bit, shared.js)
rather than the text: the honest discriminator is long and this field rides in
every scan payload. Truncating the source instead would collide exactly where it
matters — Filarmonica's programmes routinely open with the same several words
("Deschiderea Stagiunii…").

**Verified against the live Oveit feed**, all three pages captured on
2026-09-12 and saved as `oveit-season-p{1,2,3}.json`: 19 events. Before, 14
cards — the four-date *Recital cameral* at 150 lei under the Argerich poster,
exactly as reported, plus the two doubled-up pairs. After, 19 cards, each with
its own poster, price and link, and nothing over-split: this season contains no
genuine multi-night run, and the poster-keyed grouping of one is pinned by its
own test.

**`eventKey` is untouched**, deliberately. Identity per showing is still
venue:date:title, so this changes no diff and produces no one-off wave of
phantom "new" rows. What it does reset is anything keyed on the production id —
a watch or an ignore held on a Filarmonica card — which is the correct
consequence of deciding those cards were never one production.

One follow-on in the client: `handleOpenChange` (App.jsx) rebuilt the scroll
target from `venue + title`, which no longer finds the card. The snapshot
already records the right id (`toSnapshot`'s `production`), so the change row
now uses it, falling back to the old derivation for snapshots written before
this.

**The cards still all read "Recital cameral".** Each now carries its own poster,
price, date and link, but the heading is the only title Oveit carries, and the
Strapi feed's first description line is a season label ("Deschiderea Stagiunii
2026-2027") as often as it is a name — composing a title out of either would be
guessing. A subtitle line on the card would be the honest fix, and it is a
change to every venue's card, so it waits for a decision rather than riding
along with this one.

### 9.71 Counting the seats Oveit won't tell us about (2026-09-12)

Reported with a screenshot of Oveit's own seat picker: *Recital cameral*,
29 September, both ticket categories marked **Stoc epuizat**, while Marquee
showed it as on sale at 150 lei. The card was not wrong by accident — this
reader had never been able to say sold out. Oveit's vendor feed carries a
price and nothing else about availability, and §9.7 chose silence over
inventing a state from that silence.

**The buyer's own seat picker knows, and it learns from three public
endpoints.** Filarmonica sells through a seats.io chart, and the widget on
oveit.com reads, unauthenticated:

| | what it gives |
|---|---|
| `rendering-info?event_key=E652` | the chart key and drawing version, the category list, and what this event withheld from sale |
| `charts/<chartKey>/published/<ver>` | the hall: every seat, its label, its category |
| `events/object-statuses?event_key=E652` | the seats that are not free |

Free seats are then arithmetic — the hall, minus what was withheld, minus what
is gone — and `api/_lib/marquee/seatsio.js` does exactly that and nothing else.
No login, no token, no scraping of a rendered page: the same three GETs the
seat picker makes before it draws.

Four things had to be got right, each of which could have made the count a
confident lie:

- **Count only what a buyer can pick.** (**Incomplete — see §9.83:** the
  category had to come from the EVENT's own map, not the chart drawing, and
  reading the drawing alone later reported this very concert as having 15 seats
  left.) The 29 September recital put 192 seats
  of a 794-seat hall on sale — Categoria 2 and 3 only. Counting Categoria 1 and
  the Protocol seats (the house's own, never sold) would have reported a
  sold-out concert as two-thirds empty. The buyable set is the seats.io
  categories the event's own public ticket types map to (`seatsCategoryKey`).
- **The label join is load-bearing.** The statuses feed names seats and nothing
  else. Ateneul Român's big hall labels no rows (they arrive as `?`) so its
  seats are `Centru-43`; the small hall labels them, so its are
  `Sala mică-4-26`. A wrong join matches nothing, and a hall where nothing
  matches reads as a hall where **nothing is taken** — failure in the one
  direction that matters. So `countFree` checks the join rather than trusting
  it: a single status label absent from the drawing voids the whole count. All
  19 concerts of the live season matched, 764 of 764 labels on the sold-out one.
- **`forSale` is a blacklist or a whitelist** depending on its own flag, and an
  empty list means the whole hall. The sold-out recital withheld 24 seats.
- **A released seat is free again.** The feed reports movement in both
  directions, so a row can say `status: free`; only genuinely gone seats count
  as taken, held-for-checkout included.

**The responses are byte-shifted, not encrypted** — `application/vnd.seatsio`
is the JSON with every byte raised by one constant 0-63, which the renderer
subtracts back. `decode` reads the shift off the first byte instead of
hardcoding today's 29, so a change of constant costs nothing. Nothing about
this is a credential and nothing is bypassed; it is an encoding, and treating
it as one keeps the reader honest about what it is doing.

**`enrich` now runs in rounds** (scan.js, capped at 3). Excelsior's seat hop
needed one: which showings are on sale is a fact of pages already fetched.
This one needs two, because a chart can only be asked for once the event's own
answer has named it — and naming it per chart rather than per concert is what
makes Ateneul Român's big hall one 240 KB fetch for a dozen concerts instead of
a dozen. An adapter that answers the same way every round (Excelsior does; it
has no idea a second round happened) is filtered by request signature rather
than being made to recognise its own answers.

Cost, measured on the live season: **41 requests, ~1.4 MB, ~8s** added to one
venue's scan, for 19 concerts and 3 distinct halls. Bounded by a 60-day
horizon — "last tickets" is a fact about a night you could still go to, and a
concert next spring costs the same two requests for nothing — and by the same
24-lookup ceiling `excelsior.js` uses, for the same reason: this hop runs
inside Wanderlist's evening cron.

**No client change was needed**, which is the part worth noticing. `seatsLeft`
and a measured `sold-out` are the model §9.68 already built for Excelsior:
`formatSeatsLeft` shows a chip only at 10 or fewer, so a concert with 490 free
says nothing new, one with 6 says "6 left", and the 29 September recital now
says sold out. The plumbing was waiting for a second venue that could count.

**Verified live** end to end through `scanVenue`: 19 events, 29 September
`sold-out`, every other concert carrying a count, and the 25 November one
`null` — past the horizon, unknown rather than assumed. Fixtures are the real
small-hall chart, statuses and rendering-info captured the same day (base64 of
the wire bytes, since the shift is exactly what `decode` exists for).

**What could still break it, honestly:** seats.io owes us nothing. The
endpoints are public but undocumented for this use, the shift constant is
theirs to change, and a chart whose labels stop lining up voids its own count
by design. Every one of those failures lands on `seatsLeft: null` and a
showing that reads exactly as it did before any of this — the same defence
`enrich` has had since §9.68.

### 9.72 A count you have is worth printing (2026-09-12)

Reported the evening §9.71 shipped: sold-out concerts were marked, and no card
showed a seat count. The natural reading is that the counts came back null in
production — and the natural reading is wrong in an instructive way. **A
sold-out mark can only come FROM a completed count** (`oveit.js` sets it when
free is zero), so the very thing that looked like the feature half-working was
proof the whole chain ran. A re-scan confirmed it: every concert inside the
horizon carried a number, and one had moved by two seats since the morning.

What swallowed them was `SEATS_SCARCE = 10` in `format.js`. `formatSeatsLeft`
returned **null above ten**, and every caller treats null as "nothing to say",
so a 736-seat hall with 184 seats left rendered the plain `tickets` chip — the
app knew exactly how full the Ateneu was and said nothing.

That threshold was not a mistake, it was a rule that aged. Written for §9.68,
when Excelsior's studio was the only house being counted, its reasoning was
sound: *"175 seats left" tells you nothing you wouldn't assume from the buy
button.* True of a theatre with ten shows and a 36-seat studio. False the moment
a second venue counted a hall where **every** night sits above the line, since
the alternative to a big number there is not a smaller number, it is silence.

**So the threshold stopped deciding whether the count appears and started
deciding how it looks.**

- `formatSeatsLeft` returns a label for any count it is given, and null only
  for an unknown one. The card prints what the reader measured.
- `seatsAreScarce(free, total)` is the new warning test, and it is two tests:
  ten or fewer absolutely, **or** a seventh (15%) of the seats that were on
  sale. Ten is generous for a studio and stingy for the Ateneu, which is why a
  share sits beside it — 40 left in the big hall is 5% of the room and means
  what 6 left means in a studio. Either is enough.
- The chip carries `chip--seats` (outlined, like the `tickets` chip it replaces
  and whose claim it strictly extends) or `chip--scarce` (filled warning, as
  before). The tile band works the same way.
- `seatsTotal` rides alongside `seatsLeft` from `makeEvent` through
  `toProductions` (summed under the same all-or-nothing rule) so the share is
  computable at all. It is null wherever the count is, and null wherever the
  reader counted what is left without counting the hall — Excelsior, which
  keeps the absolute test alone and behaves exactly as it did.

**Notifications deliberately did NOT follow.** A card is read on purpose; a
push notification is read in passing, and "Bach 2.0 — tickets on sale, 581
seats left" is the line that teaches you to swipe them away. `notify.js` and
the service worker's ES5 mirror both name a count only when it is scarce, now
by the same two-part test — `notify.sw.test.js` runs both sides against the
same cases, including the share one, so they cannot drift.

**The horizon moved too, for a reason worth naming.** §9.71 only looked 60 days
ahead, on the same "last tickets is about a night you could still go to"
reasoning. Once every card prints its count, a 60-day cut leaves one concert in
the middle of a season with no number and no explanation, which reads as a bug
rather than as a saving. It now matches the programme's own 120-day horizon,
and `MAX_SEAT_LOOKUPS` — 24, soonest first, so the cap drops the far end of the
season — is what actually bounds the hop.

**Verified live**, the whole way through `scanVenue` and `toProductions` to the
label each card would render: 19 concerts, 18 counted (`490 of 736`,
`184 of 754`, `76 of 78`), the 29 September recital sold out, and the November
one that used to fall off the horizon now counted with the rest. Nothing today
is scarce enough to wear the warning colour, which is itself the honest answer
— and the scarce path is pinned by its own tests rather than by waiting for a
concert to sell out.

### 9.73 Seat counts everywhere the source actually has them (2026-09-12)

Asked after Filarmonica started counting: can the other venues do the same?
Every ticketing source behind an active venue was checked live rather than
guessed at. Two could, one of them without a single extra request, and two
could not for reasons worth writing down so nobody re-derives them.

| Source | Venues | Seat count? |
|---|---|---|
| **mystage.ro** | Teatrul Unteatru | **Yes — it was already in hand.** `seating[].available` AND `seating[].total`, per category, in the `__NEXT_DATA__` this reader has parsed since §9.20 |
| **iabilet.ro** | Cinema Europa | **Yes, as a warning.** A low-stock line on the tariff row: "Mai sunt doar 4 bilete disponibile" |
| **bilet.ro** | Teatrul Național | **No.** Every TNB event sits behind a Queue-it waiting room; reading availability would mean getting past a queue, which this app will not do |
| **bilete.teatrulmetropolis.ro** | Teatrul Metropolis | **No.** Its own API (`/api/shop/shows`) answers 400 to anything without a session of its own |
| eventbook.ro, tickets.expirat.org, teatrul-odeon.ro | the cinemas, Expirat, Odeon | **No.** Nothing in the pages this app fetches, and eventbook's `/performance/<id>/seats` returned an empty array for every screening checked |

**mystage was the quiet one: the count had been sitting in the parse since
§9.47.** That section read the seating map to fix ticket state — `isAvailable`
being useless — and summed `available` to decide open vs sold out. The number
it summed was never reported. So this is four lines, and the interesting work is
in what gets counted:

- **Only categories with a price of their own.** A priceless category is the
  same not-on-sale allocation §9.47 caught reading `true` with nothing behind
  it; counting its seats would report a house fuller or emptier than the one
  being sold. MASS, still in the fixture, is that case: 64 seats, no price,
  `seatsLeft: null` — not on sale, not an empty house.
- **`mystageTicketing` is now the only copy of the rule.** `parse` had its own
  identical inline version; both readers of that map now go through the helper
  so they cannot drift on what it means.
- **Metropolis gets no count from it, deliberately** — and this is the same
  asymmetry §9.62 settled for ticket state. mystage sells two Metropolis
  co-productions, but nothing establishes that its allocation is the whole
  room, so "12 left" there could mean twelve of mystage's twelve with a hundred
  unsold at the theatre's own box office. Unteatru is different in the one way
  that matters: mystage IS its box office, so the map is the house.

**iabilet is a warning, not an inventory**, and the reader says only what the
site says. The line appears on a tariff row when stock runs low; silence means
"more than iabilet bothers to warn about", which is not a number. Two rules
keep that honest:

- **Every open tariff must carry a line**, or the showing stays uncounted. One
  silent tier says nothing about how many it has.
- **The largest line wins, never the sum.** Where two tariffs of one showing
  both run low they print the SAME number — Cinema Europa's weekend pass said
  "4" on its full-price and reduced rows alike, one pool counted twice — and
  adding them would invent tickets. If the tiers really did hold separate
  allocations the maximum under-counts, which is the tolerable direction for a
  label that exists to warn rather than to reassure.

No `seatsTotal` from iabilet: it says how few are left and never how big the
room was, so the card falls back to the absolute scarcity test — right for a
notice printed only when the number is already small.

**Verified live.** Unteatru through `scanVenue`: ten showings, seven counted
(`16/80` for Bug, `17/80` for Domnișoara Iulia, `53/80` for the concert), and
the three mystage is not yet selling correctly uncounted. Cinema Europa: 19
screenings, none low enough today for iabilet to warn — a clean zero, which is
the honest reading and not a broken parser. The notice parser itself was run
against a live iabilet row fetched the same evening ("Premium", 8 left) and
against the one already sitting unnoticed in the saved bundle fixture ("Mai
sunt doar 2 bilete disponibile", on a weekend pass this reader drops).

**What this leaves.** Counts now come from four venues by three different
routes — Excelsior's own ticketing (§9.68), Filarmonica's seats.io chart
(§9.71), Unteatru's embedded map, Cinema Europa's low-stock line — and every
one of them lands in the same `seatsLeft`/`seatsTotal` pair, so the card, the
tile, the change strip and the notification needed no work at all.

### 9.74 A run's seat count is one night's, not every night's added up (2026-09-13)

Reported from production, of Excelsior: *Două ore cu pauză*, two dates, a chip
reading **119 seats left**, and underneath it the two buttons it was made of —
**9 left** on Sunday, **110 left** at the end of October. *Muzici și faze* did
the same with four: a 534 nobody asked for, over 144 + 87 + 163 + 140.

Two things wrong, and the second is the serious one:

1. **The repeat.** The card said the same thing twice, once correctly per night
   and once as arithmetic on top. Since §9.72 every counted night carries its
   own number on its own button, so the summed chip stopped being a summary and
   became a duplicate.
2. **A sum is the one arithmetic nobody can use.** You cannot buy a seat spread
   across two nights. Worse, it reads as reassurance exactly when it should not:
   119 looks roomy, and one of those nights had nine seats left. The urgent fact
   was in the card and invisible.

**So `seatsLeft` on a production is now the tightest night still on sale**, with
`seatsTotal` that night's own hall (not a fleet of halls added together) and a
new `seatsDate` naming it. The card then says less rather than more:

| | before | now |
|---|---|---|
| One date | `166 seats left` | unchanged |
| Several, none tight | `534 seats left` | no seats chip — plain `tickets`, with every night's number on its own button |
| Several, one tight | `119 seats left` | `9 left Sun, 27 Sept` in the warning colour |

The tile follows the same rule for the same reason, and has no date list to fall
back on, so a roomy multi-night run there simply reads `Tickets`.

**The all-or-nothing rule went with the sum, and that is a gain.** A total needs
every night counted or it under-reports; "9 left on Sunday" is true whatever the
reader knows about October. A night with no count now just does not compete for
tightest, so a run reports something useful where it used to report nothing.

**The per-date marks got their colour back.** With every night printing a number
since §9.72, amber on all of them made a whole run look urgent — "9 left" and
"110 left" in the same warning colour. The number stays on every night; the
colour is now only for the night that earned it.

**Verified in the app**, against the three productions from the report rendered
through the real card: the two-date run leads with `9 LEFT SUN, 27 SEPT` in
amber and marks that night alone below, `Dark Play` (one date) keeps its plain
`166 seats left`, and the four-date run shows `TICKETS` over four quiet
per-night numbers. Excelsior serves this development machine a bot check, so
those numbers are the ones production reported rather than a re-fetch — which is
also why §9.71's live proofs used Filarmonica and Unteatru.

### 9.75 TNB served a bot check, and the reader stopped asking the same question daily (2026-09-15)

Reported from the app, after an ordinary check:

> Teatrul Național București — The site served a bot check instead of the page.
> Nothing is broken here; try again later.

Which is §9.61's `looksLikeBotCheck` doing precisely its job: the status was
honest, nothing was broken, and the venue was not blamed for markup it had not
changed. The question was what to do about it — and first, whose address had
been shown the door.

**Not the reporter's.** Nothing in Marquee fetches a venue from the browser.
`scanClient.js` posts the venue list to `/api/marquee-scan` and every venue
request is made server-side, so the address tnb.ro rate-limited belongs to
Vercel's serverless egress: a shared pool, not attributable to a person, not
delistable by one, and rotating often enough that "try again later" genuinely
works. Worth writing down because the instinct is to assume otherwise, and
because it rules out the whole class of fixes aimed at the wrong machine.

**What was ours was the request count.** TNB is read in two hops — one listing,
then one page per distinct production for its poster, synopsis and price. That
is 61 pages on a normal day, sequential, re-fetched in full on every scan, by a
client whose own User-Agent reads `personal venue watcher; 1 request/day`. The
"Open limits" section below had already named this the first place to look if
TNB started throttling. It was.

**So the pages are read once and remembered** — `detailCache.js`, over the same
Upstash store `serverScan.js` already keeps its scheduled snapshot in. Three
decisions in it are the ones worth defending:

- **The extracted record is stored, never the HTML.** A TNB detail page is
  60-120KB and sixty of them would not fit in one KV value at all. The three
  fields `parse` actually wants out of that page are about a kilobyte. An
  adapter opts in by implementing `extractDetail(page)`, and TNB's is the same
  `detailOf` its own `parse` uses — one definition, so a remembered record and a
  re-read page cannot drift apart. Adapters that don't implement it (eventbook's
  pagination; Excelsior, whose `enrich` hop reads the detail pages themselves and
  so still needs them in hand) take the unchanged path.
- **Expiry is spread, not shared.** A week's TTL alone would have sixty records
  written in one scan expire in one scan — the cache working perfectly six days
  in seven and rebuilding the original 61-request burst on the seventh. Each URL
  carries its own stable offset of up to two further days, hashed from the URL so
  it is the same on every run rather than re-rolled.
- **A failure keeps the last good record, without rejuvenating it.** A bot check
  or a 502 on one production now costs that production nothing visible — its
  poster and price still print — while the record stays due for a re-read.

**And §6's oldest unkept promise is kept.** "Conditional requests
(`If-Modified-Since`) where the server supports them" has been in this document
since the first draft; `fetchOne` had never sent one. It does now, and only where
a 304 has somewhere to land: a detail page whose record is already held.
Deliberately never on a listing page, where the body IS the programme and a 304
would report a venue as broken for the crime of not having changed since
breakfast. That trap has its own test.

Worth being precise about what this buys. A conditional request is still a
request, so the validators are politeness to the origin's bandwidth, not the fix.
The fix is the request never made: eighteen showings across three productions
cost three detail reads cold and none warm.

**Numbers.** A TNB scan drops from ~62 requests to 1 on a warm cache, and to a
handful on the day a few records come due. `npm test` (4415), `npm run typecheck`
and `npx eslint` all pass; the 4397 that existed before this change pass
untouched, which is what establishes that the parse refactor underneath it
changed no behaviour.

**Left undone on purpose.** The first scan after a deploy still reads all 61
pages in one burst, because a cold cache is genuinely cold — spreading THAT
(refreshing the N oldest records per scan rather than everything due) is a
separate change and not this one.

### 9.76 Which venues may remember, and which must not (2026-09-15)

§9.75 built the cache for the venue that needed it. The obvious next question —
"where else does this apply?" — turns out to have a sharper answer than "the
other big ones", because six adapters have a `follow` hop and they are not doing
the same kind of thing at all.

| Adapter | What its extra hop fetches | Cached |
|---|---|---|
| `tnb` | one page per production — poster, synopsis, price | **yes** (§9.75) |
| `metropolis` | one page per production — price | **yes** |
| `arcub` | one page per agenda item — the real prose | **yes** |
| `excelsior` | one page per production — poster **and the `eiId`s `enrich` needs** | no |
| `eventbook` | further pages of the hall's own listing | no |
| `oveit` | further pages of the event feed | no |
| `iabilet` | bundle children whose tariff accordion holds the showings | no |

**The rule, now written at the top of `detailCache.js` and enforced by a
boundary test** in the spirit of `src/ds/boundary.test.js`. The default is
ephemeral; an adapter caches nothing unless it implements `extractDetail`, and
it should only do that when all four hold:

1. **The hop is per production, not per showing.** One page shared by a six-night
   run is worth remembering. A page per night usually means what is being read is
   volatile anyway.
2. **What comes out is a fact about the production** — poster, synopsis, price
   tiers. Never a fact about a showing: ticket state, seats left, availability.
   Those are the reason to check at all, they change hourly, and a stale one is a
   lie told confidently — a remembered "tickets available" sends you to a
   sold-out night. A stale poster is a cosmetic miss; the errors are not
   symmetrical, which is the same asymmetry §9.62's mystage restraint turns on.
3. **The page is not the programme.** eventbook, oveit and iabilet all follow
   pages that ARE more showings. Caching those caches the answer rather than the
   lookup, and the app would report last week's calendar with total confidence.
4. **No later hop reads the page itself.** Excelsior is the instructive
   exclusion, because it looks like a perfect candidate and isn't: its detail
   pages are one per production and fetched for a poster, exactly like TNB's, but
   `enrich` also mines each one for the `eiId` of every open showing and posts a
   live seat lookup per id (§9.68). Skip the fetch and the seat counts go with
   it. A page that decides what to fetch next has to be in hand.

The boundary test asserts the roster in both directions — the three that may,
the four that must not, and that no record any of the three produces carries a
`ticketState`, `seatsLeft`, `date` or `time` key. A fifteenth venue added next
year gets the rule and the test rather than a paragraph nobody reads.

**Caching Metropolis has a second benefit beyond the request count**, and it is
the reason it was worth doing at only ~14 detail pages: this is the venue from
§9.61 that serves its whole programme under an HTTP 500 and shows a bot check to
some networks. Fewer requests into a site already that fragile is worth more per
request than the raw number suggests.

**One thing found while surveying, and fixed.** `arcub.follow` had **no cap** —
alone among the multi-hop readers, all of which slice to a `MAX_DETAIL_PAGES` or
`MAX_DETAILS` precisely so a markup change that starts matching the wrong hrefs
cannot turn one venue into a hundred requests. It now slices to 40, with its own
test. Nothing had gone wrong; the guard every sibling had was simply missing.

`npm test` (4425), `npm run typecheck` and `npx eslint` all pass, and the
adapters' own existing tests pass untouched — which is again what establishes
that the two `parse` refactors changed no behaviour for an uncached scan.

### 9.77 The week strip showed three dots every day (2026-09-15)

Reported from the app, with a screenshot: seven cells, seven identical
three-dot marks, and the observation that it is "almost always three dots
because there are a lot of venues and a lot of events."

Exactly right, and the cause was one line:

```js
const level = count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : 3
```

**Four productions maxed the scale.** With the full venue list watched the
screenshot's own header reads 247 events across seven days — every night is
several times past four, so every night got three dots and the strip conveyed
nothing beyond "not empty". A control that always reads the same is not a
control.

**Raising the constant would not have fixed it,** which is the part worth
recording. The same strip has to work at ~35 productions a night with every
venue showing AND at five or six once the Theatre filter is on — the filters
apply to the strip too, by design (§9.60). Any constant tuned for the first is
wrong for the second, and vice versa. There is no number.

**So the scale is comparative, because the question is.** Nobody reads this
strip to learn an absolute count; they read it to find which nights this week
are the busy ones. Each day is now measured against the **median** of the
week's non-empty days — below 70% reads quiet, above 130% reads busy, the rest
is typical. Median rather than mean so one enormous Saturday can't drag the
baseline up and flatten the other six into "quiet"; there is a test that holds
a 300-production night against six 10s and checks the six stay typical.

**And a week whose nights are alike gets one level throughout.** This matters
more than the bands do. Splitting the gap between 34 productions and 37 into a
one-dot night and a three-dot night would manufacture a distinction the reader
then plans around — the same class of error as §9.62's mystage restraint, where
the wrong answer is not merely wrong but confidently actionable. A flat week is
a true answer and now reads as one.

**The tooltip says what the dots mean** now that they are relative: `41
productions · one of the week's busiest` rather than the bare count, which no
longer explains the shading on its own.

`dotLevels` is exported and tested on its own, including both volumes from the
report — the full 247-event week and the same week filtered down an order of
magnitude — because the whole point is that one scale serves both. 4435 tests,
typecheck and eslint green.
### 9.78 The cache that could not warm up (2026-09-15)

Reported the same day §9.75 deployed: TNB still served a bot check, on a fresh
run, against the new code. The deploy was live and correct. The cache was
simply empty — and, as built, could never stop being empty.

**The loop.** Reproduced against the real adapter rather than reasoned about:

```
status  : throttled
requests: 1
cache   : {}
```

When the LISTING is challenged, `follow` finds no hrefs in an interstitial, so
the scan makes one request and stores nothing. The cache only ever fills on a
scan whose listing gets through — and that scan was then firing all 61 detail
requests at once, which is exactly what trips the limiter again. Blocked, one
request, nothing stored; block lapses, sixty-one requests, blocked. Round and
round, indefinitely.

§9.75 called the cold-start burst "left undone on purpose… a separate change."
That was wrong, and worth recording as wrong: it is not a one-time cost paid on
the first scan after a deploy, it is the thing standing between the cache and
ever being used. **A cache whose only path to warm runs through the behaviour it
exists to prevent is not a slow cache, it is an inert one.**

**The fix is a budget.** A scan now refreshes at most `DETAIL_BUDGET_PER_SCAN`
detail pages (12), oldest record first, and carries every other production on
the record it already holds. Measured across successive scans of a 61-production
season:

| scan | requests | records | showings with a poster |
|---|---|---|---|
| 1 | 13 | 12 | 72 / 366 |
| 2 | 13 | 24 | 144 / 366 |
| 3 | 13 | 36 | 216 / 366 |
| 4 | 13 | 48 | 288 / 366 |
| 5 | 13 | 60 | 360 / 366 |
| 6 | 2 | 61 | 366 / 366 |
| 7 | 1 | 61 | 366 / 366 |

The peak is 13, an order of magnitude under the 62 that broke. Twelve is a
judgement rather than a measurement and is named as one at the constant. The
budget deliberately does not reach a non-caching adapter: eventbook's pagination
and oveit's feed pages ARE showings, and skipping one there would drop a day
rather than a poster.

**And the second bug, which was visible.** When the limiter tripped partway
through a burst, the challenge pages that followed were stored as real records
and trusted for a week — with `One moment, please. Enable JavaScript and cookies
to continue` filed as the production's own synopsis and rendered in the app.
`looksLikeBotCheck` had sat ten lines above the write path since §9.61 and was
never consulted there.

**The first attempt to fix that was itself wrong, and its own test caught it.**
Consulting `looksLikeBotCheck` unconditionally rejected a page for a real play
called *Just a Moment* — precisely the failure §9.61 anticipated when it chose
generic wording and defended it by asking the question ONLY after the parse came
back empty. The fix restores that discipline in the shape this hop needs: a
challenge is a page that reads like one **and** yielded nothing but its own
boilerplate. A real *Just a Moment* has a poster and a price; the interstitial
has only the sentence that gives it away. Both cases are now tests.

Dropping the page rather than parsing it also fixes the one-scan-wide version of
the same lie, which predates the cache entirely: that text would have been read
as a description whether or not anything stored it.

**The lesson, stated plainly because it cost a deploy:** a mitigation that can
only take effect under conditions it is meant to create is worth nothing, and
"left undone on purpose" is the sentence to re-read hardest before shipping.

`npm test` (4442), `npm run typecheck` and `npx eslint` all pass.

### 9.79 The scan knew whether the cache worked, and threw it away (2026-09-15)

Three times in one morning — after the cache deployed, after TNB still showed a
bot check, and again about ARCUB and Metropolis — the question was the same:
**did the cache actually do anything?** Each time answering it took a Vercel
query, a code trace and a simulation, and the last one ended in "almost
certainly, but I can't confirm it."

None of that was necessary. `scanVenue` knows, at the moment of the scan,
exactly how many detail pages it answered from stored records and how many it
went and fetched. It was discarding both numbers and returning only a status.

**So it returns them.** `cache: { fromCache, fetched, waiting }` rides alongside
`status`, and the Venues tab prints one quiet line under each row:

```
Production pages · 61 from cache, 0 fetched fresh
Production pages · 0 from cache, 12 fetched fresh, 49 queued for next check
```

**The first draft of that line read `Detail pages · 61 remembered, 0 read`, and
was sent back for being incomprehensible** — correctly. "Remembered" is the
word of someone who wrote the cache; the reader is looking at a saved copy
versus a fresh download, so the line now says that. "Detail page" went the same
way: it is a word from the adapters, while the app counts *productions*
everywhere else a person can see.

Three decisions in it worth keeping:

- **`queued` is the one that earns its place.** A venue reporting `12 fetched
  fresh` out of a 61-production season looks broken. The third number is the
  difference between "it only managed twelve" and "twelve this check, by design,
  the rest next time" — it makes §9.78's budget legible instead of mysterious,
  and it appears only while a cache is filling.
- **A 304 counts as `fetched`, not as from-cache.** Its content did come from
  the store, but a request went out, and requests are what the venue's limiter
  counts. The number that matters here is the one the other end sees.
- **Silence where there is nothing to say.** A venue whose reader caches nothing
  (eventbook, oveit, iabilet, excelsior — detailCache.js's rule) reports no
  `cache` at all, and a venue the check never reached reports none either. The
  row simply has no such line, rather than `0 from cache, 0 fetched fresh`, which would
  be a claim about a cache that does not exist or was never consulted. Same
  discipline as `troubleByVenue`'s: **unknown is not the same as zero.**

**The general lesson, since this is the third §9.7x in a row about the same
blind spot:** a mechanism that cannot be observed from the outside will be
debugged by inference, and inference is how §9.78's loop went unnoticed through
a deploy. The scan was always the cheapest place to ask.

`npm test` (4456), `npm run typecheck` and `npx eslint` all pass.

### 9.80 Proving the cache can't hand you a stale sold-out (2026-09-15)

Asked, reasonably, of a cache that had already produced two bugs in a day: *does
reading from cache affect seats remaining, sold-out state and so on?*

**It cannot, and the reason is one line of structure rather than a promise:**
the LISTING page is never cached, never sent conditionally, and never skipped by
§9.78's budget. Ticket state, seat counts, dates and sold-out all live there, and
it is re-read in full on every single check. The cache only ever covers a
production's **own** page — poster, synopsis, price tiers — which is what does
not change hour to hour.

What each cached record actually holds, read off the adapters rather than
recalled:

| adapter | stored keys |
|---|---|
| `tnb` | `image`, `description`, `price` |
| `arcub` | `description` |
| `metropolis` | `price` |

Everything else — `excelsior`, `eventbook`, `filarmonica`, `oveit`, `iabilet`,
`expirat`, `jsonld`, `mystage`, `odeon`, `quantic` — stores nothing at all.
**Excelsior and Oveit are the ones that matter here**: remaining-seat numbers
(§9.68) and seats.io charts (§9.71) are the most volatile things Marquee reads,
and both belong to readers excluded from caching, so every count in the app was
fetched during the check that displayed it.

**Verified dynamically, not just structurally.** Two checks an hour apart, the
second reading every detail page from cache and making **zero** detail requests:

| venue | check 1 | check 2 (0 detail fetches) |
|---|---|---|
| TNB | `open`, tickets at bilet.ro | **`sold-out`**, ticket link gone, poster still from cache |
| Metropolis | `open`, 59.40 lei | **`none`**, price still 59.40 from cache |

Both flips arrived. The poster and price came from the store in the same breath,
which is the whole arrangement working as designed: **the volatile half is
re-read every time, the stable half is remembered.**

Five tests pin it — the two flips above, that the listing page carries no
validator and never enters the store, that the seat-count readers cache nothing,
and a sweep asserting no cached record for ANY adapter contains `ticketState`,
`ticketsUrl`, `seatsLeft`, `seatsTotal`, `date`, `time`, `isAvailable` or
`soldOut`. The last one is the guard against a fourteenth venue quietly widening
what gets stored.

**One honest caveat, since the question deserves the whole answer.** `price` IS
cached, for up to a week. A theatre that changes a production's price mid-run
will show the old one until that record comes due. Prices move rarely and a
stale one costs a small surprise at the box office rather than a wasted evening
— a different order of error from a stale "tickets available", which is why the
line was drawn where it was. Worth revisiting if a venue ever turns out to
re-price often.

`npm test` (4461), `npm run typecheck` and `npx eslint` all pass.

### 9.81 Excelsior's listing learned to say SOLD OUT, and §9.51 didn't know (2026-09-16)

> **Reversed the same day by §9.82.** The precedence change below was made
> before anyone had measured how often the two sources disagree. They almost
> never do, and where they do the detail page is right — so the detail page is
> authoritative again and the disagreement is shown rather than resolved. The
> finding about the listing having learned to print SOLD OUT stands; what it was
> taken to imply did not.

Two screenshots, side by side. Marquee: *Tomcat, Sala STUDIO, Wed 23 Sept —
2 showings, **2 left** on each.* The theatre's own programme page, the same
evening: **SOLD OUT** on both.

**Everything each source said was internally true**, which is what made it
worth an hour. Measured against the live site rather than assumed:

| source | 17:00 | 20:00 |
|---|---|---|
| `/program/` listing | **SOLD OUT** | **SOLD OUT** |
| `/spectacol/tomcat/` detail page | Alege locurile | Alege locurile |
| ticketing seat map | 45 sold, 2 held, **2 free** | 43 sold, 4 held, **2 free** |

Sala Studio holds 49. The two free seats on each showing are ordinary ones —
same price (759), same row label, indistinguishable in the seat JSON from the
forty-odd sold beside them. So the ticketing back-end really does hold two
buyable seats per night, and the theatre really does publish SOLD OUT over the
top of them. Marquee was reporting the machine and the user was reading the
poster.

**The actual defect is a premise that expired.** §9.51 made the detail page
authoritative over the listing, and said why:

> the listing page's own tickets column … is a static call-to-action, "Cumpără
> bilete", printed for every row regardless of real availability. It is not a
> live signal at all; **the site never renders a "SOLD OUT" label there**, only
> ever the buy button.

That was true of the page as it stood on 2026-08-28. It is not true now: today's
`/program/` carries **fifteen** SOLD OUT labels, one per showing. The rule was
sound and its foundation moved, which is a harder failure to notice than a
broken regex — nothing throws, nothing reads as broken, and the reader goes on
confidently preferring the weaker of two sources.

**So the precedence is inverted, but only for the half that changed.** An
explicit SOLD OUT in the listing now wins outright. The BUY button is still
worth nothing and is still a last-resort fallback for a production whose detail
fetch never came back — §9.51's surviving half, and there is a test named for it
so the next person doesn't undo it while reading this entry.

Two smaller consequences, both following from the same decision:

- **No seat count survives a listing SOLD OUT.** `seatsLeft` needs both guards
  now: the detail page must have called the showing open (§9.68's rule, so a
  live number is never pinned to the meaningless buy button) AND the final state
  must be open (§9.81's, so "2 left" can never print under the word SOLD OUT).
  A test pins each guard separately, because they fail in different directions.
- **`enrich` stops asking about those nights.** `soldOutInListing` is shared
  between the two so there is one definition, and a night the theatre has
  already called gone costs no POST — two requests saved on Tomcat alone, which
  is the same frugality §9.78 was about.

**The uncomfortable part, recorded rather than smoothed over.** This trades one
wrong answer for a different one: §9.62's own reasoning says a wrong "sold out"
quietly removes a show you could still have seen, while a wrong "tickets" costs
one click to discover — and by that logic the old behaviour was the safer error.
Gabriel was shown that argument and chose the listing anyway, on the grounds
that matching what the theatre publicly says is worth more than two seats he
would have to fight the venue's own UI to reach. Reasonable, and worth
revisiting if a SOLD OUT night ever turns out to be genuinely buyable.

`npm test` (4483), `npm run typecheck` and `npx eslint` all pass.

### 9.82 Measuring the disagreement, and keeping it (2026-09-16)

§9.81 shipped a few hours earlier and inverted §9.51's precedence: an explicit
SOLD OUT in Excelsior's listing beat the detail page. Then the obvious follow-up
question — *does that glitch happen often?* — turned out to be answerable, and
the answer reversed the decision.

**Every sold-out showing on the live programme, sampled:**

| production | seats | held | free |
|---|---|---|---|
| Metamorfoza ×4 | 180 | 6–9 | 0 |
| Marile speranțe ×2 | 180 | 40–50 | 0 |
| Mickey Mouse ×4 | 36 | 1–33 | 0 |
| Familia Addams | 180 | 97 | 0 |
| **Tomcat 17:00** | 49 | 2 | **2** |
| **Tomcat 20:00** | 49 | 4 | **2** |

Thirteen sold-out showings, and on **eleven of them the detail page says sold
out too** and the seat map confirms zero. Listing, detail page and ticketing all
agree. The disagreement is two showings of one production out of thirty-two rows
on the whole programme.

**Which reverses §9.81's reasoning.** It assumed the listing had become the
better source. It hadn't: the detail page is right everywhere it can be checked.
The likeliest reading of Tomcat is the opposite of §9.81's — those held-seat
counts are large and volatile (97 on one night), holds expire and return seats
to FREE, and a listing flag set when the house hit zero would not come back down
when two returned. That makes the LISTING the stale half, which is exactly the
premise §9.51 was built on.

**So the precedence goes back, and the disagreement is kept instead of
resolved.** `listingSoldOut` rides alongside `ticketState` — a flag, deliberately
not a third state, because the actionable answer is "there are seats" and the
caveat is "the theatre disagrees". Folding them into one value forces the card to
pick a side, which is the thing worth not doing when neither side could be shown
to be wrong. The date reads `Wed 23 Sept 17:00 · 2 left · venue says sold out`,
and stays keepable, because the seats are the reason to look at it at all.

**Rarity is what makes the mark affordable.** Two showings in thirty-two means it
will almost never appear — and a caveat that shows up constantly is noise, while
one that shows up twice a season is information. That argument was available when
§9.81 was decided and nobody had the numbers yet; having them is what changed the
call.

**Still unresolved, and deliberately so:** whether those two seats will actually
sell. Nothing in the seat record marks them unsellable — same price, same row
label, ordinary numbers — but "status FREE in the seat map" and "the checkout
takes your money" are different claims and only the first was verified. The mark
says *worth a try, don't count on it*, which is the honest width of what is
known. Settling it would take an attempted purchase, which is not a thing a
scanner should do on anyone's behalf.

`npm test` (4488), `npm run typecheck` and `npx eslint` all pass. The diagnostic
that produced the table cost ~17 requests to Excelsior — a one-off, and worth
recording next to §9.78's frugality so the next person knows it was deliberate.

### 9.83 The hall as it stands vs the hall as the concert sold it (2026-09-19)

Reported with two screenshots: Marquee showing *Recital cameral*, 29 September,
**15 SEATS LEFT** at 150 lei — and Oveit's own checkout for the same concert
with all three categories marked **Stoc epuizat**.

The same concert as §9.71, which was written to get exactly this right. It did,
then, and stopped.

**Where the 15 came from**, reproduced against the live endpoints rather than
reasoned about:

| category | label | seats | free |
|---|---|---|---|
| C35 | Categoria 1 | 544 | **15** |
| C36 | Categoria 2 | 144 | 0 |
| C37 | Categoria 3 | 48 | 0 |
| C38 | Protocol | 48 | 4 |
| C168 | Categoria 2 - PPC | 10 | 0 |

Categoria 2 and 3 are genuinely gone — §9.71's measurement, still correct.
Every one of the fifteen is a **Categoria 1** seat: `Loja 11-3…6`,
`Stanga-85…93`, `Stanga-97`, `Stanga-98`.

And every one of them is a seat **this event moves to Protocol** — the house's
own allocation, which §9.71's own prose says must drop out:

> Counting Categoria 1 and the Protocol seats (the house's own, never sold)
> would have reported a sold-out concert as two-thirds empty.

It excluded them by category key, and took the key from the **chart drawing** —
the hall's standing layout. seats.io also publishes `objectCategories` in
`rendering-info`: the category map for THIS event. On this concert it covers 128
seats and **disagrees with the drawing on 122 of them**. Marquee never read it.

```
as Marquee counted:      { total: 736, free: 15 }
honouring the overrides: { total: 656, free: 0 }
```

Zero — and `free: 0` is what makes this reader say sold out.

**Why it surfaced now rather than on 12 September.** §9.71 verified this event
when only Categoria 2 and 3 were public, and both are honestly empty. Since then
Filarmonica published **Categoria 1** as a public ticket type, which pulled 544
chart seats into the buyable set — and the mis-categorised Protocol seats with
them. The bug was always there; it needed a category with re-categorised seats
in it to become visible. A latent wrong join waiting for the data to change
shape is the same failure as §9.81's expired premise, one layer down.

**The card compounded it, which is worth naming.** It advertised **150 lei** —
`minPrice`, Categoria 3 — beside a count made entirely of Categoria 1 seats at
190. A price you cannot pay, for a seat you cannot buy.

**The fix** is `categoriesForEvent`, applied inside `countFree` before anything
is matched: the drawing's categories with the event's map laid over them. An
absent or empty map leaves the drawing untouched, which is what an event that
re-categorises nothing looks like.

**And the override gets §9.71's join check, for the same reason the statuses
feed has one.** A label the map names that the drawing has not got means the two
are being matched on labels built differently, and a count from a mismatched
join is a confident lie — so it voids the count rather than quietly skipping the
seat. Null is "not counted", never "plenty". Six tests cover it, including the
reported miscount in miniature and both directions of the override: a seat moved
out of the sale, and one promoted into it.

`npm test` (4494), `npm run typecheck` and `npx eslint` all pass.

### 9.84 CNDB — a sixteenth venue, read from the wrong place on purpose (2026-09-19)

Asked for: *"Add CNDB as venue, they get their tickets from bilet.ro"*, with the
promoter page on bilet.ro. The venue is right; the source is not, and finding
out why took one request.

**bilet.ro sits behind Queue-it.** A server-side fetch of the promoter page is
bounced into an endless `?queueittoken=…` redirect — fifty hops and no page, at
which point curl gives up. That is a virtual waiting room, not a rate limit: it
opens for a real browser session and for nothing else. It is not a source, and
no amount of patience or politeness makes it one.

**So CNDB is read from CNDB**, which is the precedent `metropolis.js` already
set for exactly this shape — the theatre's own WordPress programme over its
ticketing front end. `https://cndb.ro/calendar/` is a rolling ~2-month window
(32 rows across August–October, as inspected). `/calendar/2025-2026/` is a
**finished season's archive** — 103 rows, every date in the past — and pointing
the venue there would produce a reader that parses perfectly and reports nothing
upcoming forever. The Notes on the venue row say so.

**The markup is the cleanest of any venue here.** One `program-event` block per
showing, and `data-time="02.09.2025"` carries the full year — which makes this
the one reader in Marquee immune to `inferYear`'s December/January rollover.
Read the attribute, not the text.

**Nothing is inferred that the page does not publish.** No hall is named
anywhere, so `hall` stays null. One row in 103 mentioned tickets at all, so
every showing reads `ticketState: none` — §9.7's rule, that silence is `none`
and never an `open` inferred from nothing.

**Courses and workshops are filtered out**, which Gabriel asked for and which is
the one soft edge in this reader. **There is no structured signal**: CNDB
publishes no event taxonomy, the detail pages' body classes carry none, and the
`class="external"` strapline turns out to be free text — festival and project
names, absent entirely on 39 of 103 archive rows. I checked all three before
settling for a title keyword rule, because a keyword rule is what §9.82 got
caught by.

So it is deliberately narrow and **errs toward including**. Against the live
calendar it drops fourteen rows — every "Dansezi? Cursuri de dans", the
six-night "Geometry of chance workshop", two named workshops — with no false
positive in two seasons of titles. What it does not catch, it lets through:
"Școala performativă pentru copii" may be a class or may be that school's own
performance, and an extra workshop on the list costs a glance where a missing
premiere costs the evening. Wrong in the recoverable direction, which is
§9.62's asymmetry again.

**§9.29 bit exactly as documented.** Creating the venue row 400'd on `Invalid
select value for property "Adapter": "cndb"` — the whole patch, as that entry
warned. The Notion select was extended first, carrying all thirteen existing
options and their colours through the `ALTER COLUMN` (it replaces the set), and
every property description survived. Worth noting because the Area DDL of an
earlier round did clear a description; `Adapter`'s was empty, so there was
nothing to lose this time. Check before, not after.

Registered in three places, which is the vocabulary §9.29 exists to keep in
step: `registry.js`, the client's `adapters.js`, and the Notion select.
`ADAPTER_VOCABULARY` derives from the client roster, so the round-trip test
covers the new id without being told about it.

`npm test` (4505), `npm run typecheck` and `npx eslint` all pass.

### 9.85 Sala Radio, and what a venue will and won't tell you about seats (2026-09-19)

Asked for three things at once: pause TNB, add Sala Radio, and establish
whether seat availability and prices can be pulled for it — and, going back,
for CNDB. Three answers, only one of them a new adapter.

**TNB is paused.** Its row carries the reason rather than just the state,
because a paused venue with no note is indistinguishable from one somebody
forgot. tnb.ro is not serving a challenge any more; it is refusing the
connection outright — TLS completes, then the socket resets before a single
byte of response. §9.75's cache cannot help with that, and it is worth being
exact about why: the cache saves the 61 *detail* requests, and the block lands
on the *listing*, one hop earlier. Nothing this reader does to its own
behaviour reaches a door that shuts before it knocks.

**Sala Radio is read from salaradio.ro, and the reason is the opposite of
CNDB's.** With CNDB (§9.84) the ticketing was unreadable — Queue-it, fifty
redirects, no page. Here the ticketing is *fine*: bilete.ro is server-rendered,
its tiles carry a "de la 99,00 lei" floor, its event pages parse cleanly. It
was checked properly rather than dismissed by analogy with the similarly-named
bilet.ro. The problem is that it is nearly empty. On the day this was built its
`concerte/sala-radio/` category held ONE event — Traffic Strings, 22 November,
not among the nine the hall itself was advertising — and bilete.ro's own
Orchestra Națională Radio page read *"0 evenimente in viitorul apropiat"*. The
venue announces a season weeks before it opens for sale. Reading the ticketing
would have shown an empty hall and called it the programme.

So: the hall's own `/evenimente/` page, nine rows, plus one hop per concert for
the start time and the programme — conductor, soloists, works — which the
listing row does not carry. WordPress with the Events Manager plugin, which
leaves two marks worth recording.

The first is a near miss. The plugin registers a REST API, and its routes read
like an answer to this entire question:
`/wp-json/events-manager/v1/events`, and beside it `/events/{id}/tickets` and
`/events/{id}/availability` — prices and seat counts, structured, from the
venue itself. It answers **401**. Not open, and there is no key to have. The
route list is public enough to raise the hope and the endpoint is closed enough
to end it, which is worth writing down so nobody re-derives it.

The second is a time bug avoided by reading the page rather than assuming it.
The plugin's locale is `en_US` while every other word on the site is Romanian,
so it prints **"7:00 pm - 8:45 pm"**. `parseTime` would have read that as 07:00
and put a symphony concert at breakfast. `parseMeridiemTime` handles the
twelve-hour form and falls through to `parseTime` only when there is no am/pm
marker at all, so a future theme switching the plugin to 24-hour output keeps
working instead of silently halving every evening.

**No ticket state, and that is a decision rather than a gap.** Every listing row
carries a "Cumpără bilete" button — and every row carries the *same* one, one
static bilete.ro category href repeated nine times out of nine, on concerts that
provably were not on sale anywhere that day. A button present regardless of
whether anything is for sale is not evidence about this showing. So
`ticketState` is `none` (§9.7's rule) and `ticketsUrl` is null: a buy link that
lands on a category page listing one unrelated concert is worse than no link.

**Not opted into the detail cache** — ~~and this is the first venue where
`detailCache.js`'s first condition does the deciding rather than merely being
satisfied.~~ **Superseded by §9.88**, which widened that condition and cached
this venue after all. The reasoning below is kept because it is the argument
that turned out to be wrong, and how it was wrong is the point. The hop must be per PRODUCTION; a symphony concert is a one-night
production, so nine pages serve nine showings and a cache would store one record
for every request it saved. Nine is also not sixty-one — this is the load the
rule was written to permit, not the load it was written against.

**Prices: no, and the near-miss is instructive.** salaradio.ro publishes none
per concert, but it does publish a *tariff table* on `/bilete/` — 120/96/72 lei
for an ONR or OCR "Concert A", 100/80/60 for a "Concert B", 140/120/100 for an
extraordinary one, with separate scales for the Big Band and the folk orchestra.
The ensemble is knowable from a title. **The class is not published anywhere**,
so an ONR concert's floor is 60, 72 or 100 lei and the reader would be picking.
That is exactly the failure the cache rule's second condition describes — a
number the app shows with confidence and cannot support — and it is worse than
a blank, because a blank is legible as "unknown" and a wrong floor is not. Two
ensembles (Big Band, folk orchestra) have a single unambiguous scale and could
be priced; pricing two of six and leaving four blank would make the field mean
two different things depending on which concert you were looking at. Left null,
deliberately, everywhere.

**Seats: no, from any source.** Nothing in the hall's markup, nothing in
bilete.ro's server HTML (its seat map is a client-side checkout), and the one
endpoint that would have it is the 401 above.

**CNDB, checked retroactively: nothing to add.** Its calendar carries no price,
no ticket link and no availability; its event pages carry none either — the two
`pret` matches on one are both inside Romanian prose words; and `cndb.ro/bilete/`
turns out to be terms-and-conditions text with no vendor link at all. The
adapter as shipped in §9.84 is already at the ceiling of what that source
offers. There was nothing left undone, which is a result and not an absence of
one.

Sixteen venues active, seventeen rows with TNB paused. Registered in the three
places §9.29 keeps in step: `registry.js`, the client's `adapters.js`, and the
Notion select.

`npm test` (4518), `npm run typecheck` and `npx eslint` all pass.

### 9.86 One keep, four cards: where a title stopped being an identity (2026-09-19)

Reported from the app, with the screenshot that settles it: four Filarmonica
"Concert simfonic" cards — 8, 9, 15 and 16 October — every one of them wearing
**IN WANDERLIST**, against a Wanderlist holding exactly one, planned 8 October.

§9.70 already found the cause and fixed half of it. Filarmonica heads every
orchestral night "Concert simfonic" and every chamber night "Recital cameral" —
these are programme categories, not names — so its adapter mints a
`productionKey` and `programme.js`'s `productionId` uses that instead of the
title. Four unrelated concerts, four cards. Correct.

`findings.js` never got the message. `savedForProduction` looked its rows up by
folded TITLE, so the single Findings row named "Concert simfonic" at
Filarmonica matched all four productions and set `saved` on every one. Two
things then conspired to make that as loud as possible: each card is a
one-night production, and `Programme.jsx`'s label reads

```js
production.savedAll || production.showings.length === 1 ? 'in Wanderlist' : …
```

so there was no "1 of 4 dates kept" to soften it into a half-claim. A loose
match became a flat, confident statement, four times over.

**The fix is where the wrong assumption lives, not where it showed.** A
production carrying a `productionKey` is one whose venue has declared its own
titles are not identities — so its Findings rows are attributed by DATE, and a
title match alone is not enough. Venues whose titles are names (every other one)
keep the looser behaviour unchanged, including the deliberate "a row dated
outside the listed run still counts" rule, which is usually a keep for a date
the theatre has since dropped.

**The cost, taken knowingly:** at a §9.70 venue, a Findings row with no date, or
on a date the venue has dropped, is now attributed to no concert rather than to
every one of them. Nothing in a Wanderlist row could resolve it — the schema
stores a name, a place and a date, and no production key — so the choice is
between one silent omission and four false claims. The omission is also the one
you can see: open Wanderlist and the row is there.

Five tests, the first of which is the screenshot in miniature — one keep across
four same-titled October concerts, asserting `[1, 0, 0, 0]` where the old code
returned `[1, 1, 1, 1]`. It failed before the change and passes after.

The `showings.length === 1` shortcut is left alone. With the root cause fixed it
is inert at the venues that triggered this (a matched date already sets
`savedAll`), and where it still fires — a single-night show whose keep sits on a
date the venue has since moved — "in Wanderlist" is true.

**Sala Radio's reported bot check is not this, and not a bug.** Checked the same
day: from this machine the page answers 200 with all nine rows, and neither the
good page nor the failure mode reachable from here trips `looksLikeBotCheck`.
What the page does carry is `/cdn-cgi/challenge-platform/scripts/jsd/main.js` —
Cloudflare JS Detections, live on the zone. That is §9.61's Metropolis pattern
exactly: protection whose behaviour depends on the network the request comes
from, passing here and challenging Vercel's egress. Nothing to fix from this
side; the honest report is the feature working.

Worth separating from it, because it is a different fault with a different
message: **salaradio.ro's origin is also intermittently down.** Six requests
from here returned one `HTTP 522` — Cloudflare's "origin did not answer" —
after a 20-second wait, the other five a full page. A 522 reports as *"The page
answered 522."*, which is correct and is not the message that was reported.

`npm test` (4522), `npm run typecheck` and `npx eslint src/marquee/` all pass.

### 9.87 Quantic gets its hour, and the doors are not the show (2026-09-19)

Asked, of the card reading "Tonight" with no time: *"On Quantic, can you pull the
time, too?"* Yes — but not from the page it was being read from, and the reason
is worth keeping because the venue looked healthy the whole time.

**iabilet.ro publishes `startDate` as a bare date.** All twenty-four events on
the venue page carried `"startDate":"2026-09-20"` with no time component — every
one, checked rather than sampled. `jsonld.js` already anticipates this: its
`NEARBY_TIME` reads "ora 22:00" out of the visible card just after each JSON-LD
block, which is exactly why **Expirat** comes out timed. Expirat is an iabilet
*whitelabel* on a different template. iabilet.ro's own venue-page template
prints only a day and a month — two `ora HH:MM` strings on the whole page for
twenty-four events, and both of those inside JSON descriptions rather than in a
card. So the fallback found nothing, silently and correctly, and Quantic read as
dates with no hours.

The hour lives only on each event's own page, which is why Quantic stops being
`{ ...jsonld, id: 'quantic' }` in the registry and becomes a module — the same
way `odeon` outgrew that alias, and for the same kind of reason.

**The trap, and it is a quiet one.** The detail page's `.date` block comes in
three shapes:

```
duminică, 20 septembrie, ora 19:00                    -- start only
marți, 22 septembrie, ora 20:00 acces de la 19:00     -- start AND doors
sâmbătă, 19 septembrie acces de la 22:00              -- doors only
```

`ora` is the show; `acces de la` is the doors, and **the doors come second on
the line and are earlier.** Taking the last clock match — the obvious way to
write this — prints a 19:00 start for a concert that begins at 20:00, an hour
early, every time, on precisely the rows that document themselves most fully. So
`ora` wins wherever it appears and the door time is read only in its absence.
Five of the eight rows sampled publish doors alone (Quantic is a club as much as
a concert hall), so that fallback is what keeps this from being a fix that times
three nights in eight; for those rows the door time is also the only hour the
venue itself prints.

The match is bounded to the `.date` block rather than the page, because a
description routinely names an hour — "un concert acustic … de la ora 19:00" —
which is right often enough to tempt and wrong often enough to matter. The
structured block is the venue speaking; the blurb is prose about it.

**A patched time would have been a silent data bug.** `key` is
venue+date+title+TIME (`shared.js`'s `eventKey`), and it is what change
detection and the ignore list run on. Setting `.time` on an already-built event
leaves a key describing an event that no longer exists — so every newly timed
night would have reported itself as *gone from the programme* exactly once, on
the first scan after this shipped. The event is rebuilt through `makeEvent`
instead, and a test asserts the key moves with the time.

Following is driven off the parsed events rather than the page's anchors, which
buys two things: the links are the JSON-LD's own canonical URLs with no
`?ica_source=VenuePage` to strip, and `dropUmbrellaListings` has already removed
QFest's whole-festival summary and its season pass — so a seven-night festival
costs seven requests, not nine. Twenty-four events became twenty-two follows on
the live page.

**The cost, stated plainly:** up to ~24 requests per scan against iabilet.ro,
capped at 30. That is the second-heaviest venue in the app, above Excelsior's
~20 and Metropolis's ~14, and well under what TNB cost before §9.75.

**Not opted into the detail cache** — ~~`detailCache.js`'s first condition is that
the hop be per PRODUCTION, and a club night is a one-night production.~~
**Superseded the same day by §9.88**: asked to cache it, and the rule was
widened rather than bent. The paragraph below is what that decision was made on. This is
the case that shows that condition is a proxy rather than the real criterion:
its stated rationale is that "a page per night … usually means the thing being
read is volatile anyway", and a start time printed weeks in advance is about as
static as data gets. The rule is honoured as written rather than bent quietly.
Whether to widen it to "is what I am reading static?" is a separate decision
that would also change `salaradio.js` (§9.85), and it belongs to whoever owns
the rule, not to the adapter that happens to want it.

`npm test` (4534), `npm run typecheck` and `npx eslint api/ src/` all pass.

### 9.88 The cache rule stops asking the wrong question (2026-09-20)

Asked: *"Cache the Quantic times, also Sala Radio, if applicable."* Applicable to
both, and the interesting part is that it could not be done without changing a
rule written the previous day.

`detailCache.js`'s first condition was **"the hop is PER PRODUCTION, not per
showing"**, justified on the grounds that a page per night "usually means the
thing being read is volatile anyway". That proxy held for the venues it was
written against — TNB's 61 production pages, Metropolis's 14 — and then met two
it got wrong in a row. Sala Radio and Quantic both publish one page per
one-night event, and what those pages carry is a start time fixed when the
season was announced. Under the old wording the app re-read twenty-four iabilet
pages on every scan to learn an hour that had not changed since August, and
§9.85 and §9.87 each dutifully wrote down that this was correct.

It was not. The condition was a proxy for staleness, and it had drifted from the
thing it was proxying for. **It now asks the question it always meant:** is what
comes off this page static once published? How many showings share a page is a
fact about how much the cache *saves*, not about whether it is *safe* — and cost
is already bounded elsewhere, by `MAX_ENTRIES` and §9.78's per-scan budget.

**The price of widening it, and it is not nothing.** A poster is stable for a
season; an hour is the thing you act on, and a rescheduled hour on an unchanged
date is rare but sends you to the wrong door. Two things fall out of that:

- An adapter may now shorten its own memory with **`detailTtlMs`**, and the scan
  clamps it — an adapter can ask to be re-read sooner, never to be trusted for
  longer. Both new cachers take three days instead of the default seven.
- The boundary test's single list of forbidden keys **split in two**. It used to
  ban `time` beside `ticketState`, which quietly conflated two different
  hazards: whether you can still GET IN (availability — changes hourly, a stale
  value actively misleads) and WHEN to turn up (scheduling — set weeks ahead,
  rarely wrong, expensive when it is). Availability stays absolutely banned.
  Scheduling is allowed **only to an adapter that has shortened its TTL**, and a
  test walks every adapter to enforce exactly that, so a future venue cannot
  cache an hour for a poster's week.

What did NOT change is the property that licenses caching at all: **the listing
is never cached, never conditional, never skipped by the budget.** Ticket state,
price, dates and the programme itself all live there and are re-read in full
every scan. A new test pins it dynamically for Quantic — a night flipping to
`SoldOut` reaches the app on a check that made **zero** detail requests, while
its cached hour survives intact.

Measured against the live venue page rather than asserted:

| scan | requests | detail pages from cache | events with an hour |
|------|----------|--------------------------|---------------------|
| 1    | 13       | 0                        | 12 of 22            |
| 2    | 11       | 12                       | 22 of 22            |
| 3+   | **1**    | 22                       | 22 of 22            |

Twenty-three requests per scan to twenty-three once, then one — filling over two
scans rather than one burst, which is §9.78's budget doing the job it was added
for. Sala Radio goes 10 → 1 the same way.

The cached and fetched paths are asserted byte-identical, key included, for both
venues — the rebuild-not-patch rule (§9.87) has to hold on the cached path too,
or a warm scan and a cold one would disagree about an event's identity and every
expiry would look like a change.

`npm test` (4543), `npm run typecheck` and `npx eslint api/ src/` all pass.
### 9.89 A run that stopped early looked exactly like one that finished (2026-09-20)

Observed at about 21:00 Bucharest: of the seventeen rows in **Marquee — Watched
Venues**, sixteen carried `Last Checked = 2026-09-20` and one carried
`2026-09-19` — **Sala Radio**, added the day before and therefore last in
`queryActiveVenues`'s (stable) default order. CNDB, added twenty minutes earlier,
was fine. Positional, not venue-specific.

**The damage is not the missed scan; it is that the row cannot say so.** A venue
never checked and a venue checked a while ago render identically: a date, and a
`Last Result` from whenever it was last written. Sala Radio's row was still
wearing the 19th's verdict, and that verdict was about to be read — by a person
and by an agent — as a fresh measurement. It nearly got the venue paused on
evidence nobody had collected. This is `CLAUDE.md`'s "silence is the failure mode
it is built against" being violated at the one layer that had no reporting
channel at all, and §9.79's lesson ("a mechanism that cannot be observed from the
outside will be debugged by inference") arriving for the fourth time.

**The cause, as far as the evidence reaches.** Vercel's runtime logs were not
reachable from the session that fixed this (the CLI's token had expired), so the
timeout was not confirmed directly. What the evidence does say:

- `api/wanderlist-remind.js` was **the one long-running function in the repo with
  no `maxDuration`** — `marquee-scan.js`, `clickdeck-pricing.js` and
  `clickdeck-studio-search.js` all declare 300 — so the scheduled check inside it
  ran on the platform default, whatever that is this month.
- Sixteen venues completing and the seventeenth not starting is the signature of
  a ceiling reached, not of one venue failing: a failing venue returns a status
  and still gets its row written.
- Per-venue cost had just grown on three fronts (§9.71's seat lookup per open
  showing, Filarmonica's fifty events, Quantic's new per-event hop), and the
  active list had just grown too. A budget that fitted on the 19th and not on the
  20th is what a creeping cost looks like on the day it crosses.
- Two cheap confirmations remain, for whoever next has the logs to hand: **a
  timeout predicts no reminder email arrived at all on the 20th**, because
  `runScheduledCheck` runs *before* the Resend call, and it predicts the KV
  snapshot went unwritten.

The alternative — `writeScanResult` failing for that one row — was not ruled out
either, and could not have been: it discarded the response entirely, so a 404 on
an unshared row read exactly like a success. **So the fix makes both loud rather
than betting on one.** That is the right move when the diagnosis can't be closed:
the next occurrence reports itself instead of needing this investigation again.

**What changed.**

- **The ceiling is declared.** `export const maxDuration = 300` on
  `wanderlist-remind.js` — both for the headroom and because the budget below is
  meaningless if the number it is carved out of is a platform default nobody
  wrote down.
- **The run owns a clock it can see.** `START_BUDGET_MS = 210_000` is the last
  moment a new venue may be *begun*; `HARD_BUDGET_MS = 270_000` is what a venue
  already underway has, and also clamps its remaining per-request timeouts, so an
  unanswering socket costs a venue and never the email. The 30s tail is for the
  truncation writes, the snapshot and Resend. Measured from the **invocation's**
  start (`invokedAt`, passed in), not the function's, because the Wanderlist
  queries spend the same ceiling.
- **A skipped venue says so on its own row — and its date is left alone.**
  `writeNotChecked` patches `Last Result` only: *"not checked on 2026-09-20 — the
  scheduled run ran out of time after 16 of 17 venues; this one is first in line
  next run"*. Stamping today's date on a venue nobody read would have bought a
  tidy row at the cost of the only field anyone trusts. `Last Checked` keeps
  meaning what it says, and `Last Result` supplies the missing half. **This is
  the assertion the whole fix turns on**, and it has a test of its own.
- **The email carries the shortfall, and is sent for it.** `truncated` and
  `writeFailures` ride beside `changes` all the way to `marqueeEmailSection`,
  which now renders a warning block — and, crucially, returns non-empty on a
  night when *nothing changed but the run was short*. That night used to produce
  the same `nothing-due` silence as a clean one. The subject leads with the
  shortfall even over a ticket opening: the changes are the point on a normal
  night, but on this one the more important fact is that the list they were drawn
  from is incomplete. The manual/dry-run JSON response carries both too.
- **Notion writes are now insisted upon.** `patchVenue` throws on a non-2xx, the
  caller counts the venue rather than swallowing it, and the count reaches the
  email. The `catch` that was always there could previously only fire on a
  network throw.
- **The next run begins with what this one dropped.** A cursor in KV
  (`marquee:server-scan-cursor`) records the first skipped venue; `rotate` starts
  there. Better than rotating blindly, which only spreads the loss around — the
  venue that went unread is the one with the most to catch up on. A cursor naming
  a venue since paused or deleted simply doesn't match and the run starts at the
  top.
- **And the bug the time budget would otherwise have introduced.** A graceful
  stop writes a snapshot with a hole in it, and the next run that *does* reach the
  venue would report every one of its showings as brand new. `diff` already
  refused to call the hole a cancellation (`answeredVenues` gates that loop), but
  nothing stopped the hole being stored. `carryUnanswered` carries an unanswered
  venue's entries through untouched — same `ticketState`, so no phantom "tickets
  on sale" either. **Worth noting how this was found:** `notify.js`'s header
  asserted that `serverScan.js` already did this. It did not. A comment is not an
  implementation, and that sentence had been the only place the rule existed on
  this side; it now names all three real implementations, and the third one is
  real.

**The general rule, stated where the next person will look for it:** a budget is
not a fix on its own — **a limit is only honest if spending it is reported.**
Raising `maxDuration` alone would have bought headroom and left the failure mode
exactly as invisible, one venue further down the list.

`npm test` (4567), `npm run typecheck` and `npx eslint api/ src/` all pass.

### 9.90 Cinema Europa: one pipe, and a premise that expired (2026-09-30)

Reported from the app: *"Cinema Europa — The page loaded but no events could be
read from it — its markup has probably changed."* It had. The gate was right,
and saying so is the point of §9.61's wording — nobody went looking at the
reader first.

**The break is one character.** iabilet names each tariff row in its
`data-tariff-name`, and the reader splits that into date, time and film. The
separator before the film title has now been spelled three different ways:

```
2026-08   em dash   "18:15 — Chungking Express - Bilet preț întreg"
2026-09   hyphen    "18:00 - Dr. Strangelove - Bilet pret intreg"
2026-09   pipe      "18:00 | Speed - Bilet pret intreg"
```

Sixteen of sixteen dated rows on the live bundle page used the pipe, and zero
matched. Every row on every bundle failed together, so the venue fell to zero
events rather than to a gap — which is what made it visible. The character class
now accepts all three; a fourth respelling is a one-character fix and a
reversion is a non-event.

**The larger find was not the bug.** With the separator fixed the venue came
back with eight events — and the page was advertising seventeen. Reading the
venue page's own JSON-LD showed why:

| 2026-08-26 (the old fixture) | 2026-09-30 (live) |
|------------------------------|-------------------|
| 5 multi-day bundles          | 2 multi-day bundles |
| 0 single-day screenings      | **9 single-day screenings** |

This reader opens by asserting that "a venue page never lists a single showing —
it carries exactly one schema.org Event block per WEEKLY THEMED BUNDLE". That
was true when it was written and is now false for four children in five. Cinema
Europa has shifted toward one-off nights — *Joia Voluntarilor*, *Martea ta*,
single screenings — and every one of them was invisible.

They did not need a new hop. A single-day block is **already a complete Event**
on the venue page: name, url, date, poster, synopsis and price, nine out of nine.
So it is read straight off it, and `follow` now fetches only the multi-day
bundles — **eleven requests became two**, while events went 0 → 17.

The bundle/screening test is structural rather than by name: a block whose run
ends after it starts is a bundle whose showings live on its own page; one that
begins and ends on the same day is a screening already described. A block with
no `endDate` reads as a screening — there is no evidence of a run, and guessing
otherwise costs a request to discover nothing. It is the same distinction
`dropUmbrellaListings` already draws in `jsonld.js`, applied to the opposite
question.

**What those nine screenings do not get is a start time**, because their
`startDate` is a bare date — the identical gap quantic.js found on this host
(§9.87). ~~They read with no hour rather than a guessed one … left undone
deliberately.~~ **Done the same day, in §9.91 below** — it turned out to need a
change to what the cache rule is about, which is why it has its own section.

`npm test` (5247), `npm run typecheck` and `npx eslint api/ src/` all pass.

### 9.91 A page, not an adapter, is what may be remembered (2026-09-30)

Asked for the start times §9.90 had just left out. Nine screenings, one hop
each, one `.date` block each — and it should have been a twenty-minute job. It
wasn't, because iabilet is the first reader whose followed pages are **not all
the same kind of thing**, and the cache rule could not say that.

`detailCache.js`'s third condition is that the page must NOT be the programme.
That is what put iabilet on the never-cache roster in the first place: its
bundle pages carry the tariff rows that ARE the showings, and remembering one
would mean not re-fetching it, which would silently drop a weekend. Perfectly
correct — about bundle pages. A screening page is a different animal: the venue
page has already described the screening in full, and the page adds one static
hour. One adapter, two kinds of page, opposite answers.

**The rule was always about a page; only its enforcement was about an adapter.**
`extractDetail` is called per page, and the scan already reads a `null` return as
"store nothing, ask again next time" — so the distinction could be expressed
exactly, with no change to the machinery at all:

```js
extractDetail(page) {
  const own = parseLdBlocks(page.body ?? '')[0]
  if (!own || isBundle(own)) return null   // the programme: never remembered
  return { time: startTimeOf(page.body ?? '') }
}
```

The page classifies itself — a bundle's own JSON-LD spans several days — so this
needs nothing from the venue page to decide, and a bundle that happened to have
no tariff rows that week still refuses correctly.

**The hazard this creates, and the guard.** Once an adapter is cacheable the
per-scan budget (§9.78) applies to it, and a skipped page is simply not fetched.
For TNB that costs a poster. Here it could cost a *bundle* — a whole weekend of
showings — which is the exact failure the never-cache roster existed to prevent.
Two things stop it, and both matter:

- A bundle is never stored, so it is never fresh, so it is always due. It cannot
  age out quietly; it is re-read on every single scan.
- **`follow` returns bundles before screenings, and the order is load-bearing.**
  The budget is handed out oldest-record-first, and a never-fetched page sorts
  equal to every other never-fetched page — so on a cold cache it goes in request
  order. A starved screening costs an hour; a starved bundle costs its showings.
  The cheap loss goes last. With `MAX_BUNDLES` (12) equal to the budget (12),
  bundles always fit.

A test pins the whole of that behaviourally rather than by assertion about the
roster: seventeen children against a budget of twelve, both bundles fetched on
the cold scan, nothing stored under a bundle's URL, and both bundles fetched
*again* on the warm one. The old test — "iabilet declares no `extractDetail`" —
was a proxy for this, and the real thing is stricter.

`startTimeOf` moved from quantic.js to iabilet.js, since it parses an
iabilet.ro event page and two venues on that host now want it; quantic.js
re-exports it, so its own tests prove the move was behaviour-preserving. The
hour is trusted for three days, not the default week — the §9.88 bargain, taken
for the same reason: an hour is what you act on.

Cinema Europa now reads seventeen events, every one with its hour. Cold cost is
seventeen requests once; warm is two, because only the bundles come back.

`npm test` (5253), `npm run typecheck` and `npx eslint api/ src/` all pass.

### 9.92 A poster asked for three times (2026-09-30)

Reported from the app: every CNDB card showing the outline where its poster
should be. The reader was fine — it extracts real, direct URLs
(`cndb.ro/wp-content/uploads/…/11-piese-7-august-1380.jpg`). The site is what
refuses.

Ten requests for one poster, from this machine:

```
4 × content-type: image/jpeg   254 KB   the file
6 × content-type: text/html     12 KB   "One moment, please…", at HTTP 200
```

**cndb.ro answers roughly half its image requests with a bot-check page instead
of the image**, at a 200, so nothing in the response says "error" except the
content type. A browser cannot decode HTML as a picture, `onError` fires, and
the slot falls back to its outline — correctly, on a URL that was never wrong.
Each card gave up after one attempt, so almost all of them were blank.

**A wrong answer I nearly shipped.** The first four probes lined up perfectly:
no referrer and a same-origin referrer both got the interstitial, a `vercel.app`
referrer got the image. That reads as hotlink protection, and the fix would have
been a `referrerPolicy` on the `<img>`. Ten more requests killed it — the split
is the same either way, and the referrer makes no difference. It was coincidence
across four samples, and four samples is not a finding.

So the slot asks up to **three times**. At that rate one attempt shows about half
the posters and three about seven in eight; past three the returns are small and
every try is another request to a site already saying no.

**The retry has to bust the cache or it is not a retry.** The browser holds the
failed response for that exact URL and would re-serve it without a request, so
the second attempt would fail instantly and for free. `posterUrl` appends
`?mq-retry=N` — to the existing query where there is one, since iabilet's
posters arrive through imgcdn already parameterised. **Attempt 0 is the URL
untouched**, so every venue whose posters load first time keeps a cacheable URL
and never pays for this.

One thing this fixed on the way past: the attempt count is keyed to the `src`
and resets when it changes. React keeps a component instance alive across a
re-ordered list, so without that reset a slot that had used up its retries would
have handed its exhaustion to whichever production took its place — a blank
poster no reload could bring back. That would have been a new bug, introduced by
the fix, in a component that previously had no state worth leaking.

**What this does not do** is make CNDB's posters reliable. It makes them
*likely*. The site can tighten at any time, and the honest fallback is still
there underneath. The alternative — proxying posters through our own endpoint —
was weighed and not taken: `api/*.js` is at 12 of 12 on Hobby, so it would have
to fold into `marquee-scan.js` as a mode, and it puts our deploy budget and
bandwidth behind another site's images.

Related, same day: cndb.ro also served *this machine* the same interstitial for
`/calendar/` itself. Vercel still gets through — the scheduled scan read 8 events
that morning — so the listing is unaffected and only the browser's image
requests are hitting it.

`npm test` (5270), `npm run typecheck` and `npx eslint api/ src/` all pass.

## Open — known source limits, checked and not fixable here

These were each verified against the live page rather than assumed, and are
absences at the source, not gaps in a reader:

- ~~**Teatrul Excelsior's prices need a third hop** into a client-rendered seat
  picker's own endpoint — see §9.46.~~ **Reachable now (2026-09-07, §9.68):**
  that third hop exists, for seat counts, and the same response carries the
  price categories in `pcds`. Left untaken on purpose — reading them would
  change what a Wanderlist save writes, which is its own decision rather than
  a side effect of fixing a label.
- **Two productions genuinely have no cover**: Excelsior's "Marile speranțe"
  and TNB's "Mai e vreun candidat?" — neither page carries `og:image`,
  `article-image` or any poster image. That is the 17% / 2% those two venues
  fall short by, and it is a real answer rather than a parsing gap.
- ~~Three Unteatru dates report no price because mystage says `0`.~~
  **Corrected, §9.47:** those same dates were also misread as `open` off
  mystage's `isAvailable` flag, which doesn't track real seat availability.
  They now read `none` — the price-0 filtering was always correct, the
  ticket-state reading next to it wasn't.
- **Filarmonica (via Oveit) has no description**, because that feed carries no
  such field; the richer Strapi feed does, and remains unreachable. Its
  availability, once in the same list, is no longer missing — §9.71 counts the
  seats.io chart the venue's own seat picker reads.
- **Four venues are paused or checked by hand as of 2026-12-04** — Sala Radio,
  Teatrul Odeon, TNB and Teatrul Excelsior — each on an access control or an
  off-page programme, not a reader defect. The evidence and decisions are in
  §9.98; the Venues tab's **Test** button re-asks from production's network.
- **Cinema Union read `empty`** on the day of the sweep — genuinely nothing
  upcoming listed, not a failure.
- **CNDB serves a bot-check page instead of a poster about half the time**
  (§9.92) — at HTTP 200 with `content-type: text/html`, regardless of referrer
  or user agent. The slot retries up to three times, which makes its posters
  likely rather than reliable.
- **Sala Radio runs Cloudflare JS Detections** (§9.86) — the served page embeds
  `/cdn-cgi/challenge-platform/scripts/jsd/main.js`. It passes from a dev
  machine and has challenged at least once from Vercel's egress, the same
  network-dependent behaviour §9.61 found at Metropolis. No fix from here: a JS
  challenge wants a browser and this app deliberately has none. Its origin is
  separately flaky — roughly one request in six answered HTTP 522.
- **Sala Radio publishes no per-concert price and no seat count anywhere** (§9.85).
  Its own site gives a tariff table keyed by ensemble AND by a concert class
  (A / B / extraordinary) that is never stated per concert, so a floor would be
  a guess between 60, 72 and 100 lei. The Events Manager REST API that carries
  `/tickets` and `/availability` answers 401. bilete.ro, which does publish a
  floor, lists a concert only once it opens for sale — weeks after the hall
  announces it — so it is not a source for the season either.
- **CNDB publishes nothing about price, tickets or availability** (§9.85,
  re-checked). Not on the calendar, not on the event pages, and `cndb.ro/bilete/`
  is terms-and-conditions text with no vendor link. The §9.84 adapter is at the
  ceiling of the source.
- **CNDB's courses are told apart from its performances by title alone** (§9.84).
  The site publishes no event taxonomy — checked: no `categorie/` terms for
  events, nothing in the detail pages' body classes, and the `external`
  strapline is free text. The rule errs toward including, so an occasional
  workshop will appear on the programme; "Școala performativă pentru copii" is
  the current ambiguous one.


- **Filarmonica's own Strapi feed still blocks this development machine** (403 to every
  non-browser client from this IP, regardless of User-Agent) — resolved for the app by
  reading Oveit instead (§9.7 of the earlier round), not by fixing the block. **Whether
  Vercel's egress IPs can reach either the Strapi feed or Oveit is unknown until this
  deploys** — the first thing to check in production. The same question now also applies to
  `MARQUEE_NOTION_TOKEN`'s scheduled reads, Excelsior's ~20 extra per-scan requests, and now
  TNB's ~61 extra per-scan poster requests, none of which have run from Vercel's own network
  yet.
- ~~**TNB's own detail-page fetches at 61-per-scan are the single biggest per-check request
  count in the app** — the first place to look if a scan starts timing out or TNB's site
  starts throttling.~~ **It did, on 2026-09-15, and this prediction was the reason the cause
  was found in minutes rather than an afternoon. Fixed in §9.75:** those pages are now read
  about once a week per production instead of once per scan, taking a warm TNB scan to a
  single request. **The cold-start burst is bounded too, as of §9.78** — a budget of 12
  detail pages per scan, because leaving it unbounded turned out to stop the cache warming
  at all.
- **mystage's incomplete initial-events window is unverified against a real gap.** Unteatru
  hasn't yet had more than 13 occurrences on its page at once, so whether the missing ones
  reliably surface on a later scan (rather than silently vanishing until manually checked
  again) hasn't been observed against a real case — only reasoned about.
- ~~Teatrul Metropolis publishes no prices.~~ **Done (2026-09-02, §9.62):** all
  18 showings carry one, from the theatre's own production pages (14) and the
  mystage secondary (2). The `follow()` hop costs ~14 extra requests per scan —
  well short of TNB's 61, but the second-biggest per-check count in the app.
- **Eventbook and iabilet still have no description**, per the rule in §3 — both are missing
  a `follow()` hop that doesn't exist yet, not a field that's absent from a page already
  being read. Eventbook's own film page (`/film/bilete-...`) carries real content
  (director/cast/genre/duration in an `itemprop="description"` block) and would only need
  one more hop, the same shape as its existing pagination discovery. iabilet's bundle page
  has no synopsis text at all — that one would need a THIRD hop layer (venue → bundle → the
  film's own iabilet page), which is enough added complexity that it's deliberately not done
  here; revisit only if it turns out to matter in practice.
- ~~Addresses and areas are filled only where a source stated them.~~ **Done
  (2026-08-27, §9.42):** all twelve venues carry both. The four missing
  addresses were each read off the venue's own page, and three neighbourhoods
  were added to the `Area` vocabulary rather than forcing a venue into the
  nearest existing one.
- The movie-category horizon is a single blanket rule with one real cinema (Cinema Europa)
  and one near-empty one (Cinema Union) to prove it against. A theatre or hall that also
  sells through a `movie`-tagged listing page would get the same 10-day treatment — intended,
  but untested against a case like that because none exists yet.
- `cancelled` still cannot distinguish *removed* from *page reorganised*. The health gate
  makes the false positive unlikely, not impossible; the guide says so out loud.
- **Teatrul Metropolis sits behind bot protection whose behaviour depends on the
  network the request comes from** (§9.61). Vercel's own egress currently gets the
  real page — that is what produced the reported "answered 500" rather than a
  challenge — but nothing guarantees it stays that way, and the venue would then
  report `throttled` indefinitely rather than incorrectly. No fix from here if that
  happens: a JS challenge wants a browser, and this app deliberately has none (§3).
- **Its 500 is the theatre's bug, not ours**, and worth telling them about: the
  programme renders fine, so nobody there has any reason to know. Marquee reads it
  either way now, and records `served under HTTP 500` on the venue row so the
  anomaly stays visible instead of becoming invisible plumbing.

## 9.93 Excelsior put a ticket queue in front of its whole site (2026-10-03)

The check reported *Teatrul Excelsior — Could not reach the page: fetch failed.*
The site was up the whole time.

### What the site does

Every path on teatrul-excelsior.ro — `/`, `/program/`, `/bilete/` — answers 302:

```
location: https://royaltickets.queue-it.net/?c=royaltickets&e=prod000
          &ver=v3-php-3.7.1&man=All%20Pages%20Queue-it%20Default
          &t=https%3A%2F%2Fteatrul-excelsior.ro%2Fprogram%2F
```

Queue-it, a ticket-rush waiting room, on **All Pages** — their ticketing
provider's queue wrapped around the theatre's own site, not just the checkout.
The queue sets a pass cookie and sends the visitor back. `fetch` keeps no cookie
jar, so the site doesn't see the pass and redirects again; twenty times round
and undici gives up. Reproduced:

```
$ curl -sS -L https://teatrul-excelsior.ro/program/
curl: (47) Maximum (50) redirects followed

$ node -e "fetch('https://teatrul-excelsior.ro/program/')"
TypeError: fetch failed
  cause: Error: redirect count exceeded
```

Some requests instead get a 200 carrying Queue-it's own holding page — "One
moment, please…", a spinner, `setTimeout(reload, 5000)` — which `looksLikeBotCheck`
already matches, since it is the same string Metropolis's challenge uses (§9.61).

### Two things were wrong on our side

**`fetch failed` is never the reason.** Node reports every transport failure as
`TypeError: fetch failed` and puts the real cause one level down, in
`err.cause`. `fetchOne` read only `err.message`, so DNS gone, connection reset,
certificate expired and redirect loop all rendered identically in the Venues
tab. `failureReason()` now pairs the two — `fetch failed (redirect count
exceeded)` — keeping the outer message because a bare cause can be as terse as
`ECONNRESET`.

**A loop was reported as a breakage.** `UNREACHABLE` is close, but it reads as
"the venue is down" and, worse, contributes no events — so a venue behind a
queue would have its whole programme read as having vanished overnight.
`looksLikeWaitingRoom()` reports a loop as `THROTTLED` instead, which is the
status that already means *held at the door, venue fine* and whose events
`changes.js` and `notify.js` already carry forward.

### Prepared for the next one (same day)

The queue is for the **FNT** — the Festivalul Național de Teatru on-sale, with
Excelsior's *Metamorfoza* among the programme. So it lifts, and it comes back:
every festival, every big on-sale, at whichever venue's ticketing provider has
the feature switched on. That makes it a standing condition to read correctly,
not an incident to wait out.

Detecting it from `redirect count exceeded` alone is a **race, and the scheduled
check is where it would be lost.** Exhausting twenty redirects took 5–6.5s against
the 15s per-request budget. But `serverScan` narrows that budget to whatever is
left of the cron's own time (§9.89), so late in a run the abort fires before the
twentieth redirect, the error reads `no answer within 3s`, and the venue is
indistinguishable from a dead host — reported `UNREACHABLE`, its whole programme
dropped as vanished. A queue that slows down under the load it exists to manage
does the same thing.

So on **either** failure — a loop or a timeout — `fetchOne` asks once more with
`redirect: 'manual'` and reads the `location` header. One hop instead of twenty,
no race, and the answer is positive evidence rather than an inference from having
given up:

```
The venue's site is behind a ticket queue (royaltickets.queue-it.net)
 — nothing is broken, and it lifts when the on-sale rush does.
```

Three things keep the probe honest:

- **It is matched on the registrable host**, `(^|\.)(queue-it\.net|queue-fair\.net|nkchk\.com)$`,
  not a substring — otherwise anyone could register `queue-it.net.example.com`
  and mark a venue as queued.
- **It is capped at `min(2000ms, the request's own timeout)`.** A waiting room's
  302 is a header with no body; it answers in a few hundred milliseconds or it
  is not what is happening. The budget it spends belongs to every venue after
  this one, and on the scheduled path to Wanderlist's evening email.
- **Its own failure is uninteresting** and swallowed. There is already a failure
  in hand; this only ever upgrades the description of one. An `optional` page is
  never probed at all, since it cannot change the venue's status.

The loop-text match stays as the fallback, for any path with no probe to hand.

### What was deliberately not built

Replaying Queue-it's pass cookie would walk straight through it. Queue-it exists
to ration access, and the posture everywhere else here is to stop when a site
says to — TNB and Sala Radio are paused for less. A waiting room is temporary by
design: it lifts when the rush does.

### A caveat on §9.92 and RADAR_B.md §26

Both attribute a "One moment, please…" page to a specific vendor's bot check.
That page has now been seen from four unrelated hosts — teatrulmetropolis.ro,
cndb.ro, modernism.ro, and here, where it is demonstrably Queue-it. It is a
widely copied template, so **the behaviour in those sections is measured and the
vendor attribution is not**. The retries both shipped are unaffected; the
sentences naming a cause are weaker than they read.

## 9.94 iabilet.ro removed its listing JSON-LD, and took three venues down at once (2026-10-18)

Quantic, Cinema Europa and Expirat Halele Carol all reported *"The page loaded
but no events could be read from it — its markup has probably changed"* in the
same check. It had. One upstream change, three venues, because all three are
iabilet: two on its own venue pages, Expirat on an iabilet **whitelabel** under
the venue's own domain.

### What changed

Nothing was down and nothing was blocked. The pages serve full-size, fast, no
bot check:

```
iabilet.ro/bilete-quantic-venue-1705/        200  222 KB
iabilet.ro/bilete-cinema-europa-venue-5877/  200  180 KB
tickets.expirat.org/                         200   97 KB
```

What vanished is the structured data:

| | `application/ld+json` | `"@type":"Event"` | rows in the HTML |
|---|---|---|---|
| Quantic | **0** | **0** | 24 |
| Cinema Europa | **0** | **0** | 19 |
| Expirat | **0** | **0** | 22 |

The programme never left. It is served plainly, in rows the site has presumably
been rendering all along:

```html
<div data-event-list="item" class="row event-list-item event-is-future event-single-day"
     data-likable-item="event/131445">
  <div class="col-xs-2 col-event-date"><div class="date"><div class="date-start">
    <span class="date-day">18</span><span class="date-month">oct</span>
  </div></div></div>
  <div class="title"><a href="/bilete-concert-vlad-dobrescu-guests-131445/?ica_source=VenuePage…">
    <span>Concert <strong>Vlad Dobrescu &amp; Guests</strong></span></a></div>
  …<div class="price">de la 30 lei</div>
</div>
```

**Only the listings lost it.** An event's own page still carries its Event
block, and a bundle page still carries its `data-is-tariff` rows — both checked
against the live site. So everything downstream of the listing was fine, and the
repair had one job.

### `iabiletRows.js` returns the blocks the JSON-LD used to

The design decision worth recording: the new reader hands back objects with
`name`, `url`, `startDate`, `endDate`, `image`, `description` and `price` — the
subset of schema.org that these adapters actually read. `isBundle`, `follow` and
the screening loop all keep working against a vocabulary they already know.
Teaching three readers a second vocabulary would have spread one site's change
across every file that touches this host.

Two templates, one row marker (`data-event-list="item"`), differing in the one
way that matters to the caller:

- **venue page** — `<span class="date-day">18</span><span class="date-month">oct</span>`,
  a date and no clock, which is why Quantic and Europa still pay for a hop;
- **whitelabel** — `duminică, 18 octombrie, ora 19:00 acces de la 20:00`, date
  and hour in one sentence, so Expirat's cards arrive complete.

Three things the rows force that the JSON-LD did not:

- **No year, anywhere.** "18 oct" goes through `inferYear`, which is why `now`
  is a required argument rather than a convenience: a listing read in December
  must roll January forward, and a reader defaulting to `new Date()` would be
  right in testing and wrong for two weeks a year. A multi-day run's end is
  anchored on **its own start**, not on today, or a weekend opening 30 December
  would close eleven months before it opened.
- **`ora` beats `acces de la` on the whitelabel card too.** The §9.87 rule,
  applied to a second template: the doors are earlier, and reading the last
  clock on the line would send you an hour early to every row that publishes
  both — which at Expirat is most of them.
- **The campaign query is stripped.** `?ica_source=VenuePage&…` is on every
  anchor. `link` is an event's identity here — the detail hop fetches it, the
  cache is keyed on it — so a URL carrying which page you arrived from would key
  one event two ways the day iabilet renames a campaign.

### Three ids, one reader

`iabilet`, `quantic` and `expirat` are now all `iabilet.js`. They were three
different things — `expirat` was the generic JSON-LD reader, `quantic` was that
plus a hop for the hour (§9.87), `iabilet` was the two-hop bundle reader
(§9.7) — and rebuilding all three on row markup produced the same reader three
times. The ids stay because the id is what the Venues tab prints, and because
each carries its own `minItems`, which is the per-venue floor that catches the
next template change the way the gate caught this one.

**Whether to hop is now a test on the data, not a flag per venue**: a row whose
date already carries a clock is never followed. Expirat therefore costs exactly
one request per scan; Quantic costs one per concert.

### The quieter half: the CDATA wrapper went too

iabilet used to wrap every `ld+json` body in `/*<![CDATA[*/ … /*]]>*/` and
`EVENT_LD` **required** it. The pages that kept their JSON-LD now emit it bare.

That one would not have shown up as a red venue. `extractDetail` reads a
followed page's own block to tell a screening from a bundle; with no block it
returns null, stores nothing, and re-fetches the same pages forever. A venue
that still works, slowly, is exactly the fault nobody reports. The tag is now
matched loosely and the wrapper stripped if present, so both shapes read.

### What was lost, and what it would cost to get back

**Expirat's prices.** The whitelabel card prints no price at all, and the
`offers` block that carried it is gone. Recovering it means a hop per event —
about twenty-two requests a scan, to a host already being asked for Quantic's —
for a number that is on the ticket page the card already links to. Left out.

Live, after the repair:

```
Quantic                | ok |  23 events | 21 timed | 21 priced
Cinema Europa          | ok |  12 events | 12 timed | 11 priced
Expirat Halele Carol   | ok |  22 events | 21 timed |  0 priced
```

The two untimed Quantic nights are untimed at the venue: their own pages print
neither `ora` nor `acces de la`. Null, not guessed.

## 9.95 Odeon's programme left the page, and the gate blamed the reader (2026-11-06)

Teatrul Odeon reported *"The page loaded but no events could be read from it —
its markup has probably changed."* It had not changed. The programme was simply
no longer there.

### Where it went

teatrul-odeon.ro still runs **EventON 4.6.8**, and that plugin is now an empty
shell nobody removed. The homepage carries
`<div id='evo_global_data' data-d='{"calendars":[]}'>`; the old programme page
server-renders the theatre's own *"Programul lunii se va anunța ulterior."*; and
the plugin's own AJAX, called with the page's real nonce and shortcode, answers
`status: GOOD` with `json: []` over a window its `debug` field puts at
31 Oct 2026 → 31 Aug 2027. Ten months, nothing.

The programme is drawn in the browser by a third-party widget service:

```
projects.doimih.net/hub/api/embed/calendar.js?tenant=tenant-teatrul-odeon&api_key=ntk_live_…
projects.doimih.net/hub/api/embed/hero-carousel.js?…
projects.doimih.net/hub/api/embed/spotlight.js?…
```

Checked for the visible card text — "Intrarea liberă", a start time, a hall
name — across `/`, `/programul-teatrului-odeon-pe-zile/`, `/evenimente/` and
`/stagiune/`: **zero hits in any page's HTML**. It is not in WordPress either;
the REST API exposes only `post`, `page`, `portfolio` and the stale
`ajde_events`.

**Paused**, rather than chased. Reaching the programme means calling a vendor's
API with a tenant key lifted from Odeon's page source — closer to their own box
office (`bilete.teatrul-odeon.ro`, whose `/api/shows` answers **401**) than to
reading a theatre's HTML.

### The near-miss, recorded because it nearly shipped

Working only from EventON's answers, this log briefly concluded that **the
theatre had published nothing for ten months**. A screenshot of the live site —
*Încăperi ale scrierii*, 6 November, Sala Studio, 19:30 — showed that was false.
Every reading was correct and the conclusion was wrong: asking the calendar is
not the same as asking the theatre, and one source stated confidently is how a
reader ends up trusting a dead plugin over a running box office.

### What changed in the gate

Zero events has two causes and `assess` cannot tell them apart: the reader
broke, or the programme is not on the page. The message asserted the first, and
was right every time until this venue. It now names both and asserts neither:

> No events could be read from the page — either its markup changed, or the
> programme is no longer published on it.

**The status is unchanged.** `parser-broken` is what puts a venue in front of a
person, and an unknown dressed as "nothing on" would hide the breakage this gate
exists to catch.

### Why there is no "the site says it is empty" opt-in

The obvious next step — let an adapter report that the page itself said it had
nothing, and call that `empty` — is the one thing this venue argues against.
Odeon's page *does* say so, in its own words, while the shows are running. A
site's own "no events" message turned out to be the least trustworthy signal on
the page. Had the gate been taught to believe it, Marquee would have reported
"nothing upcoming" for a theatre playing that night, which is worse than
reporting a breakage that isn't one.

## 9.96 CNDB's registration form, which appears without warning (2026-11-10)

CNDB mostly does not sell tickets. It gives a performance away free and takes
bookings through a **Google Form** — and the form is often added to an event's
page days after the event itself goes up, with no announcement and no visible
rule about when. A free show with a form fills fast, so the moment the link
appears is the thing worth knowing, and it was invisible to Marquee.

Measured on 2026-11-10: seventeen upcoming events, eleven detail pages read,
**four carried a form and the calendar page carried none**. The form exists only
on the event's own page.

### Reading it

Each upcoming event's page is now read for one fact: is there a registration
form on it yet. Where there is, the showing comes out `ticketState: open` with
the form as its `ticketsUrl`.

**That one line is the whole feature**, because everything downstream already
exists. `diff.js` reports a showing going `none` → `open` as `tickets-opened`,
so a form landing on a page reaches the Changed filter, the notification and
the evening mail with no new vocabulary anywhere; the event joins the "On sale"
filter; and `wanderlist.js` prefers `ticketsUrl` over `link`, so keeping the
showing saves the form itself rather than the page about it. One tap from the
card to the booking.

Live, the first time it ran: 17 events, **7 with registration open**.

### The link is the signal, never the sentence

The heading above it has been seen as **Participare** ("Intrarea este liberă, pe
baza de înscriere in formularul disponibil AICI"), as **Înscriere**
("Participarea este gratuită pe baza de înscriere în formularul disponibil
AICI"), and absent altogether on a page that had a form anyway. Matching the
prose would have missed two of the four found. So `registrationForm()` matches
the URL — `forms.gle/<id>` or `docs.google.com/forms/…` — and nothing else.

The long shape arrives `&amp;`-escaped out of the HTML and is decoded; beyond
that the URL is left exactly as CNDB published it, `?ts=…&edit_requested=true`
and all. It is their link, and a tidied one that no longer matches theirs would
be a worse answer rather than a better one.

### Only a form found is ever remembered

`extractDetail` returns a record for a page with a form and **null for a page
without one**, which the scan reads as "store nothing, ask again next time".

This is §9.80's rule applied where it actually bites. Normally the volatile
fact is the presence of something; here it is the **absence**. A cached "no form
yet" would mean not re-reading that page, and re-reading that page is the entire
feature — the cache would quietly switch off the thing it was added to support.
A form that IS found keeps its record for a day, not the default week, because a
form can be taken down or replaced and a day bounds how long a dead link sits on
a card.

Steady-state cost is therefore one request per *form-less* upcoming event per
scan — about twelve, at a second each, which is also why `MAX_FOLLOWED` is 20
and scan.js's budget of twelve bites first, handing the oldest pages out across
consecutive scans with the soonest show at the front of the queue.

### What `open` means here, and what it does not

It means a registration link has been published. **Not that places remain.** A
Google Form that has stopped accepting responses still answers at its URL, and
nothing on CNDB's page says otherwise, so neither does Marquee. That is the
trade the feature is for: knowing within a scan that booking opened, rather than
knowing how full it is. For a free show that fills in hours, the first is worth
far more than the second — but a card saying "tickets" here is reporting the
venue's announcement, not a seat count.

## 9.97 Excelsior's queue did not lift, and the message had promised it would (2026-12-02)

Two months after §9.93, Teatrul Excelsior still reports a ticket queue. The
message Marquee shows for it ends *"and it lifts when the on-sale rush does"* —
a prediction made in October, and wrong.

### What is actually in front of the site

Every path answers 302 to `royaltickets.queue-it.net`, checked on 2026-12-02:

```
/                     302  →  royaltickets.queue-it.net/?c=royaltickets&…&man=All%20Pages…
/program/             302  →  the same
/robots.txt           302  →  the same
/sitemap.xml          302  →  the same
/feed/                302  →  the same
/wp-sitemap.xml       302  →  the same
/wp-json/wp/v2/types  302  →  the same
```

**A queue in front of `robots.txt` is not managing a ticket rush.** The FNT
on-sale ended in early November; this is Royal Tickets using Queue-it as blanket
protection on the whole site, and there is no unqueued surface left — no feed,
no sitemap, no REST API.

### Why this does not change the decision in §9.93

If anything it firms it up. Replaying Queue-it's pass cookie was declined there
on the grounds that a waiting room rations access on purpose. The new fact —
that it also stands in front of a robots file, which no human visitor queues for
— reads as bot protection rather than fairness, and walking through bot
protection is more clearly circumvention of an access control, not less. Still
not built.

### And there is no second source

Checked, the same way Odeon's were (§9.95): **iabilet** answers *"Nu am găsit
evenimente cu bilete disponibile"* for "excelsior"; **entertix**'s 293-event
theatre listing mentions it zero times; `royaltickets.ro` does not resolve from
here at all. Excelsior sells only through its own queued site.

### What changed

The message. It now says what is true and stops forecasting:

> The venue's site is behind a ticket queue (royaltickets.queue-it.net), which
> answers every page instead of the programme. Nothing is broken here.

A test pins the absence of the forecast, because the first wording read as
reassurance and aged into a falsehood on the owner's screen for two months.

**No stale programme was shown meanwhile**, which is worth recording as the one
thing that went right: a throttled venue contributes no events, and
`carryUnanswered` carries its showings only in the change-detection snapshot, so
October's Excelsior dates were never displayed as if current. The venue's own
Notes carry the date and the state; the status line no longer carries a promise.

### 9.x Kept rows say where they came from (2026-12-04)

A keep's Description (`describe` in `wanderlist.js`) is the venue's own synopsis when a
reader found one, then the facts Marquee can state, a paragraph each, then the shared
source line `📡 Via Marquee — listed by <venue>.` (`withSourceLine`,
`src/shared/findings.js`) — the same line Radar-B writes, which Wanderlist shows as a
Source section. A row with no synopsis used to read only "Cheapest published ticket
N lei."; it now at least says where it came from.

## 9.98 Health is a verdict, not a status code — the venue audit (2026-12-04)

A full audit of the venue sources, prompted by three paused venues and a
Venues tab that could say "not readable" but not *since when*, *how often*, or
*what to do*. The four paused venues were looked at individually, one adapter defect was
found and fixed, and the health model was rebuilt around the question the
owner actually asks: **can I trust what the programme shows for this venue
today?**

### The paused venues, one by one

| Venue | What answers | Cause | Fixable here? | Decision |
|---|---|---|---|---|
| **Sala Radio** | HTTP 200 from a dev container (150 KB, Cloudflare JSD script present); a bot check from Vercel's egress, four checks of four per its Notes | Cloudflare bot management scoring datacenter IPs (§9.86) | No — a JS challenge wants a browser, and passing it from a server is circumvention | Stay paused; check by hand, or re-test from production with the new **Test** button, which runs from Vercel's own network |
| **Teatrul Odeon** | The page; the programme is drawn by a `projects.doimih.net` embed whose key sits in the page source (401 without it). The box office SPA's shop API needs a theatre GUID header and a session | The programme left the HTML (§9.95) | Technically yes, by calling a vendor's API with a key lifted from someone else's page. Not done — whether that is authorised is the owner's call, and the theatre is the one to ask | Stay paused; check by hand |
| **TNB** | TCP reset on every path, `robots.txt` included | Refused at transport level from datacenter IPs | No | Stay paused; check by hand |
| **Teatrul Excelsior** | Queue-it redirect on every path, `robots.txt` included (§9.97) | Blanket bot protection, no second source | No | Stay paused; check by hand |

No venue's status was changed by this audit. One probe was not made: a call to
Odeon's box-office API using the shop's own session header was stopped before
it went out, as access the theatre had not offered. It stays unmade.

### The defect: Cinema Europa read 2 of 17

iabilet's weekend bundles changed their tariff rows from
`21:00 - The Thing - Bilet` to `21:00 • The Thing - Tarif intreg`. `parseTariffName`
knew one separator and two tier words, so every bundle with the new template
read only its stragglers. Live: **2 events before, 17 after**. The separator
class is now `[-–—|•·]`, the tier suffix takes `bilet|tarif|abonament|preț`, and
a fixture cut from the live page pins it (`iabilet-bundle-bullet.html`).

It reached the owner as *"Only 2 events could be read, fewer than the 3 this
venue normally lists"* — caught, but only because 2 happened to sit under a
floor of 3. Had the template change left three rows readable, a venue that
answered 200 and parsed *something* would have looked healthy. That gap, a
read far below the venue's own usual count, is what the partial verdict below
closes.

### Kinds, verdicts and the partial read

`scan.js` statuses are unchanged (`ok`, `empty`, `parser-broken`, `throttled`,
`unreachable`, `unsupported`) — Notion, the diff and the service worker all key
on them. Beside the status every result now carries:

- **`kind`** (`health.js` KIND) — *why*, from the evidence: `bot-check`,
  `waiting-room`, `rate-limited`, `access-denied`, `redirect-loop`, `not-found`,
  `server-error`, `timeout`, `dns`, `connection`, `tls`, `js-rendered`,
  `malformed-feed`, `parser`, `below-floor`, `no-dates`, `empty`, `unsupported`,
  `skipped`. A redirect loop with no queue host is no longer called a waiting
  room. Malformed JSON from a feed used to read as "unreachable"; it is now
  `parser-broken`/`malformed-feed` (or `unreachable` when the "feed" was an HTML
  error page). A page whose programme is mounted by a widget script or a
  framework shell is named `js-rendered`, with the widget's host and never its
  key.
- **`health`** (`judge(result, record)`) — a **verdict** against the venue's own
  history: `healthy`, `healthy-empty`, `partial`, `field-loss`, `blocked`,
  `rate-limited`, `js-only`, `network`, `parser`, `unsupported`, `skipped`.
  - **Partial** needs three earlier good reads with a median of at least 8, and
    today under 35 % of it. That is what Europa's 2-of-17 would have tripped.
    Small venues and new ones are never called partial: a quiet week is not a
    regression.
  - **Field loss** needs a field (time, poster, price, link) at ≥ 80 % before and
    ≤ 20 % now, over at least five events — a template change that keeps titles
    and drops times.
  - **Healthy-empty** with a history says "usually lists about N", so an empty
    read of a busy venue is visible as unusual without being called broken.
- **The invalid-date gate.** More than half the rows carrying unparseable dates
  is `parser-broken`/`no-dates`, not a short programme.

**A partial read does not count as an answer.** It is excluded from the
answered set in all four places that compute one (`scanClient.js`, `notify.js`,
`marquee-sw.js`, `serverScan`), so the events it missed are carried, not
reported as cancelled.

### History, in KV, bounded

`marquee:health` (Upstash, same store as the detail cache) keeps the last **10**
checks per venue, keyed by host + path, pruned after **120 days**. Each entry:
time, status, kind, verdict, HTTP status, event count, field coverage, duration,
request count, reader. Not in Notes (the owner's field) and not in a new
endpoint: it rides `api/marquee-scan.js` as `mode: 'health'`. Only the
scheduled scan and an app-initiated check with `record: true` write it; a test
never does.

### Last Checked now means "last read"

Notion's field description always said it; the code wrote it on failures too.
Now a failure leaves Last Checked alone and dates itself inside Last Result —
`not read on 2026-12-04 — The site answered with a bot check.` — so "last
worked" and "last tried" are both on the row. Rows written before this keep
their old values; the Venues tab prefers the history's `lastOkAt` when it has
one.

### Backoff and one retry

- **Backoff (scheduled scan only).** After 3 consecutive *access* refusals
  (bot check, waiting room, access denied, connection reset, redirect loop) the
  nightly scan stops asking for 2, then 4, then 7 days, and writes
  `not tried on … — refused on the last N checks (…); the scheduled check will
  ask again on DATE`. A manual check from the app always tries. This is the
  "don't knock on a bot check every night" rule; it is not a status change and
  never pauses anything.
- **One retry for a transient failure** (timeout, 5xx, network, DNS), at the end
  of the run, only if the start budget remains and nothing was truncated. **A
  429 is never retried** in the same run.

### Test source

`POST /api/marquee-scan {mode:'test', venue}` — one bounded read: no store, ten
seconds, at most three detail pages, no enrichment, nothing written. Returns
the request trace, the schema.org blocks found, the parsed/upcoming counts,
field coverage, five sample events and a trust level (`ready` / `uncertain` /
`no`) with its reasons. In the app:

- **Add/Edit venue → Test source**, once a reader matches the URL. The result is
  tied to the URL it was run on. A **new** venue that tests `no` is added
  **paused**, and the button says so; an edited venue is never paused by a test.
- **Venues → Test** on every row with a reader. Because it runs on Vercel, it
  answers the question a dev machine cannot: is this venue readable *from
  production's network*.

### The Venues tab as a dashboard

Each row answers: is it monitored, when did it last work, what happened last
time, is there anything to do, where is the official page. A summary line
counts monitored / paused / checked-by-hand / needs-attention; a failing venue
gets a coloured edge, a streak chip ("3× in a row"), and a sentence saying its
showings are **left off the programme until a check reads it again, and nothing
of it is reported as cancelled meanwhile**. A "Recent checks" disclosure shows
the history. The generic schema.org reader is labelled as such.

**Checked by hand.** A paused venue has a **Checked today** action that writes
`checked by hand on DATE` to Last Result — no schema change, since nothing else
writes that field while a venue is paused. That is the whole manual fallback:
Marquee records that you looked, links you to the page, and does not become an
event-entry form.

### Left alone on purpose

- No browser automation, proxy, or new dependency. Every venue that fails here
  fails on an access control, and the fix for those is a browser on a
  residential IP — circumvention by another name.
- The Notion schema is unchanged.
- `cndb` still accepts archive season URLs (`/calendar/2026-2027/`) as well as
  the rolling `/calendar/`; the adapter note says to use the latter. Narrowing
  the host match would break any row already saved with a season URL, so it is
  left as a note.

## 9.99 "In Wanderlist" means this night (2026-12-06)

ARCUB's *Cineva are să vină* on 7 December read **in Wanderlist**. The only
Findings row was the 9 September night, ticked Attended. `annotateSaved` counted
any row with the production's title and venue as "you have this", and on a
one-night card the chip said so flatly.

Now `saved` means a night of *this* run is in Wanderlist, or a row with no date
at all (nothing says it is another night). A row on a date the run doesn't list
is `elsewhere` and is said as what it is, in the quiet chip, not the green one:
**seen 9 Sept** for the latest night you attended, else **kept for 12 Dec**. It
is not highlighted as kept, "hide kept" doesn't hide it, and Keep stays open;
the Keep sheet already names the other date. A night of this run that is already
ticked Attended reads **in Wanderlist · marked attended**: a listed night is today
or ahead, so the tick is early, usually a slip (Filarmonica's *Concert de iarnă*,
6 December, was the case). `wanderlistLabel` in `findings.js` writes all of it;
`Programme.jsx` shows it. Radar-B shows the same "seen" chip (RADAR_B.md).

## 9.100 Too few is a warning, not a failure (2026-12-16)

Teatrul Metropolis read 3 events against its floor of 4 (`minItems`), mid-December,
with the theatre a few nights from its winter break. The gate called that
`parser-broken`: the venue showed red as "not readable" and **all three shows were
thrown away**. A reader that is broken almost always reads nothing; three
well-formed, dated rows looked far more like a short programme.

Now a read below the floor, but above zero, goes on: `scan.js` returns it as `ok`
(or `empty` if all of it is past) with `kind: 'below-floor'` and a detail that says
both readings ("a short programme, or a reader that is starting to miss some").
`health.js` `judge` makes that a `partial` verdict whatever the history says, which
already meant (§9.98): shown, and not an answer, so `answeredVenues` leaves it out
and its missing showings are carried rather than reported as cancelled. The
programme's notice block lists partial reads too, in amber (`trouble__row--partial`),
with the note, above the shows it kept. Zero events, a bot check or a failed status
line are unchanged.

This trades one thing knowingly: a reader breaking halfway now shows what it still
reads plus an amber line, instead of a red line and nothing. The amber line is the
same alarm, and the shows that did read were never wrong.

## 9.101 Yesterday's nights leave with yesterday (2026-12-17)

A check runs only when asked for, so the programme on screen is the last
check's, and a check from yesterday still holds yesterday's showings. The
client only dropped *today's* started showings, so the next morning opened on
a "Wed 16 Dec" section under a week strip that already began on Thursday.
`dropStarted` now drops every showing dated before today, always: the
"keep today" preference covers today's evening only. Showings with no date
still survive. The programme memo is keyed on the local day as well, so a
page left open past midnight drops them at its next render.

## 9.102 Feedback and labels pass (2026-12-21)

UI only; no adapter, scan or Notion schema change. The same pass Loom, Wanderlist,
Journal of Delights and Radar-B had.

- **One message at a time.** `pushToast` in `App.jsx` wraps the DS `useToastStack`:
  it dismisses the previous toast before pushing, and gives an Undo 7 s (plain 4 s).
- **New messages**: a check's result (venues read, showings, how many failed); venue
  added / saved / paused / resumed (Undo) / removed (Undo) / checked by hand; a
  production ignored or un-ignored (Undo); watching gained an Undo, and un-watching now
  says so (Undo); "what changed" put away (Undo); Settings saved or disconnected; a keep
  taken back says so.
- **Remove has an Undo.** `restoreVenue(id)` on both clients: Notion PATCHes
  `archived: false` on the same page; the demo keeps removed venues in a session map.
  The ConfirmModal stays: Undo is a second chance, not a replacement for the first.
- **Check venues is a labelled button** (DS `Button`, "Check" under 400px). As a
  `selected` `IconButton` it was announced as a pressed toggle. Settings keeps its gear,
  with a title.
- **Venue rows** name their venue: "Pause Teatrul Excelsior", "Edit …", "Remove …",
  "Checked today: …", so a screen reader's button list is usable.
- **Layout**: tabs 40px, search 34px, filter and facet chips 32px and never wrapping;
  chip tracks fade at the right edge; the subtitle ellipsises instead of wrapping at
  360px; the demo banner is one sentence.
- **First visit**: `FirstRunHint.jsx` (key `marquee_hint_seen`).
- Tests: `feedback.ui.test.jsx`.

## 9.103 A blank programme is not a broken reader (2026-12-22)

Teatrul Metropolis showed as "No events could be read". Its page loads as usual; the
list on it is blank, the heading "PROGRAM" followed directly by the contact block. Its
reads had run down 12, 9, 3, 2, 0 through December. A reader may now declare
`nothingListed(pages)`, true only for its own page's known blank form: the venue is then
`empty` / `nothing-listed`, with "no shows listed on it at the moment". It counts as
`partial`, so a list that is blank for an afternoon (it was on 10 December) doesn't
report known shows as cancelled. Anything else where the shows should be is still
`parser-broken`, and `scan.js` logs the page's words to the server log for the next time.
Sala Mare is also let to other producers; those nights are sold elsewhere
(biletlateatru.ro) and aren't on the theatre's own page.

## 9.104 One design with Radar-B and Wanderlist (2026-12-22)

UI only; no adapter, scan or Notion schema change. The three city apps share a design,
[`src/city/`](src/city/CLAUDE.md); read it before restyling anything here. This app's own part is
`palette.css` (a lobby at dusk: one plum family) and `marquee.css`, rewritten.

- **Brass means you can still get in**, and nothing else: a lit bulb on a night, a card, a tile and in
  the week. Sold out is an unlit bulb, no longer red: red and rust are for a venue that failed to read.
  This replaces the green / brass / red coding of cards, dates and change rows (§9.17, §9.74).
- **One pill for type, venue, hall and Show.** The label in the gutter says which level it is; the
  separate square shape for facets is gone. The path line appears once something is chosen.
- **Search** is behind the magnifier, as in the other two, and stays open while it holds words.
  List / posters moved to the tabs' bar.
- **Venues**: name, state, address and last check; the reader, its config and the cache are folded
  under "How it's read", open when there is no reader.
- **Back** closes the dialog on top (`BackCloses`). A plain message is dismissed when a sheet opens,
  since it lay over the sheet's buttons; one with Undo stays.

## 9.105 The three city apps, closer (2026-12-22)

UI and bookkeeping only; no adapter or schema change. The shared parts are described in
[`src/city/CLAUDE.md`](src/city/CLAUDE.md).

- **Violet, not plum**: beside Radar-B's honey and Wanderlist's old coral the mark read as another orange.
- **A production has its own page** (`EventPage.jsx`). Nights are chosen there; the card names the first
  three. Keep / Hide / Bring back replace Keep / Ignore.
- **The cascade and the facets are in the funnel's sheet**, with evenings and weekend; the kinds stay on
  the page. One venue's list still has no day headings (§9.58), but its days are marked for the week row.
- **A run is on each of its days**, folded under "2 more this day, shown in full above" (`withContinuing`).
- **The last programme is kept** across a visit to another app (`loadCache`).
- **A "What changed" row clears every filter** before it goes to its card.
- **`recordScan` writes are paced** (three, then one every 0.9 s): fifteen at once spent the relay's
  allowance and Wanderlist, opened next, was refused.

## 9.106 iabilet's listing has more than one page (2026-12-23)

A venue page on iabilet.ro prints 24 rows and a "mai mult" button. The reader took the first page
as the whole programme, so Quantic stopped at 24 shows with three pages listed; nothing looked
wrong, because 24 is a healthy count.

- **`nextPage(page)`**, a new optional adapter hook. Each page links only to the one after it, so
  `scan.js` walks them, up to `MAX_LISTING_PAGES` (5). They are read on every check: `follow` would
  have cached them and charged them to the detail budget (§9.78), and these pages are the programme.
- **A later page that fails is a partial read** (`page-missed`): what did load is shown, with an amber
  line, and shows on the missing page are carried rather than reported as cancelled (§9.100's rule).
  A linked page with no rows on it counts as failed, which is how a bot check at HTTP 200 is caught.
- `MAX_SCREENINGS` is 60, so later nights get their hour too. A dozen are read per check, soonest first.
- The first check after this lists Quantic's later shows as new. They were always there.
- **mystage.ro looks capped as well**, at 10 shows a venue; not touched here.

## 9.107 mystage: every show, sold-out nights, and companies (2026-12-23)

*De Profundis* sold out before it was noticed, and Marquee said "no tickets listed" about it.

- **Seats in the hall and none left is sold out, with or without a price.** mystage drops the price of
  a category once it is gone. This replaces §9.47's "no price means not on sale": in every page checked,
  the nights shaped like that are the ones mystage itself labels "Sold Out". It also applies to
  Metropolis's co-productions, where the theatre's own page says nothing (§9.62).
- **A page describes ten shows and lists the ids of all of them.** `nextPage` reads the public catalogue
  (`/locatii`) for the rest; seats come from the same production's other dates or, failing that, the
  show's own page (`enrich`, 8 a round, 2 rounds). A show whose page failed is listed without ticket state.
  A failed catalogue is a partial read. The private API is not used: robots.txt refuses it.
- **A company's page (`/organizatori/…`) can be watched.** An event keeps the row's name as its `venue`,
  because diffs, filters and carried results all go by it, and has `place` for the real theatre, which is
  what the card's hall, the map and a saved Wanderlist place use.
- **A night on two watched rows shows once**, under the theatre (`touring.js`, matched on mystage's place
  id in the row's URL or Adapter Config). An unread theatre row still covers its nights. A theatre watched
  through another site isn't matched, since nothing there carries that id.

## 9.108 Linotip, on Eventbook (2026-12-23)

Read off its Eventbook hall page; its own site was unreachable when this was written. Two fixes came with it:
a range ("în intervalul 11:00-14:00") starts at its start, where the last-time rule had been taking its end,
and `/theater/` links are read. Its page mixes workshops with performances, and both are listed.

## 9.109 Teatrul Grivița 53 (2026-12-23)

`grivita` reads the `"shows"` array the theatre's Next.js homepage carries for its calendar: every date with
its year and hour, poster and ticket link. Tickets are on bilet.ro, behind the same waiting room as CNDB's, so
there is no price or seat count, and "sold out" is known only if the theatre changes its own button to say so.

## 9.110 Excelsior is back; the other three re-tested (2026-12-23)

Queue-it no longer fronts teatrul-excelsior.ro. The Test action run from production read the listing and its show
pages with HTTP 200, so the venue is active again. Its Radar-B exclusion follows from that.

The same test from production: **Sala Radio** 403 with a bot check, **TNB** no answer at all. Odeon's programme
is still drawn by the widget (§9.95).

## 9.111 A calmer list (2026-12-23)

- **Warnings are one line**, "6 venues need a look", leading to the Venues tab, which has each reason. A
  partial read counts. Six warnings with their reasons had filled a phone's first screen.
- **Titles are cleaned for showing only** (`title.js`): capitals, a film's second language on its own line,
  the age and a repeated day or venue out of the name. Identity, diffs, Wanderlist matching and what goes
  into Notion keep the venue's own title. A second name is split off only for films with exactly two parts,
  since at a concert "A / B" is two bands.
- **Tickets on sale goes unmarked** in the list, as does a roomy seat count; both are on the show's page.
  Marked: new, back, nearly gone, sold out, no tickets listed. This supersedes the "tickets" chip and the
  list half of §9.72, and the lit bulbs.
- The week's dots, and their scale against the week's median, are now a bar (`src/city/WeekStrip.jsx`).
- Eventbook's `postergeneral.jpg` is its own logo and counts as no poster.

## 9.112 The venues of a chosen kind, on the page (2026-12-23)

Asked for after the redesign had put every venue filter behind the funnel. Choosing a kind on the page's row
opens a second one with the venues that have some of it, fullest first, and one tap narrows to one. No kind,
no row; one venue, no row. It is the cascade's own state (§9.60), so the funnel agrees with it. "All", or the
same kind again, clears the venue too, since its row is gone. Halls stay behind the funnel.

## 9.113 A marked day leads somewhere (2026-12-23)

The owner asked why days with nothing on were circled: the ring was a plan in Wanderlist, but a day with no
shows wasn't in the list, so a tap skipped past it and the plan was never named. Here and in Radar-B such a day
now has its heading with the plan under it (`src/city/plans.js`), up to the last day listed, except while
searching or narrowed to a venue, a status or a time. The mark is the same in all three apps: a ring for
planned, filled for going.

## 9.114 A plan that is nearly sold out (2026-12-23)

The evening email reported what changed at a venue, never what that meant for you: a night planned in
Wanderlist could go from 60 seats to 6 unsaid, and the first word of it was "sold out". `api/_lib/marquee/scarce.js`
now sets the night's check against the plans that aren't marked Going, and one with `SEATS_SCARCE` (10) seats or
fewer leads the email and its subject. Once per plan and date, remembered in KV after a real email has gone. The
match is `findings.js`'s `savedShowing`, so it covers what a card calls "in Wanderlist", and only venues that
publish seat counts.

## 9.115 Audit (2026-12-23)

"Gone from the programme" was judged by UTC's day, so a matinee that had left the page by the evening check read
as cancelled, and so did last night's show after midnight. Both diffs now use Bucharest's clock and the showing's
hour. "Checked yesterday" after midnight had the same cause (`format.js`). The Venues tab's check history now
reloads after a check: it waited on `scan.checkedAt`, which does not exist (`scannedAt`).

## 9.116 Watches are kept in Notion (2026-12-23)

A watch lived in the browser that made it, so the evening check, which runs with no browser, could never say a show
was back. It is now a line in the venue's own row, column **Watching**: `Title │ missed 2026-12-27 │ since 2026-12-23`,
with `key …` where the identity isn't the title. `src/marquee/watch.js` writes it and `serverVenues.js` reads it;
change both or neither.

- **localStorage is a copy.** Notion decides about any watch it has been told of, so one called off elsewhere goes here
  too. One it was never told of (`synced` missing) stays and is sent on the next open, which is how watches from before
  this moved over.
- **One watch is written at a time, onto the row as it is now** (`setWatch` reads it first), so two devices don't undo
  each other.
- **A return leads the evening email's subject**, with a link to the tickets. A new night that is already sold out is
  not a return, in either diff. Only active venues are checked, as ever.
- The server's `productionId` ignored `productionKey`, so it would have missed any show identified by one.

## 9.117 Skipped is not seen (2026-12-24)

Wanderlist can now close a row as **Skipped** (WANDERLIST.md, "Attended, Skipped, Paid"). A night of this run that you
skipped reads **in Wanderlist · skipped**; one skipped on another date is neither *seen* nor *kept for*, so a new run
of the show is offered like any other. It leaves the week's plans, and the email's seat warning (§9.114) leaves out
what is skipped, has anything noted as paid (0 included) or has a ticket on file.

## 9.118 The evening email, readable (2026-12-25)

- **Days are said as "Wed 30 December, 21:00 · in 5 days"**, one row per show with its nights together, under what
  happened (on sale, gone, sold out, new). The title leads to the tickets. `dayName` and `howSoon` in
  `api/_lib/reminders.js`; the "nearly sold out" warning uses them too.
- **Another evening of a film already showing is no longer "new"** (`withoutRepeats`). Cinemas are read ten days ahead
  (§9.8), so every evening one more day came into view and all of it was reported: 8 of 10 changes on 24 December. The
  app does the same since 2026-12-26: `withoutRepeats` in `changes.js`, so "What changed", the "new" tag and the
  Changed filter agree with the email. A film you watch is still reported as back.
- The section sits above the signature, not after it, and ends by saying what it was compared with.

## 9.119 What is kept is folded, not hidden (2026-12-26)

- A run with `savedAll` goes under its day's "n already in Wanderlist" (`KeptFold`, `src/city/Fold.jsx`), which says
  when one is nearly sold out. A run with a night still undecided stays in the list, so a date added to a kept run
  brings it back. One venue's list has a single fold at its end.
- Counts, chips and the week's bars leave out what is folded (`isFolded` in `App.jsx`). A day with nothing else can still
  be tapped in the week. Nothing is folded in a search or under Changed, Kept, Watching or Hidden (`lifts` in `facets.js`).
- The Settings switch is gone and a stored `hideKept` is ignored; the name lives on only as what a facet lifts.
- "What changed" opens the fold a run is in before scrolling to it (`reveal`), "more this day, shown in full above" included.
- Fixed on the way: the kinds and venues showed totals during a search instead of what it found; a day named a plan
  just above the same show; Clear in the filter sheet left Escape doing nothing.

## 9.120 Hidden everywhere, and the right evening (2026-12-26)

- **Hides are in Notion**, in `Hidden` on the venue's row, a title a line (`hidden.js`, on the pattern of Watching, §9.116).
  Notion decides about what it has been told of (`marquee_hidden_told`), so a show brought back on one device comes back
  on the others; one hidden offline is sent when the app next opens. Hides made before this are sent the same way.
- **"Concert simfonic" is matched by its day.** `sameEvent` took the first of the same title and hall, so Wanderlist could
  give 21 January the picture and link of the 14th. A production with a `productionKey` goes in the ledger as `byDay` and
  matches only on a day in common; of several alike, the one on that day wins.
- **A keep takes the picture along** (`pictureProps`, `src/shared/findings.js`), as an address in Wanderlist's Photo. A
  ticket seller's stock picture is left out, and a row Notion refuses for its picture goes in without it.

### What the audit after it changed (2026-12-26)

- Coming back to the app after a minute reads the venues and Wanderlist again, as the other two do: hides, watches and keeps
  made elsewhere. What was pressed here while Notion was being read wins over its answer (`pressed`).
- A hidden show is out of "What changed", the evening email and the phone's notifications too. Notifications also leave out
  another evening of a film already showing, as the list and the email do.
- A kept run is in the fold of each day it plays, not only its first, so no day is left with a bare heading.
- What Notion was told of hides is kept with its database: connecting another sends them all.
- Wanderlist opens the item, not the picture, when the picture came with the keep (`borrowed`); your own photo still opens.
- On a wide screen the empty panel beside the list no longer holds the mouse wheel.
