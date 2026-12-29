---
name: recommend-in-bucharest
description: "Trigger when user says \"/recommend in Bucharest\". Refreshes Notion event data if needed, fetches and parses all sources, and produces a curated day-by-day digest filtered to Gabriel's cultural preferences."
---

# /recommend in Bucharest

Produces a curated digest of Bucharest events filtered to Gabriel's taste. The trigger is always `/recommend in Bucharest`. What happens next depends on the day of the week.

**This skill is also the ingest layer for Radar-B**, Gabriel's Bucharest event-radar app (`radar-b-react.html`). Radar-B does not scrape anything — it reads the **📡 Radar** Notion database that Step 4 below writes. So a run of this skill does two things now: it writes normalized, deduplicated event rows the app can browse all week, and only then prints the digest for this conversation.

**That order is deliberate and load-bearing.** The Radar write used to come *after* the digest, worded as a followup step — and in practice it got skipped: the digest satisfied the visible request, the run "felt done," and the write never happened, silently leaving Radar empty run after run. Step 4 now happens *before* the digest is produced, and the digest's own closing line (Step 5) reports how many rows were written or updated. There is no such number to report if Step 4 didn't run, which is the point — do not fabricate one. If Radar isn't reachable for some reason, say so in that line instead of silently omitting it; never print the digest as if the run were complete when it isn't.

**This skill and Marquee (`src/marquee/`, same repo) are meant to be two circles that
never overlap.** Marquee reads a fixed set of venues' own programme pages directly, far
more completely and far more often than any roundup or search here ever could — so this
skill has no business re-discovering events at a venue Marquee already watches; doing so
just means the same night reaches Wanderlist twice, from two different directions. Step
1c reads Marquee's own venue list fresh, every run, and excludes those venues before Step
3's filtering even starts. There is nothing to hand-sync: adding, pausing, or removing a
venue in Marquee changes what this skill excludes on its very next run.

**Batch independent tool calls instead of running them one at a time.** Almost
every fetch and search in this skill — the sources in Step 1a's table, the
venue/gallery searches in Step 2, one event's `Link` search against another's in
Step 3b — has no dependency on any other call in the same batch. Issuing them
together cuts the run's wall-clock duration substantially without changing what
gets read; only chain calls sequentially when a later one genuinely needs an
earlier result (e.g. reading a Key lookup before deciding whether to enrich a row).

---

## Step 1 — Determine mode based on current day

### Friday, Saturday, Sunday (weekend mode)
Notion is the source of truth.

1. Fetch the **Suggested events** Notion page (ID: `377d3e6d-60db-81a6-88e1-c81e0604a9a0`)
2. Check if content contains a dated section (`## DD luna YYYY`) that covers the **current weekend**
3. **If stale or empty:** run Step 1a (source refresh) before proceeding
4. **If current:** on Friday or Saturday, run Step 1b (placeholder re-check) before proceeding to Step 2. On Sunday, skip straight to Step 2 — by Sunday, a source that hasn't posted yet almost certainly won't before the weekend is over, so re-querying it isn't worth the round trip.

#### Step 1a — Source refresh (replaces Notion content)
Search and fetch all 8 sources for the current week. Verify each is current before including.
**Eventbook is the exception** — it is a tool for confirming a film someone else
named, not a page to browse for what's on. See its row below and Step 1c.

| Source | Type | How to find |
|---|---|---|
| **Buletin de București** | Article, publishes Thu/Fri | Search `buletin.de/bucuresti` for *Agenda Urbană cu Cosmin* current week. URL pattern: `.../agenda-urbana-cu-cosmin-buletin-recomandari-culturale-pentru-[DD-DD-luna]/`. If not yet indexed, try fetching the URL directly using the pattern. |
| **HotNews** | Article, publishes Thu/Fri | Search `hotnews.ro` for *Weekend trending în București* current week. |
| **B365** | Article, publishes Thu or earlier | Search `b365.ro` for *București de weekend* or *Ce facem în weekend în București* current week. |
| **Curatorial** | Article, publishes Thu/Fri | Fetch directly: `curatorial.ro/arta/recomandarile-curatorial-pentru-weekendul-[DD-DD-luna]/` |
| **Zile și Nopți** | Aggregator, always current | Fetch directly: `zilesinopti.ro/evenimente-bucuresti-weekend/` — no search needed |
| **Recomandata** | Newsletter (Scena9/Fundația9), publishes Thu | Fetch `recomandata9.substack.com` to find the latest issue link, then fetch the article. Covers current week + upcoming events. Curated, editorial, highly relevant to Gabriel's taste. |
| **Harta Muzeelor / Weekend Sessions** | Aggregator, always current | Fetch directly: `hartamuzeelor.ro/recomandari.html` — stable URL, no search needed. Focus: museums, galleries, guided tours, workshops, concerts in cultural venues. |
| **Eventbook** | Box office — **confirmation only, scoped by Step 1c** | Still the authority for art-house film: the real title, the real showtime and a bookable link rather than a listing someone retyped. Use it to **CONFIRM or correct a film another source already named**. **Do NOT open a Marquee-covered venue's programme page as a discovery source** — most art-house cinemas are covered now (Elvire Popesco, Apollo111, Union, MȚR, Cinemateca Eforie), and `eventbook.ro/program/<venue>` is the exact page Marquee's `eventbook` adapter reads, so browsing it here reproduces Marquee's output row for row. Check the Step 1c set before fetching any `eventbook.ro/program/…` URL; browse it only for a cinema that set did not exclude (e.g. Cinema Pro). **"Atenție! Toate intrările au fost folosite" is hidden ticket-scanner text on every Eventbook page, never a sold-out sign**: while a date has an *Add to cart* or *Choose seats* button, it is on sale. |

After retrieving all available sources:
- Replace the entire content of the **Suggested events** Notion page with a `## DD luna YYYY` section containing a table of article links + a Zile și Nopți highlights block
- **Update Notion as soon as at least 1 article source is confirmed** — no need to wait for all four. Mark missing sources with ⏳ nepublicat încă as a placeholder row in the table
- Zile și Nopți is always fetched and always included regardless of article availability
- **Keep the page's last line**, `Runda galeriilor: …`: it says which galleries come next (Step 2, "Gallery round")

#### Step 1b — Placeholder re-check (Friday/Saturday only)
A table that's "current" for the weekend can still be carrying ⏳ nepublicat încă rows from earlier in the week — Buletin and HotNews in particular tend to post late Thursday or Friday, so a page built Thursday night may still be missing them by the time Friday or Saturday's run happens. Rather than accepting stale placeholders for the rest of the weekend, re-check them:

1. For each row still marked ⏳ nepublicat încă, search that source directly using its "How to find" recipe from the table above (same URL patterns and search terms as Step 1a — just for that one source, not all five).
2. If a matching article for the current weekend now exists, patch only that row with the confirmed link and title. Leave every already-confirmed row and the Zile și Nopți block untouched.
3. If it's still not published, leave the ⏳ placeholder as-is — don't keep retrying within the same run.
4. Update Notion only if at least one previously-missing source is now confirmed. If every ⏳ row is still unpublished, don't touch the page — no need to write a no-op update.

This is a small targeted patch (one or two table cells), not a rebuild of the page — it should never rewrite rows that already have a link.

### Monday–Thursday (weekday mode)
Use **both** Notion and web search — always combine them:

1. Fetch the **Suggested events** Notion page. If it contains article links (even just one), fetch each article and extract events from it — this is primary source material, not optional. **Important:** articles like Buletin's *Agenda Urbană cu Cosmin* cover the full week (Monday–Sunday), not just the weekend. A Friday-published article is still relevant on Tuesday or Wednesday of the following week — always parse it for weekday events, not just the weekend ones.
2. Also fetch Zile și Nopți directly (`zilesinopti.ro/evenimente-bucuresti-weekend/`) — always.
3. Additionally search online for events covering the current day, rest of the week, and the approaching weekend. Use the same 8 sources plus general cultural search (gallery openings, cinema listings, club nights, etc.).
4. Merge all three streams — Notion articles + Zile și Nopți + web search — into a single event pool before filtering and producing the digest.
5. Do not update Notion in weekday mode unless it is clearly empty or stale. The one exception is the
   `Runda galeriilor: …` line at its end (Step 2, "Gallery round").

---

## Step 1c — Marquee's watched venues (unconditional, read before Step 3)

Runs every time, regardless of weekday/weekend mode — this is what keeps this skill and
Marquee from ever recommending the same night twice.

Query the **Marquee — Watched Venues** database for every row where `Status` = `active`:

| Resource | ID |
|---|---|
| Marquee — Watched Venues database | `7c2ed57e41b74660868f014e9965ff19` |
| Marquee — Watched Venues data source | `ac321743-03da-4939-ab84-8ca7ef9653b3` |

A venue counts as **actually covered by Marquee** — and is excluded here — only when,
**in addition to `Status` = `active`**, its `Adapter` is set to something other than
blank or `unsupported`. Marquee's own scheduled check (`api/_lib/marquee/serverScan.js`)
applies this exact same second condition before treating a venue as read. Skipping it
here would mean a venue marked `active` with no working reader attached gets excluded
from this skill too — covered by neither system, a pure gap. Build the excluded set from
`Name`, `Address` and `Programme URL`.

**Match the place, not the spelling.** Sources rarely write a venue the way Marquee does,
so an exact comparison lets the same night through under another name. A source's venue
matches a row when, ignoring case and diacritics:

- **it is the same name**, give or take words like *Teatrul*, *Cinema*, *Club*, *Hub* or
  *București*, and nothing says it is somewhere else. The row "POINT" covers "POINT HUB",
  "Teatrul Point" and "Teatrul POINT"; when the name is that short, check the street. Or
- **it is the same hall under a fuller or shorter name** at the row's `Address`.

Two kinds of row need reading before matching:

- **A company, not a building**: its `Programme URL` contains `/organizatori/` and it has no
  `Address` (Teatrul Stela Popescu). It covers that company's shows **in whatever theatre
  they play**, so check who produces a show and not only where it is: *De Profundis* at the
  museum and *COCK* at Nottara are both its. Other shows in those theatres are not covered.
- **One room of a larger institution**: the `Name` gives both, as in "MNAR — Sala
  Oglinzilor". It covers the **ticketed performances** in that room, also when a source says
  only "Muzeul Național de Artă al României" or "MNAR". The museum's exhibitions, guided
  tours, talks and films are **not** covered: keep recommending those.

**This is the whole mechanism — there is no separate list to maintain, in this file or
anywhere else.** The set is read fresh from Marquee's own Notion database every single
run, so adding a venue in Marquee, pausing one, or removing one changes what this skill
excludes on its very next run. Nothing here needs editing when Marquee's venue list
changes, which is also what makes this file safe to push once and leave alone — Step 1c
always reflects what Marquee is doing *today*, not what it was doing when this file was
last edited.

**The exclusion binds every step that follows — including which pages you open.**
It is not just a filter applied at Step 3. A venue in this set must not be used as a
**discovery surface** either: no `eventbook.ro/program/<venue>`, no
`iabilet.ro/bilete-<venue>-venue-<id>`, no venue agenda page, for any name in the set.
Those pages *are* Marquee's input — reading one here and writing what it lists produces
the same night twice, from two directions, which is the one thing this step exists to
prevent. **This has already happened:** the 2026-09-05 run listed Apollo111's and Elvire
Popesco's Eventbook programmes as sources and wrote seven Apollo111 screenings into
Radar; Apollo111 had joined Marquee two days earlier, on 2026-09-03. Filtering by venue
name at the end does not save you if the collection step went to the venue's own box
office to begin with.

**The carve-out — don't let a venue match quietly erase coverage Marquee doesn't actually
have yet.** Marquee caps `movie`-category venues (Cinema Europa, and any other cinema
added the same way) to a **10-day scan horizon** (MARQUEE.md §9.9) — deliberately, since
advance notice on daily showtimes isn't useful there. A genuinely exceptional, far-future
booking at one of those venues — a festival strand, a retrospective, a guest season
announced weeks out — will not appear in Marquee that early. If a source names something
at an excluded venue that reads as a one-off special booking clearly outside its everyday
rotation, rather than an ordinary showing or concert night the venue runs all the time,
still include it here — note in `Summary` that it's at a Marquee-covered venue, so it's
easy to spot as a duplicate later if Marquee itself picks it up once the date comes into
range. Ordinary, everyday programme items at an excluded venue are exactly the case this
step exists to drop; leave those out.

**A repertory cinema's retrospectives are its everyday rotation, not a special booking.**
Cinemateca Eforie and Cinema Union (both Cinemateca Română) programme a month of
retrospectives, cycles and classics at a time; that *is* what they always show. So a
cycle, a director's retrospective or a restored classic there is never a carve-out case,
however far ahead it is announced: leave it out, and Marquee shows it once it is ten days
away. Only a genuine one-off outside the film programme (a festival gala with a guest, a
launch, a concert in the hall) still qualifies.

**Second carve-out — a venue's adapter reads one channel, not everything that happens
there.** Control's `Adapter` is `eventbook` — it reads Control's Eventbook programme,
which is concerts and ticketed club nights. A venue like this can still host things that
never touch that channel at all: a chess club meetup, a board-game night, a community
workshop, a private-room talk — free or informally organised, the kind of thing that
was never going to be sold through the venue's own ticketing platform. Excluding the
whole venue drops these for no reason, since Marquee was never going to surface them
either. **This isn't a far-future question like the first carve-out — it's an every-run
question:** if a source names something at a Marquee-covered venue that plainly isn't
the kind of programme item that venue's adapter reads (not a concert, not a ticketed
show, not part of its everyday rotation), include it here, same as above — note in
`Summary` that it's at a Marquee-covered venue so it's easy to spot as a duplicate if
Marquee's adapter ever does pick it up. When it's genuinely ambiguous whether the
adapter would carry it, exclude as usual; this carve-out is for the clear cases, not a
license to second-guess every exclusion.

---

## Step 1d — What became of earlier picks (unconditional, read before Step 2)

Gabriel's own request (2026-12-26). Radar-B records what he hides and Wanderlist records what he
kept, went to or skipped. This step reads both, so the search and the ranking follow what he does
and not only the lists in Step 3. **It is read-only**: never write to either database here.

**Exactly two queries**, issued together with Step 1c's. Notion's SQL allowance is small and shared
by everything connected to the workspace (about ten queries emptied it on 2026-12-26), and Step 3b's
`Key` lookup must still have some left:

```sql
SELECT Category, COUNT(*) AS total, SUM(CASE WHEN Dismissed = '__YES__' THEN 1 ELSE 0 END) AS hidden,
  GROUP_CONCAT(CASE WHEN Dismissed = '__YES__' AND NOT ("date:When:end" IS NULL
    AND substr("date:When:start", 1, 10) = substr("date:Dismissed At:start", 1, 10))
    THEN Name || ' @ ' || Venue END, ' | ') AS hides,
  GROUP_CONCAT(CASE WHEN Dismissed <> '__YES__' THEN Venue END, ' | ') AS left_alone
FROM "collection://48cbd3d9-4f27-4792-ac03-cbe646d7aa48"
WHERE "date:When:start" >= date('now', '-6 months') GROUP BY Category
```

```sql
SELECT Category,
  GROUP_CONCAT(CASE WHEN Attended = '__YES__' THEN Name || ' @ ' || COALESCE(Place, '') END, ' | ') AS attended,
  GROUP_CONCAT(CASE WHEN Skipped = '__YES__' THEN Name || ' @ ' || COALESCE(Place, '') END, ' | ') AS skipped,
  GROUP_CONCAT(CASE WHEN Attended <> '__YES__' AND Skipped <> '__YES__' THEN Name || ' @ ' || COALESCE(Place, '') END, ' | ') AS still_open
FROM "collection://b78c25e5-e152-4031-adf7-34950d211d7f"
WHERE createdTime >= date('now', '-6 months') GROUP BY Category
```

If one is refused for its syntax, retry it once as a plain `SELECT` of the same columns. If the
allowance is used up, or a read fails, **carry on without this step** and say so in Step 5's
closing block. Never let it stop a run or cost the `Key` lookup.

### What each answer means

| In Notion | Read it as |
|---|---|
| Wanderlist, **Attended** | The only strong sign that he likes something. |
| Wanderlist, still open | He is interested. |
| Wanderlist, **Skipped** | He was interested and didn't go, perhaps for lack of time. Neutral for one event; it counts against a type or venue only when it repeats. |
| Radar, hidden, and not in Wanderlist | A mild no. |
| Radar, hidden, and also in Wanderlist | Tidying up. Go by Wanderlist alone; never count it twice. |
| Skipped in one place, **Attended** in another | He went. One film at two cinemas (*Wildwood*, 2026) is one like and no skip; ignore the skipped row. |
| Hidden on the day of a one-off event | Perhaps only "not tonight". The first query already leaves these out. |

Match the two lists by place and title, ignoring case, diacritics and rewording. The same event
entered several times counts once.

### When it is a pattern

A venue, or a recognisable type of event, has a **poor record** when it has **five or more** hidden or
skipped and **none attended**. Anything less is chance; ignore it.

A **venue** must also have **at least half** of what Radar listed there hidden or skipped: its rows in
`hides`, plus any in `left_alone` that he later skipped, out of `hides` and `left_alone` together, in every
category. Without this a busy place fails only for being busy. On 2026-12-26 Palatul Suțu stood at 8 of 14
and qualified; Muzeul Țăranului, about 7 of 18, and Muzeul Literaturii, about 5 of 11, did not. Count one
building under all its spellings and rooms, and leave out rows that name several venues.

Name the type as narrowly as the
titles support: "street fairs", never "exhibitions". A whole
`Category` is never a pattern, since exhibitions are the core of this digest and also what he hides most.

### What to do with it

- **Good record** (attended, or several still open): search there more thoroughly in Step 2, with
  the venue's own page and the act's or artist's name, and look for others like it. Venues Step 1c
  excludes stay excluded: what he liked at one says what he likes, not where to look.
- **Poor record:** still written to Radar, but without `recommended` (and without `mainstream`,
  unless it is). In the digest it comes after everything else, and only if there is room.
- **Never leave an event out because of this step.** It changes order and effort. Only Step 3's
  lists exclude, and only Gabriel adds to them.
- **An exception stays `recommended`** when a source states a fact that makes it unlike the rest of
  its pattern. Say which fact in `Summary`.
- The rules for book launches, theatre and "Always exclude" come first; this step changes none of them.
- **Keep one or two picks from outside his usual pattern** in every digest, chosen on merit. A
  digest that only repeats what he already does stops finding anything.
- **Suggest, don't decide.** When a **venue** has a poor record, Step 5 may ask whether to exclude it:
  one venue per run, the clearest case, and never one listed below. If he says yes, add it to
  "Always exclude" in this file; if no, add it below.

Venues he wants to keep, never suggested for exclusion and never given a poor record: **H'art** and
**Galeria Posibilă** (Step 3, "Always first").

---

## Step 2 — Fetch and parse all sources

**Reuse, don't re-fetch.** On a weekend-mode run where Step 1a or 1b already
fetched a source this run (Buletin, HotNews, B365, Curatorial, Zile și Nopți,
Harta Muzeelor), parse events out of the content already retrieved — do not fetch
the same URL a second time just because this step also mentions it. This step
only needs a fresh fetch for a source Step 1 didn't touch this run (e.g. weekday
mode, or a source Step 1 only linked without reading in full).

For each article linked in Notion (or found via search in weekday mode) that
wasn't already fetched in Step 1 this run:
- Fetch the full article
- Extract individual events: name, date, time, venue, category, price if available

Also always parse Zile și Nopți's structured event list by category — fetch it
directly only if Step 1 didn't already retrieve it this run.

**Book-launch sweep — mandatory, every run, both modes.** Fetch
`zilesinopti.ro/categorie-eveniment/lansare-de-carte/` and open every Bucharest
entry on it (the event page carries a `"startDate"` in its JSON-LD and the venue
in `"location"`). Skip only entries outside Bucharest (it also lists Brașov,
Galați and so on). Every Bucharest launch on that page is a candidate for Step 3's
book-launch rule — none may be dropped at this stage for volume, taste or
because the day page already looked full.

Why this exists: the day pages (`zilesinopti.ro/evenimente-bucuresti/?zi=…`)
carry 60–120 events each, and skimming them for highlights loses the small ones.
The 2026-11-08 run kept ~5 events per day from those pages and dropped every
Humanitas and Nemira launch of the week — *Grace* (Paul Lynch, Humanitas
Cișmigiu, 10 Nov), *Ecoul unui tată* (12 Nov), Iulian Tănase at Cărturești
Verona (13 Nov) and *Înțelepciunea conflictului* (Nemira, Sala Luceafărul,
12 Nov), which Gabriel then found on his own. All four were on Zile și Nopți.
The category page is one fetch and about ten launches; it is cheap enough to read
in full every time.

**H'art and Galeria Posibilă sweep — mandatory, every run, both modes.** Gabriel's own call (2026-12-27):
their events always show, first. Roundups rarely carry them, so go and look:

- **Galeria Posibilă** (Strada Popa Petre 6): `posibila.ro/despre/` names the current show with its dates and
  hours, and `posibila.ro/` has the news. Also `artrabbit.com/organisations/galeria-posibilă`.
- **H'art** (Calea Plevnei 137C, corp B, etaj 2, by appointment; some shows are at Casa Maria Lahovary, Calea
  Dorobanți 39): `hartgallery.ro/en/exhibitions/` and `hartgallery.ro/en/`. Also
  `artrabbit.com/organisations/hart-gallery-bucharest`.
- **Both:** the newest issue in `cstoenescu.substack.com/archive` ("Contemporary Art Events - Bucharest",
  weekly), which lists free gallery shows with dates and hours. The gallery round below reads the rest of it.
- If these give nothing for one of them, make one web search with its name and the month.

Take exhibitions, openings, talks, guided visits, launches and performances, on now or announced, including
what they put on at another address or at a fair in Bucharest. H'art's "currently on view" stays up after a
show has closed: write one only with an end date still ahead, or a source from the last month that
says it is on. "HEARTH / Casa Kerim" is a different place.

Why this exists: on 2026-12-27 Radar still lacked *Iarna* (Ștefan Câlția, Posibilă, open since 4 December).

**Gallery round — once a week, and small** (Gabriel, 2026-12-27). Galleries rarely reach the roundups, so
read a few at the source. He does **not** want Radar to become a gallery app: that day exhibitions were 30% of
all its rows but 33 of the 55 still ahead, and he had hidden 18 of those 33. So:

- **At most one round in seven days.** If the page's `Runda galeriilor` line (below) is under seven days old, skip all
  of this.
- **At most three new shows written per round**, newsletter and sites together: the ones that best match what
  he attended (Step 1d), or that close soonest. Leave the rest out; they come back next time if still open.
- They don't count toward the 20 rows of "No volume ceiling", and are never used to fill a short run.
- Do it **last**, after every other kind of event has been searched.

The round has two parts:

1. **The newsletter, whole.** The newest issue in `cstoenescu.substack.com/archive` covers about thirty
   spaces, with dates, hours and addresses. Every show in it still open is a candidate for the three. It skips weeks (none
   between 7 and 27 December 2026): if the newest is over two weeks old, use it only for shows whose stated
   end date is still ahead.
2. **One group of galleries, on their own sites**, in rotation, so three rounds cover them all:

| Group | Galleries (site, or address where the site is unknown) |
|---|---|
| **A** | Ivan (`ivangallery.com`) · Catinca Tabacaru (`catincatabacaru.com`) · Mobius (`mobius-gallery.com`) · Galeria Romană (`galeriaromana.ro`) · /SAC, its Berthelot, Malmaison and Mincu spaces (`sacbucharest.squarespace.com`) · Atelierele Malmaison (`atelierelemalmaison.ro`) · Anaid (`anaidartgallery.com`) · Kulterra (`kulterra.art`) · s.l.s.r.l. (`slsrl.com`) · Galateea (`galateeagallery.com`) |
| **B** | Gaep (`gaepgallery.com`) · Anca Poterașu (`ancapoterasu.com`) · AnnArt (`annartgallery.ro`) · Laborna (`laborna.ro`) · Salonul de proiecte (`salonuldeproiecte.ro`) · Elite (`eliteart-gallery.com`) · 2/3 Galeria (Str. Franceză 4) · Vila Catena (Str. Radu Calomfirescu 15) · Rezidența9 (Str. I.L. Caragiale 32) · Pharmakon (Str. Armenească 14) · Atelier 35 (Str. Șelari 13) |
| **C** | Jecza (`jeczagallery.com`) · Jecza și Olaru (`jeczasiolaru.com`) · ARSMONITOR (`arsmonitor.ro`) · artwill (`artwill.com`) · EVA Foundation (`evafoundation.art`) · Sandwich Neurohope (`sandwichgallery.ro`) · STRATA (`strata-gallery.com`) · CAV Multimedia and the other UAP galleries (`uap.ro/galeriile-uap/`) · ETAJ (Str. George Enescu 43) · SCÂNTEIA+ (Casa Presei Libere) · Atelier 030202 (Str. Sfânta Vineri 11) · NON art space (Str. Semilunei 8) |

- **Whose turn:** the last line of the **Suggested events** page says it: `Runda galeriilor: B · 2026-12-27`.
  Take the next letter (after C comes A), and write the line back with today's date once the group has been
  read. No line means start with A. This one line is updated in weekday mode too, and Step 1a keeps it when it
  replaces the page. If the page can't be read, skip the round and say so in the
  digest's `🖼️` line.
- **Fetch the group in one batch.** For a gallery with an address only, or whose site fails, make one web
  search with its name and the month, and move on. Never try to get past a page that checks for a human.
- **On now or announced, with a date.** A site's "current" page is often old: write a show only if its end
  date is ahead, or it opened in the last three months and no end is given (`Confidence: reported`).
- What is found goes through Step 3 like anything else: no automatic `recommended`, unlike H'art and Posibilă.
  "Always exclude" still wins, so whatever is at Combinatul Fondului Plastic stays out, in the
  newsletter as well: Nicodim, Sector 1, Suprainfinit, IOMO, SOLO, Sandwich CFP, Gloriæ, Senat.
- A gallery that has closed or moved: say so in the digest's `🖼️` line, so this table can be corrected.
  `artweek.ro/venues` lists the city's spaces, if one needs replacing.

**Romanian Art Week** (`artweek.ro`, first held 17–25 October 2026; Gabriel, 2026-12-27). Its programme page is
empty outside the season.

- **From 1 September until the week is over, every run** opens `artweek.ro/program`. If it has no dates yet, make
  one web search for "Romanian Art Week" and the year. Never assume last year's dates.
- **Once the dates are published**, write one row for the week itself (`Romanian Art Week [an]`, first to last
  day, `recommended`), and mention it under „Pe radar" until it starts.
- **From seven days before it opens until it ends**, read the whole Bucharest programme on every run: openings,
  talks, guided tours, studio visits, parties. It also runs in other cities; leave those out. The gallery
  round pauses during the week itself, since the programme covers the same places.
- **Label every row** with the source line `Romanian Art Week │ https://artweek.ro/program │ YYYY-MM-DD`, also
  when another source had the event first. Radar-B's search looks at source names, so "art week" finds them all.
- They go through Step 3 as usual, "Always exclude" included, and **at most ten rows for the whole week**: first what
  happens once (talks, tours, openings, open studios, parties), then exhibitions that aren't in Radar yet.

**No Facebook sweep, and no Instagram sweep either.** Facebook event pages
reliably fail to fetch (login wall, even when public) and search-engine coverage
of them is thin and stale — tested 2026-08-28 across Google, Bing and DuckDuckGo,
none returned usable live results. Instagram was tested the same day as a possible
replacement and did marginally better (search snippets of individual `/p/` posts
sometimes carry real dates), but Gabriel decided not to adopt it for now — don't
add an Instagram sweep here without him asking for it again.

**Never include an event — from any source — that is online-only.**
A livestream, a webinar, a virtual screening, a Zoom talk, an Instagram Live: none of
these are something to physically go to in Bucharest, which is the entire premise of
this skill. A hybrid event (in-person **with** a stream alongside it) is fine and
should be included as normal; it's the stream-only ones that never belong in this
digest or in Radar.

Build a unified event pool. Deduplicate — same event cited by multiple sources = one entry with a richer description.

---

## Step 3 — Filter by Gabriel's preferences

### Always exclude
- **Venues Marquee already reads** — the set built in Step 1c, subject to that step's two
  carve-outs: exceptional far-future bookings at movie-horizon venues, and event types
  the venue's own adapter doesn't read in the first place (e.g. a chess night at Control)
- Sala Palatului
- Teatrul Nottara
- MINA
- Teatrul Bulandra
- Opera Națională
-Tur Pietonal
-FF Theatre
-The Fool
- Opereta
- **Palatul Mogoșoaia** (all galleries/courtyard programming there) — ignore permanently
- **Manasia Hub** — ignore permanently
- **Teatrul În Culise** — ignore permanently
- **Platforma Wolff** — ignore permanently
- **Ateneul Român** — ignore permanently
- **Teatrul Masca** — ignore permanently
- **Teatrul Roșu** — ignore permanently
- **Berăria H** — ignore permanently
- **Hard Rock Cafe** — ignore permanently
- **Combinatul Fondului Plastic** — ignore permanently
- **Muzeul Satului** — ignore permanently
- **Muzeul Tehnic Profesor Inginer Dimitrie Leonida** — ignore permanently
- **Muzeul Național Cotroceni** — ignore permanently
- **Palatul Suțu** (also written Șuțu or Şuţu; the Muzeul Municipiului București building at Bd. I.C. Brătianu 2,
  concerts and tours included) — ignore permanently (2026-12-26). The museum's other houses, such as
  Casa Filipescu-Cesianu, stay in
- Generic corporate events, trade fairs, business conferences (sales, marketing, etc.)
- Mainstream pop/commercial concerts at large arenas unless genuinely exceptional
- **Online-only events** — livestreams, webinars, virtual screenings, anything with no
  physical Bucharest venue to walk into. A hybrid event that's in-person **and**
  streamed stays included.

### Always first — H'art and Galeria Posibilă
Everything Step 2's sweep of the two finds is **written to Radar and put in the digest, on every run while it
is on**, even if an earlier digest had it and even on a full weekend. Taste, volume and Step 1d don't apply. Only
the online-only rule does, and a row he has hidden (`Dismissed`) stays hidden and out of the digest.

- Always `recommended`, never `mainstream`, and **not counted** in the one-in-three of "What `recommended` is
  for". `Summary` still says what the show is.
- First in its day in the digest. A running show goes under the first day it is open.
- Put the gallery in `Venue`, or in `Organizer` when it is held elsewhere: Radar-B finds them by those two
  columns and puts them first (`src/radar-b/favourites.js` has the same two names).
- Say closed days and "by appointment" in `Summary`.

### Always include (high priority)
- **Contemporary and experimental art exhibitions** — this is the core
- **Arthouse cinema:** Elvire Popesco, Cinema Europa, Apollo, MȚR, Cinema Pro, open-air screenings. Also flag exceptional commercial releases worth seeing (animated, prestige, foreign-language)
- **Live music:**
  - *Primary:* jazz & improvisation, contemporary/experimental/chamber music, indie/alternative/rock, folk/singer-songwriter
  - *Secondary:* electronic/club nights at venues like Control, Guesthouse, Quantic — include if the act is noteworthy, not as filler
- **Performance in hybrid/alternative spaces** (performance art, not plays: see "Theatre" below): Control, Guesthouse, Cărturești, galleries, residences, site-specific
- **Book launches, author signings, literary events** — see "Book launches" below
  for the split between literary launches (always in, in the main digest) and the rest
  (always written, but grouped under „De știut")
- **Cultural and social conferences** (art, urbanism, design, philosophy, social topics — not business)
- **Street fairs and open-air markets with cultural character** (Street Delivery, Bazar Cotroceni-style)
- **Guided tours, urban exploration, heritage walks**
- **Newly opened venues — always flag with 📍 NEW VENUE**

### Also include — these were being under-collected
- **Gallery openings and vernisaje of any size**, including one-evening ones
- **Artist talks, portfolio nights, studio visits, open studios**
- **Independent dance and choreography**, at venues Step 1c did not exclude. Theatre is not on this list: see "Theatre" below
- **Film clubs, Cinemateca screenings outside Cinemateca Eforie and Cinema Union (Marquee reads those two halls, Step 1c), embassy/institute programmes** (Institut Francais, Goethe, Cervantes, Institutul Polonez, British Council)
- **University and institute public lectures** on art, architecture, urbanism, philosophy
- **Record fairs, zine fairs, print sales, artist-book launches**
- **Neighbourhood and community events with cultural character** — courtyard concerts, garden screenings
- **Late openings / night-at-the-museum programmes**
- **Anything at a venue already on the include list**, even if the event itself sounds small

### Theatre — out, unless it is exceptional
Gabriel's own call (2026-12-23): he follows theatre in Marquee, and plays from alternative
venues were crowding out things he wants more. **A play, improv show, sketch night or staged
reading at a venue Marquee doesn't cover is not written to Radar and not in the digest.**
This applies whatever the venue, and also when a roundup recommends it.

The exception is something **out of the ordinary, that a regular theatre-goer would rearrange
a week for**. At least one of these must be a stated fact in a source, not an impression:

- a visiting international production, or a festival's headline show
- a rare chance: one night only, a last performance ever, a return after years away
- a major artist doing something they don't normally do
- a genuinely unusual form or place: site-specific, immersive, durational

A premiere, a good review, a known actor, a sold-out sign, a small or new venue, or a run's
only date this month is **not** enough. Expect none in most weeks. **When unsure, leave it
out**, the opposite of the book-launch rule. When one does qualify, say in `Summary` which
fact makes it exceptional. "Always exclude" still wins over this exception.

Contemporary dance, performance art and concerts are not theatre and follow their own lines
above; a play staged in a bar or a gallery is still a play.

### Include lightly (label clearly, max 1–2 per digest)
- Mainstream events with broad appeal — group at the bottom under **„De știut"** so Gabriel can skip easily
- *(Non-literary book launches also go under „De știut", but are not counted
  against this 1–2 cap — see "Book launches" below.)*

### Book launches — never dropped, only sorted
Every Bucharest book launch found this run (Step 2's book-launch sweep plus any
other source) is **written to Radar**. The taste filter decides only *where* it
sits, never *whether* it survives. Gabriel's own call (2026-11-13): keep the
literary ones, show the rest at the bottom.

- **Literary → main digest**, `recommended` only within the limit in "What `recommended` is for". Fiction, poetry, drama, essays,
  literary non-fiction and memoir by writers, translations, history, philosophy,
  art, architecture and urbanism, criticism, small-press and independent
  publishers, zines and artist books, literary magazines (e.g. *Martor*).
- **Everything else → „De știut", `mainstream`.** Self-help, pop psychology,
  leadership/business, personal development, wellness, celebrity or influencer
  books, launches built around a panel of famous guests or corporate sponsors.
  *Înțelepciunea conflictului* (Nemira, 2026-11-12) is the reference case: a
  psychologist-and-leadership-coach book with twelve public-figure stories and
  sponsors — not literary, but Gabriel registered for it, so it must still reach
  him.
- **When unsure, pick literary.** A wrongly promoted launch costs one glance; a
  wrongly demoted one is the miss this rule exists to stop.
- These „De știut" launches do **not** count against the 1–2 mainstream cap above:
  list every one, after any other „De știut" entries.
- Online-only launches stay excluded (Step 2), and a launch at a Marquee-covered
  venue follows Step 1c's second carve-out — a book launch is almost never what a
  venue's adapter reads, so it normally stays in.

### No volume ceiling
There is **no cap per source and no cap per article**, except for the gallery round and Romanian Art Week
(Step 2). If Buletin's roundup names
eighteen things worth going to, all eighteen are candidates. An earlier run returned
only ~10 events in total, which is a collection failure rather than an accurate
picture of the city — even a slow August week has more than that once galleries
and institutes are actually swept.

**At least 20 events written to Radar per run — a floor, not a target.** There is
no upper number. The digest still shows the best 12-20 (Step 5), but Radar gets
everything that passed the taste filter — the app's lenses and filters are what
make a larger pool browsable, so withholding events from Radar to keep the digest
tidy is backwards. This used to read "aim for 20-35", and the 2026-11-08 run wrote
exactly 35 and stopped, with Zile și Nopți's day pages still holding 60–120 events
each; a range's top end gets read as a ceiling. Stop collecting when the sweeps
are done, not when a count is reached.

If a run yields fewer than 15, treat that as a signal you have not finished
collecting: go back for concerts, film, talks, walks, launches and the institutes before writing.

**Never use theatre to reach either number.** Fill a short pool from exhibitions, film,
music, talks, launches and walks; if those are exhausted, write fewer and say so in Step 5.

**Source balance check — before Step 4.** Count how many rows in this run's pool
cite **only one source** in `Sources`, and which source it is. If more than 80% of
the pool comes from a single source, the other sources were not actually read:
go back and fetch the ones that are missing (Step 1a's table) before writing.
If they are genuinely unavailable (not yet published, fetch blocked), that is fine
— but say so in Step 5's closing block rather than letting a one-source week look
like a complete one. The 2026-11-08 run was 32 of 35 rows Zile și Nopți-only and
reported nothing unusual.
Never pad with events you would otherwise exclude — quality is still the filter;
**breadth of search** is what changes, not the bar.

### What `recommended` is for
**About one in three of the rows this run adds, never more than half in a small run.** By 26 December 2026 it was
on 328 of 463 rows, so it ranked nothing, and Gabriel hid *more* of those (36%) than of the rest (26%).
Passing the filter earns a place in Radar; `recommended` is for what you would tell him not to miss.

Choose at the end, over the whole pool, by comparing. In this order:
1. it resembles what he **attended** (Step 1d), or
2. it won't come again: one night, a last weekend, an artist rarely here, or
3. a source with taste singled it out (Curatorial, Recomandata, Scena9) and says why.

**`Summary` must say the reason** in its own words, as a fact. If the only reason is "it's a good
exhibition" or "it's an always-include type", leave the signal off. The other rows get neither
`recommended` nor `mainstream`: that is the normal state of a good event. Leave the signal of rows already in Radar as it is,
except where Step 1d or "Always first" says otherwise.

### Price
Not a filtering criterion — never exclude an event based on price, never flag price as a reason to skip.

### Filtering philosophy
Gabriel's taste leans fringe, textural, non-obvious. When choosing between a safe mainstream pick and a smaller interesting one, go with the smaller interesting one. Specificity over completeness.

Then order what is left by Step 1d: what resembles things he went to comes first, what has a poor
record comes last.

---

## Step 3b — Deduplication and enrichment

Before either output below (Radar, then the digest — both consume this same pool):

**Deduplicate:**
- Same event cited by multiple sources = **one entry only**
- Keep the richest description; merge any unique details from each source
- Note provenance briefly at the end: `[via Buletin, Zile și Nopți]`
- Match on: event name similarity + venue + date. When in doubt, keep separate.

**Check Radar before spending any enrichment searches.** Build each entry's `Key`
now (Step 4's `venue-slug:date:title-slug` format) and run **one batch query**
against Radar for every `Key` in this run's pool, covering the whole date range at
once — not a query per event. For any match that is already `Confidence: confirmed`
and was `Checked` within the last 3 days, **skip its Link/Address/Cost/Image
searches entirely** (except a missing `Image` or a home-page `Link`, below) — that row is already as good as this step would make it. Just
carry its existing values forward, append today's source to `Sources`, and refresh
`Checked` when you write it in Step 4. Everything else — no match, an `uncertain`
or `reported` match, or a `confirmed` match that's gone stale — gets the full
enrichment pass below. This is what makes a same-day or next-day re-run cheap
instead of re-searching a pool that was already nailed down.

**Enrich each surviving entry that isn't already covered above** — do this once,
here, for the whole pool. Both Step 4 (Radar) and Step 5 (the digest) read these
results rather than re-deriving them:
- **Links — MANDATORY, one web search per event, no exceptions.** For every single
  surviving entry, run a real search for that event's OWN page (e.g. `"[titlu
  eveniment]" [venue]`, or `[festival name] site oficial`) — official
  venue/museum/gallery page, festival site, ticket platform (iaBilet, Eventbook,
  Bilet.ro), or the organizer's event page. Skipping this for an event because the
  roundup "didn't mention a link" is the single most common way this step gets
  dropped: the absence of a link in the article is the REASON to search, not a
  reason not to.
  - If the Notion-linked article already names the direct link, use it — no need to
    re-search.
  - **Eventbook (`eventbook.ro`) for film — to confirm one, not to browse for them.**
    Gabriel knows the site and prefers it for movies. For a film another source has
    already named, go straight to that FILM's own booking page
    (`eventbook.ro/film/bilete-[titlu-slug]`): a hit gives the exact showtime AND
    the ticket link in one go, two of this step's other fields for free. Use
    `Tickets` for the Eventbook URL when `Link` already holds the film's own page;
    when there is no better page, Eventbook IS the `Link`. iaBilet and Bilet.ro
    remain fine for concerts and theatre.
    **Never open `eventbook.ro/program/[venue-slug]` to see what is on** at a venue
    Step 1c excluded. That page is Marquee's input, and reading it here is exactly
    how seven Apollo111 screenings were written into Radar on 2026-09-05 — two days
    after Apollo111 was added to Marquee on 2026-09-03. Searching for one named
    film is fine; browsing a covered venue's schedule is double coverage.
  - **A roundup or section page is never an acceptable `Link`.** `b365.ro/timp-liber/`,
    `zilesinopti.ro/evenimente-bucuresti-weekend/` and the like are pages listing
    forty other things; as an event's `Link` they answer no question you would ask
    of that row six months later. They belong in `Sources`, which is exactly what
    `Sources` is for, and nowhere else.
  - **A venue's HOME page is never a `Link` either.** `https://mare.ro/` stood for *Imagini ale
    istoriei, istorii ale imaginii* from September to 26 December 2026, with no picture, while the show had
    its own page and poster (`mare.ro/exhibition/…`). Find the event's page on that site. When a stored
    `Link` is a home page, replace it. The one exception is a site made for that event alone, such as
    `totul-la-vedere.ro`.
  - **A venue's PROGRAMME page is the worst case of this and is never a `Link`.**
    `cinemagia.ro/program-cinema/elvire-popesco-bucuresti/`,
    `eventbook.ro/program/[venue]` and every "what's on at X" schedule **rewrite
    themselves daily**, so a row pointing at one is guaranteed to stop matching —
    Gabriel opens it a day later and the film simply isn't there. This has already
    happened once (`Comatogen`, 2026-08-26). Use the FILM's or event's own page
    (`cinemagia.ro/filme/[titlu]-[id]/`, the Eventbook booking page) and cite the
    programme page in `Sources` with the date you read it, which is what the
    `│ YYYY-MM-DD` field on a `Sources` line is for.
  - If a genuine search turns up nothing, **leave `Link` blank** rather than
    guessing, fabricating, or falling back to the article.
  - **Radar-B will not fill this in for you.** The app has no fetcher and does not
    scrape (RADAR_B.md §2), and as of 2026-08-26 its save-to-Wanderlist draft no
    longer backfills `Link` from the first source URL — precisely because that
    silently pushed roundup URLs into Wanderlist's `Findings`. This search is the
    ONLY place an event link can enter the system.
- **Times:** include exact times when available. Never invent one — a bare date with no
  stated time stays a bare date.
- **Date RANGES obey the same rule as times: never invent one.** A `When` end date
  means a source stated a run ("până pe 30 august", an exhibition's closing date,
  a festival's advertised span). Seeing a title on today's cinema programme tells
  you it plays TODAY and nothing whatsoever about tomorrow — do not turn it into a
  five-day run because a run seems likely. This is not cosmetic: Radar-B derives
  `long-run` from the span, and a run of eight days or more is presented as "se
  vede oricând" / "see it anytime", pulled out of the day stream and ranked down.
  An invented range therefore tells Gabriel to take his time about something that
  may be gone tomorrow. When only one date is attested, write that one date.
  **An event on several stated dates** (a market on three weekends, a play on four
  listed evenings) gets `When` = first date → **last** date, and 🔁. The end is what
  lets Radar-B and Findings give it a deadline; without it, Mezanin Market (5–6,
  12–13, 19–20 December) sat in Findings with no `Date Expiring`.
- **`confirmed` means you read the event's OWN page.** A cinema programme, a
  listings aggregator or a roundup is `reported` at best. If the only evidence is
  a schedule page, and especially if the venue's own box office (Eventbook for the
  art-house cinemas) does NOT list it, the row is `uncertain` — Radar-B renders
  that as a visible "verifică înainte să pleci de acasă" warning, which is exactly
  what it is for. `Comatogen` (2026-08-26) was written `confirmed` off a programme
  page that no longer listed it and that Eventbook never did.
- **Addresses:** always include the full street address — required for Wanderlist
  geocoding and for Radar-B's Maps link. If unknown, write the neighborhood or landmark
  instead and flag it as approximate. **Never leave this blank** — a bare "București"
  guess is still more useful than nothing, and Step 4's pre-write check (below) will
  catch a genuinely empty one.
- **Prices:** include in lei if stated by any source. Never guess. When the event
  carries (or will carry) the `ticketed` signal, the same page you're already
  opening for the `Link` search usually shows the price right there — read it off
  that page rather than treating `Cost` as a separate search. Only leave it blank
  when the ticket page itself doesn't state one.
- **Image:** while you're on the event's own page for the `Link` search, grab its
  poster/hero image URL if the page exposes one in the markup — no separate search
  for this. Skip it rather than guessing or using a generic venue photo.
  **Ask for it by name**: a fetched page usually comes back as text without its pictures, so ask for the
  `og:image` and the main picture, with full URLs. When the page's own banner is larger than a
  thumbnail `og:image`, take the banner. Never a site's logo, an advert or a form's default picture.
- **Events still without a picture, every run:** the `Key` lookup above also returns `Image`. Any match that
  has not ended and has none gets one fetch of its `Link`, or else of an article in its `Sources` that is about that
  event alone, **even when the row is otherwise skipped as fresh**. Write only `Image`, plus `Link` when that is a
  home page. If there is nothing usable, leave it blank.
- **Organizer:** the presenting institution or promoter, when the source names one
  (ARCUB, a specific gallery, a festival's organizing body, Recomandata as curator).
  Skip if no source actually names one — don't infer the venue as the organizer.

---

## Step 4 — Write the events to 📡 Radar

Write the deduplicated, enriched pool from Step 3b into the **📡 Radar** database. This
is what Radar-B reads, and it happens **before** the digest below — not after it. A run
of this skill is not complete until this step has actually executed; Step 5's closing
line exists specifically so that isn't silently skippable.

| Resource | ID |
|---|---|
| 📡 Radar database | `fbe904166c9e40fcbf723417e15a17bf` |
| 📡 Radar data source | `48cbd3d9-4f27-4792-ac03-cbe646d7aa48` |

It sits under **Dev → App Databases → Wanderlist, Radar-B & Marquee** (moved there on 2026-12-23), apart from the **Suggested events** page: that page stays the
*article-level* research layer (which roundup each source published this week), and
Radar is the *event-level* layer those articles resolve into. Don't replace one with
the other.

### Properties

| Property | Type | What goes in it |
|---|---|---|
| `Name` | title | The event, **without** the venue — same rule as Wanderlist's `Name`. |
| `When` | date | Start; add an **end** for a festival or an exhibition run; add a **time** only when a real one is stated (Step 3b). A bare date means the time is genuinely unknown — Radar-B renders it as "no time confirmed" rather than inventing one, so never pad it to 19:00. |
| `Venue` | rich text | Human venue name. |
| `Address` | rich text | Full street address, from Step 3b's enrichment pass — it's what makes a later save to Wanderlist geocode on the first try. |
| `Area` | select | Neighbourhood, lowercase, from the existing options (`centru`, `centru vechi`, `cotroceni`, `armeneasca`, `bucurestii noi`, …, `altundeva`). |
| `Category` | select | **Wanderlist's vocabulary, verbatim** — the same backtick label the digest will carry (`art`, `concert`, `play`, `movie`, `culture`, `event`, `venue`, `discovery`, `idea`). |
| `Summary` | rich text | 2–3 sentences: what it is, why it's worth going. **Never blank.** |
| `Signals` | multi-select | From `recommended`, `free`, `ticketed`, `family`, `outdoor`, `new-venue`, `recurring`, `long-run`, `sold-out`, `mainstream`. Map the digest's own flags: 💚 → `free`, 📋 → `ticketed`, 🔁 → `recurring`, 📍 NEW VENUE → `new-venue`. Set `recommended` only by Step 3's "What `recommended` is for" (about one in three), and `mainstream` for anything you'd put *in* "De știut" — the two are mutually exclusive. |
| `Cost` | number | Lei, only if stated (Step 3b). Never alongside `free`. Never guessed. |
| `Link` | url | The event's **own** page, from Step 3b's enrichment pass. The roundup article is a fallback, not the target. |
| `Tickets` | url | Only when the ticket link differs from `Link`. |
| `Image` | url | Poster, when the source page exposes one. |
| `Organizer` | rich text | The presenting institution or promoter, when a source actually names one. Leave blank rather than inferring the venue as the organizer. |
| `Sources` | rich text | **Provenance, one mention per line:** `Curatorial │ https://… │ 2026-08-21`. Prefix a line with `*` when that source *recommended* the event rather than merely mentioning it. This is the field that lets Radar-B show "also mentioned by B365" and "recommended by Recomandata" — the whole point of Step 3b's dedupe surviving into the app. |
| `Confidence` | select | `confirmed` (read off the event's own page) · `reported` (an editorial roundup) · `uncertain` (just a title and a date inside an article). Be honest here — Radar-B dims uncertain events and says so in words. |
| `Checked` | date | Today. Drives Radar-B's staleness notice. |
| `Key` | rich text | `venue-slug:date:title-slug`, e.g. `control-club:2026-08-21:trio-nocturn`. Stable across runs, diacritics folded, lowercase. |
| `Dismissed` · `Dismissed At` | checkbox · date | **Owned by the Radar-B app — never write these.** They carry Gabriel's own "hide this", synced across his devices. Writing them from here would resurrect things he deliberately hid. |

### Write rules

1. **Update and ENRICH, never skip and never duplicate.** Use the batch `Key`
   lookup already run at the start of Step 3b — don't re-query per row here, that
   lookup already told you which Keys exist.
   - **No match** → create the row.
   - **Match** → do NOT skip it. Re-read what you just gathered against the stored
     row, field by field, and **patch anything that is now better**:
     - a `When` that gained a real time, or an end date you didn't have
     - a fuller `Address` (a bare venue name upgraded to a street address)
     - a `Link` that is now the event's own page rather than a roundup article
     - a `Tickets` URL, an `Image`, an `Organizer` you didn't have
     - a longer/clearer `Summary` — replace it only if genuinely more informative
     - a `Cost` that is now stated
     - new `Signals` (it turned out to be free, or sold out)
     - **always** append the new mention to `Sources` and refresh `Checked`
   - **Upgrade `Confidence`** when you now have the event's own page
     (`reported` → `confirmed`). Never downgrade it.
   - **Never overwrite a good value with a worse one.** A stored exact time is not
     replaced by a vaguer one; a stored street address is not replaced by a bare
     venue name; a stored direct link is not replaced by an article. When the new
     value is merely *different* rather than better, keep what's there.
   - **Never touch `Dismissed` or `Dismissed At`.** Those two columns belong to the
     Radar-B app (they carry Gabriel's own "hide this", synced across his devices).
     Patching them from here would resurrect things he deliberately hid.

   A second article about an event you already know is an opportunity, not a
   no-op — it is usually where the exact time and the ticket link finally appear.
2. **One row per underlying event, not per mention.** Four sources covering one exhibition is one row with four `Sources` lines.
3. **Write the whole deduped pool**, including what will become the "Pe radar" and "De știut" sections of the digest — Radar-B's lenses and filters are what let Gabriel ignore them, so they don't need to be withheld here.
4. **Bulk writing is fine here** (unlike Wanderlist intake, which is one at a time on confirmation). Radar is a research surface Gabriel browses, not his personal list — nothing lands in his own world until he saves it in Radar-B.
5. **Never delete rows** for events that have passed. Radar-B hides past events itself, and the history is worth keeping.
6. **Keep a running count** of rows created and rows updated as you go — Step 5's closing line reports it.
7. **Before finishing Step 4, check `Link`, `Address`, and `Cost`/`Signals` across
   every row you created or updated this run** — not just `Link`. Each should
   either carry a real value or be knowingly blank after a genuine search found
   nothing; a `Link` shouldn't still hold a roundup URL (move it to `Sources`,
   put the real page in `Link` or blank it), an `Address` shouldn't be empty (see
   Step 3b — write an approximate one rather than nothing), and a row with a
   `ticketed` signal shouldn't have a blank `Cost` unless the ticket page itself
   didn't state one. A run that wrote ten rows with several blank on any of these
   hasn't finished Step 3b's enrichment — go back rather than writing the digest.

---

## Step 5 — Produce the digest

Format: day-by-day, chronological within each day, after anything from "Always first" (Step 3). **Number every event sequentially** across the full digest (1, 2, 3… not restarting per day) so Gabriel can reference by number for Wanderlist intake.

```
## Ce se întâmplă în București — [Joi DD – Duminică DD luna YYYY]

### Joi / Vineri / Sâmbătă / Duminică, DD luna

**N. [Titlu eveniment]** · [emoji] [💚] [📋] [🔁]
[Nume loc complet], [Adresă completă cu stradă și număr], [Ora exactă]
[2–3 propoziții: ce e, de ce merită, context relevant]
`[Categorie Wanderlist]` · [Preț în lei dacă disponibil] · [via sursă](URL)

...

---
### Pe radar 👁️
[Evenimente viitoare (săptămâna viitoare+) care merită adăugate acum în Wanderlist cu Going=false]

---
### De știut
[Max 1–2 evenimente mainstream]
[Apoi toate lansările de carte non-literare din această perioadă, numerotate în continuare — fără limită]

---
📡 [N] evenimente în Radar ([C] noi, [U] actualizate).
📚 [L] lansări de carte ([Lr] literare, [Ln] în „De știut").
🖼️ H'art: [titlu / nimic anunțat / necitit] · Galeria Posibilă: [titlu / nimic anunțat / necitit] · Runda [A/B/C]: [n] galerii citite din [m], [k] din cel mult 3 expoziții noi *(sau: runda următoare pe DD luna)*
🧭 [Loc]: [A] din [B] ascunse sau sărite, niciunul văzut. Îl excludem? *(doar când Step 1d propune unul)*
💡 Spune numărul sau titlul prescurtat și adăugăm în Wanderlist.
```

If Step 3's source balance check found a source missing or one source dominating,
add one line before 💡 saying which: e.g. `⚠️ Buletin, B365 nu au fost citite
(nepublicate încă) — 90% din Radar vine din Zile și Nopți.`

**This closing line is not decorative — it is the confirmation that Step 4 actually ran.**

- `📡` — fill `[N]`, `[C]` and `[U]` with the real counts kept during Step 4. If
  Step 4 didn't run or Radar wasn't reachable, say so plainly (`📡 Radar
  indisponibil — nu s-a scris nimic.`) rather than dropping or guessing the line.

- `📚` — the book launches written this run, split as Step 3's "Book launches"
  rule sorted them. Zero is a legitimate answer in a quiet week; a missing line
  means Step 2's book-launch sweep didn't run.

- `🖼️` — the two galleries of "Always first", every run: what each has on, or `nimic anunțat`, or `necitit` if its
  pages could not be read. Then the gallery round: which group, how many of its galleries could be read, and how
  many new shows came from it and the newsletter. A missing line means the sweeps didn't run.

- `🧭` — optional: at most one venue, with real counts from Step 1d. Leave the line out when there is
  nothing to suggest. If Step 1d could not be read, write instead `🧭 Istoricul din Notion nu a putut
  fi citit — ordinea nu ține cont de el.`

A digest missing the `📡`, `📚` or `🖼️` line, or carrying a suspiciously round guessed number, is an
incomplete run.

**Flags:**
- 💚 gratuit
- 📋 rezervare/bilet necesar în avans
- 🔁 recurent (mai multe date; Date Expiring = ultima dată anunțată, gol doar dacă nu se știe sfârșitul)
- 📍 NEW VENUE

**"De știut" needs a Radar signal, not just a digest section.** Set `Signals: mainstream`
(Step 4's property table) on every event grouped under „De știut" — that's what lets
Radar-B actually sink it in its own ranking rather than showing it identically to
everything else. `mainstream` and `recommended` are mutually exclusive — an event never
carries both. Nothing else needs a special flag for this; it's not a digest emoji, it's a
Radar-only signal.

**Category emojis:**
🎵 concert/muzică live · 🎧 club/electronic/party · 🎨 expoziție/artă · 🎭 teatru/performance · 🎬 cinema · 📚 carte/literar · 🏙️ urban/outdoor/tur · 🎪 târg/festival stradal · 🏛️ cultural/conferință

**Wanderlist category mapping** (use in backtick label per event):
- Concert live → `concert`
- Club/electronic → `event`
- Expoziție/artă vizuală → `art`
- Teatru/performance → `play`
- Cinema → `movie`
- Lansare carte/literar → `culture`
- Tur ghidat/urban → `event`
- Târg/festival stradal → `event`
- Conferință culturală → `culture`
- Loc/spațiu în sine → `venue`

**Depth:** 12–20 events covering the current day through Sunday, plus the
„De știut" book launches and the two galleries of "Always first", which sit outside that count. Prioritise Thursday evening and Friday/Saturday. Sunday is lighter.
**Exhibitions are at most a third of the numbered events**, the two galleries aside: a show open for months can
wait for a later digest, a concert on Friday can't.

**Times, addresses, prices, links:** already resolved in Step 3b's enrichment pass —
reuse those results here rather than re-deriving them. The `(via sursă)` tag's URL is
the direct link Step 3b found (or the article, only if nothing direct turned up); omit
the `(URL)` portion entirely rather than guessing one.

---

## Step 6 — Wanderlist handoff

After the digest:
> Spune numărul evenimentului (ex. „3", „5 și 8") sau titlul prescurtat și adăugăm în Wanderlist.

**Before drafting anything, check whether it is already there** (see "Duplicate check" below). Only once that comes back clear do you prepare a Wanderlist draft, using data already present in the digest entry:

| Wanderlist field | Source in digest |
|---|---|
| **Name** | **The Radar row's own `Name` field, verbatim** — not a fresh paraphrase of the digest line. See "Duplicate check": this is what keeps a save from chat and a save from Radar-B byte-identical, and what makes the next run's duplicate check able to find this one. |
| **Description** | Din cele 2–3 propoziții ale digestului: ce este (cine, ce program, ce formă) și de ce merită — obligatoriu, nu se lasă gol. Prețul, sala și datele au câmpurile lor și **nu** țin loc de descriere. Dacă digestul n-are decât logistică, caută pagina evenimentului înainte de draft. Regulile complete: secțiunea „Writing the Description” din skill-ul **wanderlist**. |
| **Category** | Backtick label din digest (`concert`, `art`, etc.) |
| **Place** (name + address) | Adresa completă din digest, + „, București" |
| **Map** | Google Maps search URL construit din adresa de mai sus |
| **Date Expiring** | One-off: data evenimentului. Expoziție / run: data de închidere. 🔁 cu date anunțate (ex. 3 weekenduri): **ultima** dată. Gol doar când nu se știe niciun sfârșit (ex. o seară săptămânală fără dată de final) |
| **Planned Date** | Aceeași dată dacă e fix |
| **Cost** | Prețul în lei dacă e menționat |
| **Attended** | false implicit |
| **Going** | false implicit — Gabriel confirmă explicit |
| **Tags** | `free` dacă 💚, `ticketed` dacă 📋; altele după caz |
| **Photo** | `Image` from the Radar row, as a plain URL, când există |
| **Link** | Direct event URL found during Step 3b's enrichment pass — the event's own page/ticket link, falling back to the cited article only if no direct link was found |

**Link** is distinct from **Map** (the address/map-link url field) — Link is the event/source URL, Map is the location link. Never leave Link blank if any URL was surfaced during research.

**Do not fetch the Findings schema.** Exact property names, types, allowed `Category`/`Tags` values, and the `notion-create-pages` write format (including `"__YES__"`/`"__NO__"` checkboxes and `date:<Name>:start` keys) are documented in the **wanderlist** skill — read that instead of calling `notion-fetch` on the collection. Only fetch if a write actually fails with a schema error.

Show the draft, wait for confirmation, then write. Never bulk-add unless Gabriel spune explicit. One at a time.

**Duplicate check — required, not incidental.** A digest re-recommends whatever is still running (a multi-week exhibition shows up again and again until it closes), and each run used to re-derive the Wanderlist `Name` from that day's own phrasing of the digest line — so the same Radar row produced a differently-worded title on two different days, and a plain "does this title already exist" search missed the match (that's exactly how MNAC's summer exhibition season got two Findings rows one day apart, 2026-08-28/29, both citing the same source). Pinning `Name` to the Radar row's own field (above) removes most of the drift; this step catches the rest, including anything saved before that fix existed. For any event carrying a Radar `Key` (i.e., it came from Step 4's write, not a one-off mention):

1. Query Findings (`notion-search` against the collection, or `notion-query-data-sources` with `Place = <this event's Place>`) — Place is the more reliable match than Name, because it's built the same way every time (venue + address) rather than freely reworded.
2. A hit with the same Place, an overlapping date range, and `Attended = false` is the same event, whatever its title says. Say so — "this looks like it's already in your Wanderlist as '<existing Name>', added <date>" — and skip the write rather than asking a generic "is this a duplicate?" that's easy to wave past.
3. No hit → proceed with the draft as normal.

**Gabriel may also do this himself in Radar-B** — the app builds the same draft from the same Radar row and writes it through the same shared Findings mapping, so a row saved in the app and one saved from this conversation are identical (Radar-B's own dedupe pool already catches this case client-side, by matching Radar rows against Findings rows the same way — see `src/radar-b/dedupe.js`). The check above exists for the gap that pool can't see: two chat sessions on different days, each starting cold.

---

## Notion resources

| Resource | ID |
|---|---|
| Suggested events page | `377d3e6d-60db-81a6-88e1-c81e0604a9a0` |
| 📡 Radar database | `fbe904166c9e40fcbf723417e15a17bf` |
| 📡 Radar data source | `48cbd3d9-4f27-4792-ac03-cbe646d7aa48` |
| Marquee — Watched Venues database (Step 1c) | `7c2ed57e41b74660868f014e9965ff19` |
| Marquee — Watched Venues data source (Step 1c) | `ac321743-03da-4939-ab84-8ca7ef9653b3` |
| Quick Notes DB | `aa4d3e6d-60db-830b-b6e4-8189907a1580` |
| Quick Notes data source | `776d3e6d-60db-83c4-863c-074672829a42` |
| Wanderlist (Findings) collection | `b78c25e5-e152-4031-adf7-34950d211d7f` |