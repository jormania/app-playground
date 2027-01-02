# End Credits

The films and series the owner watched: when, how far, and what was left. Third in `src/collection/`, after Liner Notes and
Marginalia. App: `src/end-credits/`, page `end-credits-react.html`, guide `public/end-credits-guide.html`.

## The bargain

- **Notion is the record** (the owner: "not negotiable"). Nothing of theirs is taken in until Notion is connected, and an import is
  only called done once every row is there. The device holds a working copy, made again from Notion on any other. Without Notion
  there is the demo, which lives in memory alone.
- **No model.** Two open sources, neither of which needs a key or is told who asks. Stremio's catalogue (`lib/details.ts`): genres, countries,
  directors, writers, running times, posters, and the days episodes came out. It names three actors a title and no more, so the rest of the cast is Wikidata's
  (`lib/credits.ts`, 2 January 2027): the leads first, then the best known, at most 30. Wikidata is thin for what is new and for much anime. Both are asked only by IMDb number, only for titles in the diary, once each
  (a series again every three days, or every two weeks if it is said to have ended), and a switch in Settings turns it off. The owner asked for it with the year's review and the posters (1 January 2027).
- **Stremio is only read.** `lib/stremio.ts` signs in, reads the library and signs out; it has no call that changes anything. Keep it so.
- **The owner's real history never goes in the repo**, tests and screenshots included. Fixtures are invented, and so is the demo's viewer.
- No ratings: the owner gives none.

## An export

1. In Trakt: Settings → Data → export. The ZIP is chosen as it is. `lib/trakt.ts` opens four kinds of file: what was watched film by
   film and episode by episode, where playback stopped, and the sums. The one with the account's details is never opened.
2. `takeExport` in `lib/merge.ts` brings it in. Plays are known by Trakt's own number, so the same ZIP a second time writes nothing,
   and a later one adds only what is new. What the owner said (dropped, a note, an episode settled) is never touched.
3. The titles are looked up, and what the log got wrong is put right (next section) before anything is written.
4. **Two plays of the same thing within three days are one viewing** (`SPLIT_DAYS`): stopped in the evening and finished the next day,
   Trakt notes it twice. Both numbers are kept on the row.
5. Rows go to Notion at about two a second. The top bar counts them, and an import that stopped half way carries on or offers *Send the rest*.

An export of some 600 rows takes about six minutes, the first time only.

## What it puts right by itself (`lib/infer.ts`)

The owner: "I'm not jumping over episodes. If I'm watching a season, it's going to be a full season, or maybe I'm dropping it." And on 2 January 2027: "As for previous seasons, do not assume that I have watched them. Sometimes I'm jumping to the next season." So
**a rule holds within one season and never reaches into another**. `settle` runs over the
whole diary after every change, on any device, and a second run changes nothing. Each thing it does says so on its row in Notion, and can be taken back.

- **An episode nobody noted**, with one before and one after it that were watched, was watched too. **It gets the day of the next one that was
  watched** (the owner's rule: 2x3 was seen when 2x4 was), and moves if that changes. The end of a season left for a later one is filled in only where Stremio has all of it ticked (`tickedUpTo`), or the owner says so; otherwise the app asks. *Noted by* says *Filled in*.
  Never after the last one, never a special.
  Not for what is made to be picked from (`anyOrder`): a talk show, an anthology watched out of order, a few out of a hundred.
  To take it back: *I skipped it*, or delete the row in Notion. Give the row another day in Notion and it is the owner's from then on.
- **The first ones of a season that began after the diary did** can't have been watched before it, so they too get the day of the next one. *Seasons began* in Notion
  keeps the days, so that every device comes to the same.
- **Before the first one in the diary** otherwise (it begins where Trakt's log does): earlier episodes **of that season** count as watched, without a day and without a row. Earlier seasons don't (`unseen`): the owner marks those, here season by season or in Stremio.
- **By another number in Stremio**: Trakt's eighth season of a series may be Stremio's eleventh. An episode gets the number of the one in the catalogue with the same name, if only one has it (`byName` in `lib/details.ts`).
- **Under the wrong number**: noted before it was broadcast, or out of turn and again in turn. It gets the first free number that fits; *Put right* says what it was.
- **The same episode again** with nothing else of the series between, within 30 days (`JOIN_DAYS`): one viewing, over more than one evening.
- **Two things that can't both have ended then** (closer than half the running time of the shorter): the day stays, the minute goes.
- **Barely begun**: under 10% (`A_LOOK`) a film was only looked at, and isn't called left open.
- What was filled in never counts for the fullest day, the weekday, the hour or three in a row: it would only repeat the app's own guess.
- Left as it is: a film noted before the day the catalogue has for it. Festivals and other countries come first, and nothing better is known.

**Why the gaps are there** (the owner's export of 1 January 2027, in outline): all but two plays came from the player by itself; no gap left a half-watched entry behind; in two gaps of three
something else was noted meanwhile; and each was long enough to have watched what is missing. So single plays were lost on their way to Trakt, and nothing was
skipped. That is what the rule rests on.

## What it asks (`lib/doubts.ts`)

Where no rule can tell, nothing is put in, and *Did you watch these?* on the front screen asks, newest first. An answer needs no place of its own: it is a viewing with its
day "around", a mark on the episodes, or what the owner says of the title; so it is in Notion, and no device asks again.

- **A series the diary joins midway**, two weeks or more after it began: just before (the day of the next one), long before (no day), or not at all.
- **One or two short of the end of a season**, and quiet for 60 days (`QUIET_DAYS`).
- **Paused past 60%** and left for a week. Trakt itself takes 80% for watched.
- **The end of a season left for a later one.** A whole season jumped over isn't asked about.

## What it works out (`lib/view.ts`, `lib/year.ts`, `lib/coming.ts`)

- **The year, or all of them** (`#/insights/all`), after Trakt's paid review: months, weekdays and hours, genres, countries, people met more than once.
  *Highlights* has only what no chart beside it shows: the busiest day, the longest streak, three in a row, how much was new, what was seen again. Trimmed on 2 January 2027 (the owner: "just for me to get my bearings on my movie and TV show habits"): the days of the year as lights (the diary's calendar has them), first and last, and a page of titles of its own. Countries and people appear only where enough titles are known. Left out because the data can't carry them: ratings, rankings against other people, networks.
- **Upcoming**: the announced episodes of a series you follow or finished, where the catalogue has a day for them, often a whole season ahead (`details.next` and `later`, at most 40, in *Next episode* in Notion). *Dropped* is only ever said by the owner, and leaves them out.
  Now shows the next of each series, the diary's calendar all of them. *Add to calendar*, a file for Google Calendar, was there for a few hours on 2 January 2027 and went: the owner wants them in the app's own calendar only.
- **A notification on the day** (`app/reminders.ts`, `public/end-credits-sw.js`, [`NOTIFICATIONS.md`](NOTIFICATIONS.md)): off until switched on, on each device. The page writes the announced days down and the worker only compares dates:
  it asks nobody anything and has no key. From nine in the morning, once for each episode, and up to two days late, as the browser wakes it when it likes.
- **Hours** appear once 60% of what was watched has a running time (`ENOUGH`), and running times come from the catalogue. Stremio's length is only that of the episode last opened, so it is taken for
  movies alone; until 2 January 2027 it was taken for series too, and every series is asked for once more because of it (`LENGTHS_RIGHT`).
- Days are the device's own; a viewing added by hand has a day and no time.

## Stremio

Undocumented, read from Stremio's open source (`stremio-core`). `POST https://api.strem.io/api/{login,datastoreGet,logout}`.

- An error comes back with status 200 and an `error` in the body; code 1 is a key it no longer knows.
- **The key opens the whole account**; there is none for reading alone. It stays on the device, out of Notion and out of every backup.
  Disconnecting signs out only a key the app signed in for: one pasted from Stremio Web is that browser's own.
- It counts as seen from 70% on.

### One answer everywhere

A title has one state, whoever knows of it, and every page says it in the same words (the owner, 2 January 2027: one marked as watched there, and *Not seen* here). Nothing else may word it:

- `partOf` (`lib/shelf.ts`): its section. `standing` (`lib/view.ts`): how far, "8 of 19 episodes watched". `saying`: the same, with how far into a movie. `goingWords`: where to go on, "Next: S5 E1".
- Marked as watched in Stremio is *Watched*, and so is a series marked as a whole. Episodes ticked there and not in the diary count as watched, with the date unknown (`ticked`).
- **The day something was marked isn't the day it was watched**, so for those no date is shown (`onlyMarked`). Nor is the day it was added to the library.
- Notion says the same: a row whose *Status*, *Times watched* or *Episodes seen* no longer follows is written again at the next sync (`sumsHold`).

### Trakt, or Stremio?

Stremio alone is enough from day to day. It gives each movie its day, the newest episode its minute, and the ones before it a day by the rule above. What only Trakt has: what came before Stremio was
connected, a second viewing of the same thing, the exact day when the app stayed closed for more than three, and what was played outside Stremio. So its export is an extra, and *Settings* says so.

**Opening a title there is what the owner comes for** ("it looks like secondary thing, but it's not"): it is the one strong button beside the poster, and a play sign on everything in the
library (`components/OpenStremio.tsx`). `inStremio` gives the address: on Android an `intent:` for `stremio:///detail/…`, which Stremio documents, with its site to fall back on; elsewhere the site.

### What was watched since (`lib/caught.ts`)

**The library has Stremio's own sections** (the owner, 2 January 2027: "inherit from Stremio, don't try to be very inventive"), in `lib/shelf.ts`. It opens on the library as Stremio has it, and each title stands in one of the others too:
- *In library*: all that is kept there, watched or not, in Stremio's order (last watched, or added).
- *Continue* (*Continue watching* in full on the front page): what Stremio has there (`is_in_continue_watching`, kept as `resume`), an episode not yet begun included: after one ends Stremio moves on to the next, at its very beginning.
  Stremio isn't told what is dropped or finished elsewhere, so those the app leaves out. What is only in the diary counts too, where it is going on.
- *Watched*: played there or in the diary, in the library or not.
- *Not watched*: in the library and never played.
- *Dropped*: the owner's word, which Stremio hasn't got. **Hide what I've dropped** in Settings takes them out of everything (library, its section, diary, Insights, search), in `app/state.tsx` and nowhere else. Nothing is deleted.

**The section names take two rows of a phone at most** (the owner), at the collection's own size: a new one has to be short, and how many there are stands at *All*, *Movies* and *Series*.

**Few filters and orders, and only where they help** (`asksOf`, `fitting`; the owner, 2 January 2027: "I don't want to be swamped with options"). To filter: movies or series, and a genre. To sort: *Last watched*, *Last added*, *New episodes* and *A–Z*, two of them in most sections.
Under each title stands what it is sorted by. *New episodes* goes by the last one that came out (`details.latest`, *Latest episode* in Notion, and what was announced and has come since). A place, a person or a country is found by searching.
Stremio's *Z–A*, *Most watched*, *Watched* and *Not watched* were there for a day, and so were a list view and filters by place, by what was seen twice and by what was filled in. Don't bring them back unasked. `ASKS` in `lib/details.ts` is raised when more is wanted of the catalogue, and every device then asks once for everything.

**Nothing says whether a series is over.** The catalogue's word for it is often wrong, so a series watched to the end is *All 36 episodes watched*, and only an announced date says that more comes. Those it calls ended are still asked about every two weeks.

**Stremio's words are used wherever it has one** (the owner, 2 January 2027): movies, series, library, continue watching, watched, not watched, upcoming, cast, director, genre, season, special. The app's own are only for what
Stremio hasn't: diary, insights, dropped, filled in. In Notion the columns and options keep their names (*Film*, *Begun*), because renaming them would break what is there.

The owner, 1 January 2027: "make it check Stremio whenever I open it". Each device that has a key asks when the app is opened, or
looked at again after five minutes: first Notion is synced, then Stremio read, then both readings compared. What the last one said
stands in *On Stremio* on the title's row, so it doesn't matter which device asked.

- **A film Stremio has twice**, the second time by a number that isn't IMDb's, is one: by name and year, and where Stremio gives no year, by having been added and played on the same days (`twins` in `lib/merge.ts`).
  The one with IMDb's number speaks for both, and a second row made earlier goes if no viewing or note hangs on it.
- **Of a first reading only films come.** One that was played to the end (`through`) goes into the diary on the day it was last played, if the diary had begun by then and has no viewing of it.
  It happens once, so a viewing you take out stays out. Of a series it can't be told which day an episode was.
- **Played or marked.** Playing raises `timesWatched`; a tick pressed by hand doesn't. Only as many new ticks as new plays are believed.
  For a film, `flaggedWatched` says that it was played.
- **Which episodes.** `watched` names the last ticked video and its place in the row of bits, so the others of that season can be
  counted back from it. The end of the season before can be named too. Any other tick is counted and not named.
- **Which day.** There is one date per title, the last moment it played. The newest episode gets that moment, unless another was begun since. The rest
  lie between two readings: the same day, then that day; up to three days (`ABOUT_DAYS`), then *around* the last; longer, and they are not
  added but counted on the title's page (*Without a date*), unless an episode after them gives them its day (`lib/infer.ts`). **A day that isn't known is never made up.**
- **Trakt knows better.** An export that has the same viewing within three days gives it its own minute (`takeExport`).
- **Not noticed:** a film or an episode seen again, which Stremio doesn't count. Trakt's export has those.
- The same viewing gets the same id on every device, so two that notice it at once make one row (`oneEach` in `store/notion.ts`).

## Posters

- On the screen they are links to Stremio's image host (`images.metahub.space`). It lets a page show them and not read their
  colours (no CORS header), so the lights keep to the app's own colours for a title. Without one, the app draws its own (`components/Poster.tsx`).
- **In Notion each title has its own copy** in *Cover* (the owner asked, 1 January 2027), so nothing there depends on that host. The bytes come through `api/notion-photo-proxy.js`, which lets through that host's
  posters by IMDb number and nothing else, and go up as a file: JPEG or WebP, whichever it is. One at a time, the last watched first, once
  everything else is sent and while the app is open. A row that has one is never given another, so the owner's own picture stays.

## Data

Two databases on the page the owner connects, made by the app, columns in `store/schema.ts`.

- **End Credits — Titles**, a row per film or series. *You say*, *Note* and *You told* are the owner's, and can be changed in Notion.
  *Status*, *Last watched*, *Times watched*, *Episodes seen* and *Filled in* are written for reading in Notion and never read back.
  *Filled in* was *Missing episodes* until 2027-01-01: the app renames the column where it finds it (`BEFORE` in the schema).
- **End Credits — Diary**, a row per viewing. *Counts* unticked takes it out of every sum and keeps it from coming back with the next export.
  *Noted by* says where it is from, *Put right* what it was noted as, *Came out* the day it was broadcast.

A row typed into either by hand is taken in. Two devices: the owner's part and the facts are sent apart (`unsent.mine`,
`unsent.facts`), so a note on the phone and an import on the laptop don't overwrite each other.

On the device: `end-credits:*`. The Cabinet's backup has the diary, without the token or the Stremio key.

## With its sisters

`src/collection/kin.ts` looks for the same name in the other two (the book of a film, its soundtrack) and links to it. It reads what
they hold on this device and writes nothing.

## Look

Ruled by the header of `styles/palette.css`: a cinema's dark, posters, and a subtitle's yellow that means "something is missing" and
nothing else. What the app filled in is an open light in the room's own colour. The calendar is small, as in Wanderlist: beside the evenings on a laptop, above them on
a phone; an upright mark is a movie, a round one a series, an open ring an upcoming episode. What the three share is in [`src/collection/CLAUDE.md`](src/collection/CLAUDE.md).

**Four places** (2 January 2027; they were five, and three of them listed the same titles): *Now*, *Diary*, *Library*, *Insights*. What is where, so that nothing is there twice:
- *Now*: the latest, the week, what to continue, what is upcoming, and what the app wants to know. Connections are in Settings alone.
- *Library*: every title, in its sections. *All*, *Movies*, *Series* goes across all of them, and the choice stays. A search looks in the whole library.
- *Insights*: *Summary*, *When*, *Genres and cast*, *Titles*. The year is a plain row; with fewer than ten viewings only the first and the last are there.
- Old addresses (`#/progress`, `#/titles`, `#/stremio`, `#/year`) lead to the new ones (`GONE` in `app/nav.ts`).

**The diary shows one day** (the owner, 1 January 2027: "Just want to see what went on the first. That's it."): today when it opens, in another month the first that has something, and an upcoming
episode only on its own day. The whole month is asked for, and runs from its first day to its last.

**A title's page** opens with `Entry` from `src/collection/`, as an album's and a book's do: picture, name, when, how it stands, *Open in Stremio*; then what is known of you and it, each under its name;
then the episodes, what you thought, and last what the catalogue says of it.

## Pending device checks

Tried so far with the real export against a stand-in for Notion (the upgrade of tables made before 2027-01-01 included), and with an invented Stremio library. Still to see on the live services:

- [x] The first import into the real Notion (1 January 2027).
- [ ] The first opening after that: the columns are added, what was missing is filled in, every row is written once more, and nothing is there twice.
- [ ] Posters arrive in *Cover*, and show as pictures in a gallery there. The newest titles' come from a second host (`live.metahub.space`), not yet seen from here.
- [ ] Titles that were only marked as watched in Stremio are *Seen* in Notion after the next sync, and series have the right running time from 3 January 2027.
- [ ] The phone, connected to the same page, shows the same diary.
- [x] Signing in to Stremio from the live site (1 January 2027).
- [x] *Open in Stremio* on the phone opens the Stremio app (the owner, 2 January 2027).
- [ ] For a series it opens at the episode to watch next.
- [x] Posters come up from Stremio's image host (1 January 2027).
- [ ] A second export some weeks on adds only what is new.
- [ ] An episode watched on Stremio is in the diary the next time the app is opened, with the right number and time; so is a film.
- [ ] One watched on the television arrives too, and one only marked there isn't added.
- [ ] A reminder comes on the day on the phone, with the app closed.

## Next

**A job that asks Stremio while the app is closed** would know every day for certain, but needs the full-access key kept somewhere other
than the device. Offered on 1 January 2027; the owner chose asking when the app is opened. Not to be started unasked. Trakt's API is the other road, with an
app registered there.
