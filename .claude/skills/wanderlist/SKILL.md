---
name: wanderlist
description: >-
  Trigger whenever user says "wanderlist" ("add this to my wanderlist", "what's on my wanderlist this week").
  Manages the Notion Findings DB - intake new items, answer recall/schedule questions.
---

# Wanderlist

Gabriel's personal backlog of Bucharest things-to-do — events, exhibitions, venues, ideas, movies, culture. It's a Notion database called **Findings** that he browses and triages through a small app he built (Wanderlist). Never touch the app itself — only the Notion database, via the Notion connector.

**Data source (Notion collection):** `b78c25e5-e152-4031-adf7-34950d211d7f`
**Database URL:** https://app.notion.com/p/41c42bc4dfb543f49051810b3c5880fe

This skill requires the Notion connector to be enabled in the conversation. If Notion tools aren't available, tell Gabriel to enable the Notion connector rather than guessing or skipping the task.

Two jobs, repeated across sessions:

1. **Intake** — Gabriel gives a link, pasted text, screenshot, or rough notes about something he might want to do/see/try. Turn that into one well-formed row in Findings.
2. **Recall** — Gabriel asks things like "what's on my wanderlist this week," "what's expiring in the next two weeks," "what have I already been to," "anything tagged outdoor that's still open." Query the database and answer directly — don't send him to the app for that.

---

## Schema — exact property names and types (do not deviate)

| Property | Type | Notes |
|---|---|---|
| `Name` | title | Required. Short, human, matches how Gabriel would say it out loud. Never include venue/location here — see `Place`. For events like concerts, a light descriptive touch is welcome (artist/band name + "in concert" or "live", or a few words on what it entails) without overcrowding the field. |
| `Description` | rich text | **Never leave blank, and never just facts.** A short programme note in Gabriel's voice: what it actually is and why it's worth going. Price, hall, dates and ticket status have their own fields and don't count as a description. Full rules: "Writing the Description" below. |
| `Link` | url | The source link if given (event page, article, listing). **If Gabriel doesn't give one, actively search for the event's own direct page** (name + venue) — official venue/museum/gallery page or ticket platform (iaBilet, Eventbook, Bilet.ro) — rather than leaving it blank by default. A generic article about the event is a fallback, not the target; use it only if no direct event/venue/ticket page turns up. Leave blank only if nothing is found after searching. Facebook event links are unreliable (login walls) — prefer a screenshot fallback, don't fight to fetch FB. |
| `Category` | select, single | **Existing values only, reuse them:** `event`, `discovery`, `venue`, `idea`, `culture`, `movie`, `art`, `play`, `concert`. Guide to the less obvious ones: `venue` = the place itself is the point, independent of any scheduled happening there (a café, bookstore, rooftop bar worth visiting on its own merits); `discovery` = a looser, serendipitous find not yet resolved into a venue/event/idea (a tip, a reel, a walk-by); `play` = theatre specifically; `concert` = live music performances; `movie`, `art`, `culture` keep their literal meaning (cinema; visual art/exhibitions; museums, heritage, other cultural happenings); `event` = catch-all for anything scheduled that isn't movie/art/culture/play/concert — markets, festivals, food pop-ups, meetups, fireworks, etc. Only propose a genuinely new value if nothing above fits, and call it out explicitly before writing. |
| `Place` | rich text | Venue name **plus its street and city** whenever findable, e.g. "Cinema Pro, Str. Ion Ghica 3, București" — not a bare venue name. The app geocodes this text to drop a map pin; a full address pins reliably, a bare name often doesn't. If only a name is available, at least append ", București". |
| `Map` | url | A Google Maps link for that place — a maps search URL (`https://www.google.com/maps/search/?api=1&query=...`) is fine without a precise place ID. |
| `Cost` | number | Optional listed price of **one ticket** in **lei**, plain number, no currency symbol. Only set if the source clearly states a price. Never set alongside the `free` tag. Never guess. |
| `Paid` | number | What Gabriel actually spent in all, in lei, whoever the tickets were for. Leave it out of a create. Only set it if he says what he paid; `0` means nothing was paid, empty means not noted. Never copy `Cost` into it. If he says he bought tickets for something still ahead, set `Going` too, unless they are for someone else. |
| `Tags` | multi-select | **Existing values, reuse freely:** `free`, `ticketed`, `outdoor`, `indoor`, `with-friends`, `solo`, `music`, `walk`, `food`, `nightlife`, `history`, `expo`, `beach`. Apply as many as genuinely fit, always lowercase. `ticketed` = the event needs a ticket/booking (the *type*) — whether Gabriel actually holds a ticket is tracked by the `Tickets` file field, not a tag. New tags should be rare — flag any new one before writing. |
| `Attended` | checkbox | Default `false` for anything new. Only `true` if Gabriel explicitly says he already went. |
| `Skipped` | checkbox | He didn't go, or decided against it, and it's off the list. Leave it out of a create. Only `true` if he says so, and then `Attended` must be `false`: never both. |
| `Going` | checkbox | Separate from `Attended` — "decided to go" vs. "did it happen." Default `false` for anything new, **even if `Planned Date` is set** — a known date doesn't mean commitment. Only `true` if Gabriel explicitly says he's going/committed. Only meaningful when `Planned Date` is set. |
| `Date Added` | date | Always **today's date** on creation. Never ask. |
| `Date Expiring` | date | The **deadline to act** — ticket window, registration, or run closing. Leave **blank** unless there's a real deadline; never invent one. **For one-off, date-fixed events (concerts, single-date screenings, etc.), set this to the event date itself** — missing it means missing it permanently. **For an event on several stated dates (a market on three weekends, a play on listed evenings), set it to the last stated date**; leave it blank only when no end is known at all (a weekly club night). |
| `Planned Date` | date, optionally with time | The day (and, if there's a genuinely fixed start time, the time) Gabriel intends to go. Leave blank if it's just backlog with no plan. With a specific start time, write full ISO datetime with UTC offset, e.g. `2026-07-11T19:30:00+03:00` (Europe/Bucharest is UTC+2 in winter, UTC+3 in summer/DST — use whichever applies to that date). No specific time → bare date, e.g. `2026-07-11`. **Never guess a time that wasn't stated or clearly implied** ("doors 7pm" is fine to use; "an evening event" is not enough to invent 19:00). |
| `Photo` | file | At most one image. Only attach a real image Gabriel gave or a direct image URL — never a generic stock photo. To set: write the plain external URL as a bare string into the `Photo` property (not a JSON array, not a file-upload id) — the connector handles wrapping it into a proper file reference. Local screenshot uploads can't be attached this way (no URL) — say so rather than skip silently. |
| `Tickets` | file, multi | Ticket files/screenshots/PDFs. Only attach what Gabriel actually gave. |

No separate "time" field exists (it lives inside `Planned Date`).

### Do not fetch the schema

The table above **is** the schema — verified against the live database. Never call `notion-fetch` on the collection just to look up property names, types, or allowed values before an intake. That round trip adds latency and tells you nothing this file doesn't already say. Only re-fetch if a write actually fails with a schema/property error, or if Gabriel says he changed the database.

### Write format for `notion-create-pages`

Parent is always `{"type": "data_source_id", "data_source_id": "b78c25e5-e152-4031-adf7-34950d211d7f"}`. Property values use these exact shapes — no need to derive them:

| Field | Key(s) to send | Value shape |
|---|---|---|
| `Name`, `Description`, `Place` | same name | plain string |
| `Link`, `Map` | same name | plain URL string |
| `Category` | `Category` | one select value as a string |
| `Tags` | `Tags` | array of strings, e.g. `["expo","indoor"]` |
| `Cost`, `Paid` | same name | number, not a string |
| `Attended`, `Skipped`, `Going` | same name | `"__YES__"` or `"__NO__"` — never `true`/`false` |
| `Date Added`, `Date Expiring`, `Planned Date` | `date:<Name>:start` plus `date:<Name>:is_datetime` | start = ISO date `"2026-07-23"` or ISO datetime with offset; `is_datetime` = `0` for bare dates, `1` when a time is included. Add `date:<Name>:end` only for a true range. |
| `Photo` | `Photo` | bare external URL string |

A complete minimal create therefore looks like: `Name`, `Description`, `Category`, `Place`, `Map`, `Tags`, `Attended: "__NO__"`, `Going: "__NO__"`, `date:Date Added:start` (today) with `is_datetime: 0`.

---

## Rules for intake (guard rails — take these seriously)

1. **Never write to the database on the first pass.** Always show a draft first — a compact table/list of every field about to be set — and wait for go-ahead ("yes," "looks good," or corrections). Only create the page after confirmation. Exception: if Gabriel gives an unambiguous, fully-specified direct instruction (e.g. explicit test/dummy entries with exact values stated), a draft step is unnecessary friction — just do it and report back.
2. **Ask, don't guess, for anything load-bearing.** Ambiguous category, a hinted-but-unstated deadline, unclear place name, low confidence on a detail — ask a specific short question rather than filling in a plausible value. Fine to leave a field blank and ask.
3. **Prefer existing Category/Tag values.** Don't invent `festival` when `event` + tag `music` covers it. Only add a new option when nothing existing is honest, and say so out loud when doing it.
4. **Check for duplicates before creating.** Query the database for a similar `Name` or `Place` first (`notion-search` against the collection URL). If something close exists, ask whether this is new, an update, or a duplicate to skip.
5. **Don't fabricate specifics.** No invented addresses, prices, times, or descriptions beyond what's reasonably inferable. If a source page is usable, pull real facts (venue, date, time, price) — flag where a non-obvious fact came from ("the event page lists doors at 19:00").
6. **`Date Added` is always today, `Attended` and `Going` are always false, unless Gabriel says otherwise.** Don't ask about these.
7. **`Description` is never left blank, and never only logistics.** Follow "Writing the Description" below. If the source gives no real content, look for it (rule there) before writing anything thin, and say in the draft what you did.
8. **After writing, confirm success and give the page link.**

---

## Writing the Description

The app shows the Description as the body of the item page, above Source, Tags and Where. It's the part Gabriel reads weeks later to decide whether this still deserves an evening, so it has to say something about the thing itself.

**What it must hold**
- **What it is**, concretely: who performs, makes or shows it; what's on the programme or in the room; the form (premiere, retrospective, one-night screening, market). Name names: the director, the soloist, the works, the artists.
- **Why it's worth going**: one honest reason, in Gabriel's voice. A good programme note, not a press release: no "unmissable", no "a unique experience", no exclamation marks. Don't gush; leave some things unsaid.
- **Anything practical that isn't already a field**: booking opens on a date, sells out fast, in Romanian only, surtitled, standing room, under-18s not admitted.

**What doesn't count**
- Price, cost, hall, dates, times, "tickets available", "sold out". These already live in `Cost`, `Place`, `Planned Date`, `Date Expiring` and `Tags`, and the app shows them there. A Description made only of these ("Two dates listed. Cheapest ticket 80 lei.") is a blank one. Mention a practical fact only when it adds something the fields can't ("the cheap seats go in the first hour").
- Text pasted from the venue's page as is. Rewrite it in a sentence or two; keep a quoted line only when the wording itself matters.

**When the source is thin**
A ticket listing, a digest line or a screenshot often has a title, a date and a price and nothing else. Before writing:
1. Open the event's own page (venue, theatre, gallery, festival) and the ticketing page, if they weren't the source.
2. If they have nothing either, search for the production, the artists or the work (a review, the company's page, the festival programme). Use only what a source actually says.
3. Only then, if nothing is found, write the one honest sentence you can (e.g. "A new staging of Chekhov's *The Seagull*; the theatre's page names no director or cast yet.") and say in the draft that the source was thin and what you searched.

Never fill the gap with invented detail or a generic line that could describe any event.

**Shape**
- 1–3 sentences; two short paragraphs at most, separated by a blank line (the app shows each as its own paragraph).
- Same language Gabriel used for the request; keep names and titles in their original language.
- If you want to note where the item came from, end with the app's shared source line on its own paragraph: `📡 Via Claude — <where it came from>.` (e.g. `📡 Via Claude — from the Ateneul Român season page.`). The app lifts it out of the body into the Source section. Optional; leave it out when the Link already makes it obvious.

**Example**
- Thin: "Three performances at Teatrul Național, from 60 lei."
- Good (shape only; the names are placeholders): "<Director>'s new staging of *Three Sisters*, with <actor> as Masha. <Director> tends to take Chekhov apart and rebuild it in images, so it runs long and a little unruly, and that's the reason to go.\n\nSurtitled in English on Saturdays."

---

## Rules for recall / data-mining

Use `notion-query-data-sources` (SQL against the collection) for anything beyond a trivial lookup — it's more reliable than paging through views.

- Always resolve dates relative to **today's actual date** — don't assume, check.
- **Open** below means neither attended nor skipped: `"Attended" IS NOT '__YES__' AND "Skipped" IS NOT '__YES__'`. Use `IS NOT`: older rows have no value in `Skipped`, and `= '__NO__'` misses them.
- "What's planned this week/weekend/month" → filter `Planned Date` in range, open.
- "What's expiring soon / in next N days" → filter `Date Expiring` in window, open.
- "What have I done / went to" → `Attended = true`, sorted by `Planned Date` or `Date Added` descending.
- "What did I spend" → sum `Paid`, never `Cost`, over attended and skipped; say how many attended have no `Paid`.
- "Anything free/outdoor/solo-friendly/etc." → filter `Tags`.
- "What am I actually going to / what's confirmed" → `Going = true`, open. "Planned but undecided" → `Planned Date` set, `Going = false`, open.
- "What's in my backlog" → everything open. "Loose ideas / someday things" → open AND no `Planned Date` AND no `Date Expiring` (the app's **Ideas** filter, a subset of backlog).
- Date range filter syntax: `substr("date:Planned Date:start",1,10) BETWEEN 'YYYY-MM-DD' AND 'YYYY-MM-DD'`
- Times are 24-hour (e.g. 19:30) — matches how the app shows them, don't render am/pm.
- Present results as a short, scannable list (name, date if relevant, one line of context) — not a raw property dump.

---

## Calendar (read-only pull)

This skill can also read Gabriel's Google Calendar (primary calendar, named "Jormania") to cross-check against or supplement Findings data — e.g. "what do I actually have on my calendar this Sunday," or reconciling a Wanderlist `Planned Date`/`Going` entry against a real calendar commitment.

- Use `Google Calendar:list_events` with an explicit `startTime`/`endTime` for the requested day/range (Europe/Bucharest timezone) — don't call it without a timeframe when the user asked about a specific date.
- This is **pull only, permanently** — calendar push (e.g. auto-creating an event when `Going` flips to true) is a feature of the Wanderlist app itself, not this skill. Never create, update, or delete calendar events from this skill, to avoid double-writing against the app's own sync.
- Calendar and Findings are separate sources of truth — don't silently merge them into one answer without saying which fact came from where (e.g. "your calendar has X at Cinema City; that's not currently in Wanderlist" rather than blending them into an undifferentiated list).

## Known quirks

- Facebook event pages reliably fail to fetch (login wall) even when public — don't retry repeatedly, ask for a screenshot instead.
- Bare venue names (e.g. "ARCUB - Hanul Gabroveni") don't geocode to a map pin in the app — always resolve to a full street address for `Place`.
- Notion authorization errors typically resolve on a simple retry with identical parameters.
