# KeyPath — tutor design (v0 “taster”)

The design of the learning app that follows the probe (`KEYPATH.md`), and
the record of what's been built (§9). The hardware questions are answered in
`KEYPATH.md` §1; this document is about **what Nora does with it**.

Decisions below were taken with Gabriel on 2026-09-24. Open questions are at
the end: some can only be answered by Nora.

---

## 1. Principles

1. **Confidence first, precision later.** Correcting is a setting, never a
   default punishment. KeyPath may *suggest* raising the bar; it never does so
   by itself.
2. **She chooses.** No single prescribed route. The taster offers every kind
   of learning from the start and lets her pick, every time.
3. **Measure, then deepen.** The taster exists to find out what Nora actually
   responds to. It records what she opens, finishes, abandons and returns to,
   so the next round of work follows evidence, not guesses.
4. **Private by default.** Progress stays on the phone it was made on; songs
   she or Gabriel add are never uploaded or committed (`KEYPATH.md` §7).

---

## 2. People and profiles

| Profile | Starting point | Device |
|---|---|---|
| **Nora** | Plays some tunes by ear, a little with both hands; has used Simply Piano and Flowkey; **doesn't read notation** | Poco F3 (compatibility check pending, `KEYPATH.md` §2) |
| **Gabriel** | **Total beginner**; also the first real test of the beginner path | Galaxy S24 |

Both start from the beginning (“a reset”); anyone can **test out** of early
steps (§4, Journey).

### Per-profile settings

| Setting | Options | Default |
|---|---|---|
| Language | English · Română | **English** |
| Note names | Follow language (C D E / Do Re Mi) · C D E · Do Re Mi · Both (“C / Do”) | Follow language |
| Names on the keys | On · Off (the falling notes keep their names either way) | On |
| Finger numbers on the notes | On · Off (only songs with written fingering have any: the starter pack and the Journey's tunes, not added songs) | On |
| On a wrong note | Easiest first: **Wait for it** (song pauses until the right note) · **Show it** (wrong key flashes, song continues) · **Keep going** (nothing live; report at the end) | **Wait for it** (changed after step 5; players created before keep what they had) |
| Timing | Relaxed (wide window; early/late never counts against) · Normal · Strict | Relaxed |
| End-of-piece report | Off · Short (stars + one “try this next”) · Detailed (which bars/notes, early/late) | Short |
| Wrong notes affect stars | Yes · No | No |
| Sound through the keyboard | 0–100 (the probe's control) | 0 |

Reports lead with **what went right** before any correction.

### The ramp

After a piece that went very well, the report suggests the next rung, one
setting at a time, and changes nothing unless she says yes
(`nextStep()` in `engine/settings.ts`):

| Rung | On a wrong note | Timing | What she's learning |
|---|---|---|---|
| 1 | Wait for it | (none: no clock) | the notes, with no time pressure |
| 2 | Show it | Relaxed | playing in time, mistakes shown gently |
| 3 | Show it | Normal | tighter timing |
| 4 | Keep going | Normal | playing it through, like a performance |
| 5 | Keep going | Strict | polish |

Two more axes are chosen per song, not suggested: **speed** (50 → 75 →
100%) and **hands** (right → left → both). **Names on the keys** has its own
moment: passing the Journey's reading check (step 6) offers to turn them
off, since she can then read a note and find its key without the label.

Until then, key names stay on in the reading check: its skill is staff →
name, and name → key was already tested in step 2.

Romanian needs ș ț ă â î: fonts must include the **latin-ext** subset (see the
font rules in `DEPLOY.md`; Loom's `fonts.css` is the worked example).

---

## 3. Home: four doors

A home screen with four equal doors. No gate between them, no required order.
The last one used is remembered, not forced.

| Door | Taster version (v0) | Borrowed from |
|---|---|---|
| **A. Songs** (the backbone) | 5–10 starter pieces + your own MIDI files. Learn right hand → left hand → both. Falling notes on a keyboard, with letter names. Then play it through | Flowkey, Simply Piano |
| **B. Journey** | A small map of ~6 steps: find middle C → C-D-E → a five-finger melody → first chord → first two-hand piece → first bar of real notation. Each step can be **tested out** in ~30 s: if you can already do it, it unlocks and you move on | Simply Piano |
| **C. Challenges** | Three games: **note race** (find the key shown, by name or on a staff, against the clock), **rhythm echo** (KeyPath plays a rhythm, you copy it) and **chord catch** (a chord is named, play it) | Rhythm/party games |
| **D. Studio** | Free play over a keyboard Style; record, play back, keep favourites. After a song in A: a **“make it yours”** moment: play its melody over a Style, or invent an ending | nothing mainstream |

A and D are linked on purpose: every learned song offers a creative follow-up.

---

## 4. The shared engine (where the real work is)

All four doors run on one engine, so each door is a thin layer.

```
MIDI layer (built, src/keypath/midi/)  →  Judge  →  Feedback policy  →  UI
                                            ↑
                                        Song model  ←  starter pack / MIDI import
```

- **Song model.** Notes with start, duration, hand, and optional bar lines;
  tempo and time signature. Built from the starter pack or an imported MIDI
  file.
- **Judge.** Compares what's played with what's expected, using every rule the
  probe established (`KEYPATH.md` §1):
  - listens to **channels 1–8 only**, never the accompaniment (9–16);
  - **timestamps**, not arrival time;
  - a **“together” window** for chords, starting at 60–80 ms and tuned on Nora;
  - a **minimum velocity** so a grazed key doesn't count;
  - an **octave check** at the start (“press middle C”), because Transpose and
    the voice Octave settings shift note numbers.
  The judge always scores the same way whatever the settings, so progress stays
  comparable.
- **Feedback policy.** Turns judge results into what she sees and hears,
  according to her settings (wait / show / keep going; report depth).
- **Clock.** Can follow the keyboard's own tempo (MIDI Clock) or run its own.
- **Rendering rule:** update the screen at most once per frame, never per MIDI
  message (measured in `KEYPATH.md` §1).
- **Dropped keyboard:** pause when the input disappears, resume when it's back.

---

## 5. Songs: where they come from

1. **Starter pack**, built into the app: 5–10 short **public-domain** melodies,
   arranged by us for beginners (candidates: *Ode to Joy*, *Twinkle Twinkle*,
   *Frère Jacques*, *Au clair de la lune*, *Melc, melc, codobelc*). The
   arrangements are ours; each gets a provenance note, as `KEYPATH.md` §7 and
   `content-boundary.test.js` require. They are stored as data in source code,
   not as `.mid` files, so the boundary test stays strict. **Ten now**: the
   first four with step 3, then Hot Cross Buns, Mary Had a Little Lamb,
   London Bridge, Jingle Bells (chorus), Happy Birthday and the opening of
   Für Elise, before Nora's first look. *Melc, melc, codobelc* still waits
   for a checked melody (§10). Every song has **Listen**, which plays it on
   the keyboard (or the phone) before she tries it, at the chosen hands and
   speed, the keys lighting as it goes.
2. **Your own MIDI files**: **Add song** opens a `.mid` from the phone.
   - It stays **on that phone** (IndexedDB), never uploaded, never committed.
   - **“Which part do you want to learn?”**: a short preview of each track, with
     the melody/piano part suggested, and you confirm.
   - A range check against the keyboard's 61 keys (C2–C7), with **melody
     only** and **slower** options for pieces too hard as written.
3. **Not supported:** songs from Flowkey or Simply Piano. Their libraries are
   licensed and locked, and KeyPath won't try to extract them. MusicXML comes
   later, when notation becomes a Journey skill.

---

## 6. Data: local first

- Profiles, progress, settings, imported songs and the engagement log live in
  **IndexedDB on each phone**. No accounts, no server, in the taster.
- KeyPath asks Chrome for **persistent storage** (`navigator.storage.persist()`),
  which is granted more readily to home-screen apps, and checks the answer.
- A **weekly backup nudge**: one tap saves or shares a small file; the app can
  restore from it.
- **Share progress**: like the probe report, a JSON summary Gabriel receives
  on his phone.
- Every record carries a profile id and timestamps, so it can be **uploaded
  as-is** when the family account (`KEYPATH.md` §7, Supabase) arrives.

### The engagement log (what makes the taster an experiment)

Per profile, local only:

| Event | Fields |
|---|---|
| session start / end | time, device |
| door opened | A / B / C / D |
| item started / finished / abandoned | song, step or game; duration; stars; settings in force |
| setting changed | which, from, to |
| suggestion shown / accepted / ignored | e.g. “try Wait for it” |

After **2–3 weeks** the questions are: which door does she open first? Where
does she stay longest? What does she finish, and what does she abandon? Does
she come back the next day? The answers decide whether to deepen A, B, C, D or
a mix.

---

## 7. Out of scope for the taster

Accounts and sync · a content server · notation rendering (beyond a small staff
in a late Journey step) · MusicXML · native Android · the Cabinet/registry
listing (added when stable, per `CABINET.md`).

---

## 8. Open questions

**For Nora** (Gabriel to ask when she's back):
1. What did you like in Simply Piano and Flowkey? What made you stop?
2. Is there one song you'd love to be able to play?
3. Would you rather learn songs, play games, follow a story, or make up your
   own music?

**For later:**
- **Look and feel**: a story or art direction? Her email address hints at
  *Wolfwalkers*. Depends on Nora's answers.
- **Rewards**: stars only, or streaks, collectibles, unlockable Styles? Depends
  on Nora's answers and on the engagement log.
- **MIDI out**: Studio playback and “listen first” in Songs are best played on
  the Yamaha itself. Whether it plays what it receives, in which voices, and
  whether it starts a Style on MIDI Start is untested: the test is built
  (`KEYPATH.md` §3, "Phone → keyboard") and waits for the keyboard. Studio
  was built to work either way.

---

## 9. Build order

Each step ships on its own and is usable without the next.

1. **Engine core, UI-free** — **built** (`src/keypath/engine/`, see below):
   song model, MIDI-file reader, part picker, range check, octave check,
   judge (wait / running, pause-resume), live cues and the end-of-piece
   report.
2. **App shell** — **built** (`src/keypath/app/`, see below): players,
   per-player settings, English/Romanian, local storage with persistence and
   backup, the engagement log, the four-door home. The probe is **Settings →
   Diagnostics**, unchanged: the connection check, event monitor, tests, tempo
   readout, phone-audio check and report.
3. **A. Songs** with the starter pack — **built** (`src/keypath/app/songs/`,
   see below): falling notes, hands, the three wrong-note modes, the end
   report. Plus **Connect the keyboard** (`src/keypath/app/connect/`), a
   step-by-step wizard so nobody reaches a song without a working
   connection.
4. **B. Journey** — **built** (`src/keypath/app/journey/`, see below): the
   six steps with test-out.
5. **MIDI-out probe test**, then **D. Studio** and the “make it yours” link
   from Songs — **built** (see below). The test is ready in Diagnostics and
   **hasn't been run on the Yamaha yet**; Studio works whatever it finds.
6. **C. Challenges**: note race, rhythm echo — **built** (see below); then
   chord catch and the race's “on the staff” mode (see *More challenges*).
7. **Poco F3 check** (`KEYPATH.md` §2) before Nora starts, then two to three
   weeks of use, read the engagement log, and decide what to deepen.
   *Skipped for now at Gabriel's call; still worth doing before she relies
   on it.*
8. **Progress** — **built** (see below): the engagement log read back for a
   parent, and shared as text, so step 7's "read the log" needs no tooling.

### Step 1 as built

```
src/keypath/engine/
  smf.ts        Standard MIDI File reader (formats 0/1, running status, tempo
                map, time signature, track names). No dependency.
  parts.ts      Track+channel parts, a suggested right/left hand (never drums),
                and a Song built from the chosen parts.
  song.ts       The Song model; notes grouped into steps (chords).
  range.ts      Fits the 61 keys? Else the smallest whole-octave move.
  octave.ts     The "press middle C" check → shift for incoming notes.
  settings.ts   Wrong-note mode, timing, report depth, stars; confidence-first
                defaults; timing windows; minimum velocity.
  judge.ts      Wait mode (song holds on each step) and running mode (each
                note judged against its moment; early / on time / late;
                missed). Pause/resume for a dropped keyboard. Listens to the
                player's channels only, via the MIDI layer.
  feedback.ts   Live cues per setting, and the report: stars (finishing
                always earns one), highlights first, bars to work on, and at
                most one suggested step up — never applied automatically.
```

It produces codes, never text: wording in English or Romanian belongs to the
app shell (step 2).

### Step 2 as built

```
src/keypath/app/
  Shell.tsx          who's playing → home → door / settings / diagnostics;
                     sessions start and end with the screen (engagement log)
  router.ts          screens in the URL hash, so the phone's back button works
  store.ts           IndexedDB (idb-keyval) behind an interface; asks Chrome
                     to persist it; everything under keypath:v1:
  profiles.ts        players (name + a face), per-player settings merged over
                     defaults, the player this phone opens into
  log.ts             the engagement log: session start/end, door opened,
                     setting changed, profile created
  backup.ts          save / restore one JSON file; the weekly nudge counts
                     from the first player, never nags on day one
  i18n/              English (default) and Romanian; note names C D E /
                     Do Re Mi / both; a test keeps the two catalogues in step
  screens/           WhoIsPlaying, Home (four doors), DoorScreen (placeholder
                     until each door's step), SettingsScreen, DiagnosticsScreen
```

The doors open to "coming soon", and opening one is already logged. The
probe's own screens stay in English: Diagnostics is a technical tool.

### Celebrations and polish (before Nora's first look)

`src/keypath/app/celebrate/`: `celebrate(moment)` fires confetti in the
doors' colours (canvas-confetti, loaded on demand as in Lexi5) and a haptic
buzz. It's kept for real wins, so they stay special: a song finished (three
stars get a star-shaped burst), a Journey step passed (all six get the
biggest), a new best in Challenges, an echoed rhythm, the keyboard
connected. `useCountUp` counts numbers up (WhereItWent's odometer).

- **Report:** stars pop in one by one, the notes count up, highlights rise
  in turn.
- **Play screen:** a streak counter from five right notes in a row, bumping
  on each, bigger on every ten, and reset quietly by a wrong or missed note.
- **Journey map:** stops rise in, the path fills to how far she's come, the
  open step pulses gently.
- **Challenges:** a "+1" floats up in the race, the note pops in, a new best
  glows.
- **Home:** doors rise in, the avatar floats, and **Pick up where you left
  off** offers the last song (with her best stars) or Journey step. Every
  screen change fades in.

All of it is off under the phone's reduced-motion setting, and in tests.

### More songs and Listen first

Six more public-domain melodies in `engine/starterPack.ts`, provenance in
the file, written from memory: listen to each with **Listen** before
relying on it. Songs with rests or 6/8 time (When the Saints, Row Row Row
Your Boat) wait for rests in the song format. **Listen** plays the song
through Studio's `Playback` on the shared Keyboard/Phone route, and logs
`song_listened`.

### More challenges

- **Note race, on the staff.** A *Show the note* switch on the race's setup:
  *By name* as before, or *On the staff*, where the note is drawn alone on
  a treble staff (the Journey's `Staff`, with a `bare` option: no time
  signature, no bar lines) and has no name anywhere. White keys only, rising
  by level: C to G · C to C · up to the G above the staff. Any octave still
  counts. Its bests are kept apart from the named race (`staff` in the
  records, and in the log's `game`).
- **Chord catch** (`chordCatch.ts`, `ChordCatchScreen.tsx`). A chord is
  named; her three keys must go down together, any octave, any order, and
  each chord is judged by the Journey's own `Chords` exercise, so the
  togetherness window is the same Timing-based one as step 5 (150 / 100 /
  70 ms). Right keys that were too far apart count as *spread* and get an
  “All together!”; the next chord is only asked once every key is up, so the
  hand that just played C isn't read as the start of F. Levels: C, F, G ·
  plus Am, Dm, Em · plus D, E, A (the first black keys). Levels 1 and 2
  light the keys and spell the notes; level 3 gives only the name. 45 s.
  Names follow the note-name setting: C, Am in letters; Do, Lam in solfège.
- Records saved before these existed read back with empty `staff` and
  `chord` tables, so nobody's bests are lost.

### Studio additions

- **Count-in.** *Off · 60 · 80 · 100 · 120*, remembered on the phone. Four
  clicks (a high C on the piano, the first louder, on the keyboard or the
  phone like everything else), and the take starts on the fifth beat. Keys
  played during the count-in aren't recorded, except in its last half-beat,
  which counts as the downbeat played a hair early. Record turns into
  **Cancel** while counting. The take keeps the tempo (`bpm`).
- **Rename.** A take's **⋯** opens its name, its file and Delete. A blank
  name gives it back its number. At most 40 characters.
- **Save as a MIDI file** (`midiExport.ts`, `saveFile.ts`): format 0, one
  track named after the take, her notes and the pedal on channel 1. It is
  written at the count-in's tempo when there was one, so bar lines fall
  where she played them; otherwise at 120 BPM, with exact timing and
  arbitrary bar lines (the screen says which). Chrome's share sheet refuses
  MIDI files (its list of shareable types has no `.mid`, checked in
  Chromium's `share_service_impl.cc` on 2026-09-24), so on Android the file
  downloads to Downloads, and any app can open it from there. Where a
  browser does accept it, the share sheet opens instead.
- In the log: `studio_recorded` gains `countIn`; `studio_renamed` and
  `studio_exported` (shared, cancelled, saved or error) are new.

### Landscape

A phone on its side has about 300–360 px of height, and the playing screens
(a song, a Journey step, the three games) used to push the keys off the
bottom. Under `(orientation: landscape) and (max-height: 560px)`:
- Each playing screen is exactly the screen's height; the falling notes (or
  the prompt) take what's left, and the keys a third of the height
  (`clamp(4.5rem, 34dvh, 8rem)`).
- The title row slims down, and the keyboard's status moves beside it
  (`TopBar`'s `aside`). In portrait it stays on its own line under the title.
- The staff scales down to fit; the race's note and the chord name shrink
  with the height; Rhythm echo puts the Tap pad beside the rhythm.
Portrait is unchanged. Home, Settings and Studio scroll as before.

No full screen. KeyPath runs from a Chrome shortcut on Gabriel's phone (an
install there claims the whole site, `CABINET.md`), and #100 made the first tap
enter full screen to hide Chrome's toolbar. Chrome answers every entry with a
"to exit full screen, drag from the top" toast that no page can suppress, and
it covered the keys, so KeyPath no longer calls `fullscreenOnTap()`. It came
back briefly as a setting on 2026-12-04 and was taken out the same day: what
matters is the screen staying awake (below), not the toolbar. The layout above
is sized for a tab with the toolbar (about 290 px tall on the S24).

### Songs for everyday use

- **Her progress on the song list.** Each song she has played shows her
  best stars from a finished run (★★☆) and when she last played it: today,
  yesterday, or the date (`songs/songProgress.ts`, read from the log).
- **Rename or remove an added song.** Its **⋯** opens the title and Remove,
  which needs a second tap. Removing takes it off the phone for every
  player; the plays already in the log stay, and Progress shows the id where
  the title is gone. Starter songs have no ⋯. New in the log: `song_renamed`,
  `song_removed`.
- **The on-screen keys sound** on the phone (the probe's `SimpleSynth`)
  while no keyboard is connected: a song, a Journey step, the note race and
  chord catch. With the Yamaha connected they stay silent, since she plays
  its keys and it makes the sound. (Studio already played its screen keys.)
- **Three octaves in landscape.** On a phone on its side (the same query as
  the landscape layout), every screen keyboard grows to at least three
  octaves (`widenRange`): an octave at a time, on the side that keeps middle
  C nearest the middle, within the Yamaha's C2–C7. A one-octave song no
  longer gets keys as wide as a hand.

### Audit (2026-09-25), landscape first

A pass over the whole app, with landscape treated as the main way it's used.

**Landscape.** Every setup panel (a song; the three games; Studio's record
bar) shared one layout, `app/setup.module.css` (since replaced by the setup
console, `app/console/`; see "A shorter song setup"): small segmented controls,
labels beside them, the standard 44 px start button, with the same weights in
both orientations. In portrait each choice is its own row (label above); on a
phone on its side they flow into one row, two at most, so the keyboard stays
in view. Checked at 780×290 (the S24 as a tab) and 780×340 (as an app).
- A song's Stop sits in the corner of the falling notes, not in a row under
  the keys.
- The song report: heading, stars and buttons on the left, the rest on the
  right, so Play again needs no scrolling.
- Home: the four doors side by side. Challenges: the three games side by side.
  The song lists: two columns.
- Studio: tighter spacing; a waiting take is one row (Play, Keep, Discard).
- Rhythm echo: the two-column layout (Tap on the right) only during a turn.

**Bugs fixed.**
- A new screen opened at the previous screen's scroll position; `navigate()`
  now scrolls to the top (back keeps the browser's own restore).
- Leaving a song mid-way with the back arrow wasn't logged; it is now logged
  as stopped, like the Stop button.
- "Another song" went back in history (to Home, from the resume card); it
  opens the song list.
- Leaving Rhythm echo between rhythms wasn't logged as leaving.
- The resume card didn't log opening its door, so Progress undercounted it.
- Import let one part be both hands, doubling every note (`choosePart`).
- A song's keys spanned both hands even when practising one: right-hand Ode
  to Joy drew 22 slivers in portrait, now 8 keys.

**Messages.** Plurals in both languages: `{count|# note|# notes}` in
English, three forms in Romanian (o notă · 5 note · 25 de note; o dată · de
3 ori · de 21 de ori), `pluralIndex` in `i18n/index.ts`, and a test that each
token has a form for every plural its language has. Timing and the end-of-song
report now say what they do. A score of 0 says "None found this time. Have
another go!" rather than "0 found!". Progress shows dates the way people write
them (24 Sep), once when it's a single day.

**Consistency.** Restore asks on the page, like Delete, instead of a browser
dialog. The resume card shows stars as the song list does (★★☆). The
keyboard status sits in the title row on every playing screen, Studio too.
Tap targets: the Connect pill and text links get a finger-sized hit area.

**Small improvements.**
- The song setup says which wrong-note mode and timing are on, with Change.
- "Press middle C" has a way back to change hands or speed.
- A new player's language is chosen on the form, which switches to it at once.
- Settings → Edit name and face.

### Fingers, and practising the hard bars (learning curve, slice 1)

The first slice of §10's "Learning curve", for a player who doesn't know
finger numbers yet. Borrowed from the Hoffman Academy method (numbers taught
inside a hand position), Simply Piano (numbers on the notes) and Flowkey
(looping a hard passage slower); none of their material.

**Journey step 2, "Finger numbers"** (`fingers`, between *Middle C* and
*C, D, E*; the Journey has ten steps now).
- A drawing of both hands, seen from above as they rest on the keys, each
  finger numbered: 5 4 3 2 1 | 1 2 3 4 5 (`journey/Hands.tsx`, SVG by hand).
  It's on the step's first page, and during the practice with the asked
  finger lit.
- The practice: right hand 1→5 on C…G, left hand 5→1 on C…G below, then two
  mixed, each key lit. The check: eight asks from memory, no hands and no lit
  keys, one wrong key allowed.
- MIDI can't say which finger pressed a key, so every ask sits inside the C
  position (right thumb on middle C, left little finger on the C below),
  where a finger names exactly one key. The keys are exact, not by name: E an
  octave up is the wrong finger. So the step asks for middle C first, like
  the tune steps.
- Inserting it moved nothing already done: step ids are strings, and a
  player past later steps just finds this one open (test in
  `progress.test.ts`). Progress now counts ten steps.

**Finger numbers on the notes.** `SongNote.finger` (1–5) where the song has
it. The starter pack writes it per hand as a digit string
(`fingers: { right: '1144554 4433221 …' }`, one digit a note, spaces for
reading), in the simplest positions with a shift where a tune leaves one
(Twinkle's A, Frère Jacques' low G). The Journey's tunes carry it too.
`engine/testing/fingering.ts` checks each: one finger a note, and within a
bar a repeated note keeps its finger and neighbouring keys move the finger
the way the hand goes (the thumb exempt, for crossings). It caught one
misaligned string on the first run.
- The falling notes show the number in a small white circle, above the
  name; a note too short for both shows the number only. The staff shows it
  above the notes in the reading steps' practice, not the check.
- Settings → **Finger numbers on the notes**, on by default for everyone,
  existing players included (a new setting merges over the defaults).
  Simpler than the roadmap's "on while still in the Journey"; Gabriel can
  switch it off for himself.

**Tips in words and numbers**: "Thumb (1) on C, then fingers 2 and 3",
"fingers 1, 3 and 5 (thumb, middle finger, little finger)". The roadmap had
the words dropping once the finger step is passed; they stay for now, since
both together cost nothing and a second set of tips would.

**Practise a bar** (`songs/loop.ts`, pure). Each bar the report names ("Bar 5
is worth another go") gets **🔁 Practise bar 5**, which plays that bar alone
(`barSong`: its notes, moved to start at 0, same ids and fingers) with no
middle-C check, since the octave is already known.
- With a clock (Show it, Keep going) it climbs a ladder, 50% → 75% → 100%,
  one clean pass a rung, never above the speed the song was played at. A
  pass that isn't clean (a missed note or a wrong key) goes round again at
  the same speed after a short break, with its own count-in.
- In **Wait for it** there's no clock to speed up, so one clean pass
  finishes it.
- Done: "Bar 5 is clean!", a cheer, then **Whole song** or **Back to how it
  went**. Stop (or leaving) also goes back to the report.
- The keyboard keeps the song's keys during the loop, so nothing moves under
  her hands.
- Logged as `song_loop` (bar from 1, passes, done, the tempo it ended at);
  Progress counts bars practised and how many came clean.
- Not yet: stepping down a rung after several unclean passes. `passes` in
  the log will say whether she needs it.

### Songs in parts, a short day, the other hand (learning curve, slices 2–4)

Slices 2, 3 and 4 of §10's "Learning curve", in one go at Gabriel's request.

**Songs in parts** (`songs/parts.ts`, pure).
- The way through a song: each new phrase alone, and after each one from
  the second on, everything from the start up to it; then the whole song.
  Ode to Joy is 1, 2, All; Frère Jacques 1, 2, 1–2, 3, 1–3, 4, All.
- A phrase that repeats an earlier one isn't learnt twice: Twinkle (A B B A)
  is 1, 2, 1–2, All, and Au clair de la lune (one line twice) 1, All.
  Compared by pitches and rhythm to the nearest 20 ms, since the same rhythm
  rounds a millisecond apart where beats don't divide evenly.
- The starter pack marks its phrases (`phrases`, start bars). An added song
  is cut every four bars, a last single bar joining the one before. Songs of
  four bars or fewer aren't split.
- A part is played alone, always in **Wait for it**, whatever her setting;
  the whole song is played her own way. A part is learnt with at most two
  wrong keys (one in ten for a long one; missed notes count too). The first
  not learnt is chosen when the song opens.
- After a part: "✓ Part 1 learnt!" and **▶ Part 2**, which starts straight
  away; the middle-C check happens once a visit. Or Again, or Choose a part.
- Learnt per player, per song and per hands (`parts:<player>`): right, left
  and both are learnt separately. Logged as `song_part`; `song_started`
  carries `part`. Progress counts parts played and learnt.
- Setup: a **Parts** row of chips (1, 2, 1–2, All, ✓ when learnt); the Start
  button names the part, and the mode line gives its bars.

**Levels** (`songs/level.ts`). Easy, Medium, Harder on every song in the
list, which is now easiest first. The starter pack says its own (`level`);
an added song is rated from its notes (see "How hard, how long, how many
hands" below). The report offers **Try next:** the easiest song she
hasn't finished, at this song's level or above.

**Today** (`screens/today.ts`, `TodayCard.tsx`), in place of the resume
card. Three things: the song she's on until it has three stars (then the
easiest not finished), the first Journey step not done, and the game she
has played least (equals take turns by the day).
- Picked once a day and kept (`today:<player>`), so the picks don't move as
  she plays; each is ticked off from today's log: a song finished or a part
  learnt, a step practised or checked, a game played through. No streak.
- Opening one logs its door, as the resume card did.
- Landscape: one row above the doors, the items side by side, and the door
  blurbs hidden, so Home still fits a phone on its side.

**Stickers** (`screens/stickers.ts`, `StickerShelf.tsx`). Nine firsts:
first song finished, three stars, finger numbers, a Journey check with no
wrong key, a part learnt, a bar made clean, a new best in a game, a
recording kept, seven practice days (not necessarily in a row). Read from
the log, which only grows, so none is ever taken away. The ones not earned
yet show faintly; tapping one says what it's for, or when it was earned. A
new one is announced once, with a cheer (`stickers:<player>` remembers which
were shown). Below the doors; in landscape a scroll away.

A second batch (2026-09-25, at Gabriel's request) made it twenty, in
roughly the order she'll meet them: first music read from the staff, a whole
song learnt in parts (after learning a part of it), a song with both hands,
a song played in time (finished after a start with a clock), five different
songs finished, a Harder song finished, every Journey step, all five rhythms
of a Rhythm echo round, a song of her own added, a whole Today done, thirty
practice days. Some need more than one record; `earnedStickers` keeps what
the log has shown so far (how each song was started, songs finished, parts
learnt, steps passed, practice days) and is told each song's level. Today
all done is logged once a day (`today_done`) when Home first sees it.

A third batch made it twenty-three: three months, six months and a year of
practice. Unlike the week and the thirty days (days she played, counted),
these count calendar time: she practises on a day at least that long after
her first practice day (three months after 31 January is 30 April).

**Platinum stickers** (2026-12-21, at Gabriel's request: Nora had most of the
others). Twelve that take months, on a row of their own below, spread over all
four doors: 25 different songs; three stars on ten songs with both hands, on
five Harder songs, on ten read from the written notes; 50 bars made clean; every
Journey check with no wrong key; a perfect round of Rhythm echo, Ear check and
Read and play at the hardest level; 25 recordings; all four doors in one week
(Monday to Sunday), ten times; 100 practice days; two years; and every other
sticker. Each says how far along she is ("7 of 25"), and what she has already
done counts. The starter pack has 14 songs, three of them Harder, so the song
ones need songs of her own added.
- `STICKERS` keeps the last one last, and it asks only for those before it: a
  sticker added later goes after it, or it would be taken from someone who has it.
- `song_finished` now logs the song's `level`, so a Harder song still counts
  after it is removed. Older records use the level the phone knows.
- No sticker for days in a row: a missed day costs nothing here (`streak.ts`).

**The other hand plays itself** (`songs/accompany.ts`). With a two-handed
song and one hand chosen, the other hand's notes sound, on by default and
remembered on the phone (chip **🎹 Other hand** beside Hands).
- With a clock (Show it, Keep going) the notes are handed over a little
  ahead, at their moments; a note whose moment passed during a pause is
  skipped, not played late.
- In Wait for it, each step she plays lets the other hand carry on up to her
  next step, in the song's rhythm from that moment.
- Through the keyboard when it takes MIDI, as Studio's takes and Listen do
  (channel 1), otherwise the phone. On the Yamaha this is untried until the
  MIDI-out test; if the keyboard sends the notes back, a note arriving within
  80 ms of one sent at that pitch is taken as the echo and never judged.
- Loops of a bar play the other hand too.

**Audit of the day's work (2026-09-25, landscape first).**
- The middle-C check is asked once a visit: Start, Play again and Whole song
  go straight in once it's known, and it's asked again only if a keyboard is
  plugged in or out (it may be set to another octave).
- Whole song after a practised bar started the bar again, not the song.
- A song with more than seven parts steps through them (‹ Part 3 · 5 of 17 ›)
  instead of a wall of chips.
- The finger-numbers intro puts the hands beside the words in landscape,
  so its buttons stay in view. The Journey map is two columns in landscape.
- Finishing the whole song no longer earns "a part of a song learnt", nor
  counts as a part in Progress. Several new stickers at once are counted
  ("3 new stickers!") rather than one named.
- The other-hand chip says **🎹 Other hand** (Romanian: Cealaltă mână), so
  a two-handed song's setup stays on two rows in either language; its full
  meaning is its accessible name.
- Today's song gets the widest column in landscape; song titles are longest.

**Rhythm syllables.** Rhythm echo's dots say ta or ti, the Kodály way
Hoffman teaches: a note on the beat lasting a beat or more is ta, a half
beat or one off the beat is ti. The setup line says to speak them.

### Songs wider than the keyboard

An added MIDI file can reach past the PSR-E383's 61 keys (C2–C7, MIDI
36–96). Before, a song that could be moved by whole octaves was moved
silently, and one too wide for that kept its notes past the keys: they
weren't drawn and couldn't be pressed, so in **Wait for it** the song stopped
for good at the first one, and with a clock they only ever counted as missed.

Now each way of fitting it has a cost, so it's a choice (`engine/range.ts`,
`songs/FitChoice.tsx`), offered when a song is added and again from its ⋯
menu in the song list:
- **Move the whole song** by whole octaves: it sounds the same, lower or
  higher. Offered only when the song spans 61 keys or fewer. The default
  when it's offered.
- **Move each hand on its own**, by whole octaves each: offered instead when
  the song as a whole is too wide but each hand fits. Each hand keeps its
  shape; the gap between them changes.
- **Move only the notes that don't fit**, each by the fewest octaves onto
  the keys; the rest stay as written. Those notes jump out of line. A moved
  note landing on a key already starting at that moment is left out rather
  than pressed twice, so when *every* stray note would land that way (a bass
  line doubled in octaves), this choice is the same as the next one and isn't
  offered.
- **Leave out the notes that don't fit**; nothing else changes.

The default depends on how many notes are outside. Under 5% of the song
(`FEW_OUTSIDE`: say five low bass notes in three hundred), only those move,
so the rest stay where the composer wrote them rather than the whole
song dropping an octave; or, if moving them would only double keys already
sounding, they're left out. At 5% or more the song is simply in the wrong
place, and the first choice above is the default (`defaultFit`).

Each choice says what it would change ("3 notes move an octave or two…").
Moves are always whole octaves, so the key never changes.

The notes as written are kept with the song (`Song.source`), and `fit` names
the choice, so it can be changed later without adding the song again. Bars
don't change, so parts already learnt stay learnt. A song added before this
existed, with notes past the keys, is given the default choice when it's
read, so none can get stuck.

### The easy version

An arrangement downloaded for a song she likes is usually written for someone
who already plays. Believer, from MuseScore, came in at Harder: a left hand
running at about four notes a second for three minutes, 185 chords in the
right hand, in B♭ minor. It had 12 bass notes in the right hand's staff, two
octaves below the tune, and those alone stretched the keyboard on screen from
three octaves to all 61 keys. The goal is learning, not fidelity, so an added
song can be played as its **easy version** (`engine/easy.ts`), made from the
notes as written every time:
- **Right hand:** the tune alone. It takes the top note wherever notes start
  together. It skips an inner voice moving under a held note, and a lower note
  the tune enters over before it is half done.
- **Left hand:** one note a bar, the lowest of the bar's first notes, held
  through the bar and never into the next.
- **Stray notes:** a note more than an octave beyond the middle half of its
  hand moves by whole octaves to the octave nearest the hand's middle (at
  least ten notes in the hand, or it is left alone).
- **Key:** a song with more than 10% black keys moves by up to half an octave
  (the smallest move, down before up) to the key with the fewest, when that at
  least halves them. Believer's B♭ minor becomes A minor, one semitone lower.
  It sounds lower than the recording; that is the cost.

The easy version runs before the keyboard fit (`notesToFit`, `fitSong`), so
the fit sees the notes she will actually play. A fit choice that no longer
applies falls back to the best one. `source` keeps the notes as written
whenever what is played differs, so switching back is exact (`easy.test.ts`,
`library.test.ts`).

**When it applies.** A song rated Harder as written (`suggestEasy`, rated from
the notes as written and never from a level she chose) comes in as its easy
version. "Add a song" shows the choice (**Play it: Easy version / As
written**) with why it is suggested; the song's ⋯ menu has the same switch;
the song list marks it *Easy version*. A song added before this existed has no
`easy` field and gets the same rule when read.

**Believer, measured:**

| | As written | Easy version |
|---|---|---|
| Notes (right / left) | 728 / 740 | 520 / 98 |
| Keys drawn for the right hand | 61 (5 octaves) | 37 (3 octaves) |
| Black keys | 78% | 6% |
| Rated | Harder (9 points) | Harder (6 points) |

It still rates Harder: the tune is fast at the score's tempo and spans more
than an octave and a half. Those she handles with the speed setting, parts
and "wait for it", not by rewriting the tune further.

### Both hands in one track

Many piano MIDI files put both hands in one track. Imported as it was, all of
it went to the right hand: Practise hands never had a left hand to offer and
Other hand plays did nothing.

When there's no left-hand part, the right-hand part is checked for two hands
(`suggestSplit`, `engine/parts.ts`): a real share of notes below and above
middle C, and enough of them struck together. A plain melody isn't offered a
split. When it looks two-handed, "Split this part between two hands" is on,
with the line where the hands part: tried at each key from F3 to C5, it's the
one that cuts fewest chords (notes a fifth or less apart, struck together)
and leaves fewest reaches over an octave for one hand, drawn toward middle C
on a tie. For a waltz with the bass low and chords under the tune, it lands
between the chord's top and the tune. She can move the line or switch the
split off, with a count of how many notes each hand gets. The split comes
before the fit to the keyboard, so each hand is then fitted as a hand.

A split by pitch is a guess: where the hands cross, a note goes to the wrong
one. Choosing a left-hand part turns the split off.

### The coach's note

KeyPath's first use of AI: after a song, under the report, two or three
sentences a teacher would say. For example: one thing that went well, then
the one thing to fix and how to practise it ("In bar 6 you keep playing F
where the song wants F♯, the black key just to its right…"). The report
itself is unchanged; the note is added (`songs/coach.ts`, `CoachNote.tsx`).

- **What Claude is told** (`coachFacts`): the song's title and level, the
  hands, speed and mode, the counts, the three bars with most to fix (as
  printed, with their notes named as she reads them and their fingers), the
  wrong keys that sit beside a note of the same bar (F for F♯, twice), and
  her last five finishes of the song. Never a name.
- **What it may say**: only those facts; two or three sentences, 60 words at
  most, in her language (`tu` in Romanian). A note naming a bar the song
  doesn't have, or running long, cut off or refused, is dropped
  (`checkNote`): nothing shows rather than something wrong.
- **Only when she opens it** (since 2026-12-22): the note is a fold under the
  report, *Your coach · Open for a note on how it went*, closed on every report.
  Opening it asks Claude, once per attempt; closing and opening again shows the
  same note. Until then it was asked for after every song, read or not. It waits
  up to 15 seconds; with no answer it says so and offers *Ask again*. No key,
  or the report set to Off: no fold. The weekly note and the Studio's answers
  were always on a button, so nothing in KeyPath asks Claude by itself.
- **The model**: Claude Haiku 5.5 (thinking off) through `src/shared/anthropic.ts`,
  as the repo's other apps call Claude: BYO key, straight from the browser. A
  small fraction of a cent a note (Haiku 4.5, used until 2026-10-09, cost ten
  times as much).

**The key** is the phone's, not a player's, and since 2026-12-22 the one every app on this site shares
(`src/shared/claudeKey.ts`): Settings → Claude → *Anthropic
API key*, with **Test the key** (one request of one token: works, not
accepted, no credit, limited, busy, offline). It's kept in `localStorage`
(`claude:key`), outside KeyPath's store, so a backup file never
carries it. The hint suggests a key in its own workspace with a small
monthly limit, since it sits on a child's phone. Each player can turn the
note off (`coach` in their settings).

### The weekly note

In Progress, at the top: *This week, in a few words*, a paragraph for the
parent about a player's last seven days, written by Claude Haiku 5.5 when
**Write this week's note** is tapped, never on its own (`progress/weekly.ts`,
`WeeklyNote.tsx`).

- **What Claude is told** (`weekFacts`): days, minutes and sessions; time in
  each door; songs finished (with best stars) and songs left unfinished,
  by title; parts learnt, bars made clean, Journey checks passed and not,
  games played, takes kept, Today cards done, stickers earned; and the week
  before, for a comparison. No name: Claude writes `{name}` and the phone
  puts the name in (`withName`), so a rename doesn't leave the old one in a
  kept note. In Romanian it's asked for wordings that need no gender.
- **Kept** (`weekly:<player>` in the store): opening Progress again shows it,
  with the day it was written, and **Write it again** asks for a fresh one.
  A note with any other placeholder, or too long, is dropped.
- Without a key, Progress says where one goes.

### Call and answer

In the Studio, a kept take's ⋯ has **Answer me**: Claude answers her phrase
with one of its own, which she can hear (**Play the answer**, on the
keyboard or the phone like a take) and learn (**Learn it in Songs** saves
it as her song, *Answer to Take 3*, and opens it) (`studio/answer.ts`).

- **Her phrase** (`callOf`): the take's first 24 notes, on a grid of
  sixteenths, the beat from its count-in or else from her own pace; its key
  (`keyOf`: the major or minor scale holding most of her notes, leaning to
  one she starts or ends on) and range.
- **The ask**: Claude Sonnet 5.5 at low effort, since composing wants more
  judgement than a note of words: stay in her key, within a fifth of her
  range, about as long, plain rhythms, pick up one idea from the call and
  come home. JSON back: the notes and one sentence to her about the answer.
- **Checked before it plays** (`checkAnswer`): every note in the key and
  range, every value a plain one (sixteenth to whole), 2 to 32 notes, 16
  beats at most. Anything else is dropped: "No answer came back this time."
  Answers aren't kept unless learnt.

### The play screen in portrait

In portrait the play screen was as tall as its parts: the setup panel, then
a stage held to at least 22rem, so on a phone the keys ran off the bottom
and their names were cut off. Now portrait works as landscape always did:
the screen is exactly the phone's height, the title, setup and keys take
what they need, and the falling notes get the rest (at least a little above
the keys; once the song starts the setup panel goes and the fall grows).
Checked at 412×892 (the owner's phone), 360×740 and landscape: no
scrolling, the whole keyboard in view.

**Seeing what's coming, in landscape.** On a phone on its side the fall was
a strip of 70 to 125 px, and at a fixed 110 px a second that is half a
second to a second of music: the next note arrived almost as it appeared.
Three changes, all measured at 892×412:
- the notes pack closer when the fall is short (`pxPerMsFor`,
  `FallingNotes.tsx`): at least 2.2 seconds of the song stay in view, never
  tighter than 45 px a second; a tall fall (portrait) keeps 110 px a second;
- while **Listen** plays, the setup choices fold away (see below);
- the on-screen keys are a little shorter in landscape (at most 6.5rem).
The fall is now 142 px in setup and about 245 px while listening or
playing, with 2.2 seconds in it (was about 0.6 while listening).

**The choices before the music, not during it.** Hands, parts, speed, the
other hand and the play mode are for setting up a take; once the music
starts they are clutter. So from Listen, or from "press middle C" to the
end of a take (`musicOn` in `PlayScreen.tsx`), in both orientations alike:
- the setup panel is gone entirely, Listen included: Listen and a take look
  the same, falling notes and keys, with **■ Stop** in the corner of the
  fall;
- the title bar is one slim line (`TopBar compact`), the title in one line
  with an ellipsis;
- the keyboard's status is just its dot, its words kept for a screen reader
  (`KeyboardStatus compact`). A keyboard lost mid-song pauses the song with
  its own way to reconnect, so the Connect button isn't needed there.
The Journey's steps and the three games take the same slim bar while they
run. Only a muted phone still gets a line during Listen, since it is why she
would hear nothing.

**Easing, not jumping.** The setup folding away was a sudden jump, so each
change of layout now eases (`morph`, `app/morph.ts`), using the browser's view
transitions: the rest of the screen cross-fades in about a quarter of a
second, and the falling notes move on their own. As the setup goes, the fall
opens upward from the keys like a curtain; as it comes back, the fall closes
down onto them. The notes keep their size and stay on the hit line throughout
(`kp-fall` in `songs.module.css`). The same easing covers Start, Listen,
Stop, the report and back, a part or a bar's loop starting and ending, the
three games' start and result, and a Journey step's start and result.
- Where the browser has no view transitions (they need Chrome 111 or later),
  or the phone is set to reduce motion, the change is instant, as before.
- A limit to know: while a transition runs (0.26 to 0.32 s), Chrome takes no
  taps on the screen, and `pointer-events: none` on the overlay doesn't
  change that. The Yamaha's keys, over MIDI, always count. Nothing is timed
  so tightly that a third of a second matters; don't lengthen these without
  weighing that.

### Settings, regrouped

Settings had grown into unlabelled panels in the order things were added,
with *Switch player* among Diagnostics and Progress and *Delete* at the
bottom. Now, under headings:
1. **Player**: name and avatar ("face" is now "avatar"), *Edit name and
   avatar*, *Switch player*, *Delete this player* (asks first, in place).
2. **Language and names**: language, note names, names on the keys, finger
   numbers.
3. **Playing a song**: on a wrong note, timing, wrong notes cost stars, the
   end-of-piece report.
4. **Claude** (was *Coach*): the coach's note on or off, the phone's key
   and its test. The key serves all three uses of Claude below.
5. **Progress and backup**: Progress, backup and restore, storage.
6. **Keyboard**: Diagnostics.

### Songs from a score (MusicXML)

**Add a song** takes MusicXML as well as MIDI: `.mxl` (compressed, what
MuseScore offers as its MusicXML download), `.musicxml` and `.xml`. Gabriel
gets songs from MuseScore and prefers the score, because it says what MIDI
only lets us guess:
- **The hands.** A piano's two staves are the two hands: the top staff is
  offered as the right hand, the one below as the left (`suggestScoreParts`),
  and the parts read *Piano · upper staff*, *Piano · lower staff*. No split
  is offered, since the hands are already apart.
- **Finger numbers**, where the score prints them (`<fingering>`), on the
  falling notes like the starter songs'. A MIDI file still shows none.
- **The bars as printed.** Repeats and first and second endings are written
  out in playing order, and each bar keeps its printed number
  (`Song.barLabels`): "Bar 12 is worth another go" is bar 12 on the page,
  and a part reads "Bars 5–8", or "Bars 7–8, 5–6" where it runs over a
  repeat (`barName`, `barSpan`). A pickup is a short bar of its own.
- **Rhythm as written**: note values and tempo marks, not a recording's
  timing. Ties become one held note.

How (`engine/xml.ts`, `engine/mxl.ts`, `engine/musicxml.ts`): a small XML
reader of our own, since the engine runs without a DOM; the `.mxl` zip read
with the browser's own `DecompressionStream`, so no zip library joins the
bundle; the score read into the same shape as a MIDI file (`SmfFile`, with a
`score` field for what MIDI can't carry), so it goes through the same steps:
which part, fit, level. Notes sound for 90% of their value, as in the
starter pack. Left out on purpose: grace notes (too quick to wait for), cue
notes (not played), ornaments and dynamics. D.C./D.S./Coda/Fine are followed
(§9, "Release 3", "Jumps"). Timewise scores (rare) are refused.

The file picker has no type filter: Android doesn't know `.mxl` and would
grey MuseScore's download out. The file is read to tell what it is, and
anything else gets "That file isn't a MuseScore, MusicXML or MIDI file."

### Several files at once

The picker takes any number of files. One file opens its choices at once, as
before. Several queue up (`importQueue.ts`) and are read one after another,
each row saying where it has got to; a file that can't be used says why and
doesn't stop the rest. Each song comes in with the choices suggested for it
(hands, split, easy version, fit, level); tapping a row opens the same choices
one file gets, and ✕ leaves it out. **Add 5 songs** saves them in one write and
goes to the song list. Files picked later join the queue, and picking again
clears the ones that couldn't be read. Nothing is saved before that button, so
leaving the screen drops the queue.

A file already among the songs is passed over, so the whole folder can be picked
again for its new files. It is known by its bytes (`Song.fileId`) or, for songs
from before that was kept, by its notes and bars. A file picked by itself can
still be added a second time, with a line saying so.

### Songs read by an older reader

`READER` (`engine/song.ts`) counts up when the readers read a file differently,
and each added song keeps the version that read it (`Song.reader`, unset is 1).
Picking the original files again puts older songs right **in place**: the row says
*Corrects this song; its stars and plays stay*, and the song keeps its id, so
stars, plays, parts learnt and its setup stay, with its title, level, fit, easy
version, transposition, chosen hand and place in the list. Opened, the row offers
to add it as another song instead. The phone keeps notes, not files, so this
can't be done without the file.

The old song is found by `sameMusic.ts`: the runs of five notes that survive a
wrong octave, a missing hand or bars in another order. Another arrangement of the
same piece shares most runs too, so the number of notes has to be close, or
nearly every run present. Each old song is corrected by one file only, and MIDI
never replaces a score. Parts are kept by bar number: where the bars themselves
moved (repeats after a D.C.), a part learnt may cover other bars than before.

**Raise `READER` whenever a reader fix changes notes or bars of real files.**

### What reader 2 put right (2026-12-24)

An audit against MuseScore's own engine, on 33 real files:
- **Octave lines** (8va, 8vb, 15ma) in `.mscz` were ignored: those notes were an
  octave out.
- **A MIDI file with two tracks of the same name** ("Piano", "Piano"), or just two
  tracks, came in with one hand, sometimes the left as the right. They are now the
  two hands, the higher one right.
- **MIDI bars** follow every time signature. A pickup written as a 1/4 bar used
  to make the whole song count in ones.
- **Repeats after a D.C. or D.S.** point are played again.
- **Also**: wide multi-bar rests counted twice, notes marked not to play included,
  ties carried on by another voice struck again, repeats and tempo lost when the
  first staff is drums or tablature, tempo printed only as a metronome mark.
- **MuseScore 1** files are read (1.1 on). They keep metre, tempo, endings and
  octave lines in lists beside the staves, by tick, and a second voice goes back
  by a `<tick>` inside whatever comes first: a note, a dynamic, a chord symbol.

What still differs from MuseScore's playback is on purpose: grace notes and
ornaments, chord symbols it plays as chords, and a written pause between sections.
The oracle (webmscore 1.2, MuseScore 4.0) opens a 4.2 file as an empty score until
its `<eid>` tags are taken out and its version is set to 4.00; then the four 4.2 files
matched too. MIDI hands were checked against the score of the same piece, for four pairs.

### Songs from MuseScore (.mscz)

MuseScore's MusicXML download needs its paid plan; its own `.mscz` files
don't. So **Add a song** reads those too, and `.mscx` (the same score,
uncompressed). An `.mscz` is a zip like `.mxl`: `META-INF/container.xml`
names the `.mscx` inside, and without a container the score beside
`Excerpts/` is taken (`engine/mxl.ts`).

`engine/mscx.ts` reads MuseScore 1 to 4 into the same bars as a MusicXML
score, and `fileFromParts` (in `engine/musicxml.ts`) lays both out in time,
so both formats get the same repeats, endings, ties, tempo map, printed bars
and fingers. What differs by version:
- **voices**: 3–4 give each its own `<voice>`; 2 writes the first, then a
  `<tick>` back to the bar's start and `<track>` on the next voice's chords;
- **tuplets**: 3–4 put a `<Tuplet>` before its notes and `<endTuplet/>`
  after; 2 defines `<Tuplet id>` and each note names it;
- **ties**: 3–4 put `<Spanner type="Tie">` with a `<next>` on the first note;
  2 puts a `<Tie>` in it. Either way the next note of that pitch in that
  voice is joined on;
- **endings**: 3–4 use `<Spanner type="Volta">` saying how many bars it
  lasts; 2 opens `<Volta id>` and closes it with `<endSpanner id>`;
- **bar numbers**: 2 writes them; 3–4 are counted, an irregular bar (a
  pickup) not counting, as MuseScore prints them.

Pitches are stored as they sound, so a transposing instrument needs nothing.
Tablature and percussion staves are left out. The rest (grace notes,
dynamics) is as for MusicXML; jumps are read from `<Marker>` and `<Jump>`.

**How it was checked.** `webmscore`, MuseScore compiled to WebAssembly, was
run outside the repo as an oracle; it is 24 MB, too heavy to ship, and
never joins the bundle. On a real MuseScore 2.06 file (a 100-bar two-hand
piano arrangement) and on the same file saved as MuseScore 4, every one of
its 1468 notes matched MuseScore's own MIDI export in pitch and start. A
test score with a pickup, repeat and endings, tie, triplet, second voice,
chord and tempo change matched too, except the grace note MuseScore plays
and KeyPath leaves out on purpose. The tests (`engine/mscx.test.ts`) use
small hand-written scores laid out as each version writes them.

**MuseScore 4.1 and later.** An "Interstellar Theme (Easy Piano)" saved by
MuseScore 4.1 wouldn't open. The score inside was the same 4.x format; the
change was in the zip's `META-INF/container.xml`. Earlier versions list only
the score there. From 4.1 on it lists everything in the zip: `score_style.mss`
first, then the score (`score-<hash>.mscx`), the thumbnail and two settings
files. KeyPath took the first entry and tried to read a style sheet as music.
It now takes the first entry that is a score (`.mscx`, `.musicxml`, `.xml`).
The test copies 4.1's layout.

**The Parts row for a long song.** A song with more than seven parts used to
step through them one at a time (‹ Part 3 · 3 of 29 ›), and a CSS rule meant
for count-in rows stretched the ‹ across the panel. Now every song has the
same chips; a long song's run on one line that scrolls sideways, the chosen
chip brought to the middle.

### How hard, how long, how many hands

Every song in the list now reads, under its title, *Easy · Two hands · 0:32*:
its level, whether it has notes for one hand or both, and its length at its
own tempo (`songs/SongFacts.tsx`). The hands were a 🖐/🖐🖐 and the length
was "32 s" at the far right of the row; neither read as a marker.

**The rating** (`songs/level.ts`). An added song's level used to come from a
count (notes a second, overall spread, black keys, chords, two hands) that
agreed with the starter pack's hand-set levels on only four of ten songs; it
called Happy Birthday Easy. It now scores what each hand is asked to do, as
the starter levels were set, and takes the harder hand:
- reach: a hand's lowest to highest key past a sixth (+1), past two octaves (+2);
- jumps between one note or chord and the next (the top note for the right
  hand, the bottom for the left): past a fifth (+1), an octave or more (+2);
- speed at the written tempo: at least 5% of the gaps under 320 ms (+1),
  under 200 ms (+2), so a few grace notes don't count;
- black keys over 10% of the notes (+1); chords in a hand (+1);
- a left hand that keeps pace with the tune, three notes to its four or more
  (+1): a waltz's bass and chords count, Twinkle's slow roots don't.

0 points is Easy, 1–3 Medium, 4 or more Harder. `level.test.ts` rates every
starter song with its level hidden and requires its own level back, so the
two scales can't drift apart.

**Setting it.** At import, under *This song* (hands, length), *Level* shows
the rating and lets her pick another; the same is in the song's ⋯ menu. A
level equal to the rating isn't stored, so the rating follows later changes
(a different fit, say); one that differs is kept as `Song.level`, and
survives a refit. Built-in songs keep theirs.

### A shorter song setup (2026-10-04)

The setup before a song (and after Stop) had grown into a form: a heading over every choice,
the Other hand chip on a row of its own, the practice range's steppers always a tap from full
height. It is now a small console in three levels (`songs/setupConsole.module.css`):

1. **The four settings**, one row each, with a lucide icon where the heading was (hand, note,
   dial, list). The headings live on as accessible names: `SegmentedControl` gained an optional
   `label`, the parts row keeps its `aria-label`. Parts are drawn as one track like the others
   but stay toggle buttons with their ✓. Two settings side by side was tried and doesn't fit at
   360–412 px without shrinking controls below a finger's width; a container query pairs them
   only where there is room (36rem), and the Other hand chip wraps under Hands on the narrowest
   phones rather than squeezing it.
2. **Play and Listen**, Play the one filled button and named for what it plays: *Play Part 2*,
   *Play Parts 1–2*, *Play All*; a song without parts still says *Start*. The line under it is
   still what Play does: a part's bars and that it waits, or how a whole song is judged with
   its Change link.
3. **The practice range**, its own slim card: one line, *Practice range: Bars 5–6*, that opens
   to the two steppers and Loop it, and folds again with Hide (`barOpen`). Loop it stays an
   action, not a toggle: a loop starts at once, and there is no loop "on" to show.

A mock-up the family made with ChatGPT put the part's line ("Bars 5–6. A part waits for each
note") inside the practice card. It isn't there: that line is about the part Play will play,
and the range is a different set of bars, so under it the two would contradict each other.

The header on this screen is `TopBar`'s new `dense` variant: the title beside the back arrow
(two lines at most) and the keyboard's status on one line, with shorter words
(`keyboardMissingShort`) so Connect fits beside them at 360 px. Nothing about state changed:
the same `choose`, `partId`, `barPick`/`toPick` and `barOpen`, and the console still renders
only in `phase === 'setup' && !listening`, so Play, Listen and a loop take the screen as before
and Stop brings it back with every choice as it was (tested).

**The same console everywhere a session starts** (asked for the same day). The pieces live in
`app/console/` (`SetupConsole.tsx`: the `Setting` row and the styles; `console.module.css`,
which took in the old `setup.module.css` and replaced it) and every pre-play screen uses them:
- *The five games*: their blurb, then icon rows (an eye for what's shown, bars for the level, a
  speaker for where Rhythm echo plays), Start filling the row with *How it works* beside it, as
  Listen sits beside Play, and the best score and the game's tip run together on one line under.
- *The Studio*: count-in (a stopwatch, with its click chip) and where takes play (the speaker)
  as rows, Record across the width under them. Its console stays while she records.
- *Keyboard / Phone* (`OutputChoice`, Rhythm echo and the Studio) is a console row itself.
- *A Journey step*: no settings, so no rows; it keeps its lesson card, laid out for the hand
  drawing, and takes the header and the start row: Learn it across the width, Check beside it.
- `TopBar dense` and the short "No keyboard" words on every one of them.

Measured the same way (where the panel ends, 360 / 390 / 412 px, before → after): Note race
488/460/440 → 412/393/393; Rhythm echo 375/347/327 → 330/330/330; Chord catch 422/394/374 →
349/349/327; Ear check 419/392/372 → 345/345/345; Read and play 439/392/372 → 364/364/345; the
Studio 374/374/354 → 330; a Journey step 455/369/349 → 389/343/343. On its side (915 × 412
and 780 × 360 alike) the games end 4–56 px higher (Read and play 230 → 174, Ear check 211 → 174,
Note race 191 → 176, Chord catch 176 → 164, Rhythm echo 182 → 178); the Studio and a step are
unchanged. The one that grew is Rhythm echo upright at 412 px, by 3 px.

Measured with Playwright, from the top of the screen to the falling notes (the keyboard stays
where it was, at the bottom): Twinkle 634 → 497 px at 360 and 634 → 461 at 390/412; Ode to Joy
567 → 497 / 461. With the range open at 360 px, 784 → 593. On a phone on its side the two cards
merge into one surface again and the practice line shrinks to its tile and bars: 126 → 98 px
closed at 915 × 412; at 780 × 360 it is 12 px taller closed (138) and 7 px shorter open (140).

**Audited the same day.** A Playwright sweep over every pre-play screen (all fifteen starter
songs and a 32-bar imported one, folded and with the range open, right hand and both; the five
games; the Studio with and without a count-in; a Journey step, open and locked), at 320 × 640,
360, 390, 412, 768 × 1024 and on its side at 915 × 412, 780 × 360 and 640 × 360, in English and
Romanian, light and dark. It checked for a page that scrolls sideways, an option hidden behind a
control's own scroll, anything outside its panel, a tap target under 30 px and a keyboard
pushed below the fold; no page or console errors in any run. Separately, with a stand-in Yamaha
that takes MIDI (the Keyboard / Phone row) and with two players (the Together row). Found and
fixed:
- *Options hidden behind a scroll* (540 findings on the first run, nearly all of them): the icon
  column costs 32 px, and a segmented control was allowed to shrink below its own options, so
  "All keys", "Both" or "120" scrolled out of sight (games' Level from 320 to 390 px and on a
  tablet in Romanian, Hands at 390, the Studio's count-in at 320). A control now never narrows
  below its words; a companion chip wraps under it first, then an option's words take two lines.
- *Six or seven parts wrapped inside the parts track* (the track still had the chip row's wrap).
  It stays one line, with less padding per chip; from 340 px they fit, and below that it scrolls,
  brings the chosen part into view and fades at the edge it continues past (`data-overflow`).
- *"Cântă partea 1" clipped at 320 px*: on the narrowest phones Listen shows only its icon (a
  container query), its name kept for a screen reader.
- *"How it works" was 18 px tall* beside a 44 px Start (and on the Journey's map): now 44.
- *The practice toggle named a region that wasn't there* while folded (`aria-controls`).
- *A parts chip's focus ring* could be cut by the scrolling track: drawn inside it.
- *The rest of the flow still spoke in glyphs*: the next part after one is learnt ("Play Part 2",
  named as on the setup), Whole song after a clean bar, Hear your try, the report's song to try
  next, Ear check's replay, and the Studio's take and answer buttons now carry the same lucide
  icons. Two Studio strings had a glyph inside them (`studioPlay` "▶ Play", `studioStopPlaying`
  "■ Stop"), which an icon would have doubled; the glyph left the strings. Record / Stop / Cancel
  keep theirs: that red button is its own control.
- *The report's header* jumped back to the tall layout after a song: it is dense too now.
- `keyboardMissing`, unused once every screen took the short words, is gone.

Left as it is: on a 320 × 640 phone with the practice range open the keyboard starts at the
bottom edge (scroll to it; folded, it all fits; the old setup was worse there). The fall above
the keys gives up some room on short phones before a song (`.stage[data-setup]`), which is what
keeps the folded case on screen. Paused mid-song stays the slim band over the music it was.

### Audit, Long Listen style (2026-10-23)

The same method as Long Listen's audits (LONG_LISTEN.md §15–§31): each area read on its own,
only a defect reproduced or traced to its line is reported, then all of it fixed, with a
regression test for each. Areas: settings and storage, backup, the router, players, saving
taps, Claude, the service worker, the words, and every screen at 320–915 px in both languages
and both themes.

- *A setting outside its own values broke the app* (`profiles.ts`, `i18n/index.ts`): settings
  were read as stored and only gaps filled, so a damaged or hand-edited backup with
  `language: 'fr'` left every screen without words (the translator threw). `normaliseSettings`
  now keeps a value only if it is one of its own (or, for a switch, the right type) and takes
  the default otherwise; the translator falls back to English rather than throwing.
- *A setting changed in one tab undid another tab's* (`Shell.tsx`): a change was merged into the
  copy this screen loaded and written whole. `ProfileRepo.updateSettings` merges it into what is
  stored now, one change at a time.
- *A backup could hold the wrong shape under a key and go in* (`backup.ts`): only the player list
  and logs were checked. Every key KeyPath keeps now has its shape (songs with notes, today's plan
  with items, settings and progress as objects, and so on); keys a later version keeps still go in.
- *A double tap saved twice* (`useOnce.ts`): creating a player, adding a song, keeping a take and
  learning an answer in the Studio each made two on a quick second tap. One guard per screen
  lets the second tap go while the first is saving.
- *A link with a broken escape threw* (`router.ts`): `#/play/%E0` crashed the screen; it is
  read as written.
- *The Studio's phone-wide choices* (count-in, Keyboard / Phone) were read back unchecked; a value
  that isn't one of theirs is the default now.
- *Testing a Claude key could wait for ever* (`ai.ts`): the only request without a time limit;
  it gives up after 20 s and says offline, like the coach and the notes.
- *The worker's cache only grew* (`keypath-sw.js`): every build's hashed files stayed. It keeps
  200 entries, oldest out first.
- *Today's plan made twice* (`today.ts`): two asks at once on a new day each made a plan and the
  last write won, so one screen could show a plan nobody kept. It is made once.
- *Options hidden or the page wider than the phone*: at 320 px the Songs filters pushed the
  page 39 px sideways (49 px in Romanian), and Settings' Note names and On a wrong note hid an
  option off the end of their track. `SegmentedControl` gained `wrap`: words take two lines,
  then options take a second row, and nothing scrolls. Every KeyPath segmented control uses it
  (`segmented-wrap.test.js` fails on one that doesn't).
- *One word for each thing*: Note race's "Keys that weren’t it" is "Wrong keys", as in Ear
  training; Romanian *Start* is *Începe* everywhere.

Checked and left: the weekly note on a player switch is right (keyed by player); the coach and
the notes already had time limits; "Connect" on the setup screens reads 4 px wider than its box
only because of its larger tap area. A sweep of every screen above, after the fixes: no sideways
scroll, no hidden option, no page or console error.

### Its own face, and it says what it did (2026-12-21)

The same pass Lexi5, Loom, Silva and the others had.

**A palette of its own**, from the icon: midnight blue, piano ivory, the coral of
the path, the gold of the star (`app/contrast.css`). `palette.test.ts` measures every
text colour on every background in both themes. The four doors' colours are the
`--kp-songs/journey/challenges/studio` tokens; use those, not the hex. Text in gold is
`--kp-gold` (4.5:1), a star is `--kp-star` (3:1). Inter was named and never loaded; it
now ships with the app (`shared/fonts/inter.css`). The keyboard, the falling notes and
the engraved score keep their colours.

**Home.** The doors are four piano keys (`screens/Doors.tsx`) and come first, so all
four and Today fit on a phone. Guide and Settings are labelled buttons; the avatar only
changes player. A new player gets one card on how KeyPath works, once
(`useIntro('home')`).

**One status line** (`Notice.tsx`, `useApp().notify`). A song or take renamed, removed,
kept or discarded is said there, with Undo where there is something to undo: the row
goes back where it was. Undo lasts 8 seconds, or until she leaves the screen or a new
recording replaces the take. On the playing screens the line stands at the top, clear
of the keyboard.

**Settings fold.** Each group shows its current value while closed; Player starts open,
and `#/settings/backup` opens Backup.

**Songs.** Her own songs first with Add beside the heading; the starter songs under
Easy, Medium and Harder.

**Its own pictures (2026-12-21).** The avatars, doors, badges, games, Today and
Progress used the phone's emoji, which look different on every phone. They are now
drawn for KeyPath in one style: a picture on a round ground, lit from the upper
left (`app/Medallion.tsx`), with the ten avatars in `app/Avatar.tsx` and the
rest in `app/Emblem.tsx`. A profile still stores its emoji, as the key to the
portrait, so existing players and old backups keep their animal. A new avatar needs
an entry in `AVATARS`, a portrait and a name in both languages; `pictures.test.tsx`
checks the portraits. Plain controls (repeat, a lock) stay Lucide's line icons.

### In time, song by song, and Progress that adds up (2026-12-01)

Her third log (27 Nov to 1 Dec). She said yes to playing in time, and the setting was back on Wait
for it four and a half minutes later, then on and off again within half a minute. The yes changed
her setting for every song, the new ones she is still learning in parts included.

- **In time, song by song** (`SongSetup.inTime`). Yes, on the start card or on the report's
  invitation from Wait for it, puts this song alone in time, as Show it plays, kept with its hands
  and speed; a first go drops to 75% if it was at full speed, and the whole song is chosen. Every
  other song still waits. A song in time opens on the whole song, not on the next part to learn
  (a part always waits). The setup's line reads "🚂 In time on this song", with *Back to Wait for
  it* beside it. Both are `setting_changed` records with the `songId`, shown in Progress as "for
  Deja Vu". Her own setting in Settings works as before; only from Wait for it is anything per song.
- **The card waits two weeks** after she goes back to Wait for it herself (on a song or in
  Settings), and a week after "Wait for it is perfect".
- **Progress time adds up.** Songs read 169.7 minutes against 162.4 in all. The phone can close
  KeyPath in the background before the session's end is saved; the door's time then ran on to
  the next opening, and the session's own minutes were lost. A session with no end now ends at
  its last record, for the door and the session alike.
- **Games begun** are counted (`challenges.started`), so a game the phone stopped mid-way shows.
  She said she had played the games, and the log had one race finished.
- **"Tricky bit at bar 12?" is logged** (`bar_offer`: shown, taken, declined), to tell an offer
  not seen from one turned down.
- **Keyboard setups left** now say how long the wizard was open before it was left (the middle
  one, in seconds). She left at "Find the keyboard" seven times, on a Samsung S24.

### Asked at the start, the bar she stopped in, parts in the list (2026-11-29)

From her second log: the report's invitation to play in time was offered under the stars and
skipped every time; she stopped songs often and never practised a bar on its own; and she learns
added songs in parts, which the song list didn't show.

- **"Want to play along with the music?"** (`songs/TimeInvite.tsx`). Asked as a song's setup
  opens, on a song she has three stars on (any hands), while she is in Wait for it with the
  falling notes. Whatever part is chosen: the setup opens on the first part not learnt, and her
  imported songs have three stars with parts still to go, so *Yes* also moves her to the whole
  song (a part always waits). Trying the moving music first on a song she knows is fun; on
  a new one it is frustrating, so new songs never ask. Two small lanes of falling notes show the
  difference: the note stops on the line (🐢 Wait for it) or keeps going through it (🚂 In time).
  Three answers: *Yes, let's try!* sets On a wrong note to Show it, with confetti; *Wait for it is
  perfect* is asked again after a week; *Don't show this again* is kept per player with the
  first-look cards (`IntroRepo`, id `inTime`). At most once a visit. Each answer is a
  `suggestion` record with `step: 'songStart'`, so Progress counts it with the others.
- **The bar she stopped in** (`PlayScreen`, `stoppedAt`). Stop part-way, after three notes or
  more, and the setup comes back with "Tricky bit at bar 12?" and *Practise bar 12*, the bar
  Wait for it was waiting on (or, moving, the bar playing). The practice range is set to it too.
  A pickup goes with the bar it leads into.
- **Parts in the song list** (`partsDone`). Under a song's stars, a short bar and "13 of 14
  parts", counting every step (phrases, joins, the whole song) on the hands she has got furthest
  with; gold and "All 14 parts learnt" once done.

### Sessions that were moments away (2026-11-29)

Her second log said 40 sessions in 87 minutes, and only 10 of them began by opening a door. A
session ended whenever KeyPath was hidden, and every return started a new one: the phone's file
picker when adding a song (she added 16), a glance at another app, the screen going dark. The
time was right; the count wasn't. Worse, the door she was in closed with the session and wasn't
reopened on return, so her Songs time stopped counting after each such moment until she opened a
door again from Home.

Read back now (`summarise`, `RESUME_MS`): a return within ten minutes is the same sitting, and
the door she was in goes on counting. After a longer break it is a new session, and the door waits
to be opened again (KeyPath may then open afresh on Home). The log itself is unchanged, and still
records an end whenever KeyPath is hidden, since the phone may close it unseen; so her existing
log reads right too.

### A string of days, and Progress with some colour (2026-11-27)

KeyPath was built without a streak on purpose (§10, and the roadmap's "Left out on purpose"): a
streak that breaks tells a child she failed. Her father asked for one after her first evening,
because seeing the days add up is a big thing for a child, so it is built to keep that and drop
the punishment (`progress/streak.ts`, `progress/DayChain.tsx`):

- A bead for each day she played (practice, `PRACTICE_TYPES`), the days in a row joined into a
  string; the big number is the string she is on. Until she plays today, yesterday's string is
  still open ("Play today to make it 4.").
- Nothing scolds. A string that ends is followed by a new one ("Play today, and a new string
  starts."), never "lost"; her longest string is kept and shown.
- On Home, under Today, a week of beads (only once she has played a day); at the top of Progress,
  two weeks, with the longest string. It replaces "Came back the next day", which said the same
  less well; that tile is now her stickers, "6 of 23" (35 with the platinum ones).

Progress also got its punch: whose progress and over which days at the top, each section with
its door's emoji and colour as on Home (the edge, the bars, the tiles), tiles with a coloured top,
and the Journey as ten pills. The bead colours were picked at 3:1 or better against every surface
in both themes; axe-core finds no violations.

### From Nora's first evening (2026-11-27)

The first real log: one evening on her father's phone, 37 minutes. Songs took 28 of them and 54
starts: Interstellar learnt in parts (27 of 34 parts learnt) to three stars, Twinkle finished
eleven times, the Journey's first step, one Note race (24 at level 1), no Studio, no warm-up. She
stayed on "Wait for it", passing the report's suggestion each time, and the keyboard setup was
left before the end four times out of six. What it changed:

- *Progress said "Sessions: 9, 37 min in all"*, which read as 9.37 minutes. Now "9 sessions ·
  37 min in all".
- *A long song's work didn't show beside it.* Its row said "1 finished · 0 stopped", and its parts
  were one line for all songs together. Each song's row now has its tries and parts learnt
  (`SongStats.partsPlayed`, `partsLearnt`), e.g. "20 tries · 12 parts learnt · finished once ·
  ★★★" (the numbers there are an example).
- *Keep it, and send it* (`studio/audioExport.ts`). From the report, Keep it puts her try into the
  Studio's takes, named after the song; Send it renders it, with the phone's own voice, into a WAV
  in an offline audio context and passes it to the share sheet (a download where there is none):
  a performance to send to a parent or grandparent. Any take in the Studio can be sent the same
  way, beside Save as MIDI, which most phones won't open. Logged as `audio_sent`.
- *The next step up says what changes.* "Try “Show it” next time?" named a setting she had never
  used; it is now "Ready to play it in time? The song keeps moving, and a wrong key just
  flashes.", one sentence for each step of the ramp, and "Yes, let’s try".
- *Where a keyboard setup was left* is counted per step (`keyboard.leftAt`) and shown in Progress
  ("Keyboard setup: 2 finished · 4 left before the end, at:" and each step with its count), so
  the step that stops people shows. Her first four are in the log already and show once this is
  deployed.

*Progress, made readable* (the same day, from a screenshot of it: "difficult to read"). Each
card was a run of figures in sentences ("Note race 1× (on the staff 0×), rhythm echo 0×, …"), with
unrelated things sharing a card and settings shown as stored ("onWrong: wait → show"). Now:

- *At a glance*, a song's totals and the Studio are tiles: the number large, its label under it.
- *Doors* and the *Journey* are meters: the name, the figure on the right, the bar, a quiet line
  under it; a door never opened says so instead of "0× · 0× · ~0 min".
- *Songs* is a table, each song two rows: its title across the width, then tries, parts learnt,
  finished and stars in columns, so a long title never pushes the figures off a 320 px phone.
- *Challenges* lists the games played, with rounds and the best at each level played (the bests
  were in the copied text only), and names the rest once: "Not played yet: …".
- *Keyboard* and *Settings* are cards of their own, label and value on a line; where a setup was
  left is listed under it; a setting change reads as Settings says it ("On a wrong note: Wait for
  it → Show it"), newest first.

Not built yet, on her evidence: judging how long notes are held only matters once she plays in
time, and a second Journey chapter while she has done one step of ten.

### Second audit, Long Listen style (2026-10-28)

The whole app read again by area (engine and file readers, MIDI, data, every screen's flows, the
Studio, the reminder and worker, privacy, both languages, accessibility with axe-core on fifteen
screens in both themes, weight, the user's guide against the code), reporting only what was
reproduced or traced, then all of it fixed. In three tiers, as reported:

**Tier 1, everyday use and what the parent is told.**

- *Dark mode's buttons were cream on light blue* (2.3:1): the dark theme swapped the accent and
  kept the light theme's `--color-on-accent`. Fixed in the design system itself
  (`src/ds/tokens.css`, dark text on the accent, 6.8:1), for every app on it;
  `src/ds/tokens.contrast.test.js` measures it. The Long Listen sets its own and is unchanged.
- *"Played" meant "opened"*. A day counted as played on a session alone, so opening KeyPath to
  look at Progress silenced that evening's reminder, counted as a day played, and went to Claude
  as a day practised in the weekly note. One meaning now, `PRACTICE_TYPES` in `log.ts`: a song,
  a step or a game begun, or a take recorded. Progress, the weekly note, the reminder and the
  stickers all count by it.
- *A take not kept was lost without a word*: Record again cleared it, and so did leaving the
  Studio. It is kept on the phone as a draft (`K.studioDraft`, in the backup) until Keep or
  Discard, with the song it came from; Record while it waits asks first ("Record over it").
- *The screen never slept while KeyPath was open.* It stayed awake only where she plays and
  slept on Home, the lists and Settings, until 2026-12-04: it now stays on on every screen for
  as long as KeyPath is open and visible (`useWakeLock(true)` in `Shell.tsx`), at Gabriel's ask.

**Tier 2, real defects on rarer paths.**

- *A damaged score did nothing*: a compressed score that wouldn't inflate threw past Add a song,
  which showed nothing. Any unexpected failure is now `damaged`, said as such ("try downloading
  it again").
- *Blocked MIDI access was explained for a browser tab only* ("the icon left of the address").
  Installed, there is no address bar: it says the way through Chrome's own Site settings.
- *Light mode read below 4.5:1* across muted lines, the accent and the level colours. KeyPath's
  own `app/contrast.css` darkens each just far enough, on its page only; the later
  steps of the connection wizard are dashed rather than faded. axe-core: no violations on any
  screen in either theme.
- *No error boundary*: a screen that threw while drawing left an empty page. `ErrorBoundary`
  says so, says nothing saved is lost, and offers Home or a reload.
- *The sound through the keyboard*: its only control was in Diagnostics, in English, and it began
  at 0 on every load until Diagnostics was opened, so after a reload the phone played silently
  through the keyboard at any saved level, with no warning. The level now starts from what is
  saved, and Settings → Keyboard has its slider; the "at 0" line points there (`phoneMuted`).

**Tier 3, hardening.**

- A MIDI header with no ticks to a beat (or shorter than its fields) is refused as damaged
  instead of saving a song with no timing; a file cut short keeps the notes before the cut.
- Diagnostics keeps one probe session for the page, as its comment always said; each visit used
  to leave another bound to the keyboard.
- Progress's facts are a list, not a definition list without terms; the Diagnostics keyboard is
  a picture with one name (buttons only in the simulator), and its scroller can be reached by
  keyboard.
- The manifest's colours are the light theme's, not a dark navy around a cream app.
- Remove key asks twice: a key taken off is a trip to the Anthropic console to put back.
- `t` is the same function until the language changes, so Today's "next" doesn't read again on
  every render; two screens reading the log at once share one read (never one begun before a
  write); the reminder reads no log while it is off.
- Diagnostics is its own download, fetched in idle time after start so the worker has it offline
  (the entry is 371 KB, 121 KB gzipped, from 406/132).
- Words: three unused strings gone; `studioPhoneMuted` is `phoneMuted`, as it shows everywhere;
  Romanian *Oprește* for Stop.

Left as they are, on purpose: the Claude key in `localStorage` is readable by every app on this
one origin, which is the bring-your-own-key design (each app keeps its own); moving it to another
store on the same origin changes nothing. And Settings has no lock beyond its confirmations: no
gate stops an eleven-year-old, and the confirmations are what stop an accident.

### Quality of life, Long Listen style (2026-10-24)

A read of the whole app for everyday friction, the way LONG_LISTEN.md §26–§30 read The Long
Listen, after the audit above. Most of what a family meets every day was already right (a
song's setup kept, the next part offered after one is learnt, the screen kept awake, storage
asked to be kept); three things weren't:

- *Today leads on* (`screens/TodayNext.tsx`). Today is four things in about five minutes, but
  every end screen led back only to its own door: Home, then the next item, four times. The end
  of a song (and of a part learnt), of a Journey step and of each game now offers the next of
  Today's four not yet done, by name. Only when what just ended is on today's card
  (`sameTodayItem`; the race on the staff is the race), and nothing once the rest is done: the
  card on Home says that. Its label and how it opens are TodayCard's own (`todayLabel`,
  `openToday`), so the two can't drift.
- *Games remember* (`challenges/choices.ts`). Each game opened at level 1 and Note race by name,
  every visit, though her best was at level 3. A game's level, and how Note race shows the note,
  are kept per player (`K.games`, in the backup and checked there like the rest), as a song's
  setup has been since release 3.
- *The backup, said plainly.* Settings says when the last backup was saved ("Last saved on
  20 October 2026", or "No backup saved yet"); Home's nudge said "a week since your last backup"
  to a phone that had never made one, and now says that it hasn't; and it opens Settings at
  Backup (`#/settings/backup`) rather than at the top of a long page.

Looked at and left: the parent's Progress is a page of counts on purpose (it is the log, read
for a grown-up), and the Studio's takes already have name, favourite, export and delete.

### Loop a stretch of bars (2026-10-04, roadmap item 26)

"Practise one bar" on a song's setup is now **Practise a few bars**: two steppers, *Bars 5 to 7*,
and **Loop it**. The end starts on the same bar, so the old one-bar loop is what she gets until
she moves it; it never goes before the start, follows the start when that passes it, and, like
the start, stops only on bars with notes for the hands chosen (`stretchEnd`). The bars between
may be empty: a rest inside a stretch is part of it.

A stretch loops exactly as a bar did (`loop.ts`): cut from the song with `rangeSong`, one judge
per pass, the speed ladder with a clock (50% → 75% → 100%, one clean pass a rung), one clean pass
in Wait for it, and **clean** still means every note, no wrong key, across the whole stretch.
`Loop` gained `to` (one past the last bar; `bar + 1` for a single bar), and the log's `song_loop`
an optional `to`, the last bar as she saw it. Progress and the Clean bar sticker count a
stretch once, as they did a bar. The banner says *Bars 5–7*, and the end *Bars 5–7
are clean!* The report's **Practise bar N** stays one bar: it names the bar that went wrong.

No cap on the length. A long stretch is harder to play clean at every rung, and parts already
cover the song in phrases; the picker is for the few bars around a stumble.

On a phone the two steppers wrap as units, *to* with its own, so nothing overflows at 320 px; in
landscape they sit on one row with Loop it.

### Audit after release 5 (2026-10-04): correctness, data, MIDI

A grounds-up audit against the user's guide, correctness-critical systems first (MIDI and
calibration, the judge, parts and loops, persistence, import, Studio, Claude, backup, player
isolation, privacy), with a regression test for each fix:

- *One failed write stopped the engagement log* (`log.ts`): appends were chained, so a single
  rejected write (storage full) left the chain rejected; every later event was dropped and every
  read refused: Today, Progress, the coach and deleting a player with them. The queue now goes on
  past a failed write, which only its own caller hears of.
- *Restore could leave the phone empty* (`backup.ts`): it deleted everything, then wrote the
  backup key by key. It now writes the backup first, clears what the backup doesn't hold after,
  puts back what was there if a write fails, and refuses a backup whose player list or logs are
  damaged. Settings says which of the three it was.
- *A unison could not be played* (`judge.ts`): the same key in both hands at once waited for two
  presses in Wait for it, and one was always missed on the clock. One key down plays every copy
  of its pitch in that moment. A note's miss now waits 40 ms after its window, for a key played
  inside it whose event is still arriving; what counts is still the key's own time stamp.
- *Practising an empty bar* (`loop.ts`, setup): the bar picker offered bars with nothing for the
  hands chosen (a rest, a tie, the other hand's bar): Wait for it then waited for ever, and on the
  clock it "climbed" to clean unplayed, logging a bar made clean. Only bars with notes are offered,
  and a loop never starts on one without. A bar's lead-in counts a beat that can be counted aloud,
  as a song's does.
- *Transpose trapped the middle-C check*: with the Yamaha transposed, the marked key arrives as
  another note every time, and "Middle C is the marked key" repeated for ever. The same wrong key
  twice running now explains Transpose and how to reset it (Function 001, + and − together), in
  the song, the Journey and Read and play.
- *A key could stay drawn held* (`connect/heldKeys.ts`): a key's release was worked out with the
  octave shift found on that very key. Releases now let go of the key they pressed; unplugging lets
  go of every key, in the Journey and the games too.
- *Rhythm echo through the phone* judged taps against when the rhythm was played, not heard: the
  phone's reported audio delay (`phoneLatencyMs`, capped at 300 ms) is now allowed for. Through the
  keyboard nothing changes.
- *Stop* logs a song stopped only while one is under way (it was only reachable then; hardening).

Verified and left as they are: one MIDI listener per port and per screen (tests now pin it,
including unplug and replug); Note On at velocity 0 as Note Off; accompaniment channels kept out of
judging and takes; timing from the keys' own time stamps, never from frames; D.C., D.S., Coda and
Fine; malformed MIDI, MusicXML and zip files (fuzzed: only their own errors); no name in any Claude
request (tested end to end); the key outside the backup and out of the source and history; players'
data deleted with them; Today on the phone's own calendar day.

The rest, fixed in a second pass the same day:

- *The Journey after a replug* (`StepScreen.tsx`): the keyboard coming back mid-step now asks for
  middle C again (the octave may have been changed while it was away) and carries on from the
  same note; the exercise isn't restarted.
- *Today across midnight* (`TodayCard.tsx`, `useLocalDay`): Home left open overnight moved on only
  when it was opened again. The day now turns at local midnight, and on the phone waking or the page
  coming back into view, since a sleeping phone may hold the timer past it.
- *No length limit on imports* (`library.ts`): a damaged file (a note that never ends, a tempo of a
  beat a minute) could make a song days long for the phone to draw and judge. Past an hour of music
  or 20,000 notes, Add a song says the file is too long.
- *The log rewritten whole on every event* (`log.ts`): a year of daily play is tens of thousands of
  records, every one rewritten on each tap. The log is now put away 2,000 records at a time
  (`logArchive:<n>:<player>` keys, oldest first); an append rewrites only the open part, nothing is
  dropped (stickers and Progress count from the first day), and a log from before is put away whole
  on its next append. Reads still load the whole log; if that ever shows, it's the next step.
- *Lost updates in the other stores* (`store.ts`, `exclusive`/`update`): takes, stickers seen,
  intros, records, Journey progress, parts, song setup, the song library, the player list and the
  remembered keyboard were read-change-write with nothing between two changes made at once, and the
  repos are made afresh by each screen, so their own queues wouldn't have seen each other. Every such
  change now waits for the one before on the same key of the same store. Not re-entrant.
- *A newer backup was called "not a KeyPath backup"* (`backup.ts`): a format above 1 now says it
  comes from a newer KeyPath and how to get it.
- *Studio and a lost keyboard* (`recorder.ts`, `releaseAll`): unplugged while recording, the keys
  held stayed open until Stop. They now end when the keyboard goes.
- *The guide's Today* said three things; it now says a warm-up and three, four ticks.

### Release 5: the play screen, engraved; a first look at each game; pickups

Two asks on the same day: a short "what is this" the first time a game or the Journey opens,
for a player who won't read the guide; and the play screen drawn properly, the staff above
all. Presentation only: the judge, timing, MIDI, parts, loops, hands, levels and scoring
are untouched (one display-only field was added to a song, below).

**The score is engraved** (`songs/notation/`). `model.ts` turns a song's notes (when a key goes
down, for how long) into what a score says: per bar and per staff, notes and rests of written
lengths, chords, ties across bar lines, a whole-bar rest for an empty bar. Positions are on a
sixteenth grid; a short note followed by a beat or more of silence is written as a plain
value and a rest, not stretched to fill the gap. `Score.tsx` draws it with VexFlow 5 (Bravura
font, SVG): clefs, time signature, beams, accidentals for the bar, dots, ties, a grand staff
with brace for both hands, bar numbers that match "Practise bar N". It fits as many bars as
read comfortably (two to four on a line on a phone on its side, more lines on a tall screen),
tints the bar being played, marks the notes to play in the accent with a soft glow and fades
those played, and writes a wrong key as a red notehead on its own staff. Two uses: the written
view, large, following the step in hand; and the music strip above the falling notes, which
now shows on a phone on its side too, with a thin line moving in time with the falling notes.
VexFlow is loaded on first use (a 720 KB chunk with its font, cached by the worker after);
where it can't run (tests, no canvas) or fails to load (offline before it was ever fetched),
the earlier hand-drawn staff (`ScoreStrip.tsx`) stands in.

To bar the music as written, a song may carry `barTimes` (each bar's start, end and length in
quarters), filled in by the MusicXML/MuseScore reader from the score's own bars, by the MIDI
reader from its time signatures, and by the starter pack (Für Elise in 3/8, via `beatUnit`).
Display only: nothing that judges or counts reads it. A song without it is barred from its
tempo and metre.

**The keyboard** (`PlayKeyboard.tsx`, `songs.module.css`): the dark rail and red felt of a
fallboard, white keys with a little depth that sink when pressed, black keys standing above
them and leaning as on a real keyboard (`keyGeometry.ts`'s `BLACK_LEAN`). Where a black key is
at least 18 px wide and the keyboard 72 px tall, it is drawn standing above the white keys, with
a lit front edge and a shadow cast onto them (`useRaised`); with two octaves on a phone held
upright (black keys about 15 px) it keeps a plainer look, which reads better that small. Three states, told
apart before they are bright: the key to play is a quiet blue wash with a bar at its front
edge; a key just played right flashes green for a quarter second; a wrong key is red. Middle C
says so in words while it is asked for.

**Layout.** The header carries the title, "Bar 3 of 8" (with the part, where there's room) and
Stop; nothing sits over the music. The prompt above the staff is a slim band.

**Falling notes, bigger** (from a screenshot of a phone held upright, the same day: tiny notes, names
missing). The fall was capped at 110 px a second of music whatever the room, and a note under
38 px dropped its name for its finger. Now the cap is 180 px, so a phone held upright spends
its height on taller notes (the 2.2-second look-ahead floor still holds where the fall is
short); a short note with a finger number grows to fit both, upward only as far as the next
note on its key; and where even that is too tight, finger and name go side by side.

**A first look** (`screens/IntroCard.tsx`): for the Journey and each game, a card of three
lines on what it is and how to play, the first time it is opened and each time after until
"Don't show this again" (kept per player, `intros:<profile>`). "ⓘ How it works" beside Start
brings it back. It sits on the page itself, not inside the screen, and lays out beside its
icon on a phone on its side.

**Pickups (KEYPATH_ROADMAP.md, item 28).** The four starter songs that start on an upbeat
(Happy Birthday, Für Elise, When the Saints, Brahms' Lullaby) say so: `pickup` in beats. The
pickup is bar 0, numbered 0 as printed, bar 1 is the first whole bar, and the last bar holds
what's left of the bar the pickup started. Each phrase may start with its own pickup at the end
of the bar before (`phraseLeads`, beats; on the song, `phraseLeadMs`), and a part is cut there
(`parts.ts`'s `phraseSong`): "Happy birthday to you" starts on its "Hap-py" and the part before
ends without it. A single bar ("Practise bar N") is still just that bar. The setup names a part
by its whole bars ("Bars 1–2"), the bar picker starts at 1, the header reads "Bar 1" during the
pickup, and the report counts a slip in the pickup with bar 1 (`buildReport`'s `barOf`), so it
never asks for two notes to be looped on their own. Barring them properly showed two rhythm
slips in our arrangements, checked against published notation (abcnotation.com) and fixed:
the Saints' last line put "saints" on beat 4 (the F before it is held six beats, not five, and
"march-ing" is two even notes); Brahms' third line rushed "ge-weckt" (F G A even, then G on the
bar) and its cadence had lost the F (now F E D, then C, fingered 4 3 2 1).

**The score's layout, second pass** (after the pickups made the first bar short). The metre is
the commonest bar, not the first; a short bar gets only the room its notes need; lines are
broken by width, as an engraver breaks them (as many bars as fit, up to four, so a bar of
sixteenths takes more room than one of half notes); one size for the whole song, chosen from
the readable ones (a staff space of 7–12 px) to show the most music with size weighted first;
as many lines as the height holds; every line but the last justified to the margins. Upright,
a phone now gets four lines of two bars instead of one line of three in a white page. Read and
play keeps its short tune whole on one page (`whole`). Bars' natural widths are worked out once
per song, not on every page turn.

**Names and fingers, bigger** (from the same screenshot). Names on the falling notes up to
18 px and finger badges up to 26 px, the names on the keys up to 20 px, all extra-bold, a lone
letter as large as its key allows and "Sol" no smaller than "Re" (`keyGeometry.ts`'s
`nameLines`, by estimated width); "C / Do" (both names) is two lines. A note on a black key is
a shade deeper and drawn over the white keys' notes beside it, its name on a tab of its colour
that may run past its narrow sides; where one falls beside a white key's note at the same time
(the E–D♯ trill in Für Elise), the white one's finger and name move clear of it. "Middle C"
stays on the keyboard when middle C is the first or last key. (Shortening it to "Mid C" was
considered and left: "middle C" is what the Journey and any teacher call it, and the clipping
was a placement bug, not a length one.)

**Audit.** Driven at four sizes (an S24 upright and on its side, a desktop, a tablet), every
starter song in both views, every game and the Journey, in both themes, read screen by screen:
- *A key stayed lit after a part was learnt*, as if she should still play it. Nothing is lit
  once a part, a bar's loop or the song is over (`OVER`).
- *Für Elise had half a second of lead-in* on the clock: its beat is a sixteenth, and the
  lead-in was three beats. It counts in a beat that can be counted aloud (`countIn.ts`: two,
  three, four or six beats together where one is quicker than 0.4 s), so Für Elise counts
  three eighths, 1.5 s.
- The written view upright left half the page empty; Read and play's tune spilled onto a second
  page; a pickup alone on a line was pulled across it. All from the layout, fixed above.

Left as they are: every black key is written as a sharp (as before); triplets and swing are
written to the nearest sixteenth; a song added from a MIDI file has no pickup to read, so it is
barred from its first note as before (MusicXML and MuseScore files say theirs).

### Release 4: reading

From a look at clefPlayer (KEYPATH_ROADMAP.md, "Reading"): the falling notes can be followed
without reading a note, so two ways to read.

**The written view** (`songs/PlayScreen.tsx`, `songs/ScoreStrip.tsx`'s `BigScore`). On a song's
setup, *Notes: Falling / Written*, kept per song with the hands and speed (`SongSetup.view`).
Written puts the staff alone where the falling notes were, drawn large: the two bars side by
side on a phone on its side, one above the other when it is upright, each twice the size one
line would allow. It always waits for each note (`viewSettings`, whatever her On a wrong note
setting; loops too), since reading takes the time it takes. The keys stay dark until she is
stuck (`songs/stuck.ts`: three seconds on a step, or a wrong key), and a wrong key is written
in red on the staff, just after the note she should play. The strip now marks only the notes
of the step in hand, not every later note on the same key. A start is logged with
`view: 'written'`.

**Read and play** (`challenges/readPlay.ts`, `ReadPlayScreen.tsx`), a fifth game. Five short
tunes to a round, made up on the spot so none can be played from memory; a point for each
played without a wrong key. Middle C first, as for songs, so the keyboard's octave is known
(an exact pitch matters when reading). The tune walks the five keys of a hand position, never
further from home than the notes left can walk back, and ends on the thumb's key.

| Level | Position | Moves | Rhythm | Bars |
| --- | --- | --- | --- | --- |
| 1, Five fingers | C, right hand | a step, or the same key | quarter notes, a half note to end | 2 |
| 2, Skips | C or G, right hand | up to a third | quarters and halves | 3 |
| 3, Both hands | C or G, the left a note a bar (home, the fifth) | up to a fifth | pairs of eighths too | 4 |

The notes are the Journey's: the C position on the staff ("Reading music"), up to the C above
("Reading higher"), and the left hand's C position for the bass. The G position's D5 is one
above anything the Journey reads. Two things described before building were changed: level 2
stays in the right hand, since the bass clef is not read anywhere before level 3, and the F
position is left out, since its B♭ would be written as an A♯ on the strip (it writes every
black key as a sharp). It joins Today's game rotation, Progress and the weekly note.

**Audit, the same day.** Driven through both on a phone-sized screen, upright and on its side,
in light and dark, and read line by line:
- *Listen no longer moved along the staff* (a slip in the written view's first build: listening
  happens on the setup, which counted as "nothing to mark"), in the written view and in the
  falling view's music strip alike. Fixed, with a test.
- *The staff marked every later note on the key asked for*, then, once fixed by guessing the
  earliest, would have marked the wrong note while listening. The strip is now told the notes
  themselves, by id (`now`): the step's notes when waiting, the notes due on the clock, or the
  notes sounding while she listens.
- *A chord half played went dark again* after she was stuck, since "the step" was counted by
  notes played. A step is now its notes, so it stays lit until it is done.
- The staff is sized from the whole song, so one high note doesn't shrink it for a bar; a
  note far above or below it widens it rather than being cut off.
- A white key after a sharp on its line in the same bar now gets its natural; a sharp is still
  written on every black key, as a courtesy for a beginner.
- After a written run, no harder "On a wrong note" or timing is suggested (neither applies),
  and the setup's "Change" link to those settings is hidden.
- Read and play turns two bars a page, so a short tune is seen whole before it starts; has a
  Stop and a way back from middle C; and asks for middle C again before the next tune if the
  keyboard was unplugged and plugged back in.
- The streak badge moved to the top left: it sat under Stop.

Found and left, as it is older than this release and its fix reaches further: the starter songs
count bars from their first note, so the four that start with a pickup (Happy Birthday, Für
Elise, When the Saints, Brahms' Lullaby) are barred a beat or two off the printed music, in the
written view, the music strip and "Practise bar". Their parts are cut at those bars, and a
phrase there starts with its own pickup, so a fix needs pickups in the starter format and
phrase starts measured in beats rather than bars (KEYPATH_ROADMAP.md, item 28).

### Release 3: the roadmap, in four batches

Built in one go from `KEYPATH_ROADMAP.md` (2026-09-29), in the order that let each
batch use the last. Items marked ✅ there are these; the rest is listed at the end.

**A. The play screen remembers and guides.**
- *A song's setup* (`songs/setup.ts`, `K.setup`): hands and speed kept per song and
  per player, applied when the song opens. A song whose easy version still rates
  Harder opens at 75%.
- *Where your hands go* (`engine/position.ts`, `handPlaces`): from the notes' fingers,
  which finger is on which key at the start; shown as small badges on the keys
  (over the black ones too) and as a line in words ("Right thumb on C").
- *Fingers fade* (`fingersFade`, on by default in Settings): once a song's whole
  song is learnt for these hands, its finger numbers stop showing.
- *Bigger names on the falling notes*, bold and sized to the note with container
  units, like the keys'.

**B. Practice tools.**
- *Hear your try*: every take is recorded quietly (`studio/recorder`) and the report
  offers **▶ Hear your try** beside Listen.
- *Practise one bar from the setup*, not only from the report: pick a bar under the
  music strip, and it loops on the speed ladder as before.
- *A song's key by hand* (`library.nudgeTranspose`, ± semitones, in ⋯ and the song
  facts): relative and serialised, so two quick taps both count; clamped to
  `MAX_TRANSPOSE`.

**C. Habit and reading.**
- *A daily reminder* (`app/reminder.ts`, `public/keypath-notify.js`, imported by
  `keypath-sw.js`): a time the family picks in Settings, through `src/shared/notify`.
  Android may delay it; the notify docs cover why. Since the phone, not the app, decides
  when the worker wakes (as late as midnight), it stays quiet from 22:00 (`QUIET_FROM`,
  in both copies of the decision) and waits for the next day.
- *A warm-up in Today* (a first item: about twenty-five seconds of a five-finger pattern,
  a built-in song with id `WARMUP_ID`). It is kept out of Try next, the song Today picks,
  the stickers about songs and Progress's song counts, which show it on a line of its own
  (`ProgressSummary.warmUps`); it still counts as a day of practice.
- *Suggested fingers* (`engine/fingering.ts`): for songs without written fingering,
  a small dynamic programme over each hand's notes (a five-finger position where it
  can, thumb-under and stretch costs, the weak fingers costing extra; a repeated
  note keeps its finger). They are marked `Song.fingersSuggested` and drawn dashed. An
  added song saved before they existed gets them when the library reads it.
- *The music, written* (`songs/ScoreStrip.tsx`, `ProfileSettings.score`): this bar and
  the next on a staff above the falling notes, switchable.

**D. Together, games and library.**
- *Search and filter* (`songs/filter.ts`): part of the title (accents ignored), level,
  and one hand or two; shown once the list has twelve songs or more.
- *Ear check* (`challenges/earTrain.ts`, `EarScreen.tsx`): a fourth game. Two notes are
  played, the first lit on the keys; she finds the second by ear, in any octave. Level 1
  is a neighbouring white key, level 2 up to four along, level 3 any key within an octave
  (never the first note again an octave away, which would be the lit key). Five to a
  round, a point for each found first time, three tries, a "higher" or "lower" after a
  wrong key. Best kept, counted in Progress and the weekly note like the others.
- *A PIN on a player* (`profiles.ts`): four digits, kept as a salted SHA-256 hash. It
  guards against a mix-up between siblings, not against anyone who wants in:
  **Forgot the PIN?** removes it (the player's data is untouched), and a backup keeps
  the hash like any other key.
- *Jumps* (`engine/musicxml.ts`, `engine/mscx.ts`): D.C., D.S., Coda and Fine, from
  `<sound>` attributes and MuseScore's `<Marker>`/`<Jump>`, which MuseScore writes on
  the bar itself, before its voices. `playingOrder` takes one jump; after it there are
  no repeats, only the last ending, "Fine" stops the piece and "To Coda" skips to the
  coda. A MuseScore jump says which it plays until (`playUntil`: a plain D.C. plays to
  the end past a Fine) and which coda it continues at (`continueAt`). A jump to a sign the score lacks is ignored, so a
  malformed file plays straight through as before.
- *Play together* (`engine/together.ts`, `songs/PlayScreen.tsx`): with **Both** hands
  chosen and another player on the phone, one is picked as a partner and the current
  player chooses their hand. The run is judged whole; on the report `summaryForHand`
  splits it, so each is scored on their own notes (a wrong key goes to whichever hand's
  keys it lies nearest) and each gets a `song_finished` in their own log. The coach's
  note is off in this mode.

**Not built, and why.** *MIDI-out test* (item 5): a session at the keyboard, planned
for the day after. *Note length* (14) and *audio-latency compensation* (21) need
Nora's own playing to tune against: a guess would misjudge a child's honest notes.
*Romanian folk songs* (16): no reliable melody source, and a wrong tune is worse than
none. *A song from a recording* (19): heavy dependency and a whole review screen, for a
feature the log hasn't shown she wants. *A look of her own* (20): only her answers can
say which way. *Dynamics* (23): far off for a beginner.

**Audit, the same day.** A read of everything since release 2 found and fixed:
MuseScore's jump signs read only inside a voice, so a real .mscz's D.C./D.S. were
missed (tests now put them where MuseScore writes them); **Whole song** after a bar
practised from the setup credited the phrase chosen before it; a try being played back
went on over the next take; the remembered setup could overwrite a choice made while it
loaded, and was dropped whole when only its hands no longer applied; the hand places
before a bar picked from the setup were the part's start; Ear check level 3 could ask
for the lit note itself an octave away; the warm-up counted as a song finished each
day; an added song saved before suggested fingers stayed without them; the reminder
could buzz close to midnight. Also: the key badges show on the setup too, a PIN opens
on its fourth digit, and the docs' account of Ear check and the filter is corrected.

### Progress (after step 6)

```
src/keypath/app/progress/
  summary.ts         the log read back as the taster's questions: days
                     played, sessions and minutes, "came back the next day",
                     per door how often it was opened, opened first, and
                     roughly how long she stayed; songs finished, stopped
                     and started, song by song with best stars; Journey
                     checks, Challenges played, Studio takes; suggestions
                     accepted or not; settings changed; the keyboard lost
                     mid-song
  ProgressScreen.tsx Settings → Progress: one player at a time (a switcher
                     when there are several), and Share progress… / Copy,
                     which send the same numbers as a small JSON text, plus
                     Journey steps, Challenge bests and the number of kept
                     takes. Titles, not ids, for songs. No recordings, no
                     song files
```

Time per door is an estimate, and the screen says so: the log records
opening a door, not leaving it, so a door's time runs until the next door or
the end of the session, time back on Home included.

### Step 6 as built

```
src/keypath/app/challenges/
  noteRace.ts        a name is shown; any key with that name counts, in any
                     octave; a new, different name each time; 30 s. Levels:
                     C to G · white keys · all keys (black keys named ♯)
  rhythm.ts          five one-bar patterns per level (steady quarters ·
                     eighths · off the beat); a turn is four clicks, the
                     rhythm, four clicks, her bar; judgeEcho matches each
                     note to the nearest tap within a window from the Timing
                     setting (140 / 100 / 65 ms), marks on time / early /
                     late / missed, and passes with every note played and at
                     most one stray tap
  records.ts         each player's best per game and level
  ChallengesHome.tsx the door: every game, with bests
  NoteRaceScreen.tsx the race; the screen keys lose their names here, since
                     finding the key is the game
  EchoScreen.tsx     the echo: a KeyPath row and a You row, a playhead, marks
                     after each turn; Again or Next; a round of five
```

Rhythm echo plays through Studio's `Playback`, on the keyboard (MIDI out)
or the phone. The Keyboard/Phone choice is now shared by Studio and
Challenges (`studio/output.tsx`). Clicks are a high C and the rhythm a C
an octave lower, both on the piano, so no drum channel is assumed before the
MIDI-out test has been run. Taps before her bar (the rhythm itself, or the
keyboard echoing it back) are ignored.

With all four doors built, the "coming soon" placeholder is gone.

New in the engagement log: `challenge_started`, `challenge_finished` (score,
whether it beat the best, wrong keys for the race) and `challenge_left`.

### Step 5 as built

```
src/keypath/midi/          outputs listed in the connection snapshot, and
                           send(bytes, at) to the Yamaha (preferred if several
                           outputs), scheduled on Web MIDI's own clock
src/keypath/probe/midiOut.ts + components/MidiOutPanel.tsx
                           the MIDI-out test in Diagnostics (KEYPATH.md §3,
                           "Phone → keyboard"): four notes, another voice, a
                           Style started from the phone; plus an automatic
                           echo check. Answers go into the report
src/keypath/app/studio/
  recorder.ts              her notes and sustain pedal from channels 1–8,
                           never the Style's channels; ten minutes at most
  playback.ts              plays a take through a sink, handing events over
                           250 ms ahead with their exact time, so timing
                           doesn't depend on timers and Stop leaves at most
                           that much in flight
  sinks.ts                 the keyboard (MIDI out, channel 1; Stop silences
                           twice, now and after the lookahead) or the phone
                           (the probe's synth; through the "sound through the
                           keyboard" level when the Yamaha is attached)
  takes.ts                 kept takes per player, numbered, favourites; at
                           most 50, and never dropped silently
  StudioScreen.tsx         Record / Stop, keep or discard, my takes (play,
                           ★, delete on a second tap), play takes on
                           Keyboard or Phone. Opened from a song's report as
                           "Make it yours", with the song's tune as a
                           reminder and the take named after it
```

**What Studio records is what she plays, not the Style.** The Style's notes
arrive on channels 9–16 and are left out. At playback the keyboard doesn't
restart the Style, so she hears her part alone unless she starts the Style
herself. Whether the app could start it (MIDI Start) is test 3 above. If
the Yamaha turns out not to play what it receives (test 1), set "Play takes
on" to Phone. The choice is remembered per phone.

Takes can't be exported yet, and nothing leaves the phone except in the
backup file, like everything else.

New in the engagement log: `studio_opened` (from the door, or from a song),
`studio_recorded` (length, notes, whether a Style ran), `studio_kept`,
`studio_played` (on the keyboard or the phone), `studio_favourite` and
`studio_deleted`.

### Step 4 as built

```
src/keypath/app/journey/
  steps.ts           the six steps (practice with keys lit, check with keys
                     dark), their keyboards, pass marks, and which need the
                     middle-C check. Tunes are public domain, stored as data:
                     Ode to Joy, Twinkle, Mary Had a Little Lamb
  exercises.ts       one small judge per kind of task, free of React:
                     Prompts (one named key at a time), FindAll ("three
                     different Cs"), Chords (all keys within a window from
                     the Timing setting: 150 / 100 / 70 ms; spread wider is
                     "nearly", not wrong), Tune (the engine's judge in
                     "Wait for it")
  progress.ts        per player: which steps are done, and how (in order, or
                     tested out)
  JourneyHome.tsx    the map: six stops on a path
  StepScreen.tsx     intro and tip → Learn it / Check (or "I can do this
                     already" on a locked step) → middle C where needed →
                     the exercise → result, with the next step one tap away
  Staff.tsx          a small treble staff in SVG for step 6, drawn by hand
                     (no notation library for one step); the clef is a
                     drawn stroke, not the 𝄞 character, which Android's
                     fonts may lack
```

| # | Step | Practice (keys lit) | Check (keys dark) |
|---|---|---|---|
| 1 | Find middle C | middle C, the C above, the C below, middle C | three different Cs |
| 2 | C, D, E | C D E D C E D C | D C E D E C, by name |
| 3 | A five-finger tune | Ode to Joy, first line | the same line |
| 4 | Your first chord | C, C, G, G chords | C, G, C chords |
| 5 | Both hands | Twinkle, first line, with seven low left-hand notes, each starting with a right-hand note | the same |
| 6 | Reading music | two bars on the staff, named: C D E F G F E D | Mary Had a Little Lamb, first bar and a half, unnamed |
| 7 | Left hand | Ode to Joy's first line an octave down, in the left hand | the same |
| 8 | The black keys | the five sharps, lit | six sharps by name, any octave |
| 9 | Reading higher | the staff from C up to the next C, named (stems down from the middle line) | Twinkle's opening, unnamed |

Steps 7–9 were added before Nora's first look, from the "more steps" list.

Steps 1, 2 and 4 go by note *name* (any octave), so they need no octave
check. The tune steps start with "press middle C", like Songs.

**Passing a step's check is what completes it.** A locked step's check can be
taken at any time ("I can do this already"). Passing it completes **that step
only**, since each step proves its own skill (reading a staff says nothing
about chords). The map then shows it as "Tested out", and the first step not
yet done stays open. Practices always finish; they teach, and don't count.

New in the engagement log: `journey_started` (practice or check, and whether
it was a test-out), `journey_finished` (passed, wrong keys, time) and
`journey_left`.

### Step 3 as built

```
src/keypath/engine/starterPack.ts
                     four public-domain melodies as data (no .mid files, so
                     content-boundary.test.js stays strict): Twinkle and Ode
                     to Joy with a simple left hand, Frère Jacques and Au
                     clair de la lune right hand only. Provenance in the file
src/keypath/app/songs/
  library.ts         the starter pack + the family's own songs (IndexedDB,
                     shared by every player on the phone); "Add a song" reads
                     a MIDI file, suggests the hands, moves it by whole
                     octaves to fit the 61 keys and says so
  SongsHome.tsx      the Songs door: starter songs, your songs, Add a song
  ImportSong.tsx     pick one file or several, read them in turn, save
  SongChoicesForm.tsx  one file's choices: which part is which hand, how hard
  PlayScreen.tsx     hands and speed (100/75/50%) → "press middle C" (the
                     octave check) → play → report. Running mode counts in
                     three beats; wait mode glides to the next step. Pauses
                     when the keyboard drops or the app leaves the screen
  FallingNotes.tsx   one transform per frame, no React re-render per frame
  PlayKeyboard.tsx   full-width keys lined up with the notes; always
                     playable by touch, so a song works without the Yamaha
  keyGeometry.ts     key positions as percentages
  ReportView.tsx     stars, what went well first, the bar worth another go,
                     and the step-up suggestion (only applied on "Yes")
src/keypath/app/connect/
  keyboard.ts        the one tutor-wide Web MIDI connection. Opens by itself
                     only when Chrome already allows it: the permission
                     prompt is only ever raised from the wizard, explained
  setup.ts           the wizard's steps as pure logic (tested on its own)
  ConnectWizard.tsx  Browser → OTG (Xiaomi/Redmi/POCO only) → Plug in →
                     Allow → Find the keyboard → Press any key. Each step is
                     checked before the next opens; steps it can already see
                     are done are skipped. Find shows what to check after 6 s
                     and keeps listening, so plugging in moves it on by itself
  KeyboardStatus.tsx the live "Keyboard ready / not connected · Connect" line
                     on Home and above every song
  remember.ts        this phone's keyboard, so Home shows a "Connect your
                     keyboard" card until the first success
```

New in the engagement log: `song_started`, `song_finished`, `song_abandoned`,
`song_added`, `suggestion` (accepted or not), `keyboard_setup` (done, or the
step someone gave up on), and `keyboard_lost` mid-song. On the Poco F3 that
last one is the signal for Xiaomi's OTG timeout.

A keyboard pulled out mid-song pauses the song. "Help me reconnect" opens the
wizard; when the keyboard is back the banner says so and Carry on resumes
where it stopped.

The wizard's detection is tested in happy-dom against a fake connection, and
in Chromium against a fake Web MIDI device injected at `requestMIDIAccess`,
which runs the real `WebMidiConnection`, hot-plug included. **It hasn't met
the real Yamaha yet**: first thing to try on the S24.

---

## 10. Roadmap: deferred on purpose

Left out of the steps above to keep each one small. Nothing here is
forgotten; each item says when it comes back. **The order to take them in,
with new ideas added, is [`KEYPATH_ROADMAP.md`](KEYPATH_ROADMAP.md)**; this
section keeps the detail.

**Learning curve** (next, in this order; from reading Flowkey, Simply Piano
and the Hoffman Academy method, 2026-09-25). The gap it closes is between
"I can play five notes" and "I can play a whole song". Nora doesn't know
finger numbers yet, so they come first. Borrowed: methods only. Hoffman's
songs, videos and sheet music are copyrighted and stay out, like any other
copyrighted music.

1. ~~**Fingers, and practising the hard bars**~~ Done (§9, "Fingers, and
   practising the hard bars"), with two simplifications noted there: the
   numbers are on for every player, and the tips keep their words.
   - **A Journey step, "Your fingers have numbers"**, between *Middle C* and
     *C, D, E*. Thumb = 1 on both hands, and the hands mirror: right thumb on
     middle C, left little finger (5) on the C below. Then a game: "Right
     hand, finger 3!" and she presses E. MIDI can't say *which finger*
     pressed a key, so every question is set inside a fixed hand position,
     where the finger names exactly one key. That's how Hoffman teaches it
     too: numbers and the hand position together. Step ids are strings and a
     step already done stays done, so inserting it only opens it for a player
     who has passed later steps; it blocks nothing.
   - **Finger numbers on the notes**, falling and on the staff, switchable in
     Settings, on by default for a player who is still in the Journey.
     Fingering is written by hand for the starter songs, as data beside the
     melodies. Imported songs show none: no number is better than a wrong
     one.
   - **Tips in words and numbers** ("thumb (1), middle finger (3)"). The words
     drop once the finger step is passed, as Hoffman drops them.
   - **Loop the tricky bars, with a speed ladder.** The report's "Bar 5 is
     worth another go" becomes a button that loops that bar at 50%; each
     clean pass steps up (50 → 75 → 100%), then it's back to the whole song.
2. ~~**Songs in parts**~~ Done (§9, "Songs in parts, a short day, the other
   hand"). Levels are words (Easy, Medium, Harder), not stars, since stars
   already mean her score:
   - A song opens as phrase 1, then phrase 2, then both together, each
     passed in *Wait for it* before the next opens.
   - A difficulty mark on every song (★ to ★★★), and a "try next" after each
     finished one.
3. ~~**A short day**~~ Done (same section). Today replaced Home's resume
   card:
   - A **Today** card on Home: one song part, one Journey step, one quick
     game, picked from her log and done in about five minutes. Shown as a
     checklist, like the practice list after a Hoffman lesson. No streak to
     break; a missed day costs nothing.
   - **Stickers** for firsts (first song finished, first three stars, first
     step passed without help, a week of practice days), kept on her Home and
     never taken away.
4. ~~**Later**~~ Built with 2 and 3, at Gabriel's request (same section):
   - **The other hand plays itself** while she practises one. On the phone it
     works today; on the Yamaha it waits on the MIDI-out test.
   - **Rhythm syllables** (ta, ti-ti), from Kodály via Hoffman, under the beats
     in Rhythm echo instead of counting.

Left out on purpose: a video of a pianist (Flowkey), a big pop library
(Simply Piano: copyrighted, and **Add a song** is the route for those),
streaks that can break, singing in solfège (Hoffman's first lessons: the app
only hears the keyboard; *Listen first* and Echo cover "sound before
symbol"), and long video lessons. Hoffman's own videos are free to watch and
make a fine companion: its finger-numbers lesson once, then the practice here.

**App shell refinements** (deferred from step 2):
- A **PIN** on a player (the family-account design in `KEYPATH.md` §7). For
  now each phone simply opens into its last player.
- ~~**Edit a player**~~ Done (§9, "Audit"). *Remove* is done too: Settings →
  **Delete this player**, confirmed in place. It deletes every key ending in
  the player's id (settings, log, Journey, Studio), and keeps the phone's
  songs, the other players and the keyboard it remembers.
- ~~**Share progress**~~ Done: Settings → Progress (§9, "Progress").
- ~~**Leaving a door**~~ Done: `door_left` is logged when she's back on
  Home (a detour to Settings or the connection wizard still counts to the
  door), and Progress stops the door's time there.
- Translating the **Diagnostics** screen, which stays in English for now.

**App distribution** — **done** (after step 5, at Gabriel's request, to
install it and get the full screen):
- Listed on the front page (`index.html`) and in The Cabinet, via
  `src/apps-registry.js` (`CABINET.md` checklist).
- PWA: `public/keypath.webmanifest` (standalone, any orientation), icons from
  `public/keypath-icon.svg` / `keypath-logo.svg` via `npm run
  gen:keypath-icons`, a scoped service worker (`public/keypath-sw.js`,
  production only; navigations network-first, so the installed app opens
  the latest deploy when online), and `watchInstalled('keypath-react.html')`.
- The screen stays on across the whole tutor, every screen (wake lock in `Shell.tsx`).

**Engine refinements** (after Nora has used the taster; tune on her playing):
- **Note length.** Only note *starts* are judged. Holding a note for its full
  value isn't scored yet.
- **Chord togetherness.** In running mode each chord note is judged against
  its own window. The probe's 60–80 ms "together" window isn't applied as a
  separate check yet.
- **Dynamics.** Velocity is only used to ignore grazed keys. Loud/soft isn't
  judged.
- **Following the keyboard's tempo** (MIDI Clock) instead of the app's own.
- **Hand from the Split channel**: using channel 3 as "left hand" when Split
  is on.
- **Import simplification**: "melody only" for arrangements too hard as
  written; it could become a fifth way in the choice for songs wider than
  the keyboard (§9, "Songs wider than the keyboard").
- ~~**MusicXML import**~~ Done (§9, "Songs from a score"), and MuseScore's
  own `.mscz` (§9, "Songs from MuseScore"). Still open:
  **notation rendering** of a song's score (a late Journey skill). The
  D.C./D.S./Coda jumps are done (§9, "Release 3").

**Challenges refinements** (deferred from step 6):
- **Audio latency.** When the rhythm plays on the phone, she hears it about
  25 ms+ late (Chrome's output latency on the S24) and taps to what she
  hears, so taps read slightly late. The keyboard route has no such lag.
  Compensate with the AudioContext's `outputLatency` once measured on her
  phone.
- **A drum sound** for the clicks (General MIDI channel 10), if the MIDI-out
  test shows the Yamaha plays it.
- **More games**, if the log says Challenges is her door: intervals by ear,
  a longer race. (Chords by name is done: chord catch, §9 "More
  challenges".)

**Studio refinements** (deferred from step 5; most depend on the MIDI-out test):
- **Start the Style with playback**, if test 3 says the keyboard obeys MIDI
  Start: record the Style's tempo (MIDI Clock) with the take and start it
  in time. Today she starts it herself.
- ~~**"Listen first" in Songs**~~ Done (§9, "More songs and Listen
  first"). Still open: a second voice for it, if test 2 allows.
- ~~**Export a take** as a `.mid` file~~ Done (§9, "Studio additions").
  Still open: opening a take in Songs as her own song, which needs her free
  timing snapped to beats first.
- ~~**Rename** a take~~ Done (§9, "Studio additions").
- ~~**A metronome during the take**~~ Done: with a count-in chosen, **♩ Keep
  clicking** carries the click on every beat of the take (the first of each
  bar louder), remembered on the phone (`studio/metronome.ts`). A click the
  keyboard might send back is recognised by its key and moment and never
  recorded. Logged as `click` on `studio_recorded`.
- **The phone's playback ignores the sustain pedal.** Notes end where the
  keys were released; the keyboard's playback does voice the pedal. Parked:
  there is no pedal (a footswitch, FC5 or FC4A, in the SUSTAIN jack), so no
  take has any. Comes back if one is bought.

**Journey refinements** (deferred from step 4; tune on Nora's use):
- **Pass marks.** A check passes with at most one wrong key (two in the tune
  steps). Checks have no time limit: "about 30 s" is how long they take, not
  a clock. Both are guesses until the log shows how she does.
- ~~**Reading step:** key names during the check~~ Done: a **Names on the
  keys** setting, offered off after step 6 (§2, "The ramp").
- **More steps**: rests and a second line of notation (the left hand, the
  black keys and reading higher are done, steps 7–9), once the log says the
  Journey is the door she uses.
- **Chord togetherness** is judged in the chord step only. The engine's
  Songs judging doesn't use it yet (see Engine refinements).

**Songs refinements** (deferred from step 3):
- ~~**Remove or rename** an added song~~ Done (§9, "Songs for everyday use").
- ~~**Progress per song** on the song list~~ Done (same section).
- **More starter songs.** "Melc, melc, codobelc" was left out: its melody
  hasn't been checked against a reliable source yet.
- ~~**Landscape layout**~~ Done: it fits, and shows three octaves (§9,
  "Landscape" and "Songs for everyday use").
- ~~A **sound for the on-screen keys**~~ Done (same section).
- **Make a song from a recording.** A tune recorded on the phone (played,
  or hummed) turned into a song in her library. Like **Add a song**, it
  stays on the phone and never reaches the repo. The candidate is Spotify's
  Basic Pitch (`@spotify/basic-pitch`, Apache 2.0): audio to MIDI, any
  instrument, chords included, with a model of about 0.9 MB. Checked
  2026-09-24:
  - It transcribes a **whole recording**, not live, so it's no route to a
    "no keyboard" mode.
  - Its last release (1.0.1) is from August 2022, and it needs TensorFlow.js
    3, a major version behind. Load it only when this feature opens, never in
    the main bundle (the deploy-size rules in `DEPLOY.md`).
  - The model is the easy part. The work is the cleanup: extra notes from
    overtones, repeated notes merged, no hands split, and times that must be
    snapped to beats before the engine can use them. So it needs a review
    screen to fix the notes before the song is saved.
  - Not for the playing itself: over USB the Yamaha already sends exact
    notes, and transcription would only add guesses.

  Comes back once the log shows she uses **Add a song** (`song_added`).

**Connection refinements** (deferred from step 3):
- A check for **Touch Response Off** (every note at the same velocity). It
  doesn't matter until dynamics are judged.
- The wizard doesn't test the **charging hub** (`KEYPATH.md` §2) or phone
  audio; Diagnostics still does the audio check.

**Content**: the public-domain starter pack, four melodies with step 3, ten
since "More songs and Listen first", and fourteen since 2026-09-29: When the
Saints Go Marching In (Easy), Old MacDonald and Brahms' Lullaby (Medium), and
the Minuet in G (Harder), each rated by `ratedLevel` at the level given. More
public-domain pieces can join it the same way, as data.

