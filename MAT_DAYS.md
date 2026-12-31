# Mat Days — Find your practice.

A personal yoga companion built around Yoga With Adriene, designed so other
instructors can be added later. It turns a pile of YouTube videos into a
classified, searchable library. You choose a session by time, body area and
mood, practise it in the YouTube app, then come back and record it.

Strict TypeScript on `src/ds/`. Entry: `mat-days-react.html` → `src/mat-days/main.tsx`.
Listed in `apps-registry.js` (index.html card and The Cabinet) from Release 1.
The release number shows at the foot of Settings (`app/release.ts`).

## The look

*(Release 12, 2026-12-22.)* An airy room in the morning. Light, round and thin; it should feel like
the space around a practice.

- **One family of colour.** Paper, hairlines, ink and accent are one eucalyptus green at different
  depths, in light and dark. Lavender is its one companion, for the app's asides (the pace, the reason
  for a pick) and your own words. Only a warning or a deletion may be warm. A series, a collection or a
  chart never gets a colour of its own: the thumbnails already bring theirs. `lib/rhythm.test.ts` fails
  on a stray hue, and checks every ink at 4.5:1.
- **Progress is a breath line** (`BreathLine`): a thin wave from a series' first day to its last, drawn
  in as far as you've practised, with a small bead where you are. A skipped day stays faint.
- **Days are dots and circles.** The week (`WeekDots`), the year (`YearDots`), the calendar and a series'
  days: larger or fuller for a longer practice, never a solid block. Never a streak or a count of misses.
- **Space before lines, lines before boxes.** No cards. Hairlines only between rows of a list.
- **One filled button to a screen**, a pill; any other Start is tinted. A chosen option is filled too: see below.
- Alegreya at its lightest weight for reading, Inter for operating, labels in sentence case.
- The figures under Practise for (`components/Pose.tsx`) suggest a posture and don't teach it.

### Chosen or not

*(Release 14.)* WCAG 2.2 AA, in both themes, held by `styles/states.test.ts`:

- **What can be pressed or typed in has an edge at 3:1** on every ground: `--color-border-2`. `--color-border`
  is only for hairlines between rows, never for a control.
- **What is chosen is filled with the accent**, its words in `--color-on-accent`. The soft tints
  (`--sf-sage-soft`, `--sf-lavender-soft`) are about 1.1:1 against the page, so they never say "on" by themselves.
- **Where a fill would be too much, a shape says it as well as the colour**: a bar over the current tab, a full
  ring beside a way to pick, a tick on a done day and a skip mark on a skipped one, a hollow or full bar, a full heart.
- **A press shows while the finger is down** (`app.css`), and hover styles that could be taken for "on" are only
  for a mouse, because a phone keeps the last tapped thing hovered.
- `Chip` is a shortcut and has no "on"; anything you choose is `ChipGroup` or the DS `ChoiceChips`.

### Speaking the note

"Mark as done" has The Long Listen's microphone inside its note box (`components/SpokenNote.tsx`, on
`src/shared/dictation.ts`). What you say is added after what's there, as ordinary text; recording the
practice or closing the sheet stops it. It uses the browser's own speech recognition, set to British
English, and isn't shown where the browser has none. In Chrome the sound goes to Google to be turned
into text; Mat Days keeps only the words.

## Skipping a day

A series day can be skipped on purpose (Up next, or the day's sheet). A skip is a
decision, not a miss: `SeriesProgress.skippedDays` keeps day → date, the day
counts as settled (`nextDay` passes over it, the pace counts it, a series whose
days are all done or skipped can be completed), and the ring still shows only
what was practised. Practising a skipped day later counts it as done. Skips move
into the run record when a run ends or restarts, so My Practice's calendar keeps
them: a skip-only day has a dashed outline, a practice day that also had a skip
carries a small dot, and the day sheet lists "Skipped · series · Day N".

## Renamed — Stillflow is now Mat Days

The app was called Stillflow until 2026-11-27; the name sat too close to InFlow.
Everything a person sees and every file and identifier moved to Mat Days
(`mat-days-react.html`, `src/mat-days/`, `public/mat-days-*`, `useMatDays`,
`MatDaysRepo`). What deliberately kept the old name, because changing it would
strand existing data:

- the IndexedDB database `stillflow` (`openRepo` in `store/repo.ts`);
- the localStorage/sessionStorage keys `stillflow:*` (theme, filters, sort,
  pending launch, Surprise Me, collection sequence);
- `app: 'stillflow'` in backup and catalogue files, so older backups restore
  and new ones still open in an older build.

The old address is retired in two steps. `vercel.json` redirects
`/stillflow-react.html` to `/mat-days-react.html` (temporary, so it can be undone),
and `public/stillflow-sw.js` is now a retiring worker: an installed old app
fetches it on launch, and it clears the `stillflow-` caches, unregisters, and
sends the window to the new address. The installed icon still says Stillflow
until it is removed and Mat Days is installed from the new page; the manifest
`id` changed, so the browser treats it as a new app.

## After Release 9 — one shape for an offered practice

Today's "Your next practice", its "Or something else" pick and the series page's "Up
next" are one component, `PracticeBlock` (with `NextDay` for series days) in
`components/NextDay.tsx`: thumbnail with the length on its badge; label, title and one
line of meta; an italic note (the pace, or why it was picked); anything particular to
the card (Today's 10/20/30); then Start and one quiet companion on one row. Change the
shape there, not in a screen. The series day sheet shows the start of the day's own
description, wrapped around its thumbnail, instead of repeating the theme.

## Release 9 — 2026-11-21 (full audit)

Every page was opened on a phone-sized screen in light and dark (no overflow, no unnamed
buttons, no console errors), and every flow was run end to end: fresh install, restore,
each Practise for card and body area, search, filters and every sort, mark as done with
the finish moment, series tick, untick, abandon, start again and complete, collections,
every Surprise Me mode, hiding, adding and deleting a session, backup, theme, erase all.

Fixed:
- Surprise Me reasons could read "You've been focusing on recently. Today: a practice";
  they now name what is known ("a gentle hips practice for flexibility"), use "an" where
  it belongs, and only mention a recent lean when there is one.
- Choosing a way to pick in Surprise Me now picks straight away; before, the old pick
  stayed on screen under the new mode.
- A completed series' closing page appeared inside the card on the Series list and not
  on the series itself; it is now on the series page, and the finished run isn't repeated
  under Earlier runs.
- A practice of a second copy of a series day (the channel has a few re-uploads) now
  counts the day, in progress, the finish line and the closing page; unticking removes
  either copy.
- Release 8's description reading didn't re-read titles, so sessions imported by an older
  reader kept missing what their title says ("7 Minute Morning Meditation" with no
  style). The load-time fill now reads title and description together.
- Series days with no theme ("Prana - Day 3") read as "Day 3" under "PRANA", instead of
  repeating the series name.

Tidied:
- One word for the library: "catalogue" is gone from the screens (Settings › Library,
  export files named mat-days-library-*).
- The session page lists only what is known: no column of "Not set", no second
  "Posted" line. The badge says "Details are a guess" / "Details read from YouTube".
- Collections use the short titles with their series and day, and drop "Style not set".
- Settings › Find a session to edit lists matches as you type instead of the whole
  library; hidden sessions show short titles.
- The series Mark done button no longer wraps on narrow phones; copy that still said "Perfect Match", "the YouTube app" or "not set"
  now matches the rest of the app.

## Release 8 — 2026-11-21

- **Descriptions are read, not just titles.** The opening of each video's description
  (before Adriene's "- - - -" divider, first ~450 characters) fills in styles, body areas,
  goals and a plain-word intensity (`readDescription`, `readVideo`). Everyday phrases that
  would mislead ("come back to", "set the tone", "powerful") are set aside first. On the
  real library: sessions with a body area 79 → 227, with a goal 121 → 471, with a style
  85 → 194, with an intensity 49 → 158. Existing sessions are filled in on load
  (`readDescriptions`), only while still a guess, only by adding; new channel imports
  read both. A description that calls the video a vlog marks it as not a practice.
- **Backups go where you keep things.** Save a backup opens the phone's share sheet with
  the file (Drive is two taps away on Android; `shareFile` in `src/shared/share.js`),
  and downloads where files can't be shared. It counts as saved only once shared or
  downloaded, so dismissing the sheet keeps the reminder. Settings and Today use one rule
  for when a backup is due.
- **A full copy in Notion** (`app/copy.ts`, 2026-12-23), if you connect a page: the same backup file, saved while the
  app is open and offered to another device. One device at a time. With it on, the backup reminder keeps quiet.
- **Housekeeping.** Filters saved before Release 7 as raw fields (Recovery + Very gentle +
  Gentle) are read back as the named Practise for card (`upgradeFilters`). Styles and
  code left over from removed panels (week bar, leanings, the old hero, `topValues`) are
  gone.

## Release 7 — 2026-11-21

- **The library learns from your practice.** "Mark as done" asks how it felt (Gentle,
  Steady, Strong) and, optionally, what it was good for (Calm, Energy, Strength…; Hips,
  Back, Shoulders…). Feel fills in the session's intensity where none is set (or only a
  title guess); goals and areas are added, never removed (`learnFromPractice`). Cards no
  longer show "No style yet" or empty intensity dots.
- **Picks follow the hour.** Mornings lean to waking-up practices, evenings to winding
  down, late night to short quiet ones; midday is open (`momentOf`, matched on titles).
  More ideas never repeats Today's own pick.
- **A gentle return.** Five or more days since your last practice: Today says welcome
  back and offers something short and soft (5–20 min, relax or restore); a series waits
  with "Day N is waiting whenever you are" instead of a pace.
- **Series read as a journey.** Each day tile shows its theme from Adriene's title (Here,
  Open, Deepen…). A completed run opens with a closing page: dates, hours on the mat,
  the days you'd return to and the notes you wrote.
- **A moment when you finish.** After recording, the week's ring fills and one line says
  where you are ("MOVE · Day 3 done, 27 to go", "Your 4th practice this week"). Ticking
  a series day says how many are left.
- **My Practice to read back.** A month calendar shaded by minutes, your notes, the week
  as a ring, short titles throughout, body areas read from titles too.
- **Ratings at the right moment.** The second time you record a session you haven't
  rated, the sheet asks whether you'd practise it again; an existing rating is prefilled.

Follow-up: a series day's sheet leads with Start; ticking it is a small "Mark done" tag
beside it ("Done 19 Nov" once ticked, tap to untick), and the day reads by its theme.
Opening videos on Android now defaults to the app Android uses for YouTube links (an
`intent://` with no package), so a patched player such as Morphe or ReVanced opens
instead of Google's app. "A named app" pins a package; "Official YouTube" pins Google's.

Follow-up 2: My Practice drops "Last 30 days" (calendar, notes and history cover it).
Suggestions skip practices made for women's particular needs (pregnancy, the cycle,
menopause, "for women"; `isWomenSpecific`) on Today, Surprise Me and Practise for, on by
default under Settings › Surprise Me; they stay in Explore and search. Pelvic floor and
other generic titles are not caught. Surprise Me shows the short title and hides an unset
intensity, like the cards.

Audit and wording (same release): one set of words everywhere: "Mark as done" for a
session, "Mark done" / "Untick" for a series day, "Abandon" / "abandoned" (no more "set
aside"), "My Practice" and "Surprise Me" as names, "Today" instead of "Discover" in
Settings, the weekly goal described as a ring. The return banner reads "Back from
YouTube" and uses the short title.

## Release 6 — 2026-11-21

- **Four tabs:** Today, Explore, Series, My Practice. Surprise Me lives on Today
  ("More ways to choose") and keeps its own page (`#/surprise`, with a way back);
  Collections sit inside Explore behind "All sessions | Collections". Old links still work.
- **Today** leads with one obvious next step: the next day of your first active series,
  or one practice picked for today, re-picked for 10, 20 or 30 minutes or shuffled.
  The week's minutes show as a ring against your weekly goal (tap it for My Practice).
- **Due for a repeat:** sessions rated "Want to repeat" or "A staple" come back after six
  weeks unpractised, "Happy to repeat" after three months (`lib/today.ts`).
- **Short card titles:** a series day reads as its theme ("Open") with "MOVE · Day 2"
  above it; other titles drop a trailing "| Yoga With Adriene". The session page keeps
  the full YouTube title.
- **Backup reminder on Today:** after ten practices with no backup, twenty since the last,
  or a month on with anything new. "Save a backup" downloads it there; "Not now" waits a week.
- **Videos that no longer play:** with the API key, "Check for updates" also asks YouTube
  which library videos still play (`/api/youtube-channel?ids=`, 1 unit per 50, folded into
  the existing function). Missing ones are tagged `unavailable`: marked on cards and the
  session page, never suggested, kept in history. A video that comes back is cleared.
- **No demo records:** new installs start empty, pointed at "Import the whole channel".
  Existing demo records are removed once ten real sessions exist, unless you practised,
  rated, favourited, collected or linked one.
- **Editor:** posted date, tags and "How sure / Where from" fold under "More details".
  Changing a title guess's style, body area, intensity or series marks it as yours
  (sure, entered by you) unless you set those yourself.
- **Home-screen shortcuts** (long-press the icon): Today's practice, Surprise me, Series,
  My practice.

Follow-up (same day): practices logged in My Practice with dates before you pressed
Start now count towards the series (a first run counts everything; a later run counts
what came after the previous one ended), and "Started" shows the first such date. Less
space between the app bar and each screen's title.

Follow-up 2: "Practise for" cards and body areas are one named filter each (shown as a chip
and at the top of Filters), matched by classification or by words in the title, since most
channel sessions carry no classification: restore 42, energise 43, relax 63, strength 42,
flexibility 29, mobility 24, balance 23, posture 22, short 127 on the real library. Vlogs,
trailers, tips, Q&As, kids' yoga and pose tutorials (`isExtra`) stay searchable but are never
offered by Practise for, Today or Surprise Me. Explore's search and filters scroll away with
the page; the sort sits beside Favourites, with shorter labels.

Audit fixes shipped just before (6d61041): a whole-channel re-import in "update" mode no
longer overwrites reviewed classification or drops your tags; posted dates and "last
checked" use the local calendar day; unmarking a series day is one toast with one Undo;
deleting a practice from its sheet no longer shows two toasts.

## Release 5 — 2026-11-20

- **New settings**, three of them asked for in the original brief:
  - Intensity you usually want, and Goals you practise for (both feed Perfect Match and the
    suggestions).
  - How Surprise Me starts.
  - Light, Dark or Device theme, applied before first paint.
  - A switch for the "Did you finish?" prompt.

  Default instructor moved to Catalogue, where it applies.
- **Settings layout:** one setting per row, its label and a one-line explanation on the left
  and a compact control on the right (minutes in a small box with "min"). Wide controls sit
  under their text on phones. This replaces the side-by-side fields whose labels wrapped
  unevenly and threw the inputs out of line.
- **Session pages no longer overflow the screen.** Adriene's descriptions carry long
  unbroken links that widened the page (it looked zoomed in). Long text now wraps, the page
  never scrolls sideways, and the description shows only what comes before the channel's
  "- - - -" divider, with "Show the full description" for the rest. Checked on all 773 session
  pages at phone width.
- **Editor:** every field gets a full line, so labels no longer wrap beside a neighbour and
  the two "How sure / Where from" pickers show their whole text. Length has a short hint
  ("Minutes, like 28 or 28:30"). Intensity is five equal steps of rising bars, with the
  chosen level named underneath; tap the chosen step again to clear it.
- **Transitions:** each screen settles in with a short fade and rise (320 ms, opacity and
  transform only, off with reduced motion). The bottom-bar icons ease between states.
- **Margins:** one shared side margin (`--sf-gutter`): 20 px on phones (was 16), 28 px from
  600 px up. The header, page edges and scrolling rows all use it.

## Release 4 — 2026-11-20

An audit with the real channel loaded (773 practices), a redesigned progress panel and a
copy pass.

- **Posted on YouTube:** each video's publish date shows on its page and on cards. Explore
  sorts by Newest or Oldest on YouTube, and opens newest first. You can set the date by hand
  in the editor.
- **Progress panel:** a progress ring with the count, the start date and a pace pill. Then an
  Up next card naming the day's theme from its title ("Day 2 · Notice"), its length, and
  Start and Mark done side by side as equal-sized buttons. Complete early and Abandon sit
  in a footer.
- **Audit fixes:**
  - Series re-reading now runs on every load, so sessions imported later (from a file or a
    backup) are placed too. It skips any session whose series you set by hand
    (`series-by-hand` tag).
  - Pace no longer says you're behind on the day you start.
  - Demo records stop being suggested once ten real sessions exist.
  - Settings' session list is capped at 100 rows (type to narrow it).
- **Copy:** every screen's heading now names the screen. Jargon is gone: "Android intent",
  "Confidence: inferred", "Plain https link". The same idea now has the same name everywhere
  (Body area, Goal, Level, Length). Import problems say how to fix them, for example
  "No length: add minutes, like 22 or 22:30".

## Release 3 — 2026-11-20

- **Series days are read correctly from every real title.** The first reader expected one
  title format and capital letters. The channel has used about six formats since 2015
  ("Flow - Day 21 - Curious", "Day 8 - Rest | MOVE - A 30 Day Yoga Journey",
  "Return - 2 - Ground"…), and the reader misfiled "TRUE - Day 12 - CENTER" under CENTER.
  The rule now: the series is the name written right before the day, or, in titles that open
  with "Day N", the last segment. `channel.titles.test.ts` checks all 800 real titles
  (fixture: `lib/__fixtures__/ywa-titles.json`). Every journey day lands in place, and
  nothing else on the channel gets pulled into a series.
- **Ticking a day that has its video in your library records a practice** in My Practice
  (unticking removes it again, with an Undo option). A day without a video is still ticked
  on the series only.
- **One-off repairs on load** (`lib/migrations.ts`): channel sessions get their series re-read
  from the title, and earlier ticks of days now in the library become practice entries on
  the date they were ticked. Both are idempotent.

## Release 2 — 2026-11-20

- **Yoga With Adriene on YouTube** (Settings), only ever on request:
  - **Check for updates** reads the channel's newest uploads and stops at the first page
    of videos you already have.
  - **Import the whole channel** reads every upload (~750).

  Both end in the ordinary import review. Titles, durations and publish dates come from
  YouTube. Style, body area, a provisional intensity, and series + day (MOVE Day 8…) are
  read from the title (`lib/channel.ts`) and marked `inferred` / `low`. Videos under four
  minutes (shorts) are left out.
- **`api/youtube-channel.js`** (the repo's 10th serverless function) reads one page per call:
  - **With `YOUTUBE_API_KEY`** set on the Vercel project: the YouTube Data API v3 uploads
    playlist, with durations. A full import costs about 32 of the free 10,000 daily units.
  - **Without it:** the channel's public RSS feed. That's the 15 newest uploads, with no
    durations, so it can tell you something is new but rarely import it.

  No scraping either way. The worker never caches `/api/`.

## Release 1 — 2026-11-20

The first release, audited the same day.

- **Library:** Discover, Explore (every filter in the brief, plus filtering by repeat interest),
  session pages, the YouTube app hand-off with browser and embedded-player fallbacks, and
  "Did you finish…?" when you come back.
- **Series:** Adriene's January journeys (30 Days of Yoga 2015 … FLOW 2024) and the shorter
  PRANA (2025, 7 days) and RETURN (2026, 4 weeks), plus series you create yourself. You can
  start, tick days, see where you are and your pace, abandon, complete (early if you
  like) and start again. Earlier runs are kept.
- **Repeat interest:** the 1–5 rating means how much you'd like to practise a session again,
  not how good it is. It's drawn as rising steps, not stars. Filter and sort by it.
  "Once was enough" is rarely proposed by Surprise Me.
- **Surprise Me, practice history, collections, import/export, backup/restore**, plus the
  quality-of-life changes from the audit: undo for a deleted entry or a removed collection item,
  adding sessions from inside a collection, hiding a session from suggestions, sharing a session,
  a CSV template, a backup reminder, a request that the browser keep the app's storage, "/" to
  search, Shuffle again, toasts kept above the bottom bar, and an editor whose Back skips the saved form.
- **Audit fixes:** a launch whose session was deleted could leave "Did you finish…?" pending
  forever; recording a practice another way didn't clear the prompt; an empty default
  instructor produced sessions with no instructor; reordering a collection silently dropped
  sessions no longer in the catalogue; sessions hidden from suggestions also vanished from Explore.

## Rules that are easy to break

- **Never invent video metadata.** Import and the editor derive only the canonical
  watch URL and YouTube's `hqdefault` thumbnail from a video id. A missing
  intensity stays `0` ("not classified"), a missing list stays empty, and
  unknown vocabulary values and extra columns are kept with a warning, never
  dropped. Inferred data is labelled in the UI (`ConfidenceNote`).
- **Demo records are not videos.** `data/demo.ts` holds 16 records marked
  `isDemo`, titled "Demo ·", and classified `inferred`/`low`. Their Start Practice opens
  a YouTube *search*. They are seeded once per device (`repo.seedOnce`); once
  deleted they stay deleted, and a reset doesn't bring them back.
- **Catalogue and personal data never share a key prefix.** `sf:v1:session:*`
  vs `user:*`, `history:*`, `collection:*`, `prefs`. A catalogue import, even
  "replace", keeps the existing id, so favourites and history stay attached.
- **Series facts are sourced.** `data/series.ts` holds only the name, year, length and a
  `sourceUrl` per series. No day titles or video ids. A day comes alive when a catalogue
  session carries `series` (matching a name in `match`) and `seriesDay` (or "Day n" in its title),
  or when you link one by hand. Until then it opens a YouTube search.
- **Series progress is derived, not double-entered.** A day is done when you ticked it, or
  when its linked session is in practice history between the run's start and end
  (`lib/series.ts`, `doneDays`). `idle` progress exists only to hold links.
- **Rating = repeat interest** (`REPEAT_LABELS`), never quality.
- **Opening a video never marks it complete.** Start Practice records a
  *pending launch* (localStorage `mat-days:pending`). After 60 s away, the shell
  offers "Did you finish…?", and only the user's confirmation writes history.

## Opening the YouTube app

`lib/youtube.ts`. Start Practice is a real `<a>`, because Android and iOS only
pass a URL to an app on a genuine user tap.

| Platform | Default href | Why |
|---|---|---|
| Android, "Hand to the YouTube app" (default) | `intent://www.youtube.com/watch?v=ID#Intent;scheme=https;package=com.google.android.youtube;S.browser_fallback_url=<https URL>;end` | In an installed PWA, other-origin links open in a Custom Tab, and App Link hand-off from there is unreliable. The intent names the app; if the app is missing, Chrome opens the fallback URL. |
| Android, "Plain link" | `https://www.youtube.com/watch?v=ID` | Lets the OS's App Link handling decide. |
| iOS, desktop | `https://www.youtube.com/watch?v=ID` | A Universal Link on iOS; a browser tab elsewhere. |

There is never a `youtube://` scheme. Every detail page also has **Open in
browser instead** (plain https) and **Play here instead** (an embedded
`youtube-nocookie.com` player). Settings → Opening videos has a hand-off
test: paste any link and try the three forms on the device.

## Layout

```
src/mat-days/
  domain/   types.ts (Session, PracticeEntry, …), vocabulary.ts (closed lists)
  lib/      youtube, filter (search/filter/sort + intentions), importExport + csv,
            recommend (Surprise Me), practice (history maths), seeded, download
  store/    repo.ts — the only module that knows about IndexedDB
  app/      router.ts (hash routes), state.tsx (one context, write-through)
  components/  Shell, SessionCard, StartPractice, Sheets (complete / collection), ui
  screens/  Discover, Explore, SessionDetail, Surprise, Series, Practice, Collections,
            Settings (+ ImportPanel), SessionEditor
  data/     demo.ts (marked demo records), series.ts (sourced series list)
  App.test.tsx, __tests__/  use-case tests on an in-memory store; integrity and fuzz tests
```

Storage goes through `src/shared/kvStore.ts` (promoted from The Long Listen),
in an IndexedDB database of its own called `mat-days`. To move to Supabase,
write a `KeyValueStore` backed by it, or a second `MatDaysRepo`. Nothing
above `store/` changes.

## Environment

| Variable | Where | Needed for |
|---|---|---|
| `YOUTUBE_API_KEY` | Vercel project env (server only, never sent to the browser) | Importing the whole channel with durations. Optional: without it, Check for updates sees the 15 newest videos. |

To get one: in Google Cloud Console, enable **YouTube Data API v3** in a project (the one
holding `GOOGLE_PLACES_KEY` will do), create an API key, restrict it to that API, add it in
Vercel → Settings → Environment Variables, then redeploy.

## Import format

JSON (an array, or `{ "sessions": [...] }`, which includes Mat Days' own
exports) or CSV with a header row. Required fields: `title`, `youtubeUrl` or
`youtubeVideoId`, and `durationMinutes` (`22`, `22:30` and `1:02:30` are all
accepted). Add `series` and `seriesDay` to place a session in a series. In CSV, a list goes in one cell, separated by `|` or `;`.
Duplicates are matched by video id, both against the library and within the
file. You choose skip, update (fill in non-empty values) or replace.

## Surprise Me

`lib/recommend.ts`, local and deterministic under test. Eight modes. Each one
filters and weights the catalogue and produces a plain-language reason from
the last 30 days of history. Shared adjustments:
- anything practised in the last 3 days is weighted ×0.15
- anything already shown in this sitting is skipped until all candidates have been shown

## Phases

- **Phase 1, done:** shell and navigation, Discover, Explore (search, every filter
  dimension, custom duration range, 9 sorts, grid/list), session detail,
  YouTube hand-off with browser and embed fallbacks, IndexedDB persistence,
  JSON/CSV import with preview and export, full backup and restore, reset,
  PWA (manifest, icons, scoped offline worker), responsive layout, branding.
- **Phase 2, done ahead of schedule** (needed by the release acceptance criteria): favourites, ratings, notes,
  completion and history editing, collections (reorder, play in sequence),
  all eight Surprise Me modes with constraints.
- **Still to do:** weekly planner; a Practice Balance chart and a
  neglected-categories summary (My Practice currently shows top styles and
  body areas only); user-adjustable recommendation weights (now constants in
  `recommend.ts`); bulk edit and classification; optional
  YouTube Data API (env key, never required); instructor management UI.

### Release 14 — 2026-12-31: chosen or not, plainly

"Mark as done" was hard to read: a chosen "Calm" differed from its neighbours by 1.15:1, and the bars under
"Practise it again?" could hardly be seen before they were set. The same tint said "on" across the app. Every
toggle, tab, tick and picker now follows *Chosen or not*, above. The repeat bars are also twice as wide to tap.
The week, the year and the breath line are pictures with their figures beside them, and stay soft.

### Release 13 — 2026-12-22: filters that mean it

"Build strength" returned 199 of 779 sessions, many of them stretches. Since Release 8 any
mention of a word in a description counted: "stretch, strengthen and soothe" made a session
Strength, "stagnant energy" made it Energise, "restorative postures" Posture, "a higher power"
Challenging, and the titles of other videos linked from a description counted as well.

- **`lib/reading.ts` is now the one place that reads a video**, and its title patterns are the ones
  "Practise for" uses. A word in a title is enough. A description needs one phrase that says
  what the practice does ("build strength") or several different hints, and a title that is plainly about
  something else (a stretch, a bedtime practice) can veto it. "Increase flexibility, build
  strength" as a list of yoga's general benefits is only a hint of either.
- **Left out before reading:** links to other videos, what tomorrow's practice is, and more
  everyday phrases.
- **Some filters gained sessions** the old words missed (Restore has "restorative practice" and "rest day").
- **`reading.test.ts` holds real videos both ways**, in and out. Extend it before a pattern.
- **Saved libraries are tidied once** (`retidy`, `tagReaderVersion`): what the old reader
  guessed and the new one doesn't is taken back. Goals and areas you added, intensities from how a
  practice felt, and reviewed sessions stay. `readerBefore13.ts` is the old reader, frozen for that.

### Release 12 — 2026-12-22: lighter

Release 11 drew each series as a woven mat with its own dye. The owner found it heavy and blocky, and
its colours unrelated. Replaced by The look, above, with new light and dark palettes. Don't bring back
per-series colours, textures or solid progress bars.

### Release 11 — 2026-12-22

- The week and a new **Your year on the mat** by minutes practised, a figure for each way to practise,
  and a finish moment that moves the series on by the day just done.
- **The practice note can be spoken.**
- Explore shows two sessions across on a phone. My Practice opens with the latest three months of
  history and a button for the rest. The session page's buttons are in order of use: Start, Mark as
  done, then one row for Favourite, Collect, Share and Hide.
- A series says how much of it is in your library only when something is missing.
- Labels, tab names and hints that were too faint to read comfortably are darker.

### Release 10 — 2026-12-21: a new January series

A January journey is named only weeks before it starts, so it can't be in
`data/series.ts` in time. Until now its videos came in with no series and no day.

- **Your own series take their days from video titles**, as the built-in ones do
  (`placeInSeries` in `lib/channel.ts`): on import, when you create the series, and on
  every load. Built-in series win, so one you name "Flow" can't take FLOW's days. A series
  set by hand still isn't touched.
- **Checking the channel offers a series it doesn't know** (`lib/newSeries.ts`), before the
  import review: from the announcement's title, a first practice, or two numbered ones, in
  uploads of the last 120 days. The number of practices is filled in only when a title
  states it; otherwise it's left for you. "Not now" imports without it, and the next check
  asks again.
- `newSeries.test.ts` replays every January since 2016 on the channel's real titles, and
  checks that nothing is offered when every series is known.
- Known limit: a new series that reuses an old name ("Flow" again) goes into the old one.

### After Release 9 — the series band on Today, a tappable calendar

- (The rings here and in the releases below are now a breath line and dots: see The look.)
- Today's "Your next practice" is drawn as the series page draws its run: the
  progress band (`components/SeriesBand.tsx`: ring, days done, started, pace, and
  on Today the series name) above the next day in the shared `NextDay` shape. The
  card no longer repeats "3 of 30 done" or the pace under the practice. Other
  series on Today keep the compact card.
- My Practice: a shaded calendar day opens a sheet of what was practised that day,
  in the series day-sheet style (thumbnail with the video's length, where it comes
  from, how it went, the note, Edit). Practised minutes show only when they differ
  from the video's length. "Your notes" is gone; History shows each note on its
  own italic line instead.

- Multi-choice chip rows (`ChipGroup` in `components/ui.tsx`: Filters, the session editor, Settings, Surprise Me) are the design system's `ChoiceChips` in `many` mode under a `ChoiceGroup` heading (R-064, 2026-12-14). The local `Chip` remains only for one-shot shortcuts (the Good-for sheet moved to `ChoiceChips` in Release 14).
