# End Credits

The films and series the owner watched: when, how far, and what was left. Third in `src/collection/`, after Liner Notes and
Marginalia. App: `src/end-credits/`, page `end-credits-react.html`, guide `public/end-credits-guide.html`.

## The bargain

- **Notion is the record** (the owner: "not negotiable"). Nothing of theirs is taken in until Notion is connected, and an import is
  only called done once every row is there. The device holds a working copy, made again from Notion on any other. Without Notion
  there is the demo, which lives in memory alone.
- **No model and no catalogue** (the owner: "no API calls, no AI currently in the app"). So there is no genre, country or cast,
  which neither Trakt's export nor Stremio gives. The app talks to Notion through this site's relay, and to Stremio when it is opened.
- **Stremio is only read.** `lib/stremio.ts` signs in, reads the library and signs out; it has no call that changes anything. Keep it so.
- **The owner's real history never goes in the repo**, tests and screenshots included. Fixtures are invented, and so is the demo's viewer.
- No ratings: the owner gives none.

## An export

1. In Trakt: Settings → Data → export. The ZIP is chosen as it is. `lib/trakt.ts` opens four kinds of file: what was watched film by
   film and episode by episode, where playback stopped, and the sums. The one with the account's details is never opened.
2. `takeExport` in `lib/merge.ts` brings it in. Plays are known by Trakt's own number, so the same ZIP a second time writes nothing,
   and a later one adds only what is new. What the owner said (dropped, a note, an episode settled) is never touched.
3. **Two plays of the same thing within three days are one viewing** (`SPLIT_DAYS`): stopped in the evening and finished the next day,
   Trakt notes it twice. Both numbers are kept on the row.
4. Rows go to Notion at about two a second. The top bar counts them, and an import that stopped half way carries on or offers *Send the rest*.

An export of some 600 rows takes about six minutes, the first time only.

## What it works out (`lib/view.ts`, `lib/year.ts`)

- **Missing** is an episode with a watched one before and after it. It was skipped, or Trakt didn't note it; the owner says which, and
  that is kept in *You told*. Missing episodes don't keep a series from being finished.
- **Going on** is a series watched in the last 60 days (`QUIET_DAYS`), or one they say they are still watching. Others are *Left open*. *Dropped* is only ever
  said by the owner.
- **Hours** appear once 60% of what was watched has a running time (`ENOUGH`), and running times come only from Stremio.
- Days are the device's own; a viewing added by hand has a day and no time.

## Stremio

Undocumented, read from Stremio's open source (`stremio-core`). `POST https://api.strem.io/api/{login,datastoreGet,logout}`.

- An error comes back with status 200 and an `error` in the body; code 1 is a key it no longer knows.
- **The key opens the whole account**; there is none for reading alone. It stays on the device, out of Notion and out of every backup.
  Disconnecting signs out only a key the app signed in for: one pasted from Stremio Web is that browser's own.
- It counts as seen from 70% on.

### What was watched since (`lib/caught.ts`)

The owner, 1 January 2027: "make it check Stremio whenever I open it". Each device that has a key asks when the app is opened, or
looked at again after five minutes: first Notion is synced, then Stremio read, then both readings compared. What the last one said
stands in *On Stremio* on the title's row, so it doesn't matter which device asked.

- **The first reading adds nothing.** It only says where things stand.
- **Played or marked.** Playing raises `timesWatched`; a tick pressed by hand doesn't. Only as many new ticks as new plays are believed.
  For a film, `flaggedWatched` says that it was played.
- **Which episodes.** `watched` names the last ticked video and its place in the row of bits, so the others of that season can be
  counted back from it. The end of the season before can be named too. Any other tick is counted and not named.
- **Which day.** There is one date per title, the last moment it played. The newest episode gets that moment, unless another was begun since. The rest
  lie between two readings: the same day, then that day; up to three days (`ABOUT_DAYS`), then *around* the last; longer, and they are not
  added but listed under *Watched there, not in your diary*. **A day that isn't known is never made up.**
- **Trakt knows better.** An export that has the same viewing within three days gives it its own minute (`takeExport`).
- **Not noticed:** a film or an episode seen again, which Stremio doesn't count. Trakt's export has those.
- The same viewing gets the same id on every device, so two that notice it at once make one row (`oneEach` in `store/notion.ts`).
- Posters are links to Stremio's image host (`images.metahub.space`), kept as links. It lets a page show them and not read their
  colours (no CORS header), so the lights keep to the app's own colours for a title. Without one, the app draws its own (`components/Poster.tsx`).

## Data

Two databases on the page the owner connects, made by the app, columns in `store/schema.ts`.

- **End Credits — Titles**, a row per film or series. *You say*, *Note* and *You told* are the owner's, and can be changed in Notion.
  *Status*, *Last watched*, *Times watched*, *Episodes seen* and *Missing episodes* are written for reading in Notion and never read back.
- **End Credits — Diary**, a row per viewing. *Counts* unticked takes it out of every sum and keeps it from coming back with the next export.

A row typed into either by hand is taken in. Two devices: the owner's part and the facts are sent apart (`unsent.mine`,
`unsent.facts`), so a note on the phone and an import on the laptop don't overwrite each other.

On the device: `end-credits:*`. The Cabinet's backup has the diary, without the token or the Stremio key.

## With its sisters

`src/collection/kin.ts` looks for the same name in the other two (the book of a film, its soundtrack) and links to it. It reads what
they hold on this device and writes nothing.

## Look

Ruled by the header of `styles/palette.css`: a cinema's dark, posters, and a subtitle's yellow that means "something is missing" and
nothing else. What the three share is in [`src/collection/CLAUDE.md`](src/collection/CLAUDE.md).

## Pending device checks

Tried so far with the real export against a stand-in for Notion, and with an invented Stremio library. Still to see on the live services:

- [ ] The first import into the real Notion: how long, and that a closed laptop half way picks up where it was.
- [ ] The phone, connected to the same page, shows the same diary.
- [ ] Signing in to Stremio from the live site, by password and by key.
- [x] Posters come up from Stremio's image host (1 January 2027).
- [ ] After Stremio is read, whether enough running times are known for hours to appear.
- [ ] A second export some weeks on adds only what is new.
- [ ] An episode watched on Stremio is in the diary the next time the app is opened, with the right number and time; so is a film.
- [ ] One watched on the television arrives too, and one only marked there isn't added.

## Next

**A job that asks Stremio while the app is closed** would know every day for certain, but needs the full-access key kept somewhere other
than the device. Offered on 1 January 2027; the owner chose asking when the app is opened. Not to be started unasked. Trakt's API is the other road, with an
app registered there.
