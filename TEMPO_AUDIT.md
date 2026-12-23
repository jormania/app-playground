# Tempo — audit, 2026-12-08

A product, UX, visual and technical review of Tempo (`tempo-react.html`, `src/tempo/`,
`public/tempo-guide.html`), done before any change was made, then used as the brief for
the changes recorded at the end. Read alongside the Notion page *Tempo — App Spec*,
which records the original design decisions.

Severity scale: **S1** breaks a core task or misleads the user about timing;
**S2** real friction on a common path; **S3** polish or rare edge case.
Every finding is marked **Confirmed** (reproduced in a browser, or by reading the code to
a definite answer), **Design** (a judgement, not a defect) or **Needs device** (can't be
settled without a real phone).

Method: read every file under `src/tempo/`, the guide, the service worker and manifest,
the shared hooks Tempo uses (`useWakeLock`, `mediaSession`) and the DS components it
renders. Drove the app in headless Chromium at 360×740 (a Galaxy S24's CSS width),
740×360 landscape and 1280×800 desktop.

---

## 1. Product assessment

Tempo already does the hard things right, and these are worth protecting:

- **One idea underneath.** Every mode is a pure function from a few numbers to a flat
  list of `{label, seconds, kind}` segments. Screens and engine know nothing about
  modes. This is why the app has stayed small, and nothing below needs to break it.
- **A timestamp engine.** `useTimerEngine` derives remaining time from
  `performance.now()` on every read and carries overshoot into the next segment, so a
  late tick or a throttled tab lands on the right step at the right second. The tests
  cover it. It stays.
- **Controls built for a moving thumb.** Pause/Resume is the biggest target on the
  screen; Exit needs a second tap within 2 s. Both are good decisions and are kept.
- **Calm cue design.** Bells for the contemplative modes, a crisp ding for effort, a
  heads-up tick only where an unexpected transition would be jarring. Completion is
  louder than a transition at every volume.
- **No account, no backend, no stats.** Everything lives in `localStorage` under
  `tempo:`.

What Tempo is not short of is features. Most of its friction comes from layout and
wording, plus a few real bugs in the less-travelled paths.

## 2. UX findings (ranked)

| # | Sev | Kind | Where | Finding |
|---|---|---|---|---|
| U1 | S1 | Confirmed | Custom setup, 360 px | **The step-type control is clipped.** The four-option `SegmentedControl` shares a line with ↑ ↓ ✕ and scrolls sideways inside its track; at 360 px "Rest" is cut off and "Breathe" is invisible. On the owner's own phone width, two of the four types can't be seen. |
| U2 | S1 | Confirmed | Player, landscape | At 740×360 the Skip/Exit row falls below the fold, despite the `max-height: 480px` rules. The ring, progress text and three stacked rows can't fit in 360 px of height in one column. |
| U3 | S2 | Confirmed | Custom setup | **Steps are entered in seconds only, capped at 999 s (16:39).** Custom is presented as the long-session mode (interval chime, "a study ritual"), yet a 25-minute study block can't be entered. |
| U4 | S2 | Confirmed | Both setups | **Back silently discards edits.** Config is saved only on Begin. Build eight custom steps, tap Back to check another mode, and they're gone. |
| U5 | S2 | Confirmed | Player + Settings | **Keyboard shortcuts keep running behind the open Settings dialog.** Escape closes the dialog *and* arms Exit (seen in the landscape screenshot: "TAP AGAIN" lit); Space on a Settings checkbox pauses the timer and swallows the toggle. Ctrl/⌘+S also counts as "skip". |
| U6 | S2 | Design | Settings | **Silent mode and Sound cues do the same thing.** Both gate exactly the same three sounds (`soundIsOn` = `sound && !silent`). Silent only "restores" Sound cues, which can only have been on. Two switches next to each other for one effect, plus a disabled cascade to explain the relationship. |
| U7 | S2 | Design | Player | **The paused state is barely visible.** Paused and running screens differ only in the button's word and icon. From two metres away you can't tell whether the clock is moving. |
| U8 | S2 | Design | Preset setup | **The setup screen doesn't say what the session will be.** The total is shown, but the structure isn't: with Cycles at 4 total and a long break every 4, the long break never happens (no break follows the last cycle), and nothing says so. Rounds silently omits the rest after the final round. |
| U9 | S2 | Confirmed | Resume | **A stale snapshot hijacks the next launch.** A session left mid-way three weeks ago opens straight into its paused Player; you have to Exit (two taps) to reach the timer you came for. The snapshot carries no timestamp, so nothing can tell how old it is. |
| U10 | S3 | Confirmed | Home, Custom card | Summary ends in a dangling "·" when a step has no label (`labels` includes `''`). |
| U11 | S3 | Design | Home | Cards are tall (~155 px each); on a phone only 3½ of 6 are visible. Five of six cards show no summary until the mode has been used once, so the card doesn't say what Begin will do. 4-7-8's summary repeats its own tagline; Box's runs to two lines. "opened 12×" is a usage count, which Tempo otherwise avoids. |
| U12 | S3 | Design | Player | "Step 2 of 16" is set as large and bold as the segment name, so it competes with the clock. What comes *next* isn't shown at all, and in Rounds or Custom that's the thing you want to know. |
| U13 | S3 | Confirmed | Custom setup | Steps have no visible number; the placeholder and default label say "Segment N" while every other surface says "step". The type control has no label, and it's not obvious that it only changes the ring colour. |
| U14 | S3 | Design | Custom setup | Removing a step is instant with no undo. A confirm dialog would be wrong for this; an inline undo is the right weight. |
| U15 | S3 | Design | Home | Reorder mode is entered via an unlabeled ⇅ icon; once in it, the only way out is the same icon, now highlighted. Nothing on screen explains the mode. |
| U16 | S3 | Design | Preset setup | Once you change a preset there's no way back to its defaults (e.g. Tabata 20/10×8) short of remembering them. This matters more once edits save automatically (U4). |
| U17 | S3 | Confirmed | Player | A resumed session opens paused with no word of explanation. |

Kept as they are, on purpose: the six-card grid as the navigation model (no tabs, no
"favourites" row: reorder already covers "most used first"); Pause/Resume as the
dominant control; the two-tap Exit; Settings reachable from both home and Player; the
mode gradients.

## 3. Visual findings

| # | Sev | Kind | Finding |
|---|---|---|---|
| V1 | S2 | Design | Settings uses bare native checkboxes (13 px hit area) with hand-rolled row styles living in `Player.module.css`. The DS already ships `SettingsToggle` (labelled switch + hint, whole-row target), used by seven other apps. |
| V2 | S3 | Design | Settings has no grouping: theme, sound, timing, device behaviour and a link run as one flat list of ten items. |
| V3 | S3 | Design | Preset setup stacks every stepper in one narrow column; five fields leave most of the row empty and push Begin off a short screen. |
| V4 | S3 | Design | Card hierarchy: the 24 px title sits under a separate icon row, so each card spends ~40 px on the icon line alone. |
| V5 | S3 | Confirmed | No safe-area insets anywhere, although the page sets `viewport-fit=cover`; in landscape on a notched phone the Player's edge controls sit under the notch. |

The family gradients work: they're low-contrast enough to stay calm, distinct enough to
tell Rounds from Box at a glance, and both themes are tuned. No change proposed. The
`CountdownRing`'s per-kind tints and the cold→hot Move ring are good and stay.

## 4. Technical findings

| # | Sev | Kind | Finding |
|---|---|---|---|
| T1 | S1 | Needs device (strong suspicion) | **Audio is never unlocked in a user gesture.** The `AudioContext` is first created by whichever cue fires first, from a `setInterval` tick. Chrome allows that after any earlier tap on the page (sticky activation). WebKit requires `resume()` inside the gesture itself, so on iPhone the context can stay `suspended` and every cue stays silent unless Settings → Preview was tapped first. `getContext` also only resumes from `suspended`, not iOS's `interrupted` state after a call or Siri. |
| T2 | S2 | Confirmed by source, needs device | **`performance.now()` stops during system sleep on Linux/Android, macOS and iOS** (WebKit bug 225610, Mozilla bug 1709767, MDN). Tempo relies on it alone, so if the phone deep-sleeps mid-session (screen off, wake lock unavailable or off), the timer silently loses the sleep time. The timestamp design is right; it only needs a wall-clock cross-check. |
| T3 | S2 | Confirmed | A new segment whose length is at or under the tick window (e.g. a 3 s Custom step, or the 3 s count-in) fires the heads-up tick **at the same instant as the transition ding**, because the tick condition only checks `secondsRemaining ≤ window`. Two cues overlap; the ring pulses for the whole step. |
| T4 | S2 | Confirmed | **The active-session snapshot isn't validated.** An unknown `modeId` crashes the Player (`mode.cue` of `null`); empty `segments` leaves a "Step 1 of 0" screen whose Resume does nothing; a missing `secondsRemaining` gives `NaN:NaN`. |
| T5 | S3 | Confirmed | The interval chime is a `setInterval` that restarts on every status change, so each pause resets the chime clock (pause every 4 min and a 5-min chime never sounds). It also restarts when volume changes. |
| T6 | S3 | Confirmed | On the done screen Enter triggers "Again" via the window listener *and* clicks whichever button has focus, so Enter on a focused Home both restarts and exits. |
| T7 | S3 | Needs device | Background reliability with the screen **locked**: the silent `<audio>` loop keeps the Media Session alive, but this review can't establish whether Chrome on Android or iOS Safari keeps a locked page's timers running closely enough for an end-of-sit bell to land on time. The real fix (scheduling the next cue on the Web Audio clock) is a larger change, and it's only worth making if a device test shows the problem. |
| T8 | S3 | Design | The wake-lock and vibration settings are shown as working on browsers that have neither API (iOS Safari has no `navigator.vibrate`; older browsers lack `navigator.wakeLock`). The user is led to believe the screen will stay awake. |
| T9 | S3 | Confirmed | DS `NumberStepper`: clearing the input sets the value to `min` immediately (`Number('')` is 0, then clamped), so select-and-retype works but backspace-and-retype gives e.g. "130" for "30". This is shared by 15 consumers, so it's out of Tempo's scope; noted for a DS fix. |

Verified sound, not defects: pause/resume arithmetic; overshoot carry; skip while paused
(starts the next step running, which is intended and keeps Skip meaning "go"); `done`
clears the snapshot; `Again` replays the same list including the count-in; Media
Session reflects `running`/`paused` and is torn down on done; the service worker is
scoped to `/tempo-react.html`, registers only in production, and deletes only
`tempo-cache-*`; the manifest has `id` and `scope` and uses the shared icon; theme FOUC
guard matches the guide.

## 5. Mobile and accessibility

- M1 (S2, Confirmed): U1 and U2 above are the two mobile layout failures.
- M2 (S3, Confirmed): No `env(safe-area-inset-*)` padding (V5).
- M3 (S3, Design): Settings checkboxes are under the 24×24 px WCAG 2.2 minimum target (V1).
- M4 (S3, Confirmed): Custom's ↑ ↓ ✕ use bare glyphs with aria-labels "Move up",
  "Move down", "Remove", which don't say *which* step. With six rows a screen reader
  hears "Remove" six times.
- M5 (S3, Confirmed): The countdown isn't announced, which is right; a live region
  ticking every second would be unbearable. Segment changes aren't announced either. A
  polite live region carrying only the step name is the right weight.
- Reduced motion is already respected by the ring (transition and pulse off). Focus
  rings come from the DS. Mode cards are real buttons. Theme toggle has a stateful label.

## 6. Design direction

Same app, same six cards, same three screens. The changes are about saying more with
less: a denser home grid where every card tells you what Begin will do; a setup screen
that states the session in one sentence; a Player that shows whether it's paused and
what's next; a Settings sheet that is four short groups of proper switches. No new
navigation, no new modes, no new stored concepts beyond what is listed under
"Storage" below.

## 7. Roadmap (as implemented)

The order changed in one respect: the S1 reliability items (T1, T4) were taken alongside
the screens they touch rather than left to a final stage, since they are small and the
Player work touches the same code.

1. **Home & setup:** U1, U3, U4, U8, U10, U11, U13–U16, V3, V4, M4.
2. **Player:** U2, U7, U12, U17, U5, T3, T6, V5, M5.
3. **Settings:** U6, V1, V2, T8.
4. **Reliability:** T1, T2, T4, U9.
5. **Not done, needs a decision or a device:** T5, T7, T9 (see the end of this file).

---

## What changed (2026-12-08)

### Home (`ModePicker`)
- Cards are now a compact row: icon(s) beside the title, tagline, and one summary line
  that always shows what Begin will run, **including its total length**. Modes never
  opened show their defaults. Summaries were rewritten to stop repeating taglines and
  to fit one line at 360 px: 4-7-8 reads "1 min · 4 breaths", Box "2 min · 4s a side ·
  8 rounds", Cycles "4h 5min · 25m focus · 5m break · 8×".
- The "opened 12×" count is gone; "3d ago" moves to the end of the title line. The stored
  `tempo:lastOpened` shape is unchanged (it still counts), so nothing is lost if the
  count is wanted back.
- Custom's summary skips unlabeled steps (U10).
- Reorder mode shows a one-line explanation and a "Done" button (U15).

### Setup
- **Edits save as you make them** (U4). Back no longer throws anything away.
- Preset setup shows a one-sentence plan under the steppers (U8), e.g. *"8 focus blocks
  of 25 min, a 5 min break between, and a 15 min break after every 4th."*, or *"…no long
  break in a session this short."*. Each mode's `describe()` lives in the registry with
  its `summarize()`.
- Steppers sit in a two-column grid on phones (V3).
- "Reset to defaults" appears only when the config differs from the defaults (U16).
- Custom rows: numbered, with a full-width labelled "Step type" control that wraps
  instead of clipping (U1, U13); a per-step **sec/min unit** so steps up to 180 min can
  be entered (U3); ↑ ↓ ✕ labels name the step (M4); removing a step offers **Undo**
  for six seconds (U14); default labels say "Step N".

### Player
- **Paused is visible:** the clock and ring dim, and a "Paused" label sits above the
  time (U7). A resumed session says "Picked up where you left off" (U17).
- The progress line is quieter and carries the session's remaining time; a "Next"
  line names the following step and its length (U12).
- Landscape (short screens) lays ring and controls side by side, so every control is
  on screen at 740×360 (U2).
- Keyboard shortcuts ignore any key aimed inside a dialog, any key with a modifier, and
  Space/Enter on a focused button, which already activates natively (U5, T6). The
  dialog check is on the event target, not on `settingsOpen`: in a real browser React
  re-renders between the dialog's Escape listener and the Player's, so a state check
  already reads "closed". (The first version of this fix used the state check, passed
  its unit test, and failed in Chromium; the test can't reproduce the microtask
  flush.) On the done screen Esc goes home in one press, since nothing can be lost.
- The heads-up tick no longer fires on a step's first second, so it can't coincide
  with the transition cue (T3).
- Safe-area insets on all three screens (V5). A polite live region announces each
  new step name (M5).

### Settings
- Rebuilt on the DS `SettingsToggle` in four groups: **Sound**, **Timing**, **Device**,
  **Appearance** (V1, V2). It has its own CSS module instead of borrowing the Player's.
- **One "Sound" switch** replaces Silent mode + Sound cues (U6). Its state is
  `sound && !silent`, exactly what was already in effect; turning it on writes
  `{ sound: true, silent: false }`, off writes `{ sound: false, silent: false }`. Both
  stored keys remain, so no stored preference is reinterpreted.
- Vibration and Keep screen awake say "Not supported in this browser" and are disabled
  where the API is missing (T8).

### Reliability
- `unlockAudio()` creates and resumes the `AudioContext` inside the Begin, Resume and
  Again taps, and `getContext` now resumes from any non-running state (T1).
- The engine's clock is now `performance.now()` plus a sleep correction: when the wall
  clock has moved more than 2 s further than the monotonic clock between two reads, the
  difference is added (T2). Capped at 12 h to ignore manual clock changes. A no-op on
  platforms whose `performance.now()` already ticks through sleep. Pauses are
  unaffected because paused time cancels out. The engine's reducer and its tests are
  unchanged; new tests cover the clock.
- The active-session snapshot is validated on load and discarded if malformed (T4), and
  now carries `savedAt`; a snapshot older than 12 hours is discarded instead of resumed
  (U9). Snapshots written before this change (no `savedAt`) resume as before.

### Storage (all additive, no key renamed, no value reinterpreted)
- `tempo:active` gains `savedAt` (ms epoch).
- `tempo:config:custom` rows may carry `unit: 'min'`; rows without it are seconds, as
  before. `seconds` remains the only field the engine reads.
- `tempo:config:<mode>` and `tempo:config:custom` are now written on every edit rather
  than only on Begin.

### Left alone, deliberately
- The engine's reducer, its timestamp model, overshoot carry and skip semantics.
- Exit's two-tap confirm, Pause/Resume's dominance, the mode gradients and ring tints.
- Settings stays reachable from both home and Player: the Player's gear is how you
  adjust volume mid-session without abandoning it.
- The guide's structure; only its "Cues" paragraph was updated to match Settings.
- The service worker and manifest: both conform to the repo rules and needed nothing.

### Open: needs a decision or a device
- **T5 interval chime resets on pause.** Resolved in the features pass below: the chime is
  now counted in session time.
- **T7 locked-screen reliability.** Test on the S24 and an iPhone: start Sit–Walk with
  1-minute blocks, lock the phone, and check the walk bell lands on time. If it drifts,
  the remedy is scheduling the next transition cue on the Web Audio clock.
- **T1 / T2 on real hardware.** The fixes are defensive and no-ops where not needed, but
  they should be confirmed on an iPhone (sound on the very first session after a fresh
  install, with no Preview tapped) and with the screen allowed to sleep.
- **T9 NumberStepper typing** belongs to `src/ds/` and affects 15 screens across apps.

## Validation (2026-12-08)

- `npm test`: 633 files, 8,288 tests, all passing. Tempo now has 65 tests (was 30):
  new `sessionClock.test.js`, `validate.test.js`, `modes.test.jsx`, `Player.test.jsx`,
  and two sleep cases in `useTimerEngine.test.js`. `npm run typecheck` clean (Tempo is
  plain JSX and outside its `include`). `npx eslint src/tempo` clean.
- Headless Chromium at 360×740, 740×360, 1280×800, light and dark: every screen
  rendered; all four step types visible in Custom at 360 px; every Player control on
  screen in landscape.
- Scripted in the browser: a two-step Custom session runs to "Done" and clears
  `tempo:active`; a reload mid-session resumes paused with the note; snapshots 13 h
  old and malformed ones open on home; 1 h old and pre-`savedAt` ones resume; Space on
  a Settings switch toggles the switch without pausing; Escape in Settings closes it
  without arming Exit; Back from Custom keeps the edits; Undo restores a removed step.
- Not tested, and can't be here: real audio output, vibration, wake lock, Media
  Session on a lock screen, and device sleep. See "Open" above.

## Follow-up: the ring, read from a distance (2026-12-08)

Asked for: a more striking ring and clock that stays readable from across the
room mid-workout. At 360 px the digits were about 44 px tall inside a 238 px ring.

- The ring takes ~88% of a phone's width (capped so the controls always fit:
  checked at 360×640, 360×740, 412×915, 740×360 and 1280×800, no scrolling).
- The ring is a CSS size container; label and digits are sized in `cqi`, so they
  scale with it. Digits are Inter 800, tabular, sized by length: about 125 px for a
  bare "16" at 360 px, still large for "24:59" and "1:05:00".
- Under a minute the clock shows bare seconds ("16", not "0:16"). The session-time
  line keeps m:ss.
- Colour carries the step from a distance: a tinted face fills the circle, the
  track is the same tint, faint, and the digits are a deep shade of it (lightened
  in dark mode). Contrast stays high: the digit colour is the tint mixed ~50% with
  near-black.
- A soft glow on the arc, a white bead at its moving end, and in the heads-up
  window a small scale beat on each second. Reduced motion turns off the beat,
  the pulse and the arc/bead transitions.

## Features pass (2026-12-08)

Built at the owner's request after the audit: five additions and six changes.

### Additions
- **Spoken cues** (`lib/speech.js`, Settings → Sound): Off / Steps / Steps + count. Uses the
  browser's speech synthesis with an English voice picked explicitly (a Romanian-locale phone
  would otherwise read "Rest" in Romanian). Ding practices say name and length, bell practices
  the name only; "Last one." before the final step; "Done" at the end. *Steps + count* says
  3, 2, 1 in place of the heads-up ticks (steps ≥ 5 s) and "Halfway" on steps ≥ 60 s. Speech is
  unlocked inside the Begin / Resume / Again taps (iOS) and stopped on pause and exit.
- **Named routines + repeat** (`lib/routines.js`, `CustomSetup`): `tempo:routines` holds
  `[{ id, name, steps, repeat }]`, `tempo:activeRoutine` which is open. On first load the
  single sequence in `config:custom` becomes "My routine"; `config:custom` is still written
  with the open routine's steps, so nothing that reads it changes. Delete asks first; deleting
  the last routine leaves a fresh empty one.
- **Breathing guide** (`BreathGuide`): a disc behind the digits for 4-7-8 and Box, driven by
  the engine's elapsed fraction (sine-eased, one-second CSS glide aimed at the next second),
  so it can't drift from the bells. Holds keep the size of the phase before them.
- **Backup** (2026-12-22): the shared panel in Settings, one file with routines, setups and
  preferences (`lib/backup.js`). **Share as a link**: routines encoded as base64url JSON in the URL hash
  (`#import=`), which never reaches the server. Import asks before adding, never replaces,
  renames clashes "(2)", and clears the hash. An unreadable link says so and changes nothing.
- **▶ quick start** on each home card (`lib/quickStart.js`): the same segments the setup
  screen's Begin would build; the summaries use the same function, so they agree.

### Changes
- **Per-practice cues.** The heads-up (Rounds, Cycles, Custom: Off/3/5/8 s) and the interval
  chime (Sit–Walk, Custom: Off/3/5/10 min) moved from global Settings to each practice's setup
  screen, and to a "This practice" group in Settings when opened mid-session. Stored as
  `preferences.cues[modeId]`; seeded from the old global `tickWindow` / `intervalChime` +
  `chimeInterval` on first read, which stay in storage untouched.
- **Count-in length**: Off / 3 / 5 / 10 s (`preferences.countIn`, seeded from `prepare`;
  `prepare` is kept in step).
- **Progress in the practice's words**: segments carry a `progress` string — "Round 5 of 8",
  "Set 2 of 3 · Round 4 of 8", "Block 3 of 4", "Sit 2 of 3", "Breath 3 of 4",
  "Round 2 of 3 · Step 4 of 6" for a repeated routine, "Starting" during the count-in.
- **Back and +time.** Back restarts the step, or in its first 3 s returns to the previous one
  (the media-player convention; lock-screen "previous" does the same). The time pill adds
  **+15 s** on steps under 2 minutes and **+1 min** on longer ones. 10 s was the first idea;
  15 s is the better unit for a rest (one more breath and a sip of water fits; 10 s rarely
  does), and on a 25-minute focus block anything under a minute would need several taps. The
  engine keeps `extraMs` in its state, so the ring, the snapshot and resume all include it.
  Not offered in 4-7-8 and Box, where a longer phase would break the pattern.
- **4-7-8 pace**: Quick (0.75 s a count) / Steady (1 s) / Slow (1.25 s), keeping the ratio.
- **Rounds with sets**: `sets` (1–10) and a longer `setRest` between them; a `setRest` of 0
  falls back to the ordinary rest.
- **Interval chime counts session time** (T5): derived from elapsed practice time, so pausing
  no longer restarts it, the count-in doesn't count, and it is skipped when it would land on a
  step's own cue.

## Pending device checks — include these whenever Tempo is checked

Owner's standing request (2026-12-08): any future "check Tempo" covers these, in addition to
whatever was asked.

1. **Music interruption.** Does starting a session pause or duck music from another app
   (Spotify, YouTube Music) on the S24 and on an iPhone? Suspects: the silent audio loop the
   shared media-session code plays to keep the lock-screen controls alive, and the Web Audio
   unlock on Begin. Not yet investigated, by the owner's choice. (2026-12-23: the loop is
   ruled out. Its clip was broken and never played; Tempo no longer asks for one, so its
   lock-screen controls probably never appear on Android. Turning on `holdAudio` would bring
   them, and would pause that music.)
2. **Spoken cues on the phones**: the voice picked on a Romanian-locale S24; whether speech
   still fires with the screen locked (it may not, on iOS especially).
3. **T7 locked-screen bell timing** (above): Sit–Walk with 1-minute blocks, phone locked.
4. **T1 / T2**: iPhone sound on the very first session after a fresh install; timing after the
   screen sleeps.
5. **Backup link round trip**: share from one phone, open on another, check the import prompt.


## Closing audit (2026-12-09)

A full pass over the app after the features landed. Fixed:

- **"Next: Hold · 5.25s".** 4-7-8 at a Quick or Slow pace has fractional steps; `formatLength`
  now keeps one decimal.
- **Phantom added time on resume.** A snapshot stores whole seconds rounded up, so a 5.25 s
  step saved at its start read as 0.75 s of added time. Resume now compares against the
  step's rounded-up length.
- **"Halfway" said twice** when time was added after the halfway point; now once per step.
- **Return in a Custom name field started the session.** On a phone keyboard that key means
  "done typing"; it now closes the keyboard instead of submitting.
- **Empty routine names** showed as "Untitled" on screen but came back as "Routine" after a
  reload; both now read "Untitled".

Checked and left as they are: Skip while paused resumes the session (long-standing, and it
reads as intended); the two 404s in development are Vercel's analytics script, which exists
only when deployed. Browser flows re-run at 360×740: Return in name fields, Quick-pace 4-7-8,
pause → reload → resume, Settings from home vs. mid-session, Exit's second tap, Rounds with
sets through to Done, share-link import and an unreadable link. No console errors from the app.


## The look: still water (2026-12-22)

A visual redesign at the owner's ask. It replaces the per-practice colours and gradients and
the per-step ring tints that the audit above had kept. No change to the engine, cues, storage
or keyboard shortcuts. The rules, in `src/tempo/palette.css` and held by `palette.test.js`:

- **One family of colour, a blue-green.** Don't bring back a colour per practice.
- **A practice is told by its rhythm.** `lib/rhythm.js` draws a session's own segments as one
  line, to scale: effort up, rest down, a breath rising and falling. It is on every home card,
  and live on the setup screens. It replaces the two-icon headings.
- **A step is told by depth, not hue** (`toneOf` in `CountdownRing`): a dark arc for work, a
  light one for rest. The inside of the ring is the plain page.
- **Flat colour only.** No gradients, washes or tints behind anything you read, and no solid
  slabs. Three versions of the running screen were turned down on the way here: a thin pale
  line (too faint), a solid band (blocky), and gradient-filled circles (unreadable).
- **One warm colour, one meaning.** `--tp-ember` is the arc in the last quarter of a Move, what
  used to be blue, amber, red.
- **Controls keep their large targets.** Pause/Resume has an outline; Back, Skip and Exit are
  full-cell buttons with nothing drawn round them.

### Back (2026-12-22)
The phone's Back used to leave the app from anywhere, a running practice included. Now it closes
a dialog, returns from Setup to the home screen, and in the Player counts as a tap on Exit: the
first asks "Sure?", a second within two seconds leaves the practice.

### Read from 2 metres

The phone is propped up and looked at from up to 2 m. Sizes below assume about 5.5 CSS px to the
millimetre (a 360 px wide, 65 mm screen); Inter's figures are 0.73 of the font size tall.

| What | Size at 360 px | Height | At 2 m | Yardstick |
|---|---|---|---|---|
| Countdown, under a minute | 127 px | 17 mm | 29' | ISO 9241-303's 20-22' for easy reading (13 mm at 2 m) |
| Countdown, "24:59" | 73 px | 9.6 mm | 17' | above ISO 9241-303's 16' minimum |
| Step name; round; time left | 46-48 px | 6 mm | 10' | 6 mm at 2 m, Government of Canada signage table |
| Next step | 28 px | 3.7 mm | 6' | legible with normal sight, below the yardsticks: secondary |

Contrast, held by `palette.test.js`: text 7:1 (WCAG 1.4.6), rings, lines and control edges 3:1
(1.4.11). Targets are 44 px or more (2.5.5).
