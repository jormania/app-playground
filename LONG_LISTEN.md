# The Long Listen

A personal curator for orchestral music, classical and contemporary. Each week
it offers three directions. The listener chooses one and receives a programme:
an introduction, a sequence of works, a named recording for each, and what to
listen for. It remembers what was heard and said, so a theme that comes back
months later continues from where it was left.

`long-listen-react.html` → `src/long-listen/` (strict TS, DS). No server
function of its own: Claude is called from the browser (`curator/`), Notion
through the shared `/api/notion` relay.

**Read §2 and §5 before touching anything.** They hold the two rules the whole
design serves.

What comes next, ranked, is [`LONG_LISTEN_ROADMAP.md`](LONG_LISTEN_ROADMAP.md).

---

## 1. Product rules (not preferences)

- **Curate, don't dump.** However much music the listener asks for (§4: about
  three to fourteen works), it comes in a sequence with a reason for each step.
- **A recording is not an attribute of a work.** Every programme item names
  performers. Listening and feedback attach to the recording.
- **Continuity, not repetition.** A returning theme must expand: new route,
  new works, new interpretations. Enforced in `curator/validate.js` (§5).
- **Choice without judgement.** The two options not chosen become `open`
  paths. They are fed back to the curator and can be taken later. The UI
  never says "rejected".
- **No gamification, ever.** No streaks, points, badges, totals, minutes,
  percentages, progress bars or engagement numbers. Listening states exist as
  memory for the curator. `App.test.tsx` checks that the rendered page carries
  no such words. Don't add a count to a screen; describe things in words
  ("first explored six weeks ago"). **One page is excepted, *Stats*** (§44, the
  owner's ask of 24 December 2026): counts and hours live there and nowhere
  else, and even there no streak, target, score or percentage.
- **Taste is prose.** Observations are sentences with a stance
  (drawn to / curious about / mixed / wary of) and a confidence
  (first impression / emerging / settled). Never a score.

## 2. Where things live

| Layer | Where | Why |
|---|---|---|
| Primary database | IndexedDB on the device (`idb-keyval`, its own `long-listen` db), `store/repo.ts` | Chosen with the owner, 2026-10-08: no provisioning, readable offline, server stays stateless. Same approach as KeyPath and Silva. |
| Backup | Settings → "Save a backup" (one JSON file of every record) | The journey lives on one device; this is how it survives a new phone. |
| Curator (Claude) | `curator/curator.js`, in the browser | The listener's own Anthropic key, entered in Settings and kept on the device, sent straight to Anthropic through `src/shared/anthropic.ts` — exactly as Daily Stoic, Silva and KeyPath do (owner's decision, 2026-10-09; an earlier server-side version was dropped). |
| Notion mirror | The listener's token through the shared `/api/notion` relay | Human-readable notebook, one way, app → Notion, and each room's backup file, which can be restored (§7). |
| Spotify | Browser only (PKCE, no secret) | The Client ID is public by design. |

History worth knowing: the first build had a server endpoint
(`api/long-listen.js`), and to make room for it Click Deck's HLTB proxy was
folded into `api/steam-search.js` (`mode=hltb`, old URL rewritten in
`vercel.json`, behaviour pinned by `api/_tests/steam-search-length.test.js`).
The endpoint is gone; the fold stays, so the repo now sits at **11/12**.

## 3. Knowledge model (`domain/types.ts`)

```
Artist (composer | conductor | orchestra | ensemble | choir | soloist)
Work ── composer, title, catalogue, composed, form, context, movements
 └─ Recording ── conductor, orchestra, ensemble, soloists, character,
     │           verification (unchecked | verified | unconfirmed | not-found), spotify ref
     └─ Album (Spotify) ── holds several recordings
Theme (a thread) ── explorations, reaction, open questions, adjacent topics, next directions
 └─ ThemeExploration ── week, stage (1st visit, 2nd…), angle, programme, closing note, setAside
WeekRecord ── three ProgrammeOptions, the chosen one, the programme, set-aside programmes
ProgrammeOption ── offered → chosen | open → taken-later; or set-aside
Programme (IMMUTABLE snapshot) ── sections → items (work, recording, proposed credit,
                                  why, why this recording, listen for), comparisons
Comparison ── one work, two perspectives (programme or on-request)
ListeningEvent ── opened | play-started | listening | heard | partial | skipped | reset
Feedback ── target: theme | programme | work | recording | album | interpretation
TasteProfile ── observations (superseded, never deleted), questions, notes to curator
Resource ── listen | read | watch, with source and purpose
NotionSyncState ── entity → page id + hash of what was written
```

Identity (`domain/identity.js`, plain JS + `.d.ts` because the plain-JS
validators import it): "Symphony No. 5 in C-sharp minor" and "Symphony No. 5" are one Work. A
movement never merges with its symphony, and two Strausses never merge. The
keys are conservative on purpose: a false merge hides music.

**Programmes never change.** `Repo.addProgramme` refuses to overwrite.
Changing direction makes a new programme; the old one is kept and flagged
`setAside`, and only what was actually heard of it counts as covered.
Spotify verification annotates the Recording, never the snapshot's text.

## 4. The week

ISO weeks, Monday to Sunday, **in the listener's time zone** (Settings,
default `Europe/Bucharest`), computed from an instant with `Intl`
(`domain/week.ts`). Never the server's or device's zone. Tested across the
autumn clock change and the ISO year boundary.

`Journey.ensureWeek()` runs once per week, the first time the app is opened:

1. closes every ended exploration (**continuity planner**: how the thread
   landed, open questions, next directions),
2. reads unread feedback into taste (**taste interpreter**),
3. asks for three directions (**theme generator**), with every thread's
   digest, the open paths, the last eight weeks and recent listening.

Steps 1 and 2 failing never blocks step 3; they retry next time. Concurrent
calls share one in-flight promise, so StrictMode and a double tap don't pay
twice.

**How a week feels is the listener's to set** (Settings → Music and
exploration, `domain/exploration.ts` is the one vocabulary for Settings, the
notebook and the prompts):

- **Music each week**: 1 h · 2–3 h · 4–5 h · 6 h + → about 3–4, 5–7, 8–10 or
  11–14 works, always in two to four sections (fewer, fuller sections — a
  week with eight thin sections was hard to follow). Default 4–5 h.
- **How widely a week ranges**, 1–5: one focus (a composer, one family of
  works) … across centuries, early music to today. Above 1, **no more than
  two works by one composer**, and the curator is asked to draw connections
  across periods.
- **How well known the music is**, 1–5: cornerstones … rarities and the
  avant-garde. (It replaced the three-step "adventure"; stored values are
  migrated by `normalisePreferences`: gentle→2, balanced→3, bold→4.)
- **Same work, two perspectives** (off by default): with it, a programme may
  hold one side-by-side pair and a direction may be about interpretation;
  without it, no comparisons and no "Hear another perspective" button.
- **One work, one hearing**, whatever the settings: arrangements,
  orchestrations and the original of a piece are one work (`baseWorkKey` —
  Mussorgsky's piano *Pictures* and Ravel's orchestration). A week held three
  *Pictures* once. The validator flags extra versions, a work twice, too many
  works by one composer, more than four sections and too many works; these are
  *mendable* — `enforceVariety` fixes them in code (first version kept, two
  works per composer, later sections folded into the fourth, the week's size
  plus two) — so they cost no retry of their own. The curator is asked again
  only for problems code can't fix (no performers, an unjustified repeat, no
  title, a missing continuity note), or when the trim would leave the week
  thin. (Every mendable problem used to buy a whole second programme.)

**Where next.** The end of the week's programme is one labelled section: *More
of this theme*, *A different direction this week* (the week's other
directions, or three new ones — `Journey.moreDirections`, which keeps the
programme until a new direction is taken and never uses up the wish for next
week), *Left open* (earlier weeks), *How it landed*, and
*A wish for next week*. **More of this theme** (`Journey.extendProgramme`) is
its own programme snapshot with `extends` = the week's programme, the same
exploration (`extraProgrammeIds`), told everything the thread has covered this
week included, so nothing comes back; it counts towards the thread, appears in
the Journal and Threads. Further reading is by button on every programme, the
week's own included since 2026-12-22 (each search costs a little).

**A fresh start** (Settings → The app): saves an archive (a normal backup
file) to the downloads, moves every page the app wrote in Notion to Notion's
trash and empties the taste page (`archiveNotebook`), then `Repo.freshStart()`
clears the journey and everything learned about the listener. Kept: keys and
connections (localStorage), appearance, the music & exploration settings, and
the notebook's location so its databases are reused.

## 5. The curator (`curator/`)

Seven prompts in `prompts.js`, each **versioned** (`programme@2026-10-08.1`).
The version is stored in every programme snapshot. Bump it when a prompt's
meaning changes.

| Job | Effort | When it runs |
|---|---|---|
| `themes` | medium | once a week |
| `programme` | medium | once per choice |
| `continuity` | low | once per exploration, after its week ends |
| `taste` | low | after feedback with something in it; at week start |
| `explain` | low | on request, cached per item |
| `compare` | medium | on request, cached per item |
| `resources` | medium + web search | once for this week's programme, then on request |

Every job also receives the listener's **preferences** (Settings → How you
listen: time per week, adventure, depth, recording era, voices, concertos,
curator language). They outrank inferred taste; the programme's size follows
the time setting. A one-off **wish for next week** is read once and cleared
only after it reached the curator. **Three others** (before choosing) means one of two
things, decided by what moved since the three were offered. If nothing did,
none of them appeal: the first three stay as open paths and the curator is told
what not to repeat. If a setting or the week's tuning changed (each week keeps
`madeWith`, the settings and mood its three were made with;
`domain/directionChanges.ts` names what moved), the listener is adjusting, not
leaving: the same three go back as `rework`, with what changed, and come back
reworked for it — same mood slot, same subject, same thread, scope and
familiarity reshaped — and the earlier versions are kept in the Journal as
"reworked for new settings", not as open paths. A request written with it
still outranks a direction's ground, so "somewhere new" is one sentence away.
Weeks offered before `madeWith` existed take the settings as they stand at
their next opening as their own (themes@2026-10-14.1). The
context also carries every work programmed in the last twelve weeks across all
themes, and how often each recording was heard again.

**Cost.** Curating — directions, programmes, a second perspective — is on
`MODEL_SONNET`; the jobs that read and summarise — taste, a thread's week
(continuity), *More context* (explain) and further reading (resources,
web search capped at three) — are on `MODEL_HAIKU` (`modelFor(op)` in
`curator.js`), at a twentieth of the price. Feedback is read into taste in
batches: `Journey.scheduleTasteReading` waits three quiet minutes after the
last save, and anything left when the page closed is read once on the next open
(also at a week's start, or at once from the Notebook). Every response's
`usage` is tallied per month and model on the device (`app/usage.ts`, counting shared in `src/shared/apiUsage.ts`,
localStorage, list prices in `src/shared/models.js`) and shown in Settings,
under the Claude key (the shared `ApiSpend`, since 2026-12-22), as an estimate; the Console has the bill.

Model: `MODEL_SONNET` (or `MODEL_HAIKU`, above) from `src/shared/models.js`, adaptive thinking and
`output_config.format` json_schema, sent with `requestAnthropic` from
`src/shared/anthropic.ts`. No beta headers: a plain browser request, like the
other apps'. `directCurator(getKey)` is the `CuratorClient` the app uses; a
missing or malformed key is refused before any request.

**Facts vs curation.** Claude is the curatorial layer: choice, order,
explanation, what to listen for, and a *proposed* recording by name.
Nothing it says is stored as metadata:

- **Recordings** are matched on Spotify (`spotify/match.ts`) on the work
  *and* the performers. The right work by the wrong conductor is `none`; so
  is a track whose composer isn't named (as an artist or in the title), one
  carrying a different catalogue number of the same scheme, and one on an
  album released before the proposed recording year. A **strong** match
  (composer, work, every performer) is `verified`. A **probable** one (the
  conductor right, an orchestra or soloist not credited — maybe the same
  recording billed differently, maybe the same conductor twenty years
  earlier) is `unconfirmed`: shown with its album and credits as a question,
  never linked, played, put in a playlist, counted as listening or mirrored
  to Notion until the listener says "Yes, this is it". "Not this one" (on
  either kind) remembers the album in `rejectedAlbumIds`, so it is never
  offered again, and looks once more. Only Spotify's own data is stored:
  album, release date, ℗ line, credited artists, the work's tracks and their
  names. A miss is `not-found`, and the curator's
  choice is never silently swapped for another interpretation. Instead a
  **stand-in** is chosen, by itself, once: the curator ranks five recordings
  it believes Spotify carries, and code tries them in order (since 10
  December 2026 the curator never sees Spotify's own list: see "Nothing from
  Spotify goes to the curator"), and the result is
  shown beneath the original as "On Spotify instead" and goes into the
  playlist. Bracketed version notes ("(original piano version)") don't count
  as title words. `MATCHER_VERSION` (now 3) is stored with each decision;
  anything an older matcher decided — not-found *or* matched — is looked at
  again, unless the listener settled it. Version 2 once passed Karajan's
  Beethoven 7 for his Sibelius 7 (same conductor, same orchestra, "Symphony
  No. 7"); when a re-check changes or withdraws a match, the listening
  Spotify reported against the old tracks is dropped with it (the
  listener's own marks stay).
- **Resource URLs** survive only if they appeared in a `web_search_result`
  in the same response (`validateResources`). (The first, server-side
  version also dropped pages answering 404 to a HEAD request; a browser can't
  make that check across origins.)

**Validation (`validate.js`)** covers what a schema can't express: exactly
three options in three distinct moods; a returning id must be one the client
sent; every item names performers; a work doesn't appear twice; a comparison
needs two different performances. **A returning theme that repeats covered
works without a `revisitReason` gets one retry with the problems listed. Any
repeat that survives the retry is stripped.** Retries are fresh single-turn
requests carrying the previous answer as data; history is never edited.

Errors reach the browser as short fixed messages. Nothing upstream comes
through except Notion's own error text, which names the problem, never the
token.

## 6. Spotify

Dev-mode Spotify app owned by the listener (Premium required since Feb 2026,
fine for one user). As of Feb 2026: search pages hold max 10 results, albums
have no `label` (the ℗ line stands in), batch lookups are gone. Redirect URIs
must be HTTPS or `http://127.0.0.1:<port>`, not `localhost`. Register:

- `https://coneofcold.vercel.app/long-listen-react.html`
- `http://127.0.0.1:5173/long-listen-react.html`

Scopes: `user-read-recently-played`, `user-read-playback-state`,
`user-modify-playback-state`, `user-read-currently-playing`,
`playlist-modify-private`. A sign-in that predates the last two is asked to
reconnect before a playlist is written.

**Also from Spotify**: each verified recording's length (sum of its tracks),
its movements from its own track names (on the recording, as its album
divides them — never copied onto the work, where one wrong match once renamed
the movements for every recording of it), the
week as a private **playlist** of exactly the matched tracks (re-saving
replaces them), what's **playing now** (below), and a **Settings test**
(who's signed in, which devices). **Play on your device** turns shuffle off
and starts at the first movement (a device left on shuffle started a symphony
at its third).

**Playing now.** One `PlayerWatch` (`spotify/watch.ts`) reads `me/player` for
the whole app — however many Play buttons are on screen, one request at a
time — only while something watches and the page is visible, at once when the
page comes back from the Spotify app, and just after the current track should
end (else every 15 s), so the next movement is marked within seconds. Every
listen bar (`components/ListenBar.tsx`, on the programme and the listening
view) turns Play into **Pause** while its recording plays and **Resume** while
it's paused, with a line beneath: "Playing on Galaxy S24 · movement 2 of 4".
A work Spotify has finished is at rest, not paused (`positionOf` in
`app/playback.ts`): stopped on its last movement at the close or the start,
or — a list played to its end — back on the first movement at 0:00, paused.
There it offers Play, and the running order tags nothing (until 2026-10-10 it
read "Resume · paused, movement 1 of 6" after a whole serenade).
The listening view marks the movement (now / paused) and a tap on a movement
plays from it; the running order tags the work that's on. A track Spotify
relinked for the market is known by `linked_from`. A 403 says to reconnect.
The listening view is always its room's dark, whatever the theme or the hour
(`:root[data-listening]`): the main hall's night in the main hall, the side
room's in the side room. A dark screen spends less battery while the music
plays. Until 11 December 2026 it took one of four dark shades in turn; the
owner retired them once there were two rooms, since a fifth colour per visit
made it harder to tell which room you were in. Its screen is kept awake with the shared
`useWakeLock`.

**Sign-in lifecycle.** The PKCE callback is validated: state must match, the
verifier is single-use, and sign-ins older than 15 minutes are refused. The
pending state lives in localStorage — from the installed app, Spotify's page
returns in a browser tab with its own sessionStorage. Since July 2026 a
Spotify sign-in lasts **six months from authorisation**; refreshing doesn't
extend it. Only `invalid_grant` (a 400/401 from the token endpoint) ends a
sign-in; a timeout, 429 or 5xx keeps the tokens for another try. Refreshes
are single-flight (several callers, one refresh — a rotated refresh token
can't be spent twice) and read storage first, so a refresh another tab just
made is used rather than repeated. When Spotify does end the sign-in, the app
says so once and Settings offers Connect; Settings also shows when the
current sign-in runs out.

**Listening detection** is an approximation, and says so. Spotify's
recently-played gives the last 50 tracks, each with a time, and a track
appears after about thirty seconds of play — never how much was heard. On
each app open (or "Check recent listening"), plays are matched to
*confirmed* recordings' track ids. A session (plays within 3 h) covering
≥60% of a multi-movement work's tracks is `heard`, less is `partial` (shown
as "Started"; it read as "Listening" until 2026-10-09, which looked like
"playing now"). A **single-track work is never marked heard by Spotify** —
thirty seconds and forty minutes look identical. **The app itself can,
though (2026-10-10, at the owner's request), however the work was started**
— Play in the app, "Open in Spotify", the week's playlist, or Spotify on its
own. `app/HeardWitness.tsx`, mounted once at the root, keeps the player read
every few seconds on every screen while Spotify is connected and the app is
in front, and `spotify/witness.ts` turns those readings into what it saw
sounding. A tap on Play or a Spotify link for a single-track work is noted as
an *assumed* start, so a listening begun in Spotify counts from the top once
the app is back in front and a reading shows the track itself under way, no
further on than the clock allows; opened and never played counts for
nothing. Each heard-through track marks every confirmed single-track
recording of it. A
single-track work becomes `heard` (source `app`) when the readings show ≥90%
of it played at the pace of the music — progress that ran ahead of the clock
is a jump and isn't credited — *and* its end reached: a reading at the close,
or, when the page was away for the ending, the track gone from the player no
sooner than it had left to play (and, unless Spotify still holds it at its
close or rewound to the start, no more than ten minutes after). Begun partway,
jumped to the end, or left early never counts; once per session; only real
readings, never the guess the screen shows when Play is pressed (an assumed
start is credited only by what a later reading proves); kept in memory, so a
reload mid-work forgets. What can't be seen: a work started and finished
entirely while the app was closed or in the background is left to the
listener's "Heard". On the listening view it opens the same
panel as tapping "Heard" there. Works in movements are left to Spotify's history,
so a hearing is never counted twice — but the history is read the moment one
stops, not only on the next open: when a reading shows a confirmed work in
movements no longer sounding (paused, stopped, rewound at the list's end, or
left for something else), `HeardWitness` reads it 5 s later and again at a
minute, for the last movement to reach Spotify's list. Before 2026-10-10 a
work heard with the app open stayed "Started" until the app was next opened. A session is recorded once: a later poll that sees
the same session, even after its first plays have scrolled out of the fifty,
only upgrades a partial to heard. Polls are one at a time. Spotify's events
are placed at the time of the play, so a reset the listener made after it
holds. More than fifty tracks between opens are simply not seen. Spotify can
only move a recording forward; the listener's own marks win.

## 7. Notion

A one-way mirror of what a person would reread, under one **notebook page**
(Settings → Notion):
**Journal** (one page per programme: the curator's text written once, as it
was written; below it the further listening and reading, which usually
arrives after the page exists — its blocks are remembered (`bodyBlockIds`,
`anchorBlockId` in the sync state) and replaced in place when the list
changes; anything the listener wrote on the page is left alone; pages from
before this was tracked are found by their heading once),
**Listening threads**, **Works & recordings**, **Composers**, and a **Musical
taste** page rewritten when taste or preferences change. The mirror **finds**
these by title-ending among the page's children (so "The Long Listen — Journal"
and a duplicated Starter Template's "Journal" both count) and creates only what
is missing. **Test Notion** (`checkNotebook`) reads, never writes: it reports
databases found and missing, and any column a found database lacks.

**A notebook this device didn't write is never written over unasked** (23 December
2026, the owner's ask). The first sync to a page that already holds rows, or a taste
page with anything learned on it, throws `NotebookHeld` before its first write: a
new device's empty journey would otherwise have replaced the taste page. After a
backup is restored on such a device, the `notion:look` mark has the sync check
that nothing in the notebook was edited after the backup was made. Settings →
Notion then reads *Waiting for you*, points to a (newer) backup, and offers *Write
to it anyway…* (`takeOver`), which asks once more. The check sits in
`ensureSetup`, so it holds however the app was connected, from the Cabinet
included, and for each room's own notebook. The device that writes the notebook is
never asked.

**The whole journey is kept in Notion too** (23 December 2026, `notion/copy.ts`). The
notebook can't be restored from, so beside it each room keeps its own backup file,
gzipped, on a page called **Backup** in that room's notebook. The two rooms never share
a page or a file, and `checkBackup` refuses one room's file in the other. A copy is made
after each sync and a minute after the journey last changed (`journeyKey` leaves out what
the app does by itself: sync marks, Spotify's details). The rules:

- **One line of copies.** A device adds one only if it wrote the newest or restored from
  it (the `notion:copy` mark, never taken from a backup file). Otherwise nothing is
  written, notebook included, and Settings offers *Restore the copy…* or *Write to it
  anyway…*. So two devices take turns; two journeys are never merged.
- **The new copy is added before an old one goes.** Three are kept, and one holding more
  weeks than the copy being saved is never removed.
- **A copy is checked before it replaces anything**: read whole, for this room, matching
  the key in its caption. A spoiled one is passed over for the one before. The journey
  it replaces goes to the downloads first.
- Known gap: if a copy fails to upload after the notebook was updated, and another device
  restores before the next try, a row added in between can appear twice in the notebook.
- **Calls to Notion are paced** (`pacedRelay` in `notion/mirror.ts`). A restore has every row
  checked again (205 in the main hall), and the relay takes 20 in ten seconds: the first laptop
  to restore was refused at the 21st. It now takes about two minutes, and one cut short carries
  on at the next visit.
- At most 4 MB, because of Vercel's request limit; the main hall was 0.24 MB after 12 weeks.

The live notebook is **Dev → App Databases → The Long Listen**; the empty copy
is **Dev → Starter Templates → The Long Listen — Starter Template**. Hash-skipped: an unchanged entity is never rewritten. No ids,
prompt versions or match confidences cross over, and only a confirmed
recording gets a Spotify link.

## 8. Setup

**Nothing to configure on Vercel.** The listener enters an Anthropic key, a
Spotify Client ID and a Notion token + notebook page in Settings, each with a
test — the user's guide (a Claude Docs doc, linked from the masthead and
Settings: `app/links.ts`) walks through all three. `VITE_LONG_LISTEN_SPOTIFY_CLIENT_ID`,
if set at build time, pre-fills the Client ID.

**Development**: `npm run dev`, open
`http://127.0.0.1:5173/long-listen-react.html`. With no key, turn on Settings →
Development → *demo curator*. Its canned programmes exist only under
`import.meta.env.DEV`, and every screen shows a demo ribbon while it is on.

**Credentials, and what they are exposed to.** One listener, their own keys,
on their own phone. The Anthropic key and Notion token sit in localStorage on
`coneofcold.vercel.app`, which is **one origin shared by every app in the
playground**: any script that ever ran there could read them. That — not the
direct browser call to Anthropic, which sends the key only to
`api.anthropic.com` over TLS — is the real exposure, and it is accepted for a
personal app, proportionately:

- the app renders no HTML it didn't write; links from the curator, from web
  search or from a restored backup become links only if they are `http(s)`
  (`normaliseUrl`, `webUrl`, the Notion mirror);
- keys are never in a backup file and never sent anywhere but their owner's
  API (the Notion token through the stateless `/api/notion` relay, which
  checks origin, rate-limits, and logs nothing);
- Settings recommends a key made just for this app, in a workspace with a
  small monthly spend limit, and a Notion integration shared with the
  notebook page only — so a leak costs little and is undone in one place;
- Spotify holds no secret at all (PKCE; the Client ID is public).

A server-held key would remove the key from the shared origin but replace it
with an endpoint anyone could spend through; for one listener that is the
worse trade. Revisit if the playground ever renders untrusted HTML, or if
another person uses this app.

**What the listener already knew.** The curator learns from what it
suggested and from feedback — so on its own it would offer Beethoven 7 as a
discovery to someone who has known it for thirty years. Each work in a
programme has a quiet **"I knew this already"** (a `Feedback` with `known`,
on the work; "Undo" writes `known: false`). It is familiarity, not a
reaction: it doesn't touch listening state or the taste profile. The context
sends `alreadyKnown`; the themes and programme prompts treat those works as
familiar ground — a starting point to reach out from, never pitched as new.
Music known before the app and never programmed here goes in the Notebook's
note to the curator, which says so.

## 9. Tests

`npm test -- src/long-listen`

- `curation/journey.test.ts`: the loop. Three options generated once;
  choosing keeps the other two open; rollover closes threads and reads taste
  before new options; **a returning theme reaches stage 2 with its covered
  works and stays one thread**; changing direction keeps the first programme
  byte-for-byte; open paths can be taken later; extras are cached.
- `curator/curator.test.js`: the key checks, the call to Anthropic (endpoint,
  key, browser header), the validators, the retry-then-strip rule for repeats,
  resource URL verification, errors in listener's words.
- `spotify/*.test.ts`: matching (wrong conductor refused, No. 15 ≠ No. 5,
  another composer's "Symphony No. 7" refused, contradicting catalogue
  numbers and too-early releases refused); verification (a near miss held as
  unconfirmed, confirmed or refused by the listener, a refused album never
  offered again, an older matcher's match re-checked and its inferred
  listening dropped); PKCE (forged, replayed and stale callbacks refused);
  the sign-in lifecycle (an outage keeps the sign-in, `invalid_grant` ends
  it and says so, one refresh for many callers, another tab's refresh
  used); recently-played (confirmed recordings only, single-track works
  "heard" from it only when the timing shows they ran through (§29), a session counted once as it scrolls out of the fifty);
  playlists (confirmed tracks only); play (shuffle off, first movement).
- `notion/mirror.test.ts`: further reading that arrives after a page was
  written is added after the curator's text, replaced in place when it
  changes, and the listener's own blocks are left alone; legacy pages are
  found by heading.
- `domain/week.test.ts`, `identity.test.ts`, `listening.test.ts` (a reset
  after a play holds), `curation/taste.test.ts`, `App.test.tsx`.
- `scripts/anthropic.live.test.js` sends each curator job's real request
  once (`npm run test:live`).

## 10. Screens

This week (three directions · three others · open paths) → Programme (tools:
length, playlist, print · sections · recordings · listen-for · marks ·
feedback · perspectives · more context · resources · change direction) →
Listening view. Journal (every week: offered, chosen, heard). Library
(composers → works → recordings, searchable; *Everything · Heard · Recent*),
with a page per composer (`#/composer/<name>`) and per performer
(`#/performer/<name>`). Threads. Notebook (taste in words, how it moved,
preferences, a wish for next week, a note). Concerts (heard live, You're going,
From your listening) under the Journal; a season in review (`#/season/<n>`).
Stats (`#/stats`, §44), a page to each room, opens from the Journal and the Notebook.
Settings (gear) and the guide (book) sit in the masthead, with the listening
mark beside them when there's a work to go back to (§28). With no key, This
week is a welcome (§30).

**How the screens are told apart (2026-10-09 visual pass).** One typographic
system, one accent, no cards — but each section has a shape of its own, drawn
from what it holds:

- **Programme:** a *running order* right under the title (numbered works, each
  with its role or where you stand with it), so the music is findable before
  the essay; the same numbers sit beside each work below. From 1200px it moves
  into the left margin as a fixed contents rail. Each line gives the work's
  date and, once a recording is confirmed, its length; the heading gives the
  total. Each work ends on one quiet line — *Your listening* folded to its
  state word (only "Heard" in the accent), then "More context" and "Another
  perspective" as links. The way into the listening view, *Listen along →*,
  sits under the Play row as its own outlined pill, Play's shape and height
  (14 October: it is where most listening happens, so not one link among three) — and the music closes on
  "That's the week: N works, about X." One hairline between works; inside a
  work, space. Without Spotify, "Connect Spotify…" is said once, under the
  running order.
- **Journal:** a timeline — each week's number large in a margin column, a rule
  running down the week.
- **Library:** a card catalogue — a guide letter where the surnames move on.
- **Threads:** each theme's visits strung on one vertical line, a bead a visit.
- **Notebook:** what you've told the curator as a two-column ledger.
- **Listening view:** the section nav steps away; one quiet screen.

Buttons: text links by default; a filled `primaryButton` for the single
decision a screen exists for (I've heard it, keep this feedback) and an
`outlineButton` where several sit together (the week's three directions, the
curator requests in Where next). `--color-faint` carries small text, so it is
held at 4.5:1 or better on the paper. `.main`'s fade fills `backwards` only:
a transform left on it would capture the fixed rail.

## 11. The second-pass audit (2026-10-09)

After the first build, the brief was reread line by line. What was missing or
thin, and what was done:

| Brief | Gap | Now |
|---|---|---|
| §5 profile: length, recording eras, tolerance, contemporary appetite | only ever inferred | Settings → How you listen, sent with every job, outranks inference |
| §19 navigation: "Explore" | not built | Library |
| §6 repeat listening, §5 "works already recommended" | within a thread only | `heardTimes` in digests and context; `alreadyProgrammed` across themes |
| §10 movements | modelled, never filled | from Spotify track names |
| §17 unavailable recordings | a search link only | "Ask for one that's on Spotify" → a playable second perspective |
| §5 "current interests/questions" | no way to state one | a wish for next week; a note to the curator |
| §14 knowledge: composers | missing | Composers database |
| — none of the three appeal | no way out | three others, on request |
| Playbook: BYO keys, Starter Template, spec, handover, glance row, guide | server key; no Notion paperwork | all done — key in Settings, called from the browser like the other apps |

Added beyond the brief: the weekly Spotify playlist, the listening view, a
recording's length, print styles, text size, and the curator writing in
Romanian when asked.

## 12. Releases

The app names its release once, in Settings → About (`app/release.ts`), and
nowhere else. What comes next is `LONG_LISTEN_ROADMAP.md`.

- **Release one — 9 October 2026.** Weekly directions and programmes from a
  BYO-key curator; Spotify verification, stand-ins, the weekly playlist (kept
  current on its own), Play/Pause/Resume that follows Spotify and a dusk
  listening view; Journal, Library, Threads, Notebook; the Notion mirror.
  Tested in daily use on the first week, *Northern Light*.
- **Release two — 9 October 2026.** Every item of the roadmap's release two
  (see §13), plus: skipped works hidden everywhere (a setting, on by default),
  brighter small headings, and each work opening on an accent-edged card with
  a slim line pinned on top while you read inside it.
- **Release three — 14 October 2026** (first stamped 10 October). Roadmap
  items 14, 15 and 22 (see §14), plus soloists placed per work at a concert and
  reactions moved to the stand-in that actually played; then the edge-case audit
  (§15), the consistency audit (§16), folding what is read once or optional
  (§17), and the programme set as a brochure: one quiet line under each work, the
  running order with years and lengths, a closing line, fewer rules, descriptive
  words as labelled tags, and a quieter Library and concert page.
- **Release four — 14 October 2026.** See §21.
- **Release five — 2 December 2026.** Everything since: the QoL audit and the stabilisation pass (§26–§31),
  evenings of their own (§32), the matcher's many fixes, the dictionary, the seven changes from nine weeks of
  listening (stand-ins from the start, *if there's time*, still waiting, spoken notes, how you listen), and the
  visual overhaul (§18, "The December 2026 redesign"): readable capitals for every label, folds with their
  description beneath the label, Where next in two groups, and Play / Listen along / Open in Spotify in three
  weights. Every page together, the listening view included. Then, the same release: the way on from a work and
  Listen along as a guide (roadmap items 1 and 2 from the mockups), a microphone in every text box, and an
  audit of the day's changes ("Closing release five", below).
- **Release six — 12 December 2026.** The side room (roadmap items 32–36): a second room for composed music outside
  the concert hall, walled off from the main hall, with its own weeks, taste, brief, palette, settings, words and
  glossary; the listening view in each room's dark; evenings off the record, with one composer, timed whole, and
  removable; heard in full; and, before the stamp, the side room's own words on tap, demo programmes, album matching
  hardened against soundtrack billing and reissues, and the long-album rule ("Release six, closing", below).
- **Release seven — 26 December 2026.** A new look, and a programme that reads as one. The stage look (§ "The stage
  look"), with Classic kept exactly and one switch for both rooms: the programme's plate, a drawing for each work, the
  running order's lengths, Listen along as a stage and Just the music pared to the music. Every page moved with it:
  the masthead and its tabs, This week, Where next redone (its order following the week, the other directions shown,
  one ask-the-curator form, The background written only when opened), the Journal (seasons, the week's shape, evenings
  inside their week, the Stats and Concerts cards), Library, Threads, the Notebook, Settings and Stats. Sections on the
  record pages are marked one way, by one component (`components/MarginSection.tsx`): arabic numerals for a sequence
  in time (the Journal's weeks, the threads), roman for the parts of one portrait (the Notebook), letters for an index
  (the Library, Words). Along the way: one reading of *heard* on every screen (a reaction counts), the same words
  shown once, works Spotify doesn't carry no longer brought back, each direction offered once, the side room capped
  at an hour a work, a skip that stays a skip, and the Spotify Developer Policy of 7 January 2027 met (no Spotify data
  to Claude).
- **Release eight — 26 December 2026.** The back room (§ "The back room", below): a third room for songs and records
  by bands and songwriters — art pop, slowcore, post-punk, shoegaze, darkwave and the music around them — with its own
  database, weeks, taste, brief (`BACK_VOICE`), settings, words (`domain/backGlossary.ts`) and look, a record sleeve
  where the other two are programmes. Three rooms on the masthead's switch, the week's dates on a line of their own
  when the switch leaves them no room, and the album matcher taught bands (a band's whole name, an edition's bonus
  tracks left out).

## 13. Release two

**Smoother.**
- *Keep listening* (`screens/ListenMode.tsx`). "Heard" (under *Your listening*, §24) asks how it
  landed in place and offers *Next: …* — the next confirmed, unskipped work (a
  stand-in counts), opened when the listener chooses. Nothing plays on by
  itself: a *carry on* setting that chimed and started the next work was built
  in release two and removed on 9 October 2026 at the owner's word — a work is
  heard whole, then a pause, then the next by choice. Its `continuation.ts`
  went with it, and Tempo's chime went back to `src/tempo/lib/sound.js`.
- *Notice listening when you come back*: recent Spotify plays are re-read on
  returning to the foreground, at most every two minutes (`app/services.tsx`).
- *How did it land?* (`domain/landed.ts`, `components/LandedPrompt.tsx`): the
  latest work Spotify marked heard with nothing said about it is asked about
  once, above the page; marked asked as soon as it shows.
- *Fewer waits*: recordings are confirmed three at a time from the moment a
  direction is chosen (`verifyProgramme`); ended threads close in parallel,
  beside the taste reading.
- *Tune this week* (first called *This week, differently*): *shorter · quieter · wider · more familiar*, on the
  week record, sent to every job about the week and applied one step to the
  standing preferences for the checks (`weekAdjusted`).

**Curation.**
- *The curation check* (`curator/curationCheck.ts`): four profiles — narrow and
  familiar, broad and obscure, a returning theme, Romanian — through directions
  and a programme; attempts per job, the programme's shape, and the writing.
  `ANTHROPIC_API_KEY=… npm run check:curation` writes `long-listen-curation.md`.
  Never in CI or `npm test`. Run it before and after a prompt change.
- *Shapes of a week*: each direction has a form (a theme; a form across the
  centuries; then and now; one city, one year; a performer's week; two composers
  in dialogue; one work, several ways — pairs only), named on its card. A
  dialogue lifts the two-per-composer cap; several ways allows three pairs.
- *Listening companion*: the `companion` job (Haiku) writes one note per movement,
  laid under the album's tracks in code (since 10 December 2026), for every confirmed recording, once, after verification (marks
  `companion:<recordingId>`); the listening view shows the note under the
  movement Spotify has reached, *Ask about this* (answered with the movement
  sounding; answers now read back by `Journey.answers`), and *A little more
  context*. Stand-ins open in the listening view.
- *Questions as directions*: the Notebook's questions each have *Ask for three directions from it* (*Follow this* until 24 October 2026)
  and *next week*.
- *Second hearings*: works called interesting or too difficult three weeks or
  more ago are offered to the programme curator; one may return, as a question
  in its revisitReason; once offered, never again (marks `again:<workId>`).
- *Why this, for you*: recentListening carries `weeksAgo`; a reason may point to
  a moment in the listener's own listening, never a label.

**Live.**
- *Live in Bucharest* (`live/live.ts`): the Ateneu and Sala Radio, read through
  Marquee's endpoint once a day, matched to the programme by work, performer or
  composer; one quiet line under the programme's tools.
- *Concerts* (`screens/Concerts.tsx`): venue, hall, date, performers, the works
  in order and a line on how it was. Shared from the phone's share sheet (the
  manifest's POST `share_target`; the worker keeps the picture under
  `/long-listen-shared-image` and opens `#/concerts/new`) or chosen in the form;
  the `concert` job (Sonnet since concert@2026-10-10.2 — Haiku left soloists'
  instruments blank and knew less repertoire; image in, one attempt, a few
  cents) reads it into the form to check. It may take an instrument from the
  programme itself (a cello concerto, a concerto "for violin and cello") and
  add a number the page doesn't print only when the composer wrote one such
  work (Vieru wrote two cello concertos: it stays "Cello Concerto"). In the Journal in its week with a hall mark; *All concerts* by venue and
  date; each work in the Library *heard live*; known to the curator, and recent
  concerts in the directions' context; the line on how it was is feedback on the
  concert. *Hear it again* lists Spotify's recordings of each work, the same
  performers' first only when Spotify has them. A recording counts by its title
  or by the same catalogue number (DG's "Concerto for Violin, Cello and
  Orchestra, Op. 102" is the Double Concerto), never by a different one, and
  "violoncello" is "cello" (matcher 4); each line says which work Spotify has
  when that says more than the programme did ("Cello Concerto No. 1, Op. 29"). Notion gets a Concerts database.
- Notion's Works & recordings now also holds what played *On Spotify instead*
  and the second recording of a pair.

Prompts at the end of release two: themes@2026-10-10.3, programme@2026-10-10.5,
explain@2026-10-10.1, companion@2026-10-10.1, concert@2026-10-10.2.

## 14. Release three

- **A sitting for tonight** (`components/SittingCard.tsx`, `Journey.sitting`).
  One or two hours asked for on the day, in words ("quiet, nothing I know").
  With a programme this week it joins that thread, like "more of this theme",
  and is told what the thread has covered (since §32 only when made beside the
  theme; otherwise it is an evening of its own, outside the thread); with none, it becomes the week's
  programme and starts a thread named for the evening. It never pays for the
  week's three directions. Sized by the hours (at most four works for an hour,
  six for two, never fewer than two). Offered on This week and under "Where
  next" on the programme.
- **Season in review** (`domain/season.ts`, `curation/season.ts`,
  `screens/Season.tsx`, prompt `season`). Twelve listening weeks, counted from
  the first week with anything in it. When a season ends the curator writes one
  page: the threads, where taste moved, what is still open, and up to four
  works worth hearing again — only works actually met, enforced by the
  validator. Only a finished season with music in it is written (the
  provisional "so far" review was removed on 15 October 2026, §23). Asked for
  by a button, never on its own; cached in `marks` (`season:<n>`). Linked from
  the Journal.
- **Offline.** Checked against a production build with the network cut: every
  screen and an already-made programme open and read; curator calls say they're
  offline; Spotify verification never marks a recording missing for want of a
  connection, and an offline token refresh doesn't sign you out. Fixed: a line
  under the sections says when the app is offline; Notion's mirror and the
  Spotify listening check wait for the connection instead of failing (and run
  when it returns); the "Live in Bucharest" line keeps its last reading
  however old rather than vanishing.
- **Soloists per work at a concert** (`domain/concertSoloists.ts`). A
  programme lists its soloists once, but they seldom play the whole evening.
  Each concert work now keeps who played in it: the reader is told never to
  give every soloist to every work, the form has a chip per soloist under each
  work, and older concerts are judged from the titles (no solo part → none; a
  concerto naming an instrument → its players; any other concerto → all). The
  concert page, the list, the Library's "heard live", the Notion row, the
  curator's context and the Spotify search all use it — so the cellist is no
  longer a clue to the symphony's recordings.
- **Reactions on the recording that played.** Where Spotify lacked the
  curator's recording and a stand-in played, the programme page now files
  reactions under the stand-in; a one-time repair
  (`Journey.repairStandInFeedback`) moved earlier ones.

Prompts at the end of release three: themes@2026-10-10.3, programme@2026-10-10.6,
explain@2026-10-10.1, companion@2026-10-10.1, concert@2026-10-10.3, season@2026-10-10.1.

## 15. The edge-case audit (10 October 2026)

Four scenario hunts after release three — the week's lifecycle, Spotify, concerts
and identity, and the screens in a browser — each wrote failing tests first; they
are kept in `src/long-listen/__audit__/` as regression tests. What changed:

- **One week, one job at a time.** Choosing, changing direction, taking an open
  path, a sitting, "three others" and more directions run in a per-week queue
  (`Journey.weekJob`), and every curator result re-reads what it writes over.
  A fresh start bumps a generation (`repo.generation`) so an in-flight answer
  never writes the old journey back.
- **A stand-in is the item.** Continuity, the season, thread digests, the
  curator's recent listening and second hearings, the playlist's skip filter and
  "how did it land?" all read the curator's recording and its stand-in as one.
- **Spotify matching (matcher 5).** Another opus on the album no longer rules out
  the track; `BWV1048`/`KV` spellings and catalogue-identified works match; a
  movement number can't pass for a work number; one failed album doesn't stop the
  pass; a play counts for every recording on its tracks, relinked ones included.
- **Work identity.** Quoted and bracketed nicknames and a catalogue written at the
  end of a title no longer split one work into two; a shared opus with different
  "No." numbers no longer merges two; "Strauss II" files under S
  (`displaySurname`).
- **Concerts.** Soloists per work keep their judgement in a recital; plural and
  "English horn" instruments; the form keys soloists by row, not name.
- **Notion.** A row, page or database deleted in Notion is recreated rather than
  stopping every later sync.
- **Screens.** Not-found links say so with a way back (`NotFound`); the season
  page can't be paid for before two weeks; Library search finds concert
  performers and catalogue numbers; the Journal names a sitting and a path taken
  from an earlier week; double taps record once; curator text inputs are capped
  at 500 characters.

## 16. The consistency audit (13 October 2026)

Two read-only audits listed every repeated pattern — on screen and in the
logic — and every place it appears, then flagged the outliers; the fixes were
applied to every sibling, not only the one first reported. Tests:
`__audit__/consistency-*.audit.test.ts`.

**Shared now, not hand-rolled.** `domain/standIns.ts` (`standInsOf`, `heardAs`,
`itemFeedback`, `playedProposed`) is how anything reads a stand-in as its item —
Notion's Journal rows, Threads' counts, the programme's length and playlist
button, Library's hide-skipped, "how did it land?", the season and the curator's
context. `domain/composerGroups.ts` groups a composer however the name is
written. `components/OpenPaths.tsx` is the one list of paths left open (This
week and Where next). `components/common.tsx` holds `NeedsKey`,
`CharCount`, `MAX_ASK`/`MAX_NOTE`, `SpotifyCheckButton` and `dateWords`.
`verifyOne` (spotify/verify.ts) is the one way to check a recording, so a
background pass and a tap never overwrite each other.

**Rules the screens now follow.** Taking a direction is a small outline button
in `.actions`; a commit is primary ("I've heard it" included); every curator
request is gated on a key with the same line; busy labels: "Asking…" for an
inline question, "The curator is finding three…" for directions, "The curator is
building it…" for a programme; section intros use `.sectionGuide`; dates are
en-GB in the listener's zone; free text sent to the curator is capped, with a
count near the cap; single-line curator fields submit on Enter.

**Logic.** Writes after a curator or Spotify call re-read what they overwrite
(themes, the week via `updateWeek`, the wish for next week, recordings); every
curator job checks for a fresh start; second hearings match by work, not title
text; "weeks ago" and the season's dates are counted in the listener's zone; a
throttled hall keeps its last concerts; a failed Notion sync retries when the
connection returns.

## 17. Folding (14 October 2026)

The programme reads as a brochure, so little folds — only what is redundant
after a first read, and what is highly optional. One component does it
(`components/Twisty.tsx`): a line that says what is inside, a chevron, opened
when wanted. `readOnce` opens a piece the first time it is shown and folds it on
every visit after (remembered per device under `long-listen:read:*`).

- Read once: a programme's background (why now, where it sits, how they
  connect), each work's "Why this recording", a requested "A little more
  context" (on the programme and in the listening view alike), and the links
  under "Further listening and reading" (open again when new ones are found).
- Optional: every way on in Where next (one line each); This week's "This week,
  differently" and "Made with your settings"; the Notebook's "How it has moved"
  and "In Notion" (open by itself on a sync error); earlier answers in the
  listening view's "Ask about this" (the newest stays open).
- Never folded: the introduction, the running order, each work, "Listen for".
- Folded to a word (14 October, the brochure pass): each work's listening
  controls — "Your listening · Not started ›" opens the states, "I knew this
  one already" and how it landed; open by itself while a hearing waits for
  that word.

## 18. The visual rules (14 October 2026)

A stabilisation pass over every screen at 360, 412 and 1280px, day and night
and the dusk shades. Polish, not a redesign; these are the rules it left, so
the next change follows them rather than re-deciding them.

- **Space has a scale, and a page ends.** Inside a work: space. Between works:
  `--space-xl` either side of one hairline. A part of a page (`.sectionHead`,
  `.settingsPart`) opens `--space-xl + --space-sm` below what came before —
  more than between works, never a screen's worth. The page ends one
  `--space-2xl` after its last line (plus the gesture bar). An empty state
  (`Empty`) sits a `--space-lg` step from the page above it. A row that holds
  nothing on a phone (the tools line with only Print) takes no space.
- **The masthead dates the week; the eyebrow names the section.** This week's
  eyebrow is "This week", like "Journal" or "Library"; a programme's carries a
  date only when it is from another week.
- **One end to the music.** The programme's close ("That's the week: …") is
  centred under the ⁂, in the accent; the back matter after it (further
  reading, Where next) has no ornament of its own.
- **Numbers in the accent, set in the display face, in the margin** — a
  direction on This week (large, like a Journal week), a work in the running
  order and on its card, a work at a concert. Lists of works in order are
  numbered this way, never with the browser's `1.`; loose lists keep bullets,
  coloured in the accent.
- **An order of performance looks like one.** The running order and a
  concert's programme share a shape: an ink rule, a label head ("The
  music", "The programme"), the composer as a label over the title, a hairline
  between rows, no rule after the last.
- **One accent edge, one weight.** Secondary blocks that belong together sit
  on a 2px accent rule — a Library work, a concert in the Journal, a thread's
  facts, a card in Where next, a returning thread. Only a programme work's
  head is a filled card (5px edge): it is the one thing the page is for.
  Don't bring back filled cards for lists.
- **Every fold opens on the same chevron.** `Twisty` for anything with a
  label; a text link that opens more in place (`summary.textButton`, Settings'
  how-tos) gets the same › after its words, turning in place. Never the
  browser's triangle. A twisty whose value is the first words of its body
  passes `preview`, so the words aren't read twice once open.
- **A direction says what kind of week it is legibly.** The mood and shape
  line (`.mood`) is a label (`--label-size-s`) in the muted ink, not a
  whisper.
- **The December 2026 redesign.** One label everywhere: plain capitals at `--label-size` (13px), tracked
  `--label-track` (0.075em), weight 600, muted ink (`--label-size-s` for tags and the pinned head,
  `--label-size-nav` for the sections). The small capitals at 16px it replaces came out about 9px tall on a
  phone. A child of a label that isn't one (a duration, a numeral) resets `text-transform`. A fold's
  description sits beneath its label, two lines at most, the chevron to the right of both, never cut off
  mid-word on one line. Where next is two runs under accent group headings (*Continue listening*, *Keep the
  conversation open*). The sections share the masthead's width on a phone, the current one in the accent;
  from 560px they sit together at the left. Under each recording: Play filled, Listen along outlined across
  the column (26rem at most) with its note beneath, Open in Spotify as a link. The dark theme's faint and
  muted inks are a step lighter. The listening view keeps its dusk shade (Settings → Display) and shares the
  rest.
- **Desktop reads wider, not emptier.** From 1024px `--measure` is 40rem and
  `--text-read` 1.25rem, so a line still holds about seventy characters. The
  contents rail sizes itself from the margin it sits in (and keeps its
  section headings on the titles' edge), so neither a wider column nor larger
  text runs it into the page.

## 19. The programme as a printed programme (14 October 2026)

The week's programme and a concert's page borrow the conventions of a hall's
printed programme — small flourishes at the turning points, nothing more. The
words for them live in `domain/programmeStyle.ts`; the styles sit together at
the end of `editorial.module.css`.

- **Parts are numbered like movements.** A Roman numeral before each part's
  title, in the running order too; its guide line says "The second part, of
  three". Between parts, one drawn fleuron (a diamond between two fine rules,
  CSS only, so no font has to carry the glyph) — the page's one pause.
- **A work's heading reads as a programme entry.** The duration across from the
  composer, as programmes print it (`c. 24′`, `primeMinutes`); the movements
  under the title with numerals and italic titles, from the confirmed
  recording's own track names (`movementTitles` drops the work's title Spotify
  puts in front of each, and numbers any that lack one). Both appear only once
  Spotify has confirmed the recording that plays — never guessed.
- **Performers name-first** (`<Credits programme>`): soloists, then the
  orchestra or ensemble, then the conductor, each with its role after in
  italic, one to a line. Only the two programme pages; the Library, Journal and
  listening view keep the compact role-first line.
- **The notes open in small capitals** (the first line of each work's notes).
  The drop cap stays for the introduction alone.
- ~~**A pulled line**~~ — removed 14 October 2026: on a phone the sentence it
  repeats is a scroll away, so it read as the same paragraph printed twice, not
  as a pull quote. `pullQuote` stays in `domain/programmeStyle.ts`, unused.
- **A running head**: the pinned line carries the part ("II · Where it leads")
  above the work.
- **A colophon** after the closing ⁂: "Programme notes by the curator" and the
  week, then the recordings, one to a line — each the recording that plays, a
  stand-in's where it stands in.

## 20. The listening view, following the music (14 October 2026)

The screen where most listening happens, made to follow Spotify cleanly and
say the decisive things in few words.

- **Facts and performers, one line each** under the title: "Symphonic sketches
  · 1903–05 · 3 movements · c. 24′", then "Pierre Boulez · The Cleveland
  Orchestra".
- **Movements as a programme names them** (`movementTitles`): numeral, name,
  and each movement's length across in the margin. Lengths are kept with each
  new Spotify match (`trackDurationsMs`); a recording confirmed before that
  reads its album's tracks once, on first opening, and keeps them.
- **Where in the movement it is**: under the movement sounding, a hairline and
  "4:12 of 9:30" — Spotify's reading carried forward by the clock between
  readings (`useLiveProgress`), so it moves smoothly.
- **Previous / next** either side of Pause, kept inside the work: back from
  the first movement starts it again; there is no next after the last.
- **A compact player pinned to the foot** once the Play row has scrolled away
  while the work is on: the movement, its progress, previous / pause / next.
- **The movement sounding comes into view** when a new one begins — unless the
  page was touched in the last eight seconds.
- **"Listen for" tied to its movement.** The programme prompt
  (programme@2026-10-14.1) now tags each point with the work's own numeral, or
  "" for the whole work (`listenForMovement` → `item.listenForAt`). The numeral
  takes the note mark's place in the margin; the points for the movement
  sounding stand in ink, the rest step back. Trusted only when the recording
  divides the work as the numerals expect (`listenForAt`); programmes curated
  before 14 October show as before.
- **Focus** (per device): only the music — the movement sounding, its note, its
  "listen for" points and the controls, at the same size (the larger type was
  taken out); the same *Focus* button, showing its state, brings the rest back.
  *Your listening* and *More context* stay below the music in Focus too.
- **The work ends, and it says so at once**: when the last movement plays out
  (`workEnded`), the work is marked heard (source `app`, never against the
  listener's own word) and "How did it land?" opens — not a minute later when
  Spotify's history catches up.
- **The next work, ready**: "Play next: … →" opens it and, with Spotify
  connected, starts it — one tap, never by itself.

**The audit after it (14 October 2026).** What the first cut got wrong, and the rule now:
- *One hearing, one "heard".* Spotify's history no longer adds a second "heard" for a
  listening the app or the listener already marked within the session (`playsToEvents`);
  a doubled count told the curator a work was heard twice.
- *Heard means most of it.* The end of the last movement marks the work heard only when
  at least 60% of its movements were seen playing on this visit — not for the finale alone.
- *Never mid-work.* "How did it land?" doesn't open while a movement before the last is on,
  even if Spotify's history already counts the work heard (two of three movements).
- *A refusal is said.* Spotify's 403 "Premium required" on Play or Pause is now an error
  that says so (`reason: 'premium'`), not a silent success that showed "Paused" for a moment.
- *Asked once.* Asked how it landed in the listening view, the programme page won't ask again.
- *Play next only when it can.* "Play next" only for a work Spotify can play; the wish is read
  and cleared on arrival, so it can't start a later visit by itself.
- *Movements by numeral.* Where an album splits a movement across tracks (I, I, II…), the
  count, the "listen for" ties and the margin numerals follow the work's numerals, not tracks.
  A recording without Spotify's track names still lists its tracks, numbered.
- Smaller: no "Listen for" heading over an empty list in Focus; the progress clock no longer
  jumps ahead and back at each reading; previous/next record a start like a tap on the list;
  a no-device failure is said in the pinned player where it was tapped; messages rise above
  the pinned player; the Focus button keeps one name and shows its state.

**What comes next, lightly (14 October 2026).** The full view's movement list already shows the
next movement, so it gains only "· last movement" after the clock when it applies. Focus, which
hides the list, gains one faint line under the movement sounding (`ThenLine`): "then III. Dialogue
du vent et de la mer · c. 8′", or on the last movement "the work ends in about 3′". The pinned
player gains nothing: it is for controls.

**Tagging programmes written before (14 October 2026).** A programme curated before
programme@2026-10-14.1 has "listen for" points with no movement. The first time its listening
view opens with a key set, `Journey.tagListenFor` asks the curator once — one short call on
`MODEL_HAIKU` (tags@2026-10-14.1), for every untagged work in the programme — and saves the tags
into the programme. A work the answer leaves out is kept as untagged ("" throughout), so nothing
is asked twice; nothing else in the programme is rewritten.

## 21. Release four: closer listening, and closer to the hall (14 October 2026)

Four items, chosen from six proposed (`LONG_LISTEN_ROADMAP.md`, items 23–26). The rule they
share: deeper into the listening, never wider; nothing counted.

**Your earlier hearing (23).** When a work comes back, the listening view says so in one line under
the performers: when it was last heard, in which recording (or "this same recording") or at which
concert, and what was said then — the note, or failing one the reaction. `domain/earlierHearing.ts`
decides. A recording counts only if heard *before this programme was made* (Spotify's history
carries no programme, so a hearing since then belongs to this one); a concert counts on or before
today, and wins a tie. What was said is read from feedback given before the programme was made,
on that recording or the work. Hidden in Focus.

**Words on tap (24).** Terms in the curator's notes — the programme's "why" and "listen for", the
listening view's movement notes, "listen for", answers and *More context*, the concert preparation
and the composer's portrait — carry a faint dotted underline (`components/Gloss.tsx`). The list is
closed and lives in `domain/glossary.ts`: what is underlined must be predictable, and everyday
words that are also terms (tempo, texture, development, march, grave) are left out. Each term once
per passage. A tap asks `define` (define@2026-10-14.1, Haiku) with the sentence it sits in, once per
term and language, kept as the mark `term:<lang>:<term>`; later taps read the mark. Without a key,
the notes are plain text.

**Before and after a concert (25).** Each *Live in Bucharest* line has an "I'm going" chip, which
keeps the listing as the mark `going:<key>` (`domain/going.ts`; the key is date, venue and title,
folded). In the week before the evening, a card on this week's page leads to `#/before/<key>`: on
its first opening `prepare` (prepare@2026-10-14.1, **Sonnet**, once per concert, kept as
`prepare:<key>`) reads the evening's programme from the hall's listing — the concert prompt's
rules — and writes a paragraph on the evening, a few lines per work, what to listen for *in the
hall*, and one recording to hear first (named, with a Spotify search; not verified, said as a
suggestion). Once the evening has passed (for three weeks), the card asks how it was and opens the
concert form already filled from the listing and that reading (`#/concerts/from-<key>`; read then if
it never was). Keeping it records the concert on the mark, and the card goes. All concerts lists
the ones still ahead under "Coming up".

**A composer's page (26).** A composer's name heading a work — programme, listening view, Library —
links to `#/composer/<name>`: a short portrait (portrait@2026-10-14.1, Haiku, written on the first
opening, kept per composer and language as `portrait:<lang>:<folded name>`), then what of theirs
has been met — works, recordings with where you stand and what you said, concerts — and the
threads they came up in. One composer however the name was written, by the Library's grouping.

The three new curator jobs are in the live API check (`scripts/anthropic.live.test.js`).

### Release four's audit, and the release stamped (14 October 2026)

A targeted audit of what release four and the day's playback work added, by risk:
the remembered place and Resume; "Not this recording?" with its confirm and undo;
before and after a concert; words on tap, earlier hearing and composer pages.
Fixed, each with a test where it can have one:

- **A finished work offered Resume.** The place was let go only when a reading
  showed the last movement at rest; Spotify more often rewinds to the first
  movement or runs on. `app/place.ts` (`placeFrom`) now reads the reading before
  it too and lets go when the work ended any of those ways (`workEnded`), and
  when a work is marked heard — in the app or from Spotify's history — after
  the place was kept (`forgetPlaceBefore`).
- **Places kept only while the work's page was open.** They're kept from every
  reading now, on any screen (`observe` in `app/playback.ts`), for every work
  shown with Play or started from the app this visit; and a place records the
  album's division of the work, so a re-matched recording doesn't resume the
  wrong movement.
- **"Not started" overruled.** The programme page recorded a playing work as
  begun even after the listener set it back to "Not started", and on Play wrote
  it twice. It now notes a start only from a real reading, only when nothing
  at all is recorded of the work, and never after Play has recorded it.
- **Undo, completed.** It is offered even when Spotify's look for another
  recording fails; it also removes a stand-in found while the reject stood; a
  later "Yes, this is it" retires it; the reject writes its reset before it
  forgets the listening, so a sync between the two can't bring it back. The
  message no longer claims Spotify was asked when it isn't connected.
- **A paid reading repeated.** The pre-filled concert entry asked for the
  preparation from its loader, which reruns on every refresh: a failed reading
  was paid for again each time. It's asked once per visit now, from an effect.
  Concert keys include the hall and the hour (a matinee and an evening).
- **Words on tap:** "lied" (the verb) left the list; the sentence sent with a
  term is found by whole word; accents typed decomposed and no-break spaces
  match; terms are spans acting as buttons, so a drop cap and a small-caps
  first line reach them; keys stay with their "listen for" point when Focus
  filters the list.
- **Composer pages:** a concert still to come isn't "heard live"; a failed
  portrait offers "Write the portrait" instead of nothing; a portrait kept
  under one spelling ("Debussy") is found under another ("Claude Debussy").
- **Earlier hearing:** a hearing in another programme made since this one
  counts, with what was said there.
- **Links:** an address that can't be decoded reads as no address, never a
  blank app.

Settings → About now says *Release four · 14 October 2026*.

## 22. The older features, audited by risk (15 October 2026)

An audit of what came before release four, chosen by where bugs were most
likely: anything that reads a clock or a week (summer time ends on 25 October),
the Spotify pipeline (polling, matching, history), and anything that writes or
replaces stored data (backup, fresh start, the Notion mirror). Two reports from
listening on the phone joined it. Fixed, each with a test where it can have one:

**Time and the week**

- A page left open over Sunday midnight kept last week's directions: choosing
  one wrote into a week that had ended. The week page now notices the new week
  (on coming back to the page, on focus, and every minute) and reloads; a
  choice made from a stale page says so instead of failing.
- "Since" named a week by its Monday, so 2026-W01 (Monday 29 December) read as
  "December 2025". It now takes the month of the week's Thursday, as ISO weeks do.
- A time zone typed as an offset (`+02:00`, `Etc/GMT-2`, `EET`) was accepted and
  would have ignored summer time. Only a named zone (`Europe/Bucharest`) or UTC is taken.
- "Tonight" for a matinee: on the day itself a concert before 17:00 is "today".
- A concert still to come was told to the curator as one heard; a programme
  read without a year took the current year even in December for a January
  date — it now takes the year nearest today.

**Spotify**

- **A work ran on past its last movement.** The guard that pauses Spotify when
  a work started from the app runs on (`spotify/workGuard.ts`) needed the page
  awake at the moment the finale ended. On a phone the page is usually behind
  the Spotify app, and Chrome puts such a tab to sleep, so Cantus arcticus ran
  on into the Hymnus of *A Requiem in Our Time*. The guard now works out when
  the work should end from its last reading and the lengths of the movements
  still to come, and on waking stops what began at that moment — and only
  that: music that began later, or a skip made earlier, is the listener's. The
  armed work and its last reading are kept in localStorage, so a tab the
  browser discarded still knows. What no page can do: stop it while the phone
  keeps the page asleep. It stops the moment the page is looked at again.
- Polling Spotify after a failure (offline, a 429) went on every few seconds;
  it now backs off to five minutes and honours `Retry-After`. A token refreshed
  by one request is no longer thrown away by another that failed with the old one.
- The matcher could take a neighbouring work's tracks into a coupling (Grieg
  and Schumann concertos on one disc, Op. 16 and Op. 54): a track with another
  catalogue number is never part of the work (`MATCHER_VERSION` 6).
- A long work whose first movements scrolled out of Spotify's last fifty plays
  before its last were played never counted as heard. Each partial hearing now
  keeps the tracks it saw (`tracksSeen`) and grows in place as later syncs see more.

**Stored data**

- **A restore merged two journeys.** It added the backup's records to what was
  here, keeping weeks from one, threads from the other and the taste of the
  last. It now replaces the journey, after a confirmation, and saves the one it
  replaces to the downloads first. Every Notion page is checked again on the
  next sync (a page trashed by a fresh start is written afresh), the taste page
  is rewritten, a backup from a newer app or with nothing in it is refused, and
  this device's notebook is kept when the backup has none.
- A fresh start deleted the settings with everything else and wrote them back
  after: a page closed halfway left none. What it keeps is never deleted now.
- A note to the curator saved in the Notebook while the taste reading ran was
  overwritten by it; the reading now applies to the profile as it is then.
- A programme's ingest wrote back recordings it had only read, undoing a
  Spotify match that landed meanwhile; it writes only what it made.
- A Notion sync running during a fresh start or a restore went on writing the
  journey just cleared; it now stops at its next write. Both buttons wait while
  Notion is being updated. A programme page whose further reading failed to
  write had its text written twice on the next sync. A link with a space in it
  (Notion refuses it, and the whole sync with it) is written escaped.

**The listening view (from listening)**

- "Listen for" appeared twice — inline and again in a list below — and a point
  tied to the last movement showed only in that list. For a work in movements
  each point now sits under its own movement, beside the companion's note,
  always visible; the whole work's points stand above the movements ("Listen
  for, throughout"); the list below is gone. In Focus, once the music plays,
  only the movement sounding and its own points.
- A point that names its movement ("the third movement's swans", "the finale")
  goes there whatever the curator's tag said: Cantus arcticus had the swans
  under the first movement.
- The companion sometimes wrote fewer notes than tracks, which left the last
  movement without one (and could slide the others). A short answer is asked
  for again once, and notes kept short before this are written again once
  (`companion@2026-10-15.1`).

## 23. Every other screen, audited for structure and bugs (15 October 2026)

Six independent audits — Journal (with the season review), Library (with
composer pages), Threads, Notebook, Concerts (with Live in Bucharest, "I'm
going" and Before the concert) and Settings — each read the screen against the
app's purpose: a straightforward recommendation engine with all the history,
no dilemmas. Each finding was checked against the code before it was fixed.

**Journal.** A work is listed under its own programme's week, in running order —
it used to move to the week it was last touched, so playing an old work again
took it out of its week. One line per work (composer surname linked, title,
performers, state, what was said); the listener's word on the week under the
programme. "Offered" for an unchosen week, no "offered" tag on every row,
reworked and set-aside duplicates gone, no "Chosen from N directions", no
Spotify upkeep line. Companions read "More of this theme:" or "A sitting for
tonight:", also under a set-aside programme (since §32: "a sitting beside this week's theme", and an
evening of its own stands beside the programme, not under it). A concert still to come is never
"heard live". The season review: finished seasons only, and only those with
music in them (`season@2026-10-15.1`).

**Library and composer pages.** One shared loader and row (`domain/library.ts`,
`components/LibraryEntries.tsx`): the composer page is the Library's entry for
that composer, so it shows the recording actually heard (a stand-in), what was
said about the work itself, and respects hide-skipped. One row per programme
item — a stand-in that played shows "on Spotify instead of …"; "another
perspective" for a second recording; a perspective credited to its own
programme; the curator's recording first; Rimsky-Korsakov under R; no
durations; "Open in Spotify"; never-heard items of a set-aside programme left
out; no "In your threads" (its links landed at the top of Threads).

**Threads.** A direction switched away from is no thread of its own; a set-aside
visit counts only what was heard of it and says "set aside"; no visit or
minute counts; the title opens the last visit kept; threads ordered by when
they were listened to; "Questions it left", "How it landed" labelled. Paths
still open live on This week and in Where next only.

**Notebook.** Saving one field no longer throws away what is being typed in the
other (the page reloads on every save); a followed question leaves the list
and says what it did; the "next week" shortcut that overwrote the wish is
gone; history follows an impression through every change to where it ended;
no contradictory empty state; the settings ledger and the Notion fold — both
repeats of Settings — are gone; a profile missing a part reads as empty.

**Concerts.** The same evening can't be kept twice (it opens the one kept); a
concert can be removed (its Notion row archived on the next sync); a date
after today is refused, and one kept before this check sits apart under
"Kept before the evening", "Not yet heard" on its page. On the programme page
a concert is one line however many works it plays ("Debussy's La mer and
Ravel's Daphnis et Chloé at the Ateneu"), "Prepare for it →" on that line,
no repeated card; short titles ("La mer") count as the very work. After the
evening: "I didn't go"; "How was it?" on the day itself; a kept concert links
to its entry; the date said once; a preparation is written (and paid for) only
in the week before. All concerts is one newest-first list
(`components/ConcertEntry.tsx`, shared with the Journal); the pre-filled entry
asks "How was it?" first.

**Settings.** A time zone with a trailing space blanked the whole app for good;
zones are now chosen from a list and stored by their canonical name, and a bad
stored one is repaired on load. A restore is checked before it is confirmed,
downloads a before-restore archive only when there is a journey to keep, and
both restore and fresh start write in one transaction (`KeyValueStore.replace`)
— all or nothing. A failed fresh start says what Notion refused, and the pages
it already trashed are written again. Notion reads "Not updated" when it is
failing; Spotify keeps Disconnect while asking to reconnect, and its Client ID
can't be changed while connected. One Claude card (the real month's spend, one
sentence on the two models), one card for the app's look and week, "Backup",
explained depth and language, no "Check recent listening" (sync runs on load
and on return).

## 24. One close for a work, on both screens (15 October 2026)

- **The rows a work closes on are shared** (`components/WorkRows.tsx`). The
  programme and the listening view both end a work on *Your listening · <state>*
  and *More context · <heading>*: the same twisty, the same weight. The
  listening view's old "I've heard it" button and its "More context" link are
  gone; "Heard" is one of the four states, as on the programme, and still opens
  how it landed and *Play next*. Tapping the state it is already in records
  nothing.
- **More context, not yet written, is a row too.** Opening it is the asking
  ("written when you open it"); a failed ask leaves it open with *Ask again*.
  The programme's *Go further* line keeps only *Another perspective*.
- **Listen along sits under the Play that plays.** Where Spotify lacks the
  curator's recording and a stand-in plays instead, the row moves straight under
  the stand-in's Play, ahead of its framing and *Listen for* — it had sat below
  them, so on those works it read as missing.
- **Back lands where you were** (`app/router.ts`, `stepTrail`). Every route
  change used to scroll to the top. The app now keeps a short trail of the
  pages just left, each with its scroll position (sessionStorage, for the tab's
  life). Going back to one of them, by its link ("← the programme") or by the
  phone's Back, restores the place once the screen has drawn enough to reach
  it, and gives up the moment the listener scrolls or taps. A page opened
  afresh starts at the top; going back drops the pages visited after it.
- **One way back from the listening view.** Under *Play next*, the old "Back to
  the programme" link is now the same "← <programme>" link as at the top of the
  screen (`BackToProgramme`). Both go to the address the programme was last
  read at (`programmeBackHref`): "#/" when it was opened from This week,
  "#/p/<id>" otherwise. Before this, the link always pointed to "#/p/<id>", so
  coming from This week it landed at the top of the page.
- **Remembering where you were, the rest of it** (`app/router.ts`, `app/kept.ts`, `components/Twisty.tsx`):
  - Back from the listening view lands on the card of the work last listened
    to, after *Play next*, a reload, or a link from elsewhere too
    (`landingAnchor`, `landingY`).
  - Folds opened by a tap are kept per page for the tab's life, keyed by the
    page (`data-page`, so "#/" and "#/p/<id>" are one), the card, the label and
    the place. A fold the page opens itself is never recorded, and a fold
    reopened from memory never acts as tapped. That matters for *More context*,
    which is written when opened: the not-yet-written row is not remembered.
  - The Library search is kept for the tab. Unsent text (Ask, *What stayed with
    you*, the Notebook's notes and wish) is kept on the device until sent or
    emptied. Each feedback panel keeps its own draft (`place`). Fresh start
    and Restore forget all of it (`forgetPlaces`).
  - Tapping the tab already shown scrolls to the top. Every screen names
    itself in the browser title (`app/title.ts`).
  - The trail stores one spelling per page: the bare address an installed app
    opens at is "#/", so a link back to it is a hash change, never a reload. A
    newer route change cancels a restore still under way.
- **One way back, everywhere** (`components/BackLink.tsx`). Every "← …" link
  is the same component, with the part-break's fleuron drawn out into a rule
  between it and the page: under it at the top, over it at the foot. Screens
  reached from many places (a composer, a concert, a season, a preparation) go
  back to the page you came from, by its name.
- **Consistency pass.** The listening-state word has one source
  (`STATE_WORDS`), and lists show it with `StateTag`, where skipped steps back
  as on the programme. *Open in Spotify* is one component (`OpenInSpotify`).
  The Library's copy had armed single-track timing on every work. Upcoming
  concerts say their date one way (`whenWords`). The last raw folds (paths
  left open, *Also live*, Settings' how-tos) are twisties. Setting a recording
  aside asks through `ConfirmModal`, like every other doubt. In-page busy lines
  use `Waiting inline`. The composer page's heading is a section head. The
  "who played" line is `performerLine`.


## 25. Stabilisation pass (15 October 2026)

After a week of heavy change, six independent audits (listening and Spotify; the journey and its data;
every screen in a real browser; time and concerts; the curator, offline and the PWA shell; every option in
Settings) each reported only defects they had reproduced or traced exactly. What was confirmed, and fixed:

- **Listening.** One reading that still showed the previous track right after a tap on Play no longer
  cancels the assumed start (`ASSUME_GRACE_MS`), so a one-track work heard through with the phone asleep
  counts. A run-on the work guard saw (page asleep through the end) clears the Resume place and ends the
  work in the listening view as the readings around the close would have. A work that ended at rest
  disarms the guard instead of polling for hours. A tap on *Heard* while a one-track work plays, then
  letting it finish, is one hearing, not two.
- **Journey and Notion.** A restore takes the replaced journey's notebook pages to Notion's trash first
  (`repo.notionLeaving`, `archiveNotebook(…, only)`); changing the Notion page writes every row afresh
  into the new one; the Notion Journal and the Library read *set aside* by one rule
  (`setAsideProgrammes`); a stand-in is still found for a recording Spotify lacks after an "Another
  perspective" was asked for.
- **Curator and cost.** A companion reply a note short is no longer padded (every later note sat one
  movement early, and the re-ask could never fire); a failed automatic stand-in search, week, or
  shared-screenshot reading is retried only for failures in passing (`passing`: offline, busy), not
  re-paid on every visit; *Look again* really looks again, and a search cut off is a failure, not
  "nothing found"; the worker no longer answers the new-version check from its cache.
- **Concerts.** The same evening is recognised however the hall is written ("Ateneul Român · Sala Mare"
  against "Sala Mare"); a screenshot with no year is dated on or before today.
- **Settings.** *Works with voices* and *Concertos* off are checked in the programme validator, not only
  asked for in the prompt (`needsVoices`, `needsSoloists`). A changed *Language* writes "More context" and
  the listening notes afresh (they carry the language they were written in). Settings changed in one tab
  are no longer overwritten from another, and the key is never written back blank. Text size paints with
  the theme, before the app loads. Every preference is one of its own values or its default
  (`normalisePreferences`). The hint says "usually in two to four sections": nothing forces two.

- **Screens (browser walk at 390 and 1280 px, light and dark).** A double tap on *Keep* no longer keeps a
  concert twice, and two directions chosen in one tick write one programme (a ref guard, as *Heard* has).
  A concert just kept goes back to *All concerts*, not to the empty form it was kept from; a page that
  wasn't there ("There's no such…") is never offered as a way back (`GONE`, `data-not-found`).

- **A sitting is found again (20 October 2026).** A made sitting was stored and listed in the Journal, but on
  the week's programme it sat only in the folded *More of this theme* row at the foot. This week now names
  what was made beside it right under the dek ("Also this week", `AlsoThisWeek` in `Programme.tsx`; on a
  sitting's own page, "Also from this programme" — "Also that week" since §32). The request and hours typed into *A sitting for tonight*
  are kept on the device (`useKept`, `sitting-request`/`sitting-hours`) until the sitting is made, so a
  closed app mid-build doesn't lose them; the folded line then says "not made yet".
  A sitting needn't belong to the week's theme: with a thread this week the card offers *on its own* (the
  default — the curator gets neither the week's direction nor its thread, `Sitting.own`) or *beside this
  week's theme*. (Until §32 both were still filed into the thread; now only the second is.) Every sitting says the day it was made (`madeWords`, a weekday in the Settings zone, nothing finer) on its page, in
  "Also this week", the Journal and Threads, and "Also this week" lists them oldest first.

Known and left: concert dates are Bucharest dates but "today" is judged in the Settings zone (harmless
while the zone is Bucharest); two tabs share no in-flight guard across a fresh start; a concert marked as
going whose start time changes is a new mark.

## 26. Batch one of the QoL audit (23 October 2026)

From a read of the whole app for everyday friction and trust (the audit report is in the session, not the repo).
What it changed:

- **The journey is guarded.** At start the app asks the browser to keep its storage
  (`navigator.storage.persist`, `app/backup.ts`). Each backup saved remembers its date: Settings says
  "Last saved on …" (and says so when the browser hasn't agreed to keep the data), and once a journey is
  three weeks old with no backup for four weeks, This week carries one quiet line with *Save a backup* and
  *Not now* (a fortnight) — `BackupNudge`. No count, no badge.
- **Waits are honest.** A curator request gives up after four minutes ("took too long… nothing was lost"),
  a `failed`, not `offline`, so it is never asked again by itself. A job the listener waits on (directions,
  a programme, a pair, the season, a concert) says once past half a minute that it is still with the curator,
  and says so when a first answer wouldn't do and it asks again (`onProgress` on `directCurator`,
  `curatorProgress` in `app/services.tsx`).
- **Nothing paid for is hidden.** A fold held open while something inside was on its way (`Twisty`'s `open`)
  stays open once it has come or failed; it used to close on the answer. On the programme, *A different
  direction* lists the week's earlier three as well as the latest (This week still keeps them as paths
  "for another week", as pinned).
- **The listening view is safer on an armrest.** A reaction, "want more" and what it's about are kept
  as drafts with the note, so "Loved it" then *Play next* (or closing the app) no longer loses them, and a
  panel with something half-said opens open. A work that ends by itself puts "Heard. How did it land? ↓"
  by the player. A tap on the movement already sounding does nothing (a brush used to restart it).
  *Play next* doesn't restart a work the playlist already went on into. Movement notes all show while none
  of the work is sounding, so they can be read before Play. A failed "heard" is said, not swallowed. The view
  opens at the work's heading, past the masthead and back bar (`arrivalAnchor`, `app/router.ts`).
- **A device can be chosen.** When Spotify has no active device, the player lists the ones it can see
  ("Play it on LG TV · Galaxy S24") and plays on the one tapped (`device_id`, `Playback.playOn`).
- **The Library leads back into the listening.** A work's title opens the listening view of its latest
  programme item (`LibraryRecording.itemId`), with the notes, what to listen for and the earlier hearing.

## 27. Batch two of the QoL audit: memory you can act on (23 October 2026)

- **Threads lead somewhere.** Each thread's *Questions it left* and *Where it could go next* carry
  *Ask for three directions from it*, and the thread itself *Return to this thread* — the Notebook's follow, shared as
  `useFollow` (`app/follow.ts`): before a choice this week, three directions replace the three on offer; after
  one, they wait under Where next. A request that names a thread now brings its digest even when it is older
  than the twelve latest the curator usually reads (`buildContext`), so a thread past the twelve can still return.
  A returning programme links to *The thread so far*.
- **No tallies.** A thread's facts name who it holds and how far in, in words: "Debussy, Ravel, Roussel and
  others, written between 1911 and 1977 · partly heard" (not "9 works by 6 composers · 2 heard so far"); the
  running order no longer adds "· 3 heard" (the state tags already say it). Inventory words that aren't
  progress (the week's number of works, "2 so far" on a fold) stay, as §10 allows.
- **Names lead to the Library.** Every performer's name — the programme, the listening view, the Library,
  concerts — opened the Library searched for them. *Superseded in batch three (§30): a name now opens the
  performer's own page, and `keepAhead` is gone.*
- **The season's "worth hearing again"** opens each work's latest listening view.
- **The Notebook can be corrected, and says why.** Each observation says what it rests on ("From what you
  said of Sibelius's Tapiola and Debussy's La mer", from its evidence ids). *Not quite* takes an optional line
  and keeps it as feedback on the observation (`FeedbackTarget` type `observation`); with a key it is read
  at once — the taste prompt (`taste@2026-10-23.1`) replaces that observation with what the words support —
  and until then the page says it will be reconsidered. Not yet run against the real model (`npm run check:curation`).

## 28. Back to the listening, from the masthead (23 October 2026)

A mark of the app's own (`ListeningMark`: a point sounding, three arcs going out) sits in the masthead beside
the guide and Settings, and leads to the listening view of the work that is sounding — from any screen,
whichever device it plays on and however it was started (Play, the week's playlist, Spotify itself), a
stand-in included (`listenTargetFor`, `domain/nowListening.ts`: this week's programmes first). Its states:

- **playing** — in the accent, its arcs breathing in turn (still under `prefers-reduced-motion`);
- **paused** — muted, same destination;
- **left part-way** — nothing of the app's sounding, but a work holds a place kept on this device
  (`app/place.ts`) from the last eighteen hours, however it was played — the programme's *Resume*, the
  listening view, Spotify itself (`leftPartWay`): muted, "Back to …, where you left it". (First built from the
  listening view last opened, which missed a work resumed from the programme page; fixed the same day.)
- **not shown** — nothing to go back to, music no programme holds, or already on that work's listening view.

It reads the shared player watch, so a screen with no Play button now looks at Spotify too (every 15 s while
idle and visible).

## 29. A single-track work heard through a playlist (23 October 2026)

Spotify's recently-played says a track was played, never how much of it: it appears after about thirty
seconds. A work in movements is read by how many movements were reached; a single-track work (Clyne's
*Prince of Clouds*) used to stay "Started" for good unless the app watched it end, so a playlist heard with
the app closed never marked it. Now the timing decides: plays heard back to back sit one track-length apart,
so the listener's own history shows which end of a play Spotify stamps (`playedAtMarks` — its start or its
end; Spotify doesn't document it, and three clear matches are needed before it is trusted), and a single
track whose neighbouring play is at least nine-tenths of its length away (and not more than two minutes over)
ran through (`playedThrough`): `heard`, which also brings "How did it land?". A long gap — a pause, a quiet
hour — proves nothing and stays "Started"; "Heard" by hand still works as before.

## 30. Batch three of the QoL audit (23 October 2026)

- **Where you are mid-week.** Once something is begun, the running order marks the first work not yet heard
  "next" ("pick up" when it was started), and ends on *Where next ↓*, one tap down past the essay and the
  works. On Saturday and Sunday, with music still unheard, it says the week ends tomorrow or tonight — and
  that what isn't heard stays in the Journal. No count.
- **Open paths, one rule.** `OpenPaths` shows the nine most recent and folds the rest under *Older paths*,
  the same on This week and in Where next (This week used to cut at nine, Where next to list them all). A
  direction tagged *left open* in the Journal can be taken from there (*take it now*), with the same
  confirmation when the week already has a programme.
- **The Library three ways.** *Everything* (as filed), *Heard* (only works heard, in a recording or live) and
  *Recent* (newest met first, without the guide letters) — `viewLibrary`. Search also reads what you said
  (your reaction, your words), the programme a recording came from, the work's form, and a concert's hall and
  note: "the tennis ballet", "loved".
- **A performer's page.** Every performer's name now opens `#/performer/<name>`: the works you've heard them in
  — conductor, soloist, orchestra or ensemble, matched whole — and the evenings they were heard live, read
  from the Library as the composer page is (`performerEntries`). No portrait: a performer's life is the fact
  likeliest to be wrong, and their part is in the recordings. (Batch two's Library search by name is retired.)
- **Concerts from your listening.** Concerts shows what's coming up at the Ateneu and Sala Radio with music
  heard here — the very work, a performer from its recording, its composer — loved and interesting first, five
  at most, each with *I'm going*. From the day's listing (`liveEvents`), no curator calls.
- **A first screen that says what this is.** With no key, This week is a welcome: what the curator does, and
  the three things to set up in order (key needed, Spotify recommended, Notion optional). A key that stopped
  working says so as itself, not as a first visit. The one-time explanation on the first week's directions
  holds for the visit rather than vanishing at the first reload.
- **Smaller.** The listening view keeps the screen awake only while its work is on (playing or paused in it).
  "That was the last work" says *this evening* for a sitting and *of this programme* for more of a theme.
  Choosing a device after Resume found none carries on from where it was paused, not from the top. §20's
  account of Focus corrected.

## 31. Stabilisation: the curator speaks of the music, one word for each thing (23 October 2026)

An audit of three real weeks (W41–W43), a sitting, the taste page and every screen, in three tiers. The
report lives with the session; what it changed:

**Tier 1 — what was wrong or growing worse.**
- **Prompts.** Every prompt carrying the voice moves to `@2026-10-23` (taste `.3`, resources `.2`; concert,
  which has no voice, stays). The voice: the listener's words are for understanding them, never handed back
  ("the growing and ebbing quality you enjoyed") — except in the taste reading and the season in review,
  whose subject is the listener. The programme: at most **two** items refer to the listener's listening
  (`why` and `whyThisRecording` together), no earlier work named in more than one, *Why this recording* about
  the performance; the continuity note is the only look back (the introduction opens on this week's music).
  `npm run check:curation` now reports *Items that speak to the listener* against that limit
  (`speaksToListener`), and its returning-theme profile carries loved works with notes to tempt it.
- **Taste stays a portrait.** Observed: 54 lines after three weeks, most one recording each. Now a reaction to
  one recording strengthens the observation it belongs to; `absorbs` (a new TASTE field, required in the
  schema) lets one observation retire others — their evidence and the surest confidence come with it; a
  correction (`replaces`) still takes the model's word. Past `TASTE_TIDY_ABOVE` (24) active lines a reading
  also merges down to about twenty (`tidy`); the Notebook offers *Gather it into fewer lines* when it is long
  and nothing waits to be read. The Notebook and the Notion taste page set the firmer lines first and fold
  first impressions beneath (*First impressions*); the page is rewritten once for the new layout (`v: 2`).
- **Notion.** Once a week (`notion:settled:<week>`) the Journal is asked for rows still saying *This week*
  that aren't this week's tracked pages, and those become *Earlier* — a row the app no longer tracks (week 41's
  was found so) would otherwise say *This week* for ever. An unchanged notebook still costs no calls.
- This week's *Returning* box names the thread once; the Notebook's note points at *Not quite*.

**Tier 2 — one word for each thing.**
- The weekly choice is a **direction** everywhere: *Three directions for the week*, *Take this direction*,
  *Left open from earlier weeks*, *Take it this week* (the Journal's row keeps its tag and action together on
  the right). *Path* and *way* are gone from the screens.
- *How it landed* names saying how something went; the Notebook is *What the curator has noticed*, so *Your
  listening* means only a work's state; Threads read *not started / started / all heard*.
- This week's two settings rows are one fold, *Made with your settings*, whose line reads on its own (`glance`
  words in `domain/exploration.ts`, wrapping, never cut off) with *Tune this week* inside it.
- A part's guide line no longer says "the second part, of three" (`partWords` removed); *How they connect*
  on screen and in Notion; *For you*; catalogue numbers read "L 109, in Debussy's catalogue".
- `creditLine` lists conductor, soloists, orchestra — the order of every list (`creditRows`). Notion's
  Performers columns are rewritten once by it; programme pages already written keep their order.
- Without Spotify, *Look for it on Spotify* is a small link and *Listen along* the way in. *More context*:
  "the curator writes it when you open it". The listening view's *Focus* is *Just the music*.
- *Look for it on Spotify ↗* is one small link everywhere it appears (programme card, a recording not found,
  the listening view, Concerts, Before), never an outlined button competing with Play or Listen along.
- *Just the music* changes the page the moment it's pressed: before anything plays it folds away the notes
  under each movement (leaving the movements and what to listen for) and the button then reads *Show
  everything*. Before, it only trimmed the list once music played, so on an unplayed work it seemed to do
  nothing (reported 23 October 2026).
- *Gather it into fewer lines* ran out of room on a real 54-line profile: the taste job's 6000 tokens held
  Haiku's thinking and twenty merged lines. It now has 20000 (billed as used), and a merged line cites only new
  feedback, never the absorbed lines' evidence, which the app carries over itself (`taste@2026-10-23.3`).

**Tier 3 — length and what was really heard.**
- The programme's closing list of recordings is print-only; the sign-off line stays on screen.
- Further reading spreads across the works (two at most on one) and is told each work's recording, so a
  review of another performance says so.
- A Notion programme page says what Spotify played instead (*Heard on Spotify instead*), in the part of the
  page rewritten as it changes.
- Settings: a connection that works folds its fields, buttons and how-to under *Manage*; warnings stay out.
  *Modern* recordings (and its hint) mean 1980 on, an older one only where no good modern one exists, and said.

## 32. Evenings of their own (24 October 2026)

A week has two axes: **time** (the Journal's calendar — everything heard, in order) and **theme** (a thread's
argument — only what belongs to it). A sitting for tonight is always on the first; it is on the second only when
it was made beside the theme. Before this, every sitting made beside a week's programme was filed into its
thread, however far it strayed ("Pulse, Voices, Light", American minimalism, under *Northern Light*; "Slow Light,
Many Voices" under *Orchestra and Soloist in Conversation*), so its works counted as the thread's covered music,
its composers and years joined the thread's summary, and Notion's thread row carried it.

- **Membership is the exploration's `extraProgrammeIds`** — the one record every thread reader already uses
  (`domain/evenings.ts`: `threadMembers`, `isOwnEvening`). A sitting beside a programme (`extends`) but outside it
  is an evening of its own. `Journey.sitting` now records `own` either way; an own evening is never added
  (`companion_`); `Journey.placeEvening(id, withTheme)` moves one in or out.
- **The backlog**, once per device (`Journey.settleEvenings`, mark `repair:evenings-of-their-own`, run at
  start-up beside the stand-in repair): every sitting except those made beside the theme since the choice was
  recorded (`own: false`) leaves its thread. Keyed on the flag, not only the mark, so after a fresh start a
  sitting made beside the theme is never swept out.
- **What was heard stays.** Listening, notes and reactions are on the recordings: an own evening is still in
  recent listening, already programmed and the taste; only the thread stops counting it as covered.
- **Journal:** own evenings are siblings of the week's programme, each with its day and a moon mark (*Saturday ·
  an evening of its own*); a sitting beside the theme keeps its place under the programme (*a sitting beside
  this week's theme*). Their works stay in *What you listened to*.
- **Threads:** an own evening is in no thread's visits; they gather in the fold *Evenings of their own* at the
  foot, newest first, each with **Ask for three directions from this evening** (named *Follow this evening* until 24 October) — three directions that start from it, and only then a
  thread (`eveningSeed`, through `useFollow`).
- **Programme page:** the eyebrow says *An evening of its own* (moon) or *A sitting beside this week's theme*; a
  line under it says where it stands, with **Belongs with this week's theme** / **Make it an evening of its own**,
  and for an own evening **Ask for three directions from this evening**. It is not told as a return to the thread. *Also this week*
  marks each the same way.
- **Notion:** an own evening's Journal row reads *An evening of its own* for Theme, with no Visit; thread rows
  drop it on the next sync.
- **Audited the same day.** On an evening's own page a word on it is about the evening ("How did the evening
  land?"), never "the theme itself"; *More of this theme* on the programme's page names only theme programmes,
  not sittings. An earlier week's
  labels say "the week's theme", not "this week's"; its programme page heads the list *Also that week*. The
  Journal line says what the evening was asked for. Making one says where it went. The season review tells an
  evening of its own from a sitting beside the theme, and no longer drops an own evening because its week's
  programme was set aside.
- **One way on, from the week's programme (owner's review, 24 October 2026).** Every evening that extends the
  week, a sitting or more of the theme, ends on *The end of the evening*: a link back to the week's
  programme and *How it landed*, nothing else. *Where next* (more of the theme, a sitting, another direction,
  left open, a wish) lives on the week's programme alone, so there is one place to go on from, not one per
  evening; the running order's *Where next ↓* and *The week ends tomorrow / tonight* are likewise the week's
  programme's only. *Save as a Spotify playlist* sits under the title and standfirst, above *Also this week*,
  so it reads as this evening's.
- **Read as an evening, throughout.** A sitting's section guides, reading-list prompt and colophon say
  "evening" where a week's say "week". Once every work of an evening is heard (skips allowed) and nothing
  has been said of it, *How it landed* opens by itself, marked *all heard*.

## 33. Shape next week (24 October 2026)

The owner asked for "a light-touch orchestration of the curation engine" before a week's three directions
are written, so they arrive shepherded rather than as complete surprises. Roadmap items 27–29.

- **When.** Under *Where next* on the week's programme, *Shape next week* replaces *A wish for next week*
  once two thirds of the programme is heard (a skip counts as done with), or on the week's last day with one
  work heard (`shapeOpen`, `domain/shaping.ts`). Evenings don't count; they have no *Where next*. Nothing runs
  on Sunday night: the three are still written when the app is first opened in the new week.
- **The check-in** asks nothing of the curator: where next week goes (*stay with this thread · somewhere new ·
  either*), how it should feel (the four week moods of *This week, differently*) and something to chase or
  avoid, which is the Notebook's wish for next week (`preferences.nextRequest`), one set of words wherever
  it is written. The moods become the new week's mood when it begins, so the programme follows them too.
- **Sketches** (`sketch@2026-10-24.1`, Haiku): a title, a line and what it grew from for each shaped slot.
  *Nudge* redrafts one with the listener's words (kept, and passed on); *Another* replaces it, and the one
  passed over is never sketched again for that week; *Leave to the curator* hands a slot back. One slot is
  left to the curator by default, the adventurous one — a surprise on the day; *Sketch this one too* takes it
  on. *Start again* clears it all.
- **The day.** `generateWeek` reads `shape:<week key>` from the marks at the start of a week only (never for
  *three others*, a rework or a direction to follow) and sends `shaped` with the themes call
  (`themes@2026-10-24.1`): each sketched slot is written from its sketch and names it in `shapedFrom`; the
  validator sends back a sketched slot that names none, mends a near miss to the sketch's own title, and
  clears a claim on the curator's slot. Feedback is read first as always, so the weekend's listening still
  counts. A shape for a week that has passed is never read.
- **Where it came from.** Each direction on This week says *From your sketch*, *From your sketch, nudged: "…"*
  or *The curator's own*, and *Made with your settings* adds "shaped by you: two of three"
  (`ProgrammeOption.shaped`, `WeekRecord.shaped`). A week nobody shaped looks exactly as before.
- **Audited the same day** (owner's request), and fixed:
  - *Three others* on a shaped week kept "shaped by you: two of three" while all three new directions said
    *The curator's own*. New directions now clear the note; a rework of the same three (a setting changed)
    keeps it, with each reworked direction still marked as from its sketch.
  - Sketches went stale silently when where, the feel or the wish changed after they were drawn. Each sketch
    now keeps what it was drawn from (`basis`, `shapeBasis`); one drawn before the last change is marked *out
    of date*, and *Sketch them again* redraws those only (`resketchStale`). A nudged sketch is never called
    out of date: the listener moved it themselves. Sketched again is not passed over, so a title may return.
  - A wish typed and walked away from was lost unless *Keep it* was tapped: it is now kept on leaving the
    field too.
  - The folded line said "three sketches" with one slot left to the curator: it now says what is there
    ("two sketches, one left to the curator", "not sketched yet").
  - *Start again* cleared paid-for sketches in one tap: it now asks first, and says the wish stays.
  - A direction the curator retitled said only *From your sketch*: it now names the sketch it came from.
  - The Notebook's wish says where *Shape next week* is.
  - **Cheaper.** Sketches were already on Haiku (`MODEL_FOR.sketch`, pinned by `curator.test.js`); they now
    send only what decides a direction — taste, threads, open paths and questions, recent weeks, concerts,
    the wish — not the work-by-work history (`recentListening`, `alreadyProgrammed`, `alreadyKnown`,
    `secondHearings`), which the week's own call still gets on the day.
- **A direction is a week, not an evening (owner's report, 26 October 2026).** The first real shaped week
  pitched its immersive direction as "One long, unhurried evening of slow music…" — a week sold as one
  sitting, when a sitting for tonight is what one evening is for. A quiet mood, a wish for stillness and the
  VOICE's own "a good evening's concert-going stretched over seven days" all lean that way, and nothing said
  otherwise. Now both prompts say it (`themes@2026-10-26.1`, `sketch@2026-10-26.1`): a direction is a week's
  listening over several sittings, never "an evening of…" or "tonight", however quiet. `pitchedAsOneEvening`
  (validate.js) sends back once a pitch or sketch line sold as one evening or night; a *city-year* week, which
  may be about one night in history, is exempt.

## 34. A skipped work is settled, not waiting (26 October 2026)

The owner skipped the Elgar in *The Orchestra Answers Back* because they knew it already; the thread's closing
note said "The Elgar is still waiting for you, and it will keep." Two causes: the closing call
(`closeExploration`) sent each work's state and the recording's feedback, but not *I knew it already*, which
is said of the work; and the continuity prompt's only guidance was "unheard music … may simply not have been
reached", which a skip fell under.

- Each work now carries `knewIt: true` when the listener said they knew it (`continuity@2026-10-26.1`), and the
  prompt says what each state means: *not-started* or *listening* may be left for a return; *skipped* is
  settled — never "still waiting", never invited back, never the ground of a next direction; *knewIt* is
  familiar ground, and a skip of it says nothing against it.
- `rewriteClosingNotesForSkips` (once per device, on startup with the curator): each thread's latest visit
  closed in the last four weeks with a work skipped or known is closed again, so its note and next directions
  are rewritten. The mark (`repair:closing-notes-skips`) is set only when every rewrite succeeded.

## 35. Directions asked for after the choice are left open when the week ends (26 October 2026)

Week 43's Journal listed three directions with no *left open* and no *take it this week*: the three asked for
from an evening of its own (*Ask for three directions from this evening*, then *Follow this evening*), which
wait under *Where next → A different direction*. Taking a direction leaves its week's others open, but three
asked for after the choice (that, or *Ask for three new directions*) had nothing to move them on: once the
week ended they stayed "offered" for good, unmarked in the Journal and missing from the curator's open paths.
`leaveOpenWhatWeeksLeft` now leaves open every direction still offered in a week that has ended — when a week
begins (before its three are written, so they know them) and at startup (which settles the ones already
stuck). Cheap, no curator, idempotent.

## 36. Threads, audited (26 October 2026)

The owner asked for the Threads page to be checked end to end — what it reads, how the data is gathered, what
the curator does with it. The page reads themes, visits (explorations), programmes, listening, feedback and
stand-ins straight from the store (`threadsToShow`, `heldBy`, `threadContents`); the curator writes a thread's
*How it landed*, questions and next directions, and each visit's closing note, when a visit's week ends
(`closeEndedExplorations` → `continuity`), reading the thread's memory (`digestThread`). Found, each proven by a
failing test first, and fixed:

- **A thread heard through with a skip stayed "started" for ever.** A skip is done with: such a thread now
  reads "heard, one skipped" (`threadContents`).
- **A visit set aside part-way never closed.** A direction changed away from after something of it was heard
  left its thread with no *How it landed*, no questions and no closing note, for good. Such visits now close
  too, the curator told `exploration.setAside` (`continuity@2026-10-26.2`: what was heard counts; the rest is
  not left for a return). One set aside with nothing heard is still left alone. Within a week, a set-aside
  visit closes before the one that replaced it, so the kept one has the last word on the thread.
- **The thread's memory didn't know a skipped work was known already.** `digestThread` now carries `knewIt`
  on the recording and says "knew it already" beside it in `response.skipped` — read by the week's directions,
  a returning programme and every closing.
- **A question a thread left could start a second thread on the same ground.** *Ask for three directions from
  it* sent the question alone, so a direction from it was never marked as returning. The seed now names the
  thread (`seedFromThread`), so the curator can return there.

## 37. Spending less on the curator: low effort, and the check at half price (26 October 2026)

The API account hit its $5 monthly limit on 26 October. A review of every Claude call in the repo found the
curator's Sonnet jobs to be most of the spend, and on those, the writing rather than the reading: a programme
is long JSON, and adaptive thinking is billed as output at $10 a million tokens. Caching was not the leak — the
8% hit rate is what jobs that run days apart look like, since the listener context in each is new.

- **Directions and programmes run at `low` effort** (themes@2026-10-26.2, programme@2026-10-26.1), down from
  `medium`. Lower effort mostly means less thinking. Adopted on the owner's say-so without a side-by-side
  sweep; if directions or programmes thin out, put them back to `medium` in `prompts.js` and compare with
  `npm run check:curation`.
- **The curation check goes through the Message Batches API** (`curator/batchSender.ts`): every token at half
  price, the answers in minutes rather than seconds (at most 24 hours). The four profiles now run side by side,
  so each step's four requests go out as one batch; the report keeps their order. `CURATION_DIRECT=1` sends
  each request on its own, at full price, when the answer is wanted now. The app keeps the direct sender: a
  listener is waiting there.
- **Not done: caching the listener context for a retry.** Writing it to the cache costs a quarter extra on
  every first request, to save on the rare second one; it pays only above roughly one retry in four, and since
  the code mends what it can (#137) most programmes need none.
- **What Claude has cost moved to Settings → About**, split by model, dearest first ("Sonnet 5.5: about
  $1.20, 34 requests"), under the month's total. It used to be one line in the Claude card, where nobody
  looking for a cost would find it. Still this device only, at list prices; the Console has the bill.
- **And what it was for**, folded under the models: five primary categories — *Directions and programmes*
  (themes, programme, sketch), *Notes on the music* (explain, compare, companion, tags, define, portrait,
  season), *Further reading* (resources), *Concerts* (concert, prepare), *Learning your taste* (taste,
  continuity) — plus *Other* for key tests. Counted per job from 26 October (`long-listen:usage:ops`, its own
  key so the tally by model keeps its shape); what a month spent before then is reported apart as *not sorted*,
  so the parts add up to the total, and a month with nothing sorted says why instead of listing one lone line.
  `usage.test.ts` fails if a new job isn't filed under a category.
- **Last month, folded under this one** (*Last month, September 2026*): the same total, models and categories,
  shown only when that month spent something. This month stays first and in full; the app keeps twelve
  months on the device but shows these two.

## 38. The work put back after it runs on (26 October 2026)

Playing *Nocturnes* from the app, the player went on after *Sirènes* to *Jeux*, the next track of the album:
loaded, not playing. The app sends Spotify only the work's own tracks (`play`, `uris`), but a device — a TV
above all — carries on past them into the album, and no request can stop that loading. The guard
(`spotify/workGuard.ts`) caught it and paused, so it no longer plays (it once did); the player was left showing
music that isn't in the programme.

`putWorkBack` (`spotify/putBack.ts`) now follows the pause: the volume down to nothing, the work loaded at its
first movement, paused once the player is seen to have it (a pause sent before the play lands would leave it
playing silently), and only then the volume back as it was — in a `finally`, so a failed play can't leave the
device muted. Never on a device whose volume Spotify can't read or set: it stays paused on the other track,
as before. The note says which happened. The Spotify app's own *Autoplay* setting (Settings → Playback) is
what makes some devices carry on; turning it off there stops the run-on at its source.

## 39. A blank box in Android's recents, and transitions (28 October 2026)

**The box.** After *or open in Spotify*, Android's recent-apps card showed a tall black box over the link.
It was the link's `title` — a long hover tooltip ("Opens the first track in Spotify; the app stops it…").
Chrome on Android shows a `title` as a popup when the link is pressed; the link leaves for Spotify at once,
so the popup is still up as the page goes to the background, and the snapshot draws it as an empty box. The
three links that leave the app (*open in Spotify*, *Open the playlist*, the guide in the masthead) no longer
carry a `title`; the guide keeps its `aria-label`.

**Transitions.** Moving between sections already eased in (`.main`, `settle`); what felt harsh was what came
after and around it:

- *Coming back to the app.* `useNewVersion` reloads the page out of sight when a newer build is out — often,
  on a day of deploys — so returning meant a cold start: a white flash before the styles, the masthead
  popping in, "Gathering…", then the page snapping in. Now the paper (or the dark) is painted from the first
  frame by an inline style in `long-listen-react.html`, and the whole app comes up in one 520 ms fade
  (`.page`, `dawn`).
- *A page arriving.* What a screen shows once its data is read now eases in (`.main > *`, `arrive`, 360 ms)
  instead of snapping where "Gathering…" was — and "Gathering…" itself waits 350 ms before it appears, so a
  quick read never shows it.
- Opacity only, as with `settle`'s `backwards` fill: a transform left on a page would contain the programme's
  fixed contents rail. The masthead and the section bar stay still — only the page moves, a printed
  programme's turn rather than an app's slide. None of it under *reduce motion*.
- **Correction, 29 October.** The first-paint colours were written `html[data-theme=…]`, which outweighed
  palette.css's `html { background: var(--color-bg) }` — so in a light theme the listening view's dark shade
  (`data-listening`) never reached `<html>`, and wherever the page didn't cover, the paper showed through under
  the view's light text. They are now `:where(…)`, of no weight: they paint the first frame and give way the
  moment the app's styles load.


## 40. A count spelt as a word (29 October 2026)

The owner opened Scelsi's *Quattro pezzi su una nota sola*, proposed with Cambreling and the SWR orchestra, and
found nothing to play: "Spotify doesn't appear to carry this exact recording", and no stand-in. Spotify has no
Cambreling recording of the work, but it does have others: Hans Zender with the Bavarian Radio Symphony
Orchestra ("4 pezzi (su una nota sola)", *Musica Viva, Vol. 17*) and Tito Ceccherini with the RAI orchestra in
Turin. The stand-in (see "Spotify verification" above) is asked for by itself when a recording is missing, but
it chooses only from what `spotifyCandidates` finds. That search was too literal: "Quattro" never meets "4",
in Spotify's search or in the title comparison. So the list came back empty, and the app quietly gave up.

- **Counts read as figures** (`numerals` in `spotify/match.ts`): two to ten and twelve, in Italian, English,
  German, French and Spanish, on both sides of every title comparison. "Quattro pezzi" is "4 pezzi"; "Vier
  letzte Lieder" is "4 letzte Lieder". "One" is left out: un, uno and ein are as often articles.
- **Spotify is also searched with the figure**, only when the title counts in words: one more query for the
  match (`searchQueries`) and for the stand-in list (`spotifyCandidates`).
- **Another work of the same count stays apart.** Scelsi's *Quattro pezzi* for solo trumpet shares two words of
  six and is not taken. Ceccherini's recording is titled only "4 Pezzi", so it is not found either: the same
  short title is the trumpet set's, and the matcher can't tell them apart.
- `MATCHER_VERSION` is 7, so every recording an older matcher decided is looked at once more (on Spotify
  alone; the curator is asked again only for a stand-in, as before).

**The same evening, a stand-in that read badly.** Gielen's *Atmosphères* isn't on Spotify, so the curator chose
Nott and the Berlin Philharmonic, and that part worked. The block showed "Berlin Philharmonic" twice, though,
because the curator filled both orchestra and ensemble. Its "playing" was a sentence ("warm, velvety and fluid;
a rich blended orchestral sound in which…"), cut at its commas into tags that ran off the screen.
- `Credits` names an orchestra once: an ensemble whose distinctive words (`orchestraTokens`) are the orchestra's
  isn't listed again. Stored stand-ins read right without being asked for again.
- `Traits` keeps tags for a few words. A phrase (a part longer than three words, or one with `;` or `.`) is set
  as written beside its label, and a long tag wraps inside its pill.
- `compare@2026-10-29.1` asks for two to four comma-separated words, not a sentence, and names an orchestra
  once.

**And a near match that was another work.** Pärt's *Fratres*, proposed with Kremer, the Staatsorchester
Stuttgart and Russell Davies, was offered as "something close". Spotify had in fact found ECM's track *Cantus in
memoriam Benjamin Britten*, by that orchestra and conductor. Its album, "Tabula Rasa, Fratres, Cantus…", names
*Fratres*, and the album is allowed to speak for a track named only by its movement. Now it doesn't speak for a
track that names another work the album lists (`namesAnotherWork`, in `matchTrack` and `spotifyCandidates`).
The proposal itself looks mixed up: on that album *Fratres* is Kremer with Keith Jarrett, and Russell Davies
conducts the *Cantus*. Being found "not found", it gets a stand-in from what Spotify has. This rides on
`MATCHER_VERSION` 7, so the held near match is looked at again.

### The matching audit (29 October 2026)

Three misses in one evening led to a review of the whole path from the curator's proposal to a track that plays.
Each failure class below now has a regression case in `spotify/match.audit.test.ts`, written with Spotify's own
billing.

- **Names under another transliteration.** The composer must be credited, so "Rachmaninov" proposed and
  "Rachmaninoff" credited was simply not found. Performers had the same problem (Oistrakh / Oistrach). `nameKey`
  (`domain/identity.js`) gives one spelling across the usual Latin transliterations: Tchaikovsky / Tschaikowsky /
  Čajkovskij, Shostakovich / Schostakowitsch, Prokofiev / Prokofjew, Khachaturian / Chatschaturjan, Scriabin /
  Skrjabin, Schoenberg / Schönberg, Rozhdestvensky / Roschdestwenski. It is used by the matcher and by the
  stand-in check (`onCandidateList`).
- **Orchestras.** German compounds come apart ("Gewandhausorchester", "Staatsorchester", Dutch
  "Concertgebouworkest"), and other languages read as English ("Symphonieorchester des Bayerischen Rundfunks",
  "Česká filharmonie", "Wiener Symphoniker", "Alban Berg Quartett"). "Royal" no longer has to be billed. A bug the
  other way: "London Symphony" and "London Philharmonic" both came down to "london", so either passed for the
  other (Vienna, the BBC and Radio France likewise). The kind of orchestra now stays in its name (`orchestraTokens`).
- **Titles in other languages.** DG bills "Klavierkonzert Nr. 5 Es-Dur", Erato "Quatuor à cordes en sol mineur",
  Bartók's is "Konzert für Orchester". Genre words, instruments and German compounds read as one English word on
  both sides. Small words ("and" / "&", "for" / "für") no longer count against a title.
- **Keys** (`keyOf`, in English, German, French and Italian). A work in another key is another work: Mozart's
  "Piano Concerto in D minor" isn't No. 26 in D major. A title that is only a genre and a key ("Symphony in C")
  isn't a work of another name ("Symphony in Three Movements"). On an album, another key also ends the run of a work.
- **A movement after " - ".** Older and budget releases bill "Symphony No. 7 in A Major, Op. 92 - 2. Allegretto".
  The "2" passed for Symphony No. 2. A numbered movement after a dash or slash is now the movement, as after a colon.
  The break is the first separator a numbered movement follows, so a dash inside a movement's own name ("I. Adagio -
  Moderato") stays in the movement.
- **Excerpts.** A run that begins past the first movement (the Adagietto alone on a compilation) is passed over,
  unless the proposal is that movement.
  Verification reads the next best album, up to four, instead of linking one movement as the symphony.
- **The stand-in's album.** The stand-in is chosen from a search by composer and title. Verification now ends with
  that same search, so the recording the curator chose is found even when the performer-led searches miss it.
- **The proposal.** `programme@2026-10-29.1` asks for titles as recordings bill them: numbered works in English
  with number and key, titled works in the composer's own language, and the catalogue number whenever there is
  one. It asks for every performer as their recordings credit them, never performers combined from two
  recordings on one album (the Fratres mix-up).

Still out of reach, and said here so nobody is surprised: a titled work translated in the proposal but not on
Spotify ("Prelude to the Afternoon of a Faun" against "Prélude à l'après-midi d'un faune") with no catalogue number
on either side. Both the prompt change and the catalogue number are meant to make that rare.

## 41. The stand-in in front (29 October 2026)

When Spotify doesn't carry the curator's recording and a stand-in plays in its place, the page gave the missing
recording the full treatment: its credits, "the playing" as tags, a Spotify search, a long note and "Why this
recording". The stand-in that actually plays came second, its playing sometimes a sentence. The owner asked for the
reverse: the missing recording kept sparse, attention on the one proposed instead.

- The curator's recording steps back to one line, set close to the stand-in below it: "The curator's choice, Michael Gielen · SWR Sinfonieorchester
  Baden-Baden, isn't on Spotify". There are no tags, search or note. Its "Why this
  recording" is hidden while the stand-in plays; the stand-in's own framing and "Listen for" speak instead.
- The stand-in's "The playing" is tags. A character the curator wrote as a sentence gives its short opening words as
  tags ("Warm, velvety and fluid; a rich…" → warm · velvety and fluid, `traitsOf`). Only a sentence with no short
  opening is set as written. `compare@2026-10-29.1` asks for the words outright.
- With no stand-in yet (or none to be had), the curator's recording keeps its tags and
  "Ask for one that's on Spotify". It no longer offers "Look for it on Spotify": the matcher searches Spotify more
  thoroughly than a person would, so a hand search rarely finds what it missed. The link stays only while Spotify
  isn't connected, when it is the one way in.
- Also in this change: the masthead's week line has a row of its own and never wraps (PR #213).

## 42. A work in parts (29 October 2026)

A work in a programme ran as one long column: the title box, the notes, the recording with its buttons and
"Why this recording", "Listen for", then the listener's own folds. The owner asked for the parts to be easier to
spot, lightly, in both themes. They chose variant A of three mock-ups (A, hairlines and a small heading; B, the
recording on a card; C, a rail down each part).

- Four parts under the title box: **The work** (the notes, any revisit reason), **The recording** (performers,
  the playing, album, Play, Listen along, a stand-in, "Why this recording"), **Listen for**, **Yours** (your
  listening, more context, another perspective).
- Each opens with a small uppercase heading in the faint colour, with a 5px accent point, and every part but the
  first with a hairline in `--color-border` (`.workPart`, `.partHead`). The colours are the palette's own, so light,
  dark and the listening shades all hold.
- The recording's own "Recommended recording" label gives way to the part's heading (`RecordingBlock label={null}`).
  The stand-in keeps "On Spotify instead", since it is a second recording within the part.

**A collision, and labels too small (30 October 2026).** The part headings above took the class name `partHead`,
which the programme's section headings ("I · Start here") already carried. The section headings shrank to 12px
uppercase with an accent dot. The part headings are now `.workPartHead`, and the section headings are as they were.
A sweep of the programme page for small text found the 14px labels set in small capitals (`.eyebrow`, `.h3`,
`.label`, `.twistyLabel`, `.traitsLabel`, `.roComposer`): their letters come out about 10px tall. They are now 16px
(`--text-base`). The part headings are 14px, in the muted colour.

**One "Listen for" (1 November 2026).** A stand-in printed its own "Listen for" (the one thing the curator wrote
for that recording) inside its block, just above the work's "Listen for" part: two headings, one under the other,
on Lontano. There is one heading now. The stand-in's line shows only when the work has no list of its own
("In this recording: …"): written for the same music, it said again what the list already says, in other words.

## 43. Words on tap, kept in the app (9 November 2026)

The underlined terms come from a closed list (`domain/glossary.ts`). Each first tap asked the curator (Haiku) for
two lines, kept them per term on that device, and asked again on any other device or after a fresh start. The
terms don't change, so the owner asked for the definitions to be in the app.

- `domain/glossaryDefinitions.ts` holds an English definition for every term on the list: what it is and how to hear
  it, in two sentences and about forty words at most, as the `define` prompt asked. `journey.definition` and
  `journey.define` return it first; the curator isn't called for an English term.
- Romanian keeps the old way: asked once per term and kept (`term:ro:<term>`).
- `glossaryDefinitions.test.ts` fails when a term is added to the list without a definition, when a definition has
  no term, or when one runs past two sentences or forty-five words.
- What is underlined, and when (still only with a curator key), is unchanged.

**The dictionary (9 November 2026).** A masthead icon left of the guide (a book with an A, lucide `BookA`) opens
`#/words` (`screens/Words.tsx`): the words of orchestral music, A to Z, set as the Journal sets its weeks, with the
letter in the margin and a hairline down to the next. It holds every underlined term and about a hundred plain words
the notes never underline (`domain/dictionary.ts`): the instruments and the people on the stage, the basics of a
score, forms such as symphony and opera, and the periods. A search box matches a term or what it does ("bow",
"slow"), with accents and case set aside. Two rows of chips: the first works like the Library's views, with
**Everything · In your notes · This week**. "This week" holds the terms this week's programmes underline, read from
the programmes kept on the device, with their count on the chip. The second narrows to one kind. Underlined terms carry the same dotted line here
as in the notes. Everything is in the app, so the page opens at once, offline too. `dictionary.test.ts` keeps every
word unique, defined and within two sentences.

**The dictionary, audited (9 November 2026).**
- A way back at the top, as on a composer's or performer's page (`BackLink`, following the trail; This week by
  default). The dictionary is looked things up in mid-reading.
- The search and both chip rows are kept for the tab (`useKept`), as the Library keeps its own: back from a
  programme, the page is as it was left.
- A count ("238 words", "12 of 238 words") and an A to Z index under it, offering only the letters the page now holds.
- Cross-references: a specialist word named in another's definition ("the first section of sonata form") is
  underlined as in the notes, and a tap goes to its own entry. Whatever would hide it is cleared first, the jump is
  instant, and the entry takes a brief wash of the accent. Plain words ("key", "bar", "theme") aren't linked.
- Typography: the definitions used straight quotes and apostrophes; they now use the app's curly ones.
- Checked and left as is: on the narrowest phones (320px) with the "back to the work" icon showing, the four
  masthead icons wrap the app's name onto three lines. Nothing overlaps, and it stays on one line from about 400px.

**One entry a thing (10 November 2026).** The dictionary listed the cor anglais and the english horn as two words
with the same definition. Seven pairs on the list are one thing under two names: cor anglais / english horn, sonata
form / sonata-allegro, symphonic poem / tone poem, continuo / basso continuo, diminuendo / decrescendo, atonal /
atonality, canon / canonic. Mute and con sordino make an eighth.
- `ALIASES` (`glossaryDefinitions.ts`) maps each second name to its word, and the second name has no definition of
  its own. A tap on either name in the notes shows the same lines (`bakedDefinition`).
- The dictionary lists the thing once with "also english horn". A search by either name finds it, and a
  cross-reference by either name leads to it.
- Polyphony's definition read like counterpoint's, and concertino's and ripieno's echoed each other. All three are
  reworded to say what sets them apart.
- `dictionary.test.ts` now fails when two definitions share more than 60% of their content words, or when a name
  stands twice.

**The masthead's name on one line (10 November 2026).** With four icons (the way back to the work playing among
them), "The Long Listen" wrapped onto two lines on the owner's phone. The icons are now 40px with no gap between
them. The name never wraps, and steps down from 1.35rem only where a phone is too narrow for it and the icons
together (`clamp(1.05rem, (100cqi − 10.5rem) / 7.9, 1.35rem)`): full size from about 393px, 20px at 360px, 17px at
320px.

**Fewer chips (10 November 2026).** Eleven chips on three rows were too many. The dictionary now has one row of four:
**Orchestra · Forms · Markings · Harmony** (`FILTERS` in `domain/dictionary.ts`, each a shelf of one or two kinds:
the orchestra with performance, forms with how a piece is built). None is lit at first; the lit one, tapped again,
shows every word, so there is no "All". *In your notes*, *This week* and *The basics* are gone, and so is the kind
named beside each entry. The basics and the periods sit under no shelf. The row shares its width evenly
(`.shelfRow`) and holds on one line from 320px, and from 360px with text at 120%. Underlined words keep their
dotted line.

**Weeks counted from the journey (10 November 2026).** The masthead and the Journal's margin said "Week 46", the
calendar's ISO week. They now count from the journey's first week: the earliest week record kept is Week 1
(`firstWeekKey`, `journeyWeekNumber` in `domain/week.ts`), across the new year too. A listener with no week yet is in
Week 1. A Journal week before the journey began (a concert entered from earlier) shows its dates and no number. The
ISO key (`2026-W46`) stays as the storage key, and in the Notion mirror's Week column.

**A stand-in's line is about the stand-in (13 November 2026).** A stand-in is made by the *compare* job, so its
one-line framing compared it with the curator's recording ("the two recordings disagree about…") while only the
stand-in could be heard. With `mustBeOnSpotify` the prompt (`compare@2026-11-13.1`) now asks for one sentence about
the recording that plays, never set against the other, and that line is kept as `standInNote`. The stand-in shows
`standInNote` only; an older stand-in, whose framing compares, shows no line. Its character words and its thing to
listen for still say what it is.

**An album carrying on for several tracks (18 November 2026).** *The Rite of Spring*, played from the app on the
TV, went on into all of *The Firebird* that follows it on the disc. The page slept through the end and woke to
Firebird VI. The guard's run-on test (`ranOn`) asks whether what plays began when the work ended; Firebird VI
began a quarter of an hour later, so the guard took it for the listener's choice and let go. `NowPlaying` now
carries the track's `albumId`, and `carriedOnInAlbum` (`spotify/workGuard.ts`) counts as a run-on any later track
of the work's own album, begun after the work should have ended and within 45 minutes of it. Another album, a
skip before the end, or a track hours later is still the listener's. The guard can only act when the page reads
the player: with the phone asleep and the tab frozen, the stop comes when the app is next opened. Spotify's
*Autoplay* off (Settings → Playback, on the phone and the TV) stops it at the source.

**A composer billed with the orchestrator (19 November 2026).** The Ateneu billed the opening of a concert as
"Modest Mussorgsky / Dmitri Shostakovich — Prelude to Khovanshchina", and *Hear it again on Spotify* found
nothing. Spotify has many recordings, but `surname()` took the last word of the whole billing, Shostakovich.
Spotify was searched for "Shostakovich Prelude to Khovanshchina", and every recording crediting only Mussorgsky
failed the composer check. In "A / B" the composer is A now (`domain/identity.js`), for search, the credit check
and the name shown in a query. `MATCHER_VERSION` 8 lets a programme recording turned away the same way be looked
for again.

**One hall, one name (19 November 2026).** All concerts showed the Ateneu twice: "Ateneul Român, Sala Mare" for a
concert read from a programme, "The Ateneu" for one from Live in Bucharest ("Filarmonica George Enescu").
`venueShort` (`live/live.ts`) now knows the Ateneu by any of its names (the Philharmonic's, "Ateneul Român",
"Romanian Athenaeum", "the Ateneu"), and Sala Radio with a studio after it. `venueTitle` gives the same name to begin
a line. Every place a concert's venue is shown uses them: All concerts and the Journal, a concert's page and its tab
title, the Library's "heard live", the Notebook and the listening view. The stored venue is unchanged.

**An orchestration, a choice of pieces, and a stand-in that also failed (28 November 2026).** "Gymnopédies Nos. 1 and
3 (orchestrated by Claude Debussy)", Dutoit and Montreal, wasn't found. Its stand-in was Aldo Ciccolini at the piano,
which wasn't found either, and Listen along was offered with nothing to play. Spotify has the orchestration several
times (Plasson, Kaltenbach, Lenard, Sado).
- **A choice of pieces from a set** (`selectionOf`, `setTitle`, `spotify/match.ts`): "Nos. 1 and 3" is searched
  and matched as the set ("Gymnopédies"). `workTracks` takes the chosen pieces from the set's tracks around the
  match, in order.
- **An arrangement named in the title** (`arrangerOf`, `arrangementFits`): searched with the arranger ("Satie
  Gymnopédies Debussy"). A track fits when it names the arranger in its title, album or credits. A track naming
  another hand ("Orch. Ducros") never fits. An orchestration with no arranger named fits only when an orchestra
  plays it, as Pictures at an Exhibition is often billed without Ravel. Stand-in candidates follow the same rule,
  and the arranger is not listed as a performer. The compare prompt (`compare@2026-11-28.1`) asks for the same
  arrangement and the same pieces. `MATCHER_VERSION` 9.
- **A stand-in Spotify couldn't match is replaced**: the programme page asks for another by itself, from
  Spotify's candidates, with the failed one now "already heard". At most three stand-ins a work
  (`Comparison.standInTries`).
- **Listen along waits for a recording to follow**: with Spotify connected and nothing playable (neither the
  curator's recording nor a stand-in confirmed), it isn't offered. Without Spotify connected it stays, for the
  notes and questions.

**What nine weeks showed (2 December 2026).** I read the Notion mirror: eleven programmes, 105 rows in Works &
recordings, and the taste page. Four fixes came out of it.
- **Two syncs at once made two rows.** Central Park in the Dark and Lontano's stand-in each had a pair of rows
  made seconds apart: two syncs (the start of a visit, the connection's return, Settings' button) each found no
  row and made one. `syncToNotion` now runs one sync at a time. A sync asked for during another waits for it, then
  runs. Across tabs this goes through Web Locks where the browser has them.
- **Stand-in rows left behind.** Ciccolini stayed "On Spotify instead" next to the Dutoit Gymnopédies that was
  heard. A stand-in that was never played is no longer written once the curator's recording is confirmed. A
  `recording:` row the journey no longer holds, with nothing played or said of it, goes to Notion's trash the way
  a removed concert's row does. A replaced stand-in's row is one of these.
- **Names a last word gets wrong** (`displaySurname`). The Journal said "Williams — Symphony No. 6", and had two
  "Adams" (Become Ocean and Harmonielehre). Now: Vaughan Williams, Lloyd Webber, John Luther Adams, and Bach's
  sons by their initials.
- **Still to hear** (a Library view): about a third of each week's works were never begun (35 of 105 rows), and
  nothing gathered them once the week turned. The view lists the works offered and not begun, latest first.

**Seven changes from nine weeks of listening (2 December 2026).** Chosen by the owner from the read of the Notion
mirror (above), built, audited, and fixed after the audit.
- **Playable from the start** (`spotify/standInPass.ts`). Once a programme's recordings are looked up, each one
  Spotify lacks gets a stand-in at once, chosen from Spotify's own candidates. Before, a stand-in came only when
  that work came into view on the page. A stand-in Spotify can't match either is replaced, up to three in all.
  `replaceOf` makes sure only the stand-in that was seen lost is replaced. A work Spotify has nothing of, or one
  whose answer never validates, is noted per matcher version and not paid for again. A failure in passing stops
  the pass. One pass runs per programme. It runs only for this week's music (not set aside), never while browsing
  the archive, and each work shows "Finding a recording…" while its stand-in is looked for. The programme prompt
  (`programme@2026-12-02.1`) also asks for recordings in print and streaming.
- **If there's time** (`domain/pace.ts`). A week keeps its seven to ten works. The last few, past what the
  listener usually reaches (the median of earlier weeks' own programmes, not set aside, once there are three), are
  marked "if there's time" in the running order and under the work's title. At most three are marked, and never
  on a sitting or "more of this theme".
- **Still waiting** (`domain/leftovers.ts`, `components/StillWaitingLine.tsx`). On This week, one line: works
  from earlier weeks never begun, the latest by name and without a number. It links to the Library's *Still to
  hear*, which with the week given gathers the same works. A work brought back this week isn't waiting. The weekly
  programme's curator sees up to six as `stillWaiting` and may bring back one, with a revisitReason that says it
  waited.
- **Evenings and voices.** A sitting keeps out what the taste profile is wary of (sung words, choral writing)
  unless the request asks for it.
- **Spoken notes and quick phrases** (`components/dictation.ts`). "What stayed with you?" has *Speak it* where the
  browser can recognise speech, and one-tap phrases (the build-up, the colour, the stillness, the brass, the
  strings, too long, too dark, hard to follow). The microphone stops when the note is kept or the fold closed.
  Phrases join with a comma, or start a new sentence after a full stop.
- **How you listen** (`domain/habits.ts`). Read from this device's listening history once there are eight
  listening days: the usual days, when listening begins, and how often a work begun is finished, under forty
  minutes and over. All in words, never figures. An evening that runs past midnight is one day, the evening's.
  Shown in the Notebook. Never written to Notion, nor given to the curator (since 10 December 2026; the prompt's
  paragraph on it went on 24 December, §45).
- The audit (`/code-review`, high) found ten issues: an open microphone after saving, one failing stand-in
  blocking the rest, two passes racing, a lost waiting line, set-aside weeks lowering the pace, midnight splitting
  a day, a work brought back counted as waiting, habits reaching a sitting, stand-ins paid for when browsing old
  programmes, and a doubled comma. All are fixed and tested.

**A set under one title, and a soloist who directs (2 December 2026).** Two fixes from the first days of week 49.
- *The Four Seasons* played only Winter (three movements, "c. 9′"). Spotify titles each track "Vivaldi: The Four
  Seasons, Violin Concerto in F Minor, Op. 8 No. 4, RV 297 'Winter': I. Allegro non molto". `workTracks` ended
  the work at the next concerto's different RV number and key. When the proposal names a set (no key, and a
  title that isn't genre words alone), the run now crosses those differences across every track that carries
  the set's title. It still stops at the next work and at any number the proposal rules out. A catalogue listed
  under one scheme ("RV 269, 315, 293, 297") is all of its numbers, never a year. Each movement of such a run
  names its work: "I. Allegro — Spring" (`movementTitles`). `MATCHER_VERSION` 10 looks again at what was matched
  before.
- *Trevor Pinnock · Trevor Pinnock*. Pinnock directs The English Concert from the harpsichord, and the recording
  credits him as conductor and as soloist. A soloist who is also the conductor is named once, "harpsichord and
  director" (`Credits.tsx`, `creditLine`).
- **Further reading under its work.** The links at the end of a programme read as a list of titles from four
  publications, with no way to tell which article went with which work. They are now set under the work each one
  is about, in running order: the composer as a label, the title in the display face (a tap goes back up to the
  work), then its links, each led by what it is (Read, Listen, Watch). A link is placed by what the curator said
  it serves (`relatesTo`) and by its own title (`domain/resourceWorks.ts`). The composer's name alone is enough
  only when the week has a single work of theirs. A link about the week's idea, or one that can't be placed,
  goes under *The week as a whole*.
- **Who does what, in the listening view.** Listen along named its performers bare ("Nigel Kennedy · English
  Chamber Orchestra"). It now sets each with its role, as the programme does: "Nigel Kennedy *violin* · English
  Chamber Orchestra", "Trevor Pinnock *harpsichord and director* · The English Concert" (`PerformerLine roles`).
- **Every programme looked at again when the matcher changes** (`verifyEverything`). After a matcher change, only
  a programme that was opened had its recordings looked at again, so The Four Seasons would have stayed one
  concerto in the Library and the Journal. Now, with Spotify connected, every programme's recordings are looked at
  in the background, newest week first, two at a time. It stops at a sign-in, connection or rate-limit problem and
  carries on next time. Once nothing is left, it is noted (`sweep:<MATCHER_VERSION>`) and not run again until the
  matcher changes.

**Closing release five (2 December 2026).** The owner's last asks for the release, and an audit of the day.
- **The way on from a work** (roadmap 1). At the foot of each work, *Previous work* and *Next work*, each with the
  work's title, as short jumps along the one page; after the last work, *Where next ↓*. Works hidden as skipped are
  passed over. The jump puts the keyboard on the work's title, not back at the top. Under *Yours*, while there is
  listening to begin or return to, *Begin listening →* (or *Back to listening →*) opens Listen along, where the
  reading ends rather than back up at the recording; only where Listen along itself is offered.
- **Listen along, laid out as a guide** (roadmap 2). The album at the top (96px; not in *Just the music*). Under
  the player, the movement sounding — or paused on, or where it was left — set off under an accent rule: *Now
  playing*, its numeral and title, the hairline and clock, the companion's note, what to listen for in it, and
  *Ask about this movement ↓*, which takes the cursor to the question box (the movement goes with the question,
  as before). The list below keeps every movement; the one in the block is marked there by name only. In *Just
  the music*, once a movement sounds, the block is all there is, with "then III. …" beneath it. A new movement
  brings the block back into view, only as far as needed. Nothing new is read from Spotify.
  *Afterwards (3 December):* with Spotify connected, a movement's note opens only as the music reaches it (or
  where it was left), as before 23 October, and what to listen for in it folds the same way (this undoes the
  QoL pass's "always visible"). Before Play the list is each movement's line and length; the movement sounding
  opens in the block above. Without Spotify every note and point still stands, since nothing would ever open
  them. A work's points that aren't tied to a movement ("Listen for", "throughout") stay where they were.
  The question box is named for what goes with the question: *Ask about this movement* while one is sounding or
  paused on (the movement is sent with it), *Ask about this work* otherwise; the block's *Ask about this movement ↓*
  shows only then, so it lands on a box of the same name. It had read "Ask about this" beside the block's link,
  two names for one box, and the link showed where the listening was left, when no movement goes with the question.
- **A microphone in every text box** (`components/Dictated.tsx`). Every box for prose — the note on how a work
  landed, the question in Listen along, the mood for three others, the wish and note in the Notebook, *What
  would be closer?*, a sitting's request, *More of this theme* and new directions, Shape next week's wish and
  nudges, a concert's *How was it?* — can be spoken into. One microphone, in the same place in each: inside the
  box's border, top right, centred in a one-line box and level with the first line in a taller one, clear of the
  resize grip. While it listens the button fills and the box's border takes the accent. What is said is added
  after what is there and kept to the box's length. One microphone on the page at a time: starting another
  ends the first. It stops when the box is disabled (a request on its way) or leaves the page. Not on search
  boxes or a concert's names and dates, which are lookups and fields, not prose. Where the browser can't hear,
  no microphone. The note's own *Speak it* chip went into the box with the rest; its quick phrases stay.
- **The audit.** Today's changes read again. One defect: the background sweep (`verifyEverything`) carried on to
  every older programme after Spotify had throttled or signed out, each failing again; it now stops at the first
  such problem, as a programme's own pass does, and starts fifteen seconds after the app so the week opened is
  looked up first. Also: every jump the page makes by itself (the running order, Where next, a new movement)
  now honours the device's reduced-motion setting (`app/motion.ts`); at 200% zoom the playing bar's next button
  wraps instead of running off the screen.
- **A work no longer runs into its album neighbour (6 December 2026, matcher 11).** Boulez's DG coupling played
  Berg's Chamber Concerto as the first half of *Dumbarton Oaks*: six movements, "c. 45′", "movement 4 of 6". The
  curator's "Concerto in E-flat \"Dumbarton Oaks\"" leaves only "concerto" once its key and nickname are set aside,
  and Berg's "Chamber Concerto" is a concerto too, with no key to contradict. `workTracks` now ends a run at a
  neighbour billed under another credited composer ("Berg: …", or a track crediting a composer the album bills by
  name and not this one), at one without the nickname the proposal gives, at another title when the proposal's is
  only a genre and a key, and where the numbering starts over (another work, or the same one played again) —
  except in a work in parts or a set the proposal names. `matchTrack` never takes a track billed under another
  composer, so Berg's first movement can't be the match either. Every match is looked at once more; one the
  listener confirmed keeps its album and has its run read again within it (`rereadRun`), its listening kept. A
  place left in a run that changes is let go (it is keyed by the run's ids), and the programme's playlist follows
  on the next save. Tests: `spotify/coupling.test.ts`, the coupling billed four ways.

- **The programme is the way on (8 December 2026, the owner's word).** The app is a printed programme, read by
  scrolling; shortcuts that take the reader past it work against that. Gone: *Play next: … →* (or *Next: …*) and
  the second "← <programme>" at the foot of the listening view, with the wish that started the next work on
  arrival; *Previous work* / *Next work* / *Where next ↓* at the foot of each work on the programme (roadmap 1's
  first half, reversed); *Begin listening →* / *Back to listening →* under *Yours*; the running order's *Where
  next ↓*. What stays: one "← <programme>" at the top of each screen; *Listen along* under the Play; the running
  order and the pinned running head, a booklet's contents and its page head; the masthead's way back to the
  work playing (§28). After a work, the next is chosen on the programme: back up, then on.
- **A rule, and a line that measures (9 December 2026, the owner's choice).** The accent rule over *Now playing* is
  now the back link's rule in a mirror (`.nowRule`): the line comes in from the left to a diamond at the right. The
  movement's progress line is no longer accent-coloured: it is drawn in the text's ink, 3px (`.moveTrack`). It
  carried a knob at the place reached for a day; see "One dot", below.
- **The soloist is the recording; credits follow what plays (9 December 2026, matcher 12).** The curator proposed
  Sarah Chang's *Symphonie espagnole* with Dutoit and Montréal, a pairing on no record (hers is with the
  Concertgebouw); Spotify had Joshua Bell's with Dutoit and Montréal, it was held as close, confirmed, and then
  shown and written about as Chang's. Now: in `matchTrack` a work with a named soloist leads with the soloist, and
  a track without every named soloist is never close (`searchQueries` searches by the soloist first). Once a
  recording is confirmed, the programme and the listening view name its performers as Spotify credits them
  (`asCredited`, `playedBy`): a performer Spotify credits another in place of is replaced in that role when it is
  the only one of its kind left, else Spotify's names stand without a role; one it credits no one for stays. One
  line says it ("The curator proposed Sarah Chang; Spotify credits Joshua Bell."). The movement notes are written
  for those performers (`companion` keeps the credit it wrote for, and writes again when it changes; notes kept
  before were written for the curator's). The programme's own prose is left as written. *Superseded on 10 December
  2026: the notes no longer see Spotify's credits; see "Nothing from Spotify goes to the curator", below.*
- **One dot (9 December 2026, the owner's word).** The back link's rule and the mirrored one over *Now playing* lose
  their diamonds, and the progress line its knob: the only dot on the listening view is the one by "Playing on".
  The progress line stays in ink.
- **Nothing from Spotify goes to the curator (10 December 2026, the owner's decision).** Spotify's Developer Terms
  (updated 8 December 2026) and Developer Policy (in force for existing apps from 7 January 2027) forbid putting
  Spotify Content "into a machine learning or AI model" (Policy III.14, Terms IV.2.1), and the Terms define Spotify
  Content to include metadata and user data. Spotify has not said whether a prompt at run time counts; one developer
  reports an Extended Quota refusal on this clause for an app that only prompted a model. The owner chose to comply.
  What changed:
  - *The movement notes* (`companion@2026-12-10.1`). The curator is sent the composer, the work and the curator's
    own performers, never the album's track titles or Spotify's credits. It writes each movement as the score
    divides it (numeral, title, note), and code lays the notes under the tracks (`curation/companionNotes.ts`):
    by the numeral a track's title carries, else by the movement's title in it, else in order when the counts
    agree; otherwise a track goes without a note rather than taking a wrong one. When Spotify credits other
    performers than the curator's, code sees it and the curator is asked for notes about the music alone, with no
    names (the Chang/Bell case). What was written is kept, so a recording re-matched to another album is laid out
    again with no call. Notes kept from before stand where Spotify credits the curator's performers.
  - *"Listen for", tied to movements* (`tags@2026-12-10.1`): no longer sent the track titles.
  - *A question while listening* (`explain@2026-12-10.1`): the curator is told the movement's numeral and the
    curator's performers (none when Spotify credits others), never the track title or Spotify's names. The answer
    still shows under the movement's name.
  - *Stand-ins* (`compare@2026-12-10.1`). The curator no longer chooses from Spotify's candidate list. It names the
    recording it is confident Spotify carries and four more, ranked; a stand-in Spotify can't match is replaced by
    the next on the list with no call, then by a fresh list told every one tried, up to ten in all
    (`MAX_STAND_INS`). Spotify is still searched in code first, so a work it has nothing of costs no call.
  Spotify's data still drives everything done in code: matching, credits, "The curator proposed …", playback.
  Tests: `curation/companionNotes.test.ts`, the companion and stand-in cases in `curation/journey.test.ts`,
  `spotify/standInPass.test.ts`, `curator/validate.test.js`, `curator/curator.test.js`.
- **Your own listening, Spotify's mark, no track links in Notion (10 December 2026, the owner's decision).** The
  Terms count user data, a listening history included, as Spotify Content. The curator now reads only the
  listener's own marks (heard, skipped) and reactions, a reaction to a recording counting as its hearing
  (`curation/ownListening.ts`): in the week's context, thread digests, closing notes, the season review and a
  concert's preparation. What Spotify's history or player saw stays on screen, in the app, and in the Notebook's
  habits, which are shown only to the listener (none reach the curator, §45). How much of a long work is finished, the curator reads from the works marked heard or skipped. Spotify's
  icon, its own white or black file, unaltered, at 21px (`components/SpotifyMark.tsx`, `--spotify-mark`), stands by
  the album on the programme and the listening view, linking to the album, and heads a concert's list of Spotify
  recordings, as Policy II.4 and the Design Guidelines ask; covers round at 4px. The Notion mirror no longer writes a
  Spotify track link, and clears the ones it wrote (Policy III.9).
- **A sitting for tonight, expanded (10 December 2026, the owner's ask).** The card now offers starting points (four
  moods, and from the listener's own record: the latest work still waiting, a composer loved in the last fortnight, a
  concert they're going to within the week; `journey.sittingStarts`), a shape for the evening (free, a concert, one
  great work, one composer young and old, one work two ways) and three lengths (45 minutes, an hour, two hours — "a whole
  evening" was offered and taken out the same day; `domain/sittings.ts`, `Sitting.minutes`, with `hours` kept for older records). The curator first pitches
  three evenings (`evenings@2026-12-10.2`, Haiku: a title, a line and a shape each); the one chosen is written under
  its title (`sitting.chosen`), or one is made straight away. "One work, two ways" turns pairs on for that evening.
  A sitting's programme ends on a closing note (`closingNote`, `programme@2026-12-10.2`; dropped from any other
  programme), and its running order takes a start time ("Begins at", kept on the device): each work gets its clock
  time from the recordings' lengths, and a concert-shaped evening an interval of 20 minutes before its last part,
  in the running order and on the page.
- **Spotify's details are read again after a month (10 December 2026).** `spotify/refresh.ts` reads a recording's
  album and tracks again by the ids held, once its details are more than 30 days old (`refreshedAt`), 40 a start,
  after the background sweep; an album or track Spotify no longer has drops the details and the recording is looked
  for afresh. Albums no recording points at are let go. Developer Terms IV.3.
  The card names each of its rows (Start from, The shape of the evening, How long you have, Where it stands, Ask the
  curator, Three evenings) and says under each way of asking what it does.
  Since the same day its rows are the design system's `ChoiceGroup`/`ChoiceChips`/`HintedAction` (src/ds/README.md,
  "Choices"); the app's other chip rows follow through REFACTOR_BACKLOG R-063.
- **Where next, with starting points (10 December 2026, the owner's ask).** *More of this theme* starts from chips
  taken from the programme (further into each of its composers, what came before, what came after, a contrast) and
  asks for a shorter set or a whole one (`extension.size: 'full'`, `programme@2026-12-10.3`). *A different direction*
  shows each offered direction's form, starts its three new from the week's moods, and now holds *Left open* (one
  fold, not two). *How it landed* opens by itself once most of the week is heard and nothing has been said of it.
  *A wish for next week* is written there (`components/WishForNextWeek.tsx`, the same preference as the Notebook's),
  not behind a link. A sitting ends with *Another evening*: its card, with "another like this one" (taking the
  evening's shape and length) and "the opposite of this one" among the starting points. Chip words live in
  `components/chipWords.ts`.
- **24-hour review (10 December 2026).** Saving the wish under Where next now clears the Notebook's unsent draft of
  it, which could otherwise overwrite the saved wish later. Evening ideas pitched in an earlier week are no longer
  shown (they're kept with their week key). A sitting's closing note now reaches the Notion mirror, after the
  sections, in italics.
- **Evenings off the record (11 December 2026, the owner's ask).** A sitting can be kept off the record, for music
  outside the journal (a composer at its edge, another genre). It is chosen on the sitting card, a switch of its own
  that starts off for every evening (never a setting), and is always an evening of its own. Nothing heard or said of
  it reaches the curator: not the taste reading, the listening it is told of, what is still waiting, already
  programmed, the thread digests, the starting points or the season (`domain/offRecord.ts`; `ownListeningOf` and
  `feedbackOnRecordOf` in `curation/ownListening.ts`). The programme says so at its top, in the accent, with "Put it on
  the record"; an evening of its own offers "Keep it off the record". Put back on, what was said is read then, as new;
  what the curator read while it was on the record stays read. Only beside a week's programme: without one, the
  evening would become the week's and begin its thread.
- **An evening may be one composer (11 December 2026).** The week's rule of two works a composer was also applied to
  sittings after the curator wrote them, so "an hour of Jóhann Jóhannsson" came back as two short pieces, nine
  minutes, its main section dropped without a word. An evening is now held only to its length (`enforceVariety`'s
  `evening`); the week keeps the rule.
- **An evening's clock, whole (11 December 2026, the owner's ask).** With *Begins at* set, every work has its time,
  in the running order and on its own heading, and the evening its end ("Ends about 21:54") under the last work, as a
  printed programme gives them. Until Spotify gives a recording's length, the work's usual one is used: the curator
  now gives it per work (`minutes`, `programme@2026-12-11.1`, kept as `usualMinutes`), shown "c." and said once at
  the end. While one of the evening's works is playing, it and the rest are timed from where the music is
  (`startTimes`'s `anchor`). A one-work evening has its running order too, so it can be timed; *Now* sets the start
  to the next five minutes. Evenings written before have no usual lengths: their times stop at the first recording
  Spotify hasn't confirmed, and say so.
- **Rooms: the main hall and the side room (11 December 2026, the owner's ask; roadmap items 32–36).** A second
  room inside the app for composed music outside the concert hall: art film scores, post-minimal and ambient music,
  electronics-tinged music close to classical. The switch under the masthead reads *Main hall | Side room* (the tab
  called *Journal* stays a tab); the choice is kept on the device (`long-listen:room`, `app/room.ts`).
  - **One journey per room, kept apart.** Each room has its own IndexedDB database (`long-listen` for the main hall,
    unchanged; `long-listen-side`), so weeks, week counts, directions, threads, check-ins, the wish, taste and
    listening never mix. The side room's first programme is its week 1. Device keys that hold a place (scroll, open
    folds, read marks, backup reminders) are per room through `roomKey`; the main hall's keep their old names. The
    app remounts per room (`ServicesProvider key={room}`) on the same screens, so no screen is duplicated.
    Switching saves where you were and returns you there; a link to the other room's programme switches rooms.
    Concerts, *Live in Bucharest*, before-and-after and the season stay in the main hall.
  - **The wall is one-way** (`curation/otherRoom.ts`). Each curator is told the works the other room has
    programmed (sixty at most, off-the-record ones left out) so neither hands them back; only the side room's is
    also told the main hall's taste, for orientation. The side curator has its own brief (`SIDE_VOICE`,
    `curator/prompts.js`, swapped in by `inSideRoom` when a call carries `line: 'side'`) and its own taste facets
    (texture, instrumentation, electronics, pace and space, scene). The main hall's brief has the border line.
  - **The album as the work.** A side-room item may name an album (`proposed.album`); the matcher then finds the
    album whole (`matchAlbum`, `findAlbum`), tracks for movements. Side evenings are sized by minutes, not by a cap
    of four works.
  - **Moving an evening in.** An evening off the record in the main hall offers "Move it to the side room": its
    works, recordings, notes and what you said go across whole (`curation/moveEvening.ts`); what was said then
    teaches the side profile.
  - **Colours.** The side room's palette is a grey-green mist by day and a blue-black night, with a teal
    accent (`data-line="side"` in `styles/palette.css`, chrome colours in `app/theme.ts` and the pre-paint script);
    the palette alone tells the rooms apart (the wave mark beside the title went on 25 December 2026, the owner's
    call). The listening view is always the room's dark (see the listening section).
  - **Backups and Notion per room.** A backup is one room's, named so, and the other room refuses it. The side
    room mirrors to a child page "Side room" under the notebook page (`sideRoomPage`), a departure from the
    roadmap's `Line` property: a page keeps the two apart in Notion as in the app.
  - **Tested in parallel.** `curation/rooms.test.ts` runs both rooms' weeks side by side (no shared in-flight
    answers, the wall, moving evenings), `app/room.test.ts` the keys and brief, `App.rooms.test.tsx` the switch.
    `npm run check:curation` has a side-room profile that sorts the roadmap's calibration list.
  - **What the side room leaves out (12 December 2026).** Its Settings show no *Same work, two perspectives*, no
    *Recordings* era and no *Concertos*: an album or a score has its one recording, and there is no period practice
    or concerto to rule out. *Works with voices* reads *Music with voices* there. Its curator is never told those
    three, whatever an old value says (`roomPreferences`, applied in `curatorIn`), and its evenings offer no
    *a concert* or *one work, two ways* shape (`sittingShapesFor`); *one great work* reads *one work whole*. The
    boxes' examples name the side room's music (`ROOM_EXAMPLES`). There are no concerts in the side room: no
    *Live in Bucharest*, no "I'm going", no concerts line in its Journal, no way to add one, and the concert pages
    open in the main hall.
- **Heard in full (12 December 2026, the owner's ask).** Once every work of a programme, a week's or an evening's,
  is heard (or skipped, with at least one heard), its eyebrow ends "· ✓ heard in full" ("heard through, the rest
  skipped" when some were skipped). Both rooms.
- **Removing an evening (12 December 2026, the owner's ask).** An evening asked for beside a week has *Remove this
  evening*: it goes from the week, the Journal and the Library with what was heard and said of it, and its
  notebook page goes to Notion's trash (`Journey.removeSitting`, the same clearing as moving an evening). A week's
  own programme can't be removed. What the curator already read of an on-the-record evening stays read.
- **The side room, audited (12 December 2026).** Its Notion page gets no Concerts database (`syncToNotion`'s
  `concerts: false`), where the first update would have made an empty one. *Live in Bucharest*'s "going" cards are
  kept off its This week as well as its programmes. Its Settings say where its notebook is written, its Notebook no
  longer points to a *Recordings* setting it doesn't have, and the Words page is "The words of the music" there.
- **A word on a heard work, in the side room (12 December 2026, the owner's ask).** Its one-tap words for the note
  are its own (`SIDE_QUICK_PHRASES`: the build-up, the texture, the stillness, the electronics, the piano, too
  repetitive, too sentimental, just background) in place of the brass, the colour and "hard to follow". It offers no
  *Too difficult*: what goes wrong there is said in the note, and the curator reads that value as difficulty. An
  album or a score heard whole is asked about once, "This album", with no recording-or-work choice
  (`workTargets`, shared by the programme, Listen along and *How did it land?*). The side brief (`side@2026-12-12.1`)
  now says how to write about one work there, for its notes, the companion and *More context*: an album or score
  comes from how it was made, its parts are tracks or cues named by title, and a composer who plays their own music
  is one person.
- **Release six, closing (12 December 2026, the owner's ask).**
  - **The side room's own words on tap.** A book of its own (`domain/sideGlossary.ts`): electronics (synthesiser,
    tape loop, granular synthesis, field recording…), process (drone, phasing, additive process, just intonation…),
    instruments (prepared piano, felt piano, Disklavier, mellotron) and film (cue, main title, diegetic, temp
    track…). Terms both rooms use (ostinato, minimalism, pedal point, timbre and a few more) are listed in the side
    book by name and read the main hall's definitions, so a definition is written once. Underlining, the Words page
    (its shelves read Electronics, Process, Instruments, Film), cross-references and the definitions the curator is
    handed are all per room (`GlossaryRoom`, `termsIn`, `allWords(room)`, `Journey`'s `room`); neither room's page
    lists the other's words.
  - **The demo curator writes side-room music in the side room** (`dev/demoCurator.ts`): albums whole (Richter,
    Frahm, Arnalds) and scores heard on their own (Eno, Jóhannsson, Guðnadóttir), and its evenings, so a screenshot
    or test there shows the right shapes.
  - **Album matching, hardened** (`spotify/match.ts`). Soundtrack billing, reissue and edition words ("Original
    Motion Picture Soundtrack", "Music from the … Series", "Deluxe", "Remastered", "Bonus Tracks") are ignored in
    titles and stripped from searches; the composer counts when credited on the album or as one of its tracks'
    artists, a composer who plays counts; an album of the same name by someone else never matches.
  - **An album longer than the evening** is never offered cut short without a word: the brief (`side@2026-12-12.2`)
    asks for the composer's own shorter version or one named part (naming no work, as the brief never does) (a disc, a side), said in *why this
    recording*, or something else.

- **The cover beside the credits (14 December 2026, the owner's choice).** In Listen along the album's cover no longer opens the page above the composer: it sits beside the facts and performers, with Spotify's icon under them, as on the programme's recording card (the same `.album`/`.cover` rule). The page opens on the title. Both covers are 80px (92px and 96px before). Both rooms, not in *Just the music*.

**Chips (2026-12-12, R-063).** Every choice row — feedback target, reaction and "want more", next week's where and feel, Tune this week, Library views, Words shelves, soloists per work — is the design system's `ChoiceChips` (`one` radio, `many` toggles), headed by `ChoiceGroup` where it has a visible name. Roles and accessible names are unchanged. "I'm going" and the note phrases stay hand-made `.chip` buttons: a single toggle and one-shot actions.
- **The cover opens Spotify (14 December 2026, the owner's choice).** On the programme's recording card and in Listen along, a confirmed recording's cover opens the work in Spotify, watched as *or open in Spotify* was (`components/AlbumCover.tsx`, over `OpenInSpotify`). The hint is Spotify's icon under the cover, alone: an arrow out beside it was tried and taken away the same day, crowding the icon wherever it went. Nothing is laid over the artwork. With the cover there, the player no longer shows *or open in Spotify* (`ListenBar`'s `openAlt`); without a cover, or in *Just the music*, it does. A near match's cover stays a picture, its icon linking to the album. Both rooms.
- **The side room's hour (14 December 2026, the owner's rule).** No side-room work runs longer than sixty minutes. The side brief (`side@2026-12-14.1`) says so: an album longer is offered only as the composer's shorter version or a named part of an hour or less, else something else is chosen. In code, `dropTooLong` (`curator/curator.js`, `SIDE_MAX_MINUTES`) leaves out any side-room work the curator says runs longer, and any section left empty. The main hall keeps its long works.
- **Skipped means set aside (14 December 2026, the owner's report).** A work started, then marked *Skipped*, still showed "Paused" with Resume, because Spotify keeps a paused work loaded. Now skipping a work that is sounding pauses it (`pauseIfSounding`), and a skipped work Spotify merely holds is set aside (`app/place.ts`, `setAside`): no "Paused" line, no Resume, no way back to it in the masthead, no place kept. It is taken back when it is marked anything else, played from the app, or heard playing again. A skipped work was already settled for the curator (never offered again, never "still waiting") and hidden from the Journal by default (Settings).
- **"open in" before the cover's icon (15 December 2026, the owner's call).** Under the cover, Spotify's icon now has "open in" before it on the same row, in tiny faint letters (0.6875rem, muted, 70% opacity), so a tap on the cover reads as opening Spotify. Both rooms, Listen along and the programme page alike.
- **"Playing on …" beside Pause (15 December 2026, the owner's trim).** The playback line no longer says which movement ("movement 1 of 4"): the movement list and Listen along's *Now playing* show it. It now sits to the right of Pause (or of the next-movement button in Listen along) on the same row, in both rooms. "Left at …, start from the beginning" keeps its own line under the row.
- **One "Ask about this movement", and no "conductor" (15 December 2026, the owner's call).** The *Now playing* block's "Ask about this movement ↓" jump is gone: the box of the same name sits below the movement list, a scroll away, and the page said it twice. In Listen along only, the conductor is no longer marked as one ("Neville Marriner", not "Neville Marriner *conductor*"), to keep that line short; the programme, the Library and every other credit line keep the word (corrected the same day, the owner's call). Soloists keep their instrument, and a soloist who directs keeps "director".
- **The recording block, names beside the sleeve (15 December 2026, the owner's choice B of three mockups).** On the programme the album's cover now sits beside who plays, and under the names one line gives the album and its year and label, then "open in" and Spotify's icon. The cover and that album line both open the work in Spotify; the names keep their own links to the performers' pages. *The playing* is one italic line after its label ("close, tactile, warm"), no longer tags. Listen along sits on Play's row, and its note is cut to "notes as it plays" ("notes to read alongside" without a recording), with "Not this recording?" beside it on the same line. A performer who is also the band Spotify credits (Nils Frahm on *Felt*) is named once. Both rooms; Listen along's own screen is unchanged.
- **Twin pills (15 December 2026, the owner's choice A of three mockups).** On the programme, Play and Listen along are two pills of the same width and height (48px), labels on one line; without Spotify connected the filled one says "Open Spotify". The line under them reads "notes as it plays", or "● Playing on LG TV" while the music is on, with "Not this recording?" after it. In Listen along, Back, Pause and Next are three equal pills across the column (circles before), with "Playing on …" on its own line under them; the pinned mini player keeps its round buttons.
- **The sleeve and Spotify's bar (15 December 2026, the owner's choice Q).** On the programme page The recording is a sleeve: the cover (104px, 4px corners, never overlaid) beside the performers and, at its foot, the album's title (the composer's "Surname:" prefix dropped) and a short line of facts ("released YEAR · ℗ YEAR Label", the label shortened by `shortPhonographic`). The names' capitals sit level with the cover's top edge and the album's last baseline with its bottom (`text-box` trim). Under it, between hairlines, Spotify's full logo (their official PNG, white or black by theme, per their branding guide's preference for the full logo over the icon) and "Open Spotify ↗": the whole bar is one link, and so is the cover; both open the work. Listen along keeps its own cover and icon.
- **No note under Listen along (15 December 2026, the owner's ask).** "notes as it plays" / "notes to read alongside" went from under the pills and the stand-in's Listen along: the button says what it does. The line under the pills now holds only where the music plays and "Not this recording?", and is absent when neither applies. The stand-in's Listen along now sits beside its Play as twin pills too, as the curator's recording's does.
- **The sleeve's text as one block (16 December 2026, the owner's ask).** The performers and the album lines no longer sit pinned to the cover's top and bottom edges with a gap between them: they're one block, centred beside the cover by its ink (still trimmed to the capitals and the last baseline), the album lines at a looser 1.45 and wrapped with `text-wrap: pretty`. A block taller than the cover still starts at its top.
- **Listen along's cover text centred on the cover (16 December 2026, the owner's ask).** The facts and performers beside the cover form one block centred on the 80px cover itself (trimmed to the first capitals and the last baseline), not on the cover and the "open in" hint under it, which had set the text low.
- **One hairline on Spotify's bar (16 December 2026, the owner's ask).** The line above the Spotify logo went; the one under the bar stays.
- **No "open in" under Listen along's cover (16 December 2026, the owner's ask).** Spotify's icon alone sits under the cover; it stays as the attribution Spotify asks for beside its artwork, and the cover still opens the work.
- **Spotify's icon at the top right (16 December 2026, the owner's ask).** On the programme the icon sits at the right end of "The recording" heading (or of a stand-in's or perspective's label), drawn by `RecordingBlock` (its `head` prop) so it knows the recording; in Listen along at the right end of the composer's line. It opens what the cover opens (a near match: the album). It replaced the bar under the sleeve with Spotify's full logo and "Open Spotify" (its logo files are gone) and the icon under Listen along's cover. Placed above the cover row rather than in it, the text beside the cover keeps its full width.
- **"Just the music" with twin pills (16 December 2026, the owner's report).** With Spotify connected and no cover showing, "or open in Spotify" sat inside the twin pills' two-column grid: Play shrank to half the row beside the link, and while a work played the three movement buttons were squeezed into half. The link now goes on a quiet line under the row (`.openAltLine`), and Play or the movement buttons keep the full width. `components/ListenBar.test.tsx` holds it.
- **The movement sounding named once (16 December 2026, the owner's report).** With everything shown, the "Now playing" block under the player and the list's marked row named the same movement twice. The block now shows only in Just the music (where the list is hidden); with everything shown the row in the list opens in place: "— now", its progress, its note and what to listen for, and it is what scrolls into view as the movements change.
- **Each direction once (21 December 2026).** The curator had re-offered a path left open, week after week, so Vieru's Country stood four times under "go in another direction", and once more after it was taken. `domain/openPaths.ts` lists the open paths everywhere (This week, Where next, the Journal's buttons, the curator's context): each title once, the newest copy, and none whose title this week already has. Taking a direction also takes every open copy of it. The directions prompt (`themes@2026-12-21.1`) no longer brings a left-open path back as one of the week's three; it is still open on its own.
- **A stand-in asked for again (21 December 2026).** When the curator's recording and every stand-in are all missing from Spotify, the stand-in's line says "Spotify doesn't carry this one either" with **Ask the curator again**: a fresh list, every one tried ruled out, the count begun again (`journey.compare(..., { fresh: true })`). The compare prompt (`compare@2026-12-21.1`) now puts being on Spotify ahead of contrast for a stand-in, names the kinds of release usually there and not, and spreads its five across labels and decades. The curator still sees nothing from Spotify.
- **Nowhere to play it (21 December 2026).** A work whose every recording Spotify lacks (the curator's and its stand-in's, `nowhereToPlay` in `domain/standIns.ts`) is never brought back as still waiting: not on This week's line, not in the Library's *Still to hear*, not as a sitting's starting point, not in the curator's context (left out silently: nothing from Spotify is said). A work not yet looked up still counts as playable. The programme prompt (`programme@2026-12-21.1`) now asks for works, not only recordings, that are streaming: a week of rarely recorded music keeps to its recorded works. Prompted by Vieru's Country, where most works had no recording on Spotify.
- **No Spotify link in Just the music (21 December 2026).** Listen along's "or open in Spotify" is gone in *Just the music*: Spotify is opened from the full view. It still shows in the full view when there is no cover to tap.
- **Further reading only when asked for (22 December 2026, after the owner's question about needless calls).** The week's own programme used to run its web search by itself on first opening: up to three searches at a cent each plus the reading, whether or not the links were ever looked at. It now waits for *Ask the curator for some*, as every other programme already did. What still runs by itself: the listening companion's notes for confirmed recordings, a stand-in for a recording Spotify lacks, and the reading of feedback into taste, all on Haiku except the stand-in.
- **Amélie, found (23 December 2026, matcher 13).** An album's title was folded across its apostrophe, so "Le Fabuleux destin d'Amélie Poulain" read as "damelie" and an album the curator named "Amélie" was never found: marked not on Spotify. Album titles now part words at an apostrophe, and French, Italian and Spanish soundtrack billing ("Bande originale du film", "Colonna sonora originale") counts as billing. The version bump re-checks every recording marked not found.
- **Plays kept across releases (23 December 2026).** That re-check moved some recordings to another album by the same players and dropped the plays Spotify had reported on the first, so three works stopped counting as heard. `sameRelease` (`spotify/verify.ts`) now keeps them when both matches are confirmed, credit the same artists and have tracks of the same lengths (within 5 s); a match withdrawn, unconfirmed or by other players still takes its plays with it. A device whose look ran before the fix is offered, once, in the main hall's Backup card, to bring them back from a backup file (`spotify/lostListening.ts`, which can go once that is done).

## 44. Stats, a page to each room (24 December 2026)

The owner asked for what Click Deck's Stats does for games, bent to this app: hours, habits and interests, the works
worth keeping, what was skipped and why, what the past weeks left unheard, what was known already, and the concerts.
`#/stats` (`screens/Stats.tsx`) opens from a quiet line in the Journal and one in the Notebook; it is not in the menu.
Each room reads its own database, so each has its own page; Concerts is the main hall's. Five views: *Overview* (what
stands out, works worth keeping, heard with nothing said, worth going back to), *Listening* (hours by week or month,
weekday, programmes and evenings), *Taste* (era, form, composers, performers, how it lands, new or known, questions
asked), *Missed* (still to hear, passed over) and *Concerts*. The period chosen is kept for the tab and offered only
once it would leave something out.

- **It asks as well as tells.** A work heard with nothing said, a skip with no reason and a concert with no note can be
  answered there, through the same `FeedbackPanel` and concert form as everywhere.
- **A word on a skipped work goes on the work, never the recording.** A reaction to a recording reads as having heard it
  (`curation/ownListening.ts`), so the curator would be told of a hearing that never was.
- **Hearings, not events** (`domain/hearings.ts`). One evening can leave a Play, a Spotify session and a tap on *Heard*:
  they are gathered by performance, then into sittings three hours apart. A *Heard* tapped within a week of a part
  hearing says how that one ended. A tap on Play alone counts for nothing. Lengths are Spotify's for the recording, else
  the work's usual one; a sitting with neither is said to be left out of the hours.
- **Passed over** (`domain/passedOver.ts`): skips with their day and programme, and works heard and not liked. A skip of
  a work known already is listed and counts in no pattern (§34), and *I knew it already* can be said there. A work loved
  or liked and skipped another time isn't passed over. Each pattern needs at least four skips behind it.
- **Still to hear** (`domain/backlog.ts`) is the past weeks' works never begun, by the same reading as This week's line
  and the Library's view (`stillWaiting`), so the counts agree: how many, how long, growing or shrinking, how often a
  left work is gone back to, what tends to be left. This week's works are never in it, nor any Spotify lacks.
- **A work no sitting holds** (`domain/marathon.ts`, four hours or more): Richter's *Sleep*, eight hours, came in a
  side-room week before works there were held to an hour. It is named and left out of every figure.
- **Nothing goes to the curator.** Worked out on the device from everything, Spotify's history included, so it may never
  be put into a prompt ("Nothing from Spotify goes to the curator").
- `dev/statsSeed.ts` is an invented journey for the tests and for looking at the page by hand. Not shipped.

## 45. What a skip says, and what a love says (24 December 2026)

After Stats, the owner asked whether the curator would do better for knowing what they skip and what they love, and to
take care not to cue it wrongly. The figures stay out (§44): they are partly Spotify's, and "skips modern music" would
only make it stop offering any. What goes in is the listener's own word, and what the curator may make of it is held
down twice, in the prompts and in code.

- **Why was it skipped?** (`components/SkipWhy.tsx`, `domain/skips.ts`). One optional tap where the skip is made, on the
  programme and in Listen along: *Not tonight*, *Too long*, *Not my kind of music*, *I knew it already*. A skipped work
  steps out of the programme at once (`hideSkipped`), so the question stands in its place until answered or put off. Kept
  on the work (`Feedback.skip`; `none` takes it back) and read only while that skip stands: a reason from an earlier skip
  isn't carried to a later one. Stats shows the reason, takes *Not tonight* for older skips, and counts those in no pattern.
- **What a skip may teach.** *Not tonight* never reaches the taste profile. The other two reach it marked `skipped`, so
  they aren't read as a hearing. `temperSkips` (`curation/taste.ts`) makes sure of the rest whatever the model answers: one
  wordless skip gives a tentative, mixed first impression at most, never *wary of* (which an evening leaves out), and
  touches nothing already held. A second work skipped for the same reason may say more. The listener's own words are read
  as any note.
- **What the choosing prompts are told** (`READING` in `curator/prompts.js`, for the directions and the programme; a line
  each for sketches and evenings). A skipped work is settled unless it was *not tonight*; it closes off no composer, period
  or kind; no reaction is no coolness; a skip is never mentioned. A loved work is a place to set out from: at most one of
  the three directions, never the adventurous one, unless the listener's own words ask for more.
- **Loves that were getting lost.** `lovedBefore`: up to ten works loved before the last thirty met, for the week's
  directions only. *More* and *less like this* now go with recent listening as well as with threads. A work rated as *The
  work itself*, without a tap on *Heard*, was passed on as never begun; the rating now counts as its hearing.
- **Never "still waiting" once heard.** A work Spotify saw played and the listener never marked is left out of what the
  curator is told is waiting. Nothing is said of it (`everyListeningOf`), as with a work Spotify lacks (*Nowhere to play it*, 21 December).
- The programme prompt still told the curator to use listening *habits*, which had stopped arriving on 10 December. Gone.
- `npm run check:curation` has a profile for this, *Loves and skips*: skipped works that came back, skips mentioned, and
  how many directions name something loved. Not yet run against the real model.

- **The stage look (25 December 2026, the owner's ask: "more punchy, more contemporary, still the programme").**
  Settings → *The app* → **Look**: *Stage* (the default) or *Classic*. One device setting for both rooms and every
  page, written on the root as `html[data-look]` (from the first paint, `long-listen-react.html`), so switching
  redraws everything at once and loses nothing. **Classic is the old look exactly**: every stage rule sits under
  `:root[data-look="stage"]` at the end of `styles/editorial.module.css` (and `stats.module.css`); with *Classic*
  the pages render pixel for pixel as before, checked by screenshot against `main`.
  - **Three faces, one job each:** Fraunces large and light for what a page is about, Instrument Sans
    (`LL Instrument`, latin and latin-ext by range in `styles/fonts.css`) for every label, figure and control,
    the design system's included (`--font-sans` under the stage), Alegreya for reading. Fraunces's italic joins
    as `LL Fraunces Italic` for part and movement titles. Neither new face downloads on *Classic*.
  - **The week's plate:** the programme's eyebrow, title and dek on a field of the room's deep colour (oxblood, or
    teal in the side room; each has a night), with the week's figures (works, length — "c." where it rests on
    usual lengths — heard) and the week's drawing. Plate inks hold 7:1 on their fields.
  - **The drawing** (`components/ScoreMark.tsx`): one cluster of hairlines per movement, as wide as the movement
    is long, its outline the pace its title names (Adagio swells, Allegro keeps moving, a finale builds), the same
    every time for the same work. It is decoration that tells a work's shape, never a waveform of the recording,
    and never over Spotify's cover. On the plate, each work card and Listen along (with a playhead where the music
    is); **never in Just the music**, which in either look keeps to the essentials: no cover, no drawing.
  - **Elsewhere:** the running order as a contents page with each work's length drawn under it; parts open with a
    large outlined numeral; *Listen for* numbered 01, 02… on lines of their own; Listen along's player sits in a
    panel of its own; filled pills for a screen's one main action; the chosen segment filled in ink, as the rooms'
    switch is.
  - **The masthead and the remaining pages (25 December 2026, second pass):** the name with *Listen* in the
    italic, the icons as round buttons, the week line in the sans, and the sections as pill tabs (the page you're
    on filled lightly; the rooms' switch keeps the one solid fill), five on one line at 360px and up. The concert
    form's field labels match every other label, inputs are rounded, and the screenshot panel is a soft field like
    the cards; composer and performer pages give their dates or roles room before the portrait.
  - **Small actions as pills (25 December 2026, third pass):** in the stage look a text button ("Add a work", "Not
    this recording?", "Correct the concert", "Look for it on Spotify ↗"…) is a small outlined pill, a quiet one a
    fainter pill; the middle dots between them are hidden (`.dotSep`, classic shows them). A button inside a running
    sentence (`.inlineButton`) and links in prose stay links. The way back is a soft tab that ends in an ellipsis
    rather than wrap. The first screen's steps are numbered 01–03, the concert card on This week is a soft field, and
    the design system's dialogs take the cards' corners and pill buttons.
- **Where next, redone (25 December 2026).** The rows come in the order the week calls for (`whereNextMoment` in
  `domain/shaping.ts`): early, *More music* first; once most of it is heard, *To the curator* first ("two things to
  close it"); all of it heard with days left, *More music* first again ("…with 3 days left"). The week's other
  directions are cards in sight under More music, with the line on works still waiting from earlier weeks under them
  (moved there from the top of the programme). Every ask is one form, `components/AskForm.tsx`. The wish for next week
  has one home here; the Notebook reads it back. In the stage look Where next opens on a plate of the room's colour,
  the running order's own head line is hidden (the plate says it), and the parts' numerals and names are larger.
- **The background, written when opened (25 December 2026, the owner's ask).** *Why this, now*, *Where it sits* and
  *How they connect* are no longer written with the programme: the programme prompt (`programme@2026-12-25.1`) leaves
  them out, and opening *The background* asks for them (`journey.background`, the `background` prompt, the cheaper
  model), kept on the programme once written. Like *More context*, an unread one costs nothing. A programme written
  before keeps the one it came with. *Why this recording* stays with the programme: it is the curator's reason for the
  choice it made there, and written later it would be a guess.
- **The Journal, rearranged (25 December 2026).** At the top, *Beyond the weeks*: two cards, *Stats*
  and, in the main hall, *Concerts* (the next concert or the latest heard, and *Add a concert*), in place of the lines
  of links. The weeks sit in seasons (`domain/season.ts`), newest first; a season's review is a pill under its heading
  once it is written for. The season under way is open; an earlier season's weeks fold to their heads. A week leads
  with its programme and the listener's word on it, then its shape (a mark a work: filled heard, half begun, struck
  skipped, the accent where loved; a picture, never a count), then *What you listened to*, *Heard live*, and last
  *Also offered*. The week under way stops at its head, marked *still going*: This week holds the rest. In the stage
  look the cards sit on the soft surface, the season is a chapter heading, the week's numeral is outlined, and the
  listener's words are pull quotes.
- **The record pages kept in step (25 December 2026).** Journal, Library, Threads and Notebook share one set of parts:
  `PageCards`/`PageCard` and `StatsCard` (the cards at the top), `PartHead` (an entry's parts), `ShapeStrip` and
  `ConfidenceMark` (the marks: a work as far as it got; how sure the curator is of a line), `domain/shape.ts`
  (`shapeOf`, `programmeWord`: one rule for a stretch of listening's shape and the listener's word on a programme),
  and the root class `recordPage`, under which the stage look draws pull quotes, chapter headings, outlined margin
  marks and hairline lists alike. Threads gives each thread part heads, the listener's word under each visit, and folds one not visited in twelve weeks; the
  Notebook has the Stats card, its housekeeping in a soft notice, and a mark for how sure each line is (named for a
  screen reader). No card jumps within its own page: that would be the shortcut the programme gave up.
- **The plate's icons (25 December 2026).** In the stage look *Save as a Spotify playlist* and *Print* are two round
  icons on the programme's plate, right of the figures: Spotify's own white mark and a printer.
- **The marks are the Journal's alone (26 December 2026, the owner's call).** The row of marks under a composer
  (Library) and a thread (Threads) is gone: their lists already say in words how far each work got, and nothing said
  what the circles meant. The Journal keeps its row, with a key under the first season's heading (heard, started,
  skipped, not reached, loved).
- **Heard live, and no offers in the record (26 December 2026).** A concert in the Journal is a panel of its own (a
  tint of the accent; rounded in the stage look) instead of a second rule beside the timeline. A path left open keeps its
  tag in the Journal but no *take it this week*: the Journal is the record, and a path is taken from This week or Where
  next.
- **The week's drawing, by each work's state (26 December 2026).** On the programme's plate the drawing colours each
  work by its own state: heard in the plate's label colour, begun at half, skipped faint, not reached plain. No playhead:
  the share drawn as one read as a place in the week, hid a work heard after a skipped one, and lit the first line of
  the next work at the boundary (fixed for Listen along's movements too). The figures are smaller, so *Save as a Spotify
  playlist* and *Print* sit on their line, to the right.
- **Settings in the stage look (26 December 2026).** One hand for every control: a level scale is named and explained
  like any setting, a choice of a few sits in a pill track like the rooms' switch, the shared panels' buttons and fields
  take the stage's sans and rounded shapes inside a card, and a card's prose is the panels' size. The search field is a
  pill on every page.
- **Evenings inside their week (26 December 2026).** The Journal lists what was heard in a week by programme: the week's theme first (with *More of this theme* and anything set aside), then each evening, beside the theme or of its own, under a small heading with its day and moon mark. A work both offered is placed under the programme it was last heard from. An evening never becomes a week of its own.
- **A reaction is a hearing on screen (26 December 2026).** A work with *Loved it* (or any reaction) and no mark shows as *Heard* in the Library, the Journal and the week's marks (`shownState`, `domain/listening.ts`), as the curator is already told (`curation/ownListening.ts`). A skip stays a skip.
- **One note once; chips on their own line; the plate centred (26 December 2026).** The same words saved twice (on the recording and on the work, or a chip tapped again) show once (`sameWords`). In the stage look the Journal's state and reaction chips sit on a line under the work, and the plate's figures sit centred over their labels.
- **One reading of "heard", everywhere (26 December 2026).** Every screen that shows listening (the programme's plate and running order, Threads, Stats, Concerts, the Library, the Journal, the Notebook) reads `screenListeningOf`: all events, with a reaction never marked read as its hearing, as the curator is told. A skip stays a skip.
- **Stats, tidied (26 December 2026).** The parts are rounded tabs that fit a phone's line; the period chips are in the stage's sans. *Everything* says things of everything (since when, how much; what waits from every week), the four-week comparisons belong to the shorter views. Concerts are mapped: three figures, *Where* and *Heard more than once* as rows with counts, composers as chips (an arranger never splits a composer: Mussorgsky / Ravel is Mussorgsky), a hall counted once however its name was written, works heard live with their composer above the title.
- **The week in short; threads as sections (26 December 2026).** The masthead gives the week as "21–27 Dec" (`weekShortLabel`; the full dates on hover, and everywhere else). In the stage look each thread is set as a Journal week is: "Thread" and its number large in the margin, a line down to the next, so the Journal (weeks), Library (letters) and Threads (numbers) share one way of marking sections. Classic keeps its list.
- **The Notebook's parts as sections (26 December 2026).** In the stage look each part of the Notebook (Drawn to, Curious about, Mixed feelings, Wary of, the questions, how you listen, how it has moved, the wish, the note) carries a roman numeral in the margin, counted as the parts appear, like the Journal's weeks and the threads. One component draws all of them, `components/MarginSection.tsx`; Threads now uses it too. Classic is unchanged.
- **One rule above a work (26 December 2026).** On the stage the work's heavy rule alone marks where it starts; the hairline between works is gone, the space kept.
- **The audit after release seven (26 December 2026).** Two pages still drew their sections their own way: the season review now numbers its parts in roman, as the Notebook does, and a performer's page files its composers under letters in the margin, as the Library does, both through `MarginSection`; the Library and the performer's page share `components/ComposerIndex.tsx`, and a composer's name looks the same on both. A test fails if any screen draws a margin mark of its own.
- **The words, checked and widened (26 December 2026).** Main hall: *scherzo* is the second or third movement, not usually the third; Bach's surviving church cantatas are about two hundred. Added to the notes' list, each defined in two sentences: the Baroque suite's dances and the pastorale, sinfonia, concert overture, chorale prelude, polka, the Romanian *doina* and *hora*; stretto, countersubject, inversion, retrograde; diatonic, modal, octatonic, tritone, the Tristan chord, heterophony, *Klangfarbenmelodie*, *parlando rubato* (with chromatic, bitonality and quarter-tone as second names); andantino, larghetto, maestoso, agitato, cantabile, espressivo, dolce, morendo, stringendo (rallentando a second name for ritardando); harmonics, cimbalom, tam-tam, vibraphone, xylophone, harpsichord, Wagner tuba, natural horn. The dictionary alone adds fanfare, saxophone and organ. Side room: sampler, sequencer, arpeggiator, vocoder, theremin, electric piano (Fender Rhodes), sound design; modern classical (kept apart from neoclassicism), overtones, harmonic series, stasis; pipe organ, harmonium, string quartet; underscore, stinger, mickey-mousing, click track, needle drop; and, shared with the main hall, crescendo, orchestration, modal, vibraphone, pizzicato, harmonics and sul ponticello. The prepared piano is Cage's "from 1940".
- **Listen along and the matcher, tidied (26 December 2026).** *Just the music* is a setting now (Settings → The app, off by default); the button beside the back tab is gone, and the back tab takes the row. Under the stage's drawing, which already marks where the music is, the progress bar went: the time ("1:05 of 3:01") sits at the right end of the "Playing on" line (`ListenBar`'s `time`); Classic and Just the music keep the bar. The back tab and the pill beside it share one height (34px) and one line; Cancel beside a main button is the main button's height (the pill rows were measured on every page, both rooms, phone and desktop). Matcher version 14: a matched track that titles the work its own way (Spotify's "Romanian Concerto: I. Andantino" for Ligeti's *Concert Românesc*) takes all its movements, not the first alone; an album as the work is searched as an album first (Morricone's *Once Upon a Time in the West*, whose track results were all compilations of the theme, so a single song from another record stood in); and a stand-in for an album work is an album too (`compare@2026-12-26.1` asks for its `album`).
- **The movement sounding leads (26 December 2026, the owner's ask).** In the stage look, Listen along's movement list fades those already played (`movementPast`, 45%) and sets the one sounding on a soft field with an accent rule; it is kept in the middle of the screen as each begins, and once when the page opens on one already playing, unless the listener moved the page in the last eight seconds. The numerals under the drawing leave out one too close to the last shown (`shownLabels`), so two never run together ("VIIIX" on Under the Skin's twelve tracks).
- **The head pinned, the earlier movements folded, and matcher 15 (26 December 2026).** While a movement of the work plays, the stage look keeps Listen along's head (title, album, drawing, controls, "Playing on") at the top, and the movements scroll beneath it (`listenHead[data-pinned]`, not under 560px tall); as each movement begins the list scrolls so it starts just under the head at "Played", then the last two played, the one sounding and the next (the one sounding starts under the head if a long note would push it off the screen). Once more than three are played, all but the last two fold into one line ("Played: I–III"), opened on a tap. Matcher 15 mends a regression of 14: an album found as an album lost its album on the track that stood for it (Spotify's album-tracks list gives none), so every album the side room re-checked read as not found, Under the Skin among them; they are looked at again, and the test now uses Spotify's real shape.
- **No false "another device" from the matcher (26 December 2026).** The copy in Notion is told apart by a fingerprint of the journey (`journeyKey`), which counted each recording's match. A new matcher re-checks recordings on every device by itself, so after matchers 14 and 15 the copies differed though the listener had done nothing, and Notion held with "a copy saved from another device. Nothing was written." The fingerprint (now `j2-…`) counts a recording only by the album the listener confirmed or turned down, and leaves out the stand-in pass's marks; a copy whose caption differs is opened once and its contents compared before anything is held. Copies saved before still read back against `legacyKey`.
- **A copy names the device that saved it (26 December 2026).** The owner's only phone still read "a copy saved from another device" after #398: its journey had changed since its last copy, and the copy wasn't recognised as its own. A copy's caption now ends "· from <device>", an id kept in the browser (`long-listen:device`), outside the journey and its backups; a copy this device saved is always its own. A copy saved before carries no device: it counts as this device's when the device has kept a copy in this room before or holds as many weeks, so only an empty new device is held. The warning pops up once a visit; Settings keeps it after.
- **Matcher 16 (26 December 2026), tested against Spotify's own titles.** Two fixes that didn't take: Ligeti's *Concert Românesc*, confirmed by the listener, kept one movement, because the re-read of a confirmed run looked for an anchor whose title names the curator's work, and Spotify's "Ligeti: Romanian Concerto: I. Andantino" doesn't; a track of the confirmed run is the anchor now. Morricone's *Once Upon a Time in the West* stayed "not on Spotify": an album search's first results are one-track releases titled exactly that and credited to Morricone; an album as the work is never a single now (`wholeAlbum`: not `album_type: single`, three tracks or more), and the fullest of equal matches wins. The fixtures in `spotify/ligetiReal.test.ts` carry Spotify's real titles.
- **Matcher 17 (26 December 2026), found from the owner's own backup.** The side room's *Once Upon a Time in the West* was named by the curator "C'era una volta il West (Once Upon a Time in the West)": a title and its translation in brackets. Every word had to be in Spotify's title, and the score's own album is billed "C'era una volta il West" alone, so it never agreed and Paradiso's four-minute theme stood in. An album named so agrees with either title billed alone, and is searched by the title outside the brackets. The Ligeti was already whole in the backup (matcher 16, four movements).
- **The standing playlist (26 December 2026, the owner's ask).** Play goes through one private playlist, "The Long Listen" (`spotify/standing.ts`): each Play refills it with the work (unless it already holds exactly that) and plays it as the context, at the movement asked. Excluded once in Spotify ("Exclude from your taste profile"), the app's listening no longer reaches Discover Weekly and the rest. Settings → Spotify, on by default, with a link to the playlist once it exists. Kept per device in `long-listen:standing-playlist`, shared by both rooms. Anything that goes wrong with the playlist (no permission, deleted, refused) falls back to playing the tracks directly; only "no device" and "Premium" are said as before. The app reads nothing back from it, so nothing new can reach a prompt.
- **The standing playlist, all the way (26 December 2026).** "Open in Spotify" (the cover, the quieter link) fills the playlist first, a moment at most, and opens it, so listening started in Spotify itself stays out of its recommendations too; the work's own track if it can't be. After the playlist is first made, one line under the player says to exclude it, once (`standingIsNew`). The playlist's id is kept as the mark `spotify:standing` too, so the Notion backup carries it and another device refills the same playlist (left out of the copy's fingerprint, like the app's other own marks).
- **The optimisation audit (26 December 2026).** The first screen loads about 14% less (353 KB → 305 KB gzipped, JS and CSS): every page but This week, a programme, Listen along and the Journal is its own file (`App.tsx`, `PAGES`), fetched when first opened and, four seconds after start, in the background, so the service worker holds them all for reading offline. The demo curator's canned programmes are left out of a production build (`import.meta.env.DEV`). Dead code removed: an unused "Check now" button, the app's own backup snooze (the shared reminder's "Not now" has done it since it came in), an unused storage check, the unused pull-quote picker and three unused exports.
- **An album searched by its title as written (matcher 18, 26 December 2026).** Matcher 17 still said Once Upon a Time in the West wasn't on Spotify: the album search sent "c era una volta il west", and Spotify's search reads "C'era" as one word, so Morricone's own album never came back. An album is now searched by its title as written, then by the translation in its brackets (a billing like "(Original Soundtrack)" is never searched), then by the word lists as before (`albumSearchQueries`). Tested with the owner's own record and Spotify's real title (`spotify/westReal.test.ts`, which fails on matcher 17).
- **The curator's album among its namesakes (matcher 19, 26 December 2026).** Matcher 18 found Once Upon a Time in the West, but the wrong one: Spotify bills a dozen albums with the English title (covers, compilations) and Morricone's own in Italian, and the fullest won, a 32-track compilation of westerns. Agreeing albums are now ranked (`albumRank`): billed by the title as written before the bracketed translation, the composer billed first before anyone else, and only then the strongest and fullest. Every album query is asked, not just the first that agrees, and a compilation of several films' themes (`isThemeCompilation`) is never taken.
- **No cover for the curator's album (matcher 20, 26 December 2026).** An album that agrees only through the translation in the curator's brackets and is billed with anyone besides the composer is a cover (`coverOfTranslation`), never taken: should Spotify's search not return Morricone's own "C'era una volta il West", the app says not found rather than take a cellist's "Once Upon a Time in the West". Brackets that only bill an album ("(Original Motion Picture Soundtrack)") never count; tested against the side room's own albums.
- **No length bar in the running order (26 December 2026, the owner's ask).** The stage look's bar under each work, its length beside the week's longest, is gone: the line above it already says how long the work runs.
- **Said once (26 December 2026, the owner's redundancy review).** The composer is no longer named again as the one who plays: a plain line of names leaves them out, a line with roles keeps a role that says something (Frahm *piano*, Morricone *conductor*) and drops a bare band credit (`components/Credits.tsx`, `sameAs`; the Journal, Listen along, the programme's credits, the Library, Stats and the colophon). The work's heading leaves the year to the running order above it ("written about 60 years ago"), keeping it only on a programme of one work. The plate no longer counts what was heard: its drawing and each work's tag say it. The Journal's row of marks shows only where nothing else sums the week up, a folded week or the one under way. And a work begun and then reacted to reads as heard, as a reaction without a start already did (`shownState`), the way the curator is told.
- **Not on Spotify, in the running order (26 December 2026, the owner's ask).** A work none of whose recordings Spotify has (the curator's and any stand-in's, each looked for and not found) steps back in the running order: its row in the faint colour, and a dashed "not on Spotify" tag where its state would be, as "skipped" is drawn. "Next" passes over it. A work already begun, heard or skipped keeps its state; an unchecked one (Spotify not connected, or still looking) is not marked. The work's own section keeps its full note and "Ask for one that's on Spotify".
- **Said once, landed exactly (26 December 2026, the owner's asks).** No link back at the top of any screen: the phone's Back does it, and lands on the work card (`router.ts` `landingAnchor`); `BackLink` is gone. No eyebrow, title or dek over Journal, Library, Threads, Notebook, Stats, Words, Settings, Concerts or This week's three directions: the tab or icon names the page and the switch names the room (each keeps a hidden `h1` for screen readers); This week's own programme has no "This week's programme" eyebrow. Stats is an icon in the masthead beside Words, and no longer a card on the Journal or the Notebook. A link to a part of a page opens there, not at the top (`components/SectionLink.tsx`, `landOn` in `router.ts`): the Notebook's "this week's programme" and an evening's end land on Where next, "Connect Spotify in Settings" on Spotify's card, "Your week of listening" and "Open Settings" on theirs, and a programme named from Listen along, the Library, Stats or "How did it land?" on that work's card. A stand-in Spotify doesn't carry is headed "Suggested instead", never "On Spotify instead".
- **Spotify's icon is the one way out; the cover opens whole (26 December 2026, the owner's asks).** "open in Spotify" (with its small arrow) is gone everywhere, the Library and the player's quieter link included: `OpenInSpotify` with nothing inside draws Spotify's icon as the link, as on the sleeve. The cover no longer opens Spotify; a tap shows it at full size over the room's dark, unaltered (`components/CoverZoom.tsx`, through the shared `useDialog`: a tap, Escape or Back closes it). On Stats, the Journal tab no longer lights: Stats has its own icon in the masthead.
- **A title to every page; Where next in three; sharper Listen for; one-track notes (26 December 2026, the owner's asks).** Each page opens on one line in the display type saying what it is for, never the tab's name, with nothing over or under it (`.pageTitle`; in the stage, light italic): *Three directions for the week*, *The weeks so far*, *Everything met so far*, *What we've been following*, *What the curator has noticed*, *Your listening, looked back on*, *The words of the orchestra* (*of the music* in the side room), *How it works for you*, *What you heard live*. Every page's title starts at the same height under the tabs. Where next is three sections: *More music* (more of this theme, a sitting), *Another direction* (the week's other two as cards, a work left from earlier weeks, then *Three new directions* folded, with those left open), *To the curator*. The programme prompt (`programme@2026-12-26.1`) asks each Listen for point to lead with what is heard, give a rough place, open differently from the others, and name its movement whenever the work has several. A work Spotify keeps as one track, written about in parts (the Enigma Variations), shows the opening part's note instead of none (`alignNotes`); notes already kept are laid out again with no call.
- **Five side-room fixes; the masthead as one unit (26 December 2026, the owner's choices).** The composer alone on their own album is not named again as its player ("piano soloist Ólafur Arnalds"), nor as a bare "soloist"; a composer at the piano with an orchestra still is (`composerAlone`, `Credits.tsx`). An album title that only repeats the work's (Harmonielehre on Harmonielehre, "Felt (Special Edition)" on Felt) isn't shown under it (`albumTitleBeside`). The side room's brief leaves whyThisRecording empty when the composer's own album was the only recording, and an old "the only recording" line isn't shown (`noChoice`). Listen along counts an album's tracks as tracks. An album title opening on "From" is a part, never the whole: From Sleep never matches Sleep, either way round (matcher 21). In the stage, the tabs sit nearer the ink and the open one is in the accent over a short underline of one fixed length (28px), no fill; the week sits right under the name with its number in the accent, and the room switch under the icons (one grid; the classic rows are untouched).
- **Where next in four; a surname is not a person; a quieter masthead (26 December 2026, the owner's asks).** Where next has a fourth section, *From earlier weeks*, shown only when something is left: *Directions left open* (out of *Three new directions*, which now holds only the ask) and *Works not yet heard* (the latest six never begun, each landing on its place in its week's programme; `StillWaitingFold`, `leftovers.ts` now carries `itemId`). A performer Spotify credits under the curator's surname with another first initial is shown as Spotify names them (Ádám Fischer, not the curator's Iván; `asCredited`). Listen along no longer says "The curator proposed X; Spotify credits Y" (the programme's "You confirmed this one" line still does). The stage masthead's icons are 34px, their drawings 16px.

## The back room (26 December 2026, release eight, the owner's ask)

A third room, for songs. The main hall is orchestral, the side room composed music for records and films; the back
room holds records by bands and songwriters — art pop, slowcore, post-punk, shoegaze, darkwave and the music around
them, its history, its influences and what is made in that line now. The owner's own line, in the brief: the Pixies
and Talking Heads belong; U2, the Rolling Stones and Taylor Swift don't. Art over chart success, never rarity for its
own sake (a band may have millions of listeners); traditional American folk, Americana and country never, folk roots
seldom; dance music and jazz belong to no room. **No concerts here, for now**: the owner may revisit it.

- **A room like the side room.** Its own IndexedDB database (`long-listen-back`), device keys (`long-listen:back:…`),
  weeks, taste, threads, Notion page ("Back room", inside the main hall's notebook page), backup file
  (`the-long-listen-back-room-…json`) and Cabinet part (`long-listen-back`; the Cabinet lists the app once, "all three
  rooms"). A backup restores only into the room it came from. The work is an album (an EP, now and then a single that
  stands alone), its tracks the movements, as in the side room; no work runs past eighty minutes (`BACK_MAX_MINUTES`:
  a double album is offered as one named disc). Its curator is the same jobs under `BACK_VOICE`
  (`curator/curator.js` `inBackRoom`), every call marked `line: "back"`.
- **The walls (`curation/otherRoom.ts` `roomsContext`, `app/room.ts` `neighboursOf`).** The side room sits between the
  other two: the main hall and the back room never meet. The main hall is told the side room's works, as before, and
  nothing of the back room (`VOICE` is unchanged). The side room is told the main hall's works and taste, and the back
  room's works (`backRoom`), never its taste. The back room is told the side room's works alone (`otherRoom`): never
  the main hall's works or taste. Each brief draws the border from its side: a composer writing for a record or a film
  is the side room's, a band's or a songwriter's record the back room's, decided by who made it, never the genre's
  name. The brief names no band as a model; the owner's line is the only names in it.
- **Settings.** The main hall's recording eras, concertos and two perspectives don't apply (as in the side room), and
  voices are always in, so *What goes in* is gone. Its two scales speak of bands and scenes (`breadthIn`,
  `familiarityIn`): "several bands… within one or two scenes", "roots to now", and the far end is *Far edges*, "never a
  collector's rarity", where the main hall's says "rare".
- **Its words (`domain/backGlossary.ts`).** A book of its own on its Words page — *Sound*, *Studio*, *Song*, *Scenes*:
  jangle, glide guitar, e-bow, gated reverb, motorik, middle eight, glossolalia, shoegaze, slowcore, coldwave, C86 and
  the rest, two sentences each; a term shared with another room (reverb, a coda) reads that room's one definition.
  Everyday words of a song (chorus, verse, bridge, hook, riff, feedback) are never underlined. The dictionary keeps a
  few more (producer, B-side, Peel session) that are never underlined.
- **Its look (`styles/palette.css`, the end of `editorial.module.css`).** A record sleeve, not a programme: newsprint
  with black ink and one riso magenta by day; a violet-black with neon pink at night, which is also its listening
  view. In Stage its titles are the labels' grotesque, heavy, tight and upright; section heads in capitals; corners
  cut, not rounded (`--card-radius-*`, `--radius-pill`); the week's plate printed over a fine halftone. Classic takes
  its colours alone.
- **What changes on its screens.** One-tap words for the voice, the words, the guitars and the production, and no
  *Too difficult*; Stats files records by decade from *Before 1975* and counts EPs and singles apart; a record is
  "made", not "written"; the Library files a band by the name on its sleeve, "The" aside; a band's page gives the years
  it was active; Listen along asks "Why does the guitar drop out here?" and speaks of tracks.
- **Matching bands on Spotify (matcher 22).** A band is credited by its whole name (`makerCredited`): Low is not Low
  Roar, Cocteau Twins not "The Twins"; a person's surname must come with the same first initial. Albums are searched
  by the band's whole name first. Of an album and its editions, the album as released ranks first, and from an edition
  only the first disc's own tracks are the work, its demos, outtakes, live takes and bonus disc left out
  (`albumOwnTracks`). The demo curator has two back-room programmes to check all of it against.
- **The masthead.** Three rooms, each its first word with "hall" or "room" set small after it, on one row; the week's
  dates move to a line of their own under the week's number rather than be cut ("Week 12 / 28 Dec – 3 Jan").

- **The back room, audited (27 December 2026, the owner's ask).** A band is named whole on every screen, never cut to a "surname" ("Twins" for Cocteau Twins in a thread's line): `displaySurname` gives the whole name while the back room is entered (`nameWhole`, set by `app/room.ts`), so the Journal, Threads, Stats, the Notebook, the player and the searches all follow. A thread's years read "made between", in both album rooms. The evening shape "one composer, young and old" reads "one band, early and late" here, and its brief says so. The wish for next week and the Notebook ask for a band, not a composer; the Notebook no longer names "the length of a week" as a setting. *Coda* and *click track* get the back room's own definitions (a song, a band; never a movement or a film's picture). A record's character is headed *The sound*, and Stats' *The sound that suits you*; Settings' *Just the music* speaks of the track playing outside the main hall. The Notion mirror keeps its *Composer* column in every room: renaming it would break the databases already made.
- **Spotify opens at the tap; a paused work stays in Still to hear (27 December 2026, the owner's asks).** With the standing playlist on, Spotify's icon used to fill the playlist and then open it, after the request came back: a phone's browser blocks a window opened that late, silently, and the icon did nothing in Listen along. It now links straight to the playlist this device already has (`standingPlaylist()`), refilled as Spotify opens; with none yet, to the work's own track, and the playlist is made in the background. "Save as a Spotify playlist" no longer opens the playlist by itself after saving, for the same reason: the plate's icon opens it. The Library's *Still to hear* keeps a work begun and left unfinished (paused, or stopped part-way), first in the list, until it is heard or skipped: played from there and paused, it used to vanish from the list.
- **Still to hear, begun works first (27 December 2026, the owner's ask).** Every work begun and left unfinished leads the list, then the works not begun; each group newest offered first (the owner's choice, the same day). A composer with both is shown twice, so nothing unbegun sits above a work begun.
- **The standing playlist, steadier (27 December 2026, the owner's report that play and resume were spotty).** Every Play now writes the playlist, even when this device last filled it with the same work: another device (or Spotify) may have refilled it since, and the copy kept here then started the wrong work. From the playlist, the movement is named by its track (`offset.uri`), never its place, so a playlist Spotify hasn't refreshed yet refuses rather than playing another work at that place; any refusal other than Premium or signed-out is tried once with the tracks themselves, whose error is the one said.
- **Spotify's icon starts the work (27 December 2026, the owner's ask).** Pressing it opens Spotify and plays the work there in place of whatever was on (`startOnOpen`, app/playback.ts), so the app shows it playing on the way back: already playing, left as it is; paused within it, resumed; left earlier on this device, from that place; otherwise from the top, through the standing playlist when that's on. With no device active yet it stays quiet: Spotify opens on the work, and its own Play starts it.
- **The Spotify audit; one sleeve; one gap under every title (27 December 2026, the owner's asks).** Spotify's icon reads the player afresh before acting (the watch's last reading can be minutes old), starts a paused work again at its place by its track rather than a bare resume that carries on whatever Spotify holds, and with Spotify closed waits for the app it opens to show as a device and plays there when it is plainly the one (active, the only phone, or the only device). Play, Resume, Back and Next with no active device play at once on the one device Spotify can see, and offer several by name; a pause with nothing active never starts anything. The programme's recording card and Listen along share one sleeve (`components/Sleeve.tsx`): the cover, then a small-capitals line with Spotify's icon at its right end ("The recording", or the composer), who plays, the album and its year and label; Listen along's work facts sit under its title. As a movement begins, the one just played shows above it and no more, unless that would cut the note off. Every page's title has the same 24px under it, whatever comes first (Settings' first part and the Library's inline search added their own).
- **Audit, round one (27 December 2026).** The standing playlist is made afresh only when Spotify says the old one is gone (`PlaylistGone`, a 404 or 403 on filling it), never for a hiccup, and two fills at once wait their turn, so the listener can't be left two. The Library's search asks the back room for "a band, a record, a producer" and the side room for "a composer, an album, a player". While a work plays and Listen along's head is pinned, it drops the work's facts and the album's line (370 → 306px); a note that arrives after the scroll places the movement again, for five seconds, unless the listener has moved the page. "Why this recording" over a recording Spotify credits to others is named "Why the curator's choice" and says whom it was written for.
- **Audit, round two (27 December 2026).** The sleeve's cover is held level with the first line beside it (its button had stretched to the row and centred the cover on the text), in both looks; Listen along leaves room between the work's facts and the sleeve.
- **Recent goes by when a work was last played (27 December 2026, the owner's ask).** *Recent* ordered works by when they were offered, so a work from an earlier week played from Still to hear stayed low. It now goes by the latest of offered, played or marked (heard, begun, skipped), or heard live.
- **Heard and Still to hear by time (27 December 2026, the owner's choice).** *Heard* lists the latest heard first, by when it last played or was marked, or heard live. *Still to hear* keeps begun works first but orders each group as *Recent* does, by the latest of offered and last played, so the work just paused leads. Only *Everything* keeps the A–Z letters; the other views go by time.
- **Recent goes (27 December 2026, the owner's choice).** With Heard by last heard and Still to hear ordered by time, Recent held nothing of its own: the Library has three views, Everything, Heard and Still to hear. A kept "recent" opens Everything.
- **A sleeve title that says nothing is left out (27 December 2026, the owner's ask).** "Orchestral Music" over Bartók's Romanian Folk Dances: an album title made only of a label's generic words (orchestral, works, music, complete, essential, greatest hits, collection, volume…), the composer's names and numbers is not shown beside the cover (`albumTitleBeside`). A title naming what else is on the disc stays ("Symphony No. 5", "Dance Suite, Hungarian Pictures…", "Music for Airports"); the ℗ year and label stay.
- **No album title on the sleeve (27 December 2026, the owner's choice).** Titles were mostly track lists ("Orchestral Works, Vol. 5 – Metastaseis / Pithoprakta / …") the cover beside them already prints, in Spotify's own capitals. The sleeve holds the composer, who plays, and the ℗ year and label; the cover opens full size, Spotify's icon opens the album. `albumTitleBeside` and its generic-title rule went with it.
- **Never a box set; the year kept beside the cover (28 December 2026, the owner's asks).** Spotify has two albums titled "NEU!" by NEU!: the 1972 debut and a 39-track box set; the fuller of equal matches won, and the box set's 1986 tracks played under a note about Hallogallo. Matcher 23: an album found as the work is never one billed as a box set or anthology (unless the curator named one), nor one past a disc's worth (80 minutes) and half again the curator's length; of equal matches, the nearer length wins, not the fuller. The side and back rooms' briefs name the album as first released, never a box set, an anthology or a collection (`programme@2026-12-28.1`, `compare@2026-12-28.1`). In Listen along, a whole album's ℗ year and label stay beside the cover while it plays (`Sleeve`'s `albumWork`).
- **Another record of the same name; the year (28 December 2026, the owner's asks).** The 13 tracks that played for NEU!'s debut were *NEU! '86*: numbers in an album's title were ignored, so it matched "NEU!" exactly, and at 44½ minutes it was as near the curator's 45 as the debut. Matcher 24: a number closing the title ("NEU! '86", "NEU! 2") is another record unless the curator gave it; a year in brackets or after a dash stays billing. Between equal matches, the release year nearer the curator's decides before the length (a tie-break only: Spotify dates a reissue by the reissue). An album's line on the programme always gives its year: "Album · made 1972, about 55 years ago".
- **The middle of the scale; Spotify's slow-down waited out (28 December 2026, the owner's asks).** At familiarity 3 the side and back rooms ran rare outside film scores, whose films' fame held them to the middle. Both briefs now read the scale against the music's own landmarks and hold 3 as a count, about half of each programme landmarks of the kind and the rest out there, not the edge (`ROOM_FAMILIARITY`); the side room's "the well-known names are the least of this music" is gone; the back room reads its own words for the scale; every direction, the adventurous one included, keeps to the setting (`themes@2026-12-28.1`, `programme@2026-12-28.2`). The main hall's brief is unchanged. A week's lookups ran beside the re-check of older weeks, and Spotify's first 429 stopped the pass, leaving most of the side room's week unlooked-up: the client now waits out a Retry-After of up to 30 seconds for every request together and sends the refused one again. Matcher 25: "+ 4" closing a title is bonus tracks, not another record (Hirose's "Nova + 4 (Extended Version)", which 24 had refused); the over-length refusal is past 100 minutes and twice the curator's length.
- **Spotify's long hold, and a gentler re-check (28 December 2026).** Four matcher changes in one day each swept every programme of all three rooms at full speed, beside a new week's own lookups, and Spotify put the app on hold. A Retry-After past 30 seconds is now kept (`long-listen:spotify-hold`) and nothing is sent to Spotify until it ends, since asking again while held only lengthens it; the recording block says the time instead of offering a button that can only fail. The older weeks' re-check (`verifyEverything`) goes one lookup at a time, 1.5 s apart, at most 24 a start, and not at all during a hold.
- **The side room's leaf (28 December 2026, the owner's choice).** The main hall is round, the back room square; the side room's corners are now a leaf in the stage look: two opposite corners round, two cut, on every card, plate, chip and button (the radius tokens as two-value shorthands, `--stage-radius: 26px 5px` and the rest). Classic is unchanged. Checked on every side-room page at 360 and 390px, by day and by night: nothing scrolls sideways, no label is clipped, and the chips keep their padding.
- **A note mended (29 December 2026, the owner's ask).** Beside the note under a heard work, *Edit* opens it with its words; *Keep the correction* rewrites that note in place (`journey.correctNote`), keeping its reaction, its day and its reading into taste: a correction mends the words, a change of mind is a new thought (*Add a thought*).
- **The reaction mended too (29 December 2026, the owner's ask).** *Edit* beside what was said under a heard work opens its reaction and its note together. The note is mended in place; a new reaction is said anew, as *Add a thought* would, so the curator reads the change and the latest word wins everywhere. A reaction with no note can be edited the same way.
- **What was said, kept whole and edited as one (1 January 2027, the owner's ask).** *Edit* ran on from "Loved it" like a word of it, straight above *Add a thought*. What was said now has a row of its own, *Edit* at its right end, and shows all of it: the reaction, the wish for more (kept until now but never shown) and every note, not only the latest. *Edit* opens all of them (`journey.reviseFeedback`, in place of `correctNote`): a note is mended in place, in every record that holds the same words; a new reaction or wish is said anew; a second tap on the lit chip takes it back, out of every record, and a note left empty is removed, which the form says before it is kept. Taking something back doesn't undo what the curator already read into taste: that is corrected in the Notebook. *Add a thought* asks only what hasn't been answered, where it asked "How did this land?" again, blank. An answer given about *The work itself* now counts as an answer: the programme page used to put the question again. "Was anything said?" on the work's pages is `saidAbout` (domain/listening.ts), which leaves out *I knew it already* and why a work was skipped.
