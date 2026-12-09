# Touch Grass — product, UX and technical audit (December 2026)

Working notes for review. Nothing here is committed. Scope: the React app
(`touch-grass-react.html`, `src/touch-grass/`) and its guide
(`public/touch-grass-react-guide.html`). The first-generation static editions
(`public/touch-grass*.html`) are out of scope and untouched.

Severity: **P1** loses data or breaks the core loop. **P2** is wrong behaviour a
user will meet. **P3** is friction or a maintainability risk.

How this was examined: every file in `src/touch-grass/` read, the guide read in
full, the app run under Vite and driven with Playwright at 375×667, 360×600,
740×360 (landscape phone) and 1280×800, with a stubbed Anthropic endpoint and a
fake clock for the timing checks. Notification, geolocation and audio behaviour
on real phones could not be exercised here; those items are marked *runtime*.

**Governance note.** `LEGACY.md` lists Touch Grass as "design-locked, bugfixes
only". This pass is a redesign at the owner's explicit ask, the same way Journal
of Delights was opened up on 2026-12-04. Touch Grass still owns its CSS and still
never imports `src/ds/`. `LEGACY.md` should carry a line saying so (proposed
below, not yet written).

---

## 1. What works and must be kept

- **The card as the whole world.** One illustrated tarot card, framed in a cream
  double keyline, with the sky, weather, moon, constellation and seasonal grass
  painted live. It is the app's identity and nothing here replaces it.
- **The loop is a rite, not a workout.** Threshold → Wandering → Omen → Discovery
  → Threshold. One find per walk, always; length only shifts the odds. There are
  no steps, distance, streaks or goals, and none are proposed.
- **The tone.** Invitations that never say "touch grass", taglines that end on a
  full stop, a rite to carry on the walk, finds written like grimoire entries. The
  prompt engineering (anchor × form axes, recent-find avoidance, hour-true
  imagery, the Tonight clamp) is careful and should not be disturbed.
- **Graceful degradation.** No key → the "old book"; no location → seasonal sky;
  failed oracle → a static find with a note. The app never dead-ends on a missing
  dependency.
- **Persistence of the walk itself.** Departure time is written at once; a reload
  mid-generation drops back to "out" rather than sticking.
- **The Chorus engine.** Synthesised beds with live ramps and crossfaded rebuilds;
  presets that never touch your volume. The engine is good; only its surface is
  hard to read.

## 2. The most significant weaknesses

### Visual hierarchy and composition

1. **One frame for every job.** Threshold and Discovery suit the art-backed
   card. The Keeper, the Chorus and the Reliquary are forced into the same text
   panel over a bright sky: controls sit on top of the sun's face (see the Keeper
   at 375 px), labels are 0.62–0.78 rem small-caps mono, and there is no section
   structure at all. The card frame is right; the *surface inside it* is wrong for
   configuration.
2. **Discovery hierarchy is inverted.** "Your find." is the `h1` (1.45 rem); the
   find's own name is an `h2` (1.08 rem), and the description is set in the same
   mono as UI labels. The reward reads as a caption to its own heading.
3. **Prose in monospace.** Descriptions, taglines and relics use the UI mono at
   0.78–0.84 rem. `JetBrains Mono` is named in the CSS but never loaded, so
   phones render their system mono (Courier New on iOS), which is the weakest
   part of the type.
4. **Primary and secondary actions look identical.** "Head outside", "Cancel",
   "Clear all" and "Close" share one outlined treatment.
5. **Rarity reads as a coloured word** (teal/amber/purple text), close to a game
   badge, instead of part of the card.

### Navigation and interaction

6. **Hidden navigation.** The Keeper and the Reliquary are 16 px glyphs in the
   grass (34 px tap targets, unlabeled to sight); the Guide is an 18 px book in the
   corner. The Chorus is reachable only through the Keeper.
7. **No Back.** Android's back gesture leaves the app from the Keeper, Chorus or
   Reliquary. Escape does nothing. `src/shared/useBackToClose` exists for exactly
   this.
8. **Settings that misreport their state.**
   - "Pings on" is lit when the browser has not been asked, when it has denied,
     and on browsers with no Notification API (iOS Safari outside a home-screen
     install).
   - "Place on" is lit when geolocation was denied or timed out; nothing says the
     sky is running on seasonal estimates.
   - The key hint says "● Key set — the oracle answers." as soon as anything is
     *typed*, before saving and without any check.
9. **The display modes are unexplained.** "Display the [Living World ▾]" gives no
   hint what Living World, Tonight's Sky or Sun & Moon show.
10. **Sound control is split.** Sound on/off lives in the Keeper; Stereo and Voices
    in the Chorus. With sound off, the Chorus gives no sign that nothing will play,
    so presets appear to do nothing.
11. **The Chorus front-loads the engine.** Six presets, saved mixes, 7 layers, 3
    voice controls and 4 shapers in one scrolling column, each with a hint line.
    There is no "this is what is playing" state once a preset is adjusted, and no
    undo after tapping a preset.
12. **The Locus ticker** carries the weather and next sun turn, but on a phone it
    overflows and auto-drifts, so the weather may be off-screen until it scrolls
    past. It is `aria-hidden`, so screen readers get none of it, and it ignores the
    in-app Motion setting.
13. **The first tap does three things at once** for a new visitor: it wakes the
    soundscape (sound defaults on), and it fires the notification permission
    prompt (Pings default on, requested on the first `pointerdown` anywhere).

### Mobile

14. **Landscape and short screens break.** The card is `min(84vw, 344px)` wide at
    3:5 with `max-height: 86vh`, and the masthead is absolutely positioned above
    it. At 740×360 the masthead is off-screen, the banner sits under the ticker and
    the Wandering screen's "Step back" button is pushed out of view. At 360×600 the
    title is clipped at the top. `body { overflow: hidden }` means nothing can be
    scrolled into view. No safe-area insets are honoured.
15. **"⚠ the oracle was silent"** is absolutely positioned over the button row and
    collides with it at 360 px.

### Accessibility

16. No visible focus style on the card's buttons beyond browser defaults; inputs
    and selects remove the outline. Toggles are `aria-pressed` buttons whose label
    text changes with state ("Sound on"/"Sound off"), which reads as two different
    controls.
17. Motion: the OS preference is honoured by a global CSS rule; the app's own
    Motion switch freezes only the card scene. The ticker drift, loading sweep,
    rite fade and relic fade ignore it.

## 3. Technical findings

### Confirmed defects

| # | Finding | Evidence | Sev |
|---|---|---|---|
| T1 | **The Threshold calls Haiku every minute.** `world.moon` and `world.moments` are rebuilt every clock tick, and both are effect dependencies in `DeparturePanel`. Each minute the invitation and tagline change under the reader and a paid request is made. | Playwright, fake clock: 7 requests in 5 minutes (2 at load are StrictMode). | P2 |
| T2 | **Biome failure is cached as truth.** If both Open-Meteo elevation and Nominatim fail (offline, rate limit), `classify` returns `plain` and it is cached for those coordinates indefinitely. | `place.js` `resolveBiome` saves whatever `classify` returns. | P2 |
| T3 | **No timeout on discovery generation.** A stalled request on a poor outdoor connection leaves "Divining your find…" on screen until the browser gives up (minutes). | `engine.js` `fetchDiscovery` has no abort. | P2 |
| T4 | **History is silently truncated at 300.** The 301st walk drops the oldest find with no warning. | `HISTORY_CAP = 300` in `App.jsx`. | P2 |
| T5 | **No backup.** The collection exists only in `localStorage`. Safari evicts script-writable storage for sites not used for 7 days unless installed to the home screen; clearing site data loses everything; there is no export. `navigator.storage.persist()` is never requested. | Code; WebKit's documented ITP policy. | P1 (data) |
| T6 | Misreported states: notification permission, location status, unsaved key (items 8 above). | Code + screenshots. | P2 |
| T7 | Permission prompt on the first arbitrary tap (item 13). The walk reminder also requests permission on every departure even when Pings are off. | `useDailyCall.js`, `walkNotice.js`. | P2 |
| T8 | `fetchThreshold` falls back to `randomInvite()` with no time of day when the model's invite is rejected, so a night fallback can say "Chase the Sun". | `DeparturePanel.jsx`. | P3 |
| T9 | Landscape/short-screen overflow (item 14). | Screenshots. | P2 |
| T10 | Clearing the last relic leaves the Discovery screen showing the deleted find. | `clearLastHistory` touches `history` only. | P3 |

### Risks that need a real device (*runtime*)

- **AudioContext after lock/background.** The engine resumes only on a
  `pointerdown`/`keydown`, and only from `suspended`. iOS reports `interrupted`
  after a call or lock; the bed may stay silent until a tap. A
  `visibilitychange` resume and a "not running" check are cheap; whether iOS
  honours a resume without a gesture can only be seen on a phone.
- **Periodic background sync** for the calls works only in installed Chromium
  PWAs; elsewhere they fire when the app is next opened. Behaviour is unchanged.
- **Geolocation timeouts** indoors; the new status line needs a phone to see the
  `timeout` path.

### API key and direct browser access

The key sits in `localStorage` and is sent from the browser with
`anthropic-dangerous-direct-browser-access`. Practical implications:

- Any script running on the origin can read it. All apps share
  `coneofcold.vercel.app`, so an XSS in *any* app exposes it. The apps render no
  untrusted HTML today, and the risk is the same as for Law of the Day's BYO key.
- The key travels only to `api.anthropic.com` over TLS; it is not logged by this
  app's own server (there is none in the path).
- **A server-side proxy is not recommended for this deployment.** It would need
  the owner's key on Vercel, behind a public URL with no accounts, which turns any
  visitor into a spender; it would also take a 12th-of-12 serverless slot (10 are
  used). The BYO key is the honest model for a personal app. What it needs is a
  clear explanation and a spend limit on the key, which the Keeper now says.

## 4. Design direction

**Two faces of one card.** The card stays the only object on screen. Its *face*
— the painted world — carries the rite: Threshold, Wandering, Omen, Discovery,
and reading a kept relic. Its *back* — warm parchment, dark ink, the same double
keyline — carries the things you manage: the Keeper, the Chorus and the
Reliquary's ledger. Turning to the back is a deliberate act with its own
surface, high contrast and real layout room, instead of controls stacked on the
sun's face.

Principles:

1. **Serif for words, mono for marks.** Names, descriptions, rites and taglines
   in the serif; timestamps, small-caps labels and controls stay in mono. No new
   web font (see decision D2).
2. **One primary action per face,** filled cream; secondary actions outlined;
   destructive actions small and behind a confirmation.
3. **State is told, not implied.** A switch shows on/off; a status line under it
   says what is actually happening (permission denied, location unavailable,
   key not saved).
4. **Motion is one setting.** `effective motion = app Motion && !OS reduce`, applied
   to the scene, the reveal, the loading sweep and the rite fade.
5. **The viewport decides the card's size,** not the other way round: the card
   fits the height minus masthead and ticker, honours safe areas, and in landscape
   the masthead moves beside it.
6. **Nothing new to count.** The only aggregate is a quiet line in the Reliquary
   (finds kept, time spent outside).

## 5. Screen by screen

**Threshold.** Unchanged in content. The invitation is the largest text; tagline
in the serif; the moment line stays; "Head outside" becomes the one filled
button. The oracle is asked again only when the *setting* changes (hour band,
season, weather condition, moon phase name, biome, moment) — fixes T1.

**Locus.** One line under the card. Centred and still when it fits; when it
doesn't, it ticks sideways on a CSS loop (no animation frame loop), pauses on a
tap, hover or keyboard focus, and stands still under reduced motion or with the
Motion switch off, where a finger scrolls it. Screen readers get one short list;
the looping copy is hidden from them. *Revised at the owner's ask, 2026-12-08:
the earlier wrap took three rows on a phone, and those rows went to the card.*

**Wandering.** Elapsed time becomes the figure (larger serif numerals, tabular),
"set out at" beneath it, the rite as before, "Step back" filled. The golden-hour
whisper stays.

**Omen.** Same words; the tier is shown with its sigil, not just colour.

**Discovery.** An eyebrow line (rarity sigil · rarity · walk length), the find's
name as the heading, the description in the serif at reading size, then "Step
inside". A short staged reveal (sigil, name, words) that is skipped when motion is
off. "The oracle was silent" becomes an in-flow footnote explaining the find came
from the old book.

**Keeper (card back).** A title, then four sections with plain labels and a
one-line explanation each:

- *Atmosphere* — Ambient sound (switch) · The Chorus (opens, shows what is
  playing).
- *World* — Location (switch + status: using your location / waiting / denied →
  how to fix / unavailable → seasonal sky) · The Threshold reading (three choices
  with a one-line description each).
- *Experience* — Motion (switch, notes when the OS already reduces motion) ·
  Calls to go out (switch + permission state) · Walk reminder (switch).
- *Oracle* — key status (saved / not set), what it is used for, where it goes,
  that it is stored in this browser; Save / Replace / Remove.
- *Your collection* — Export, Import (see Reliquary).

**Chorus (card back).** Top: ambient sound switch and a "now playing" line
("Forest", "Forest, adjusted", or a saved mix name). Then six soundscapes as
tiles with a short description; tapping one plays it at once (that is the
preview) and offers *Undo* for the previous mix. Then your saved mixes and "Save
this mix". *Fine-tune* (closed by default) holds volume, layers, voices,
shapers, stereo and voices on/off, and reset. Volume stays visible at the top
level because it is a comfort control, not a composition one.

**Reliquary (card back → face).** A ledger on parchment: a quiet summary line,
then each find as a row (sigil, name in serif, date · time · length). Tapping
opens the relic on the card's *face* — a reading view like the Discovery, with
its rarity, date, walk length and the sky it was kept under, plus previous/next.
Clearing moves under a small "Manage" disclosure.

## 6. Roadmap (as implemented in this pass)

1. **Foundation + Keeper.** CSS custom properties, focus styles, card sizing
   from the viewport, safe areas, landscape layout, the card back surface, the
   Keeper rebuilt, Back/Escape closing layers. Location and notification status
   surfaced. Fixes T6, T9, part of T7.
2. **Chorus.** Restructured surface, preset descriptions, undo, now-playing,
   fine-tune disclosure; sound switch shared with the Keeper.
3. **Main experience.** Threshold re-fetch (T1), invite fallback (T8), Discovery
   hierarchy and reveal, Wandering legibility, Locus wrap, generation timeout
   (T3).
4. **Reliquary.** Ledger, reading view, export/import, persistent-storage request,
   higher cap (T4, T5, T10).
5. **Reliability and accessibility.** Biome cache (T2), permission prompts (T7),
   audio resume on return, unified motion, guide updated.

## 7. Decisions for the owner

- **D1 — LEGACY.md.** Add a line that Touch Grass took a second-generation
  redesign at the owner's ask (2026-12-08), still self-styled and DS-free.
- **D2 — A bundled serif.** Georgia is absent on Android, which falls back to
  Noto Serif. Bundling one serif (one subset, one or two weights) would make the
  type consistent everywhere at a cost of ~40–60 KB. **Approved and done:**
  Alegreya (already bundled for other apps via `src/shared/fonts/alegreya.css`)
  plus its italic faces in `src/touch-grass/fonts.css`, woff2, latin + latin-ext
  by unicode-range. A phone fetches ~88 KB (latin upright + italic); the build
  grows by the two italic files (~83 KB).
- **D3 — Notification defaults.** Calls stay on by default, but permission is now
  asked only from the Keeper switch or at the first "Head outside", never on an
  arbitrary first tap. If you would rather calls default *off* for new installs,
  that is one line.
- **D4 — History cap.** Raised from 300 to 1,000 finds (~300 KB). The format is
  unchanged.
- **D5 — Server-side oracle.** Not recommended (section 3). Say if you want it
  anyway; it would fold into an existing endpoint rather than add a function.
- **D6 — The guide's closing line** ("There's no next version waiting in the
  wings") is your voice and is left as written; the factual sections were updated.

---

## 8. Implementation status (this pass, uncommitted)

All five stages were carried out in the order above; no dependency forced a
reorder. T1–T10 are fixed. The *runtime* items in section 3 are mitigated
(audio resumes on `visibilitychange`/`pageshow` and from any non-running state)
but not verified on a phone.

Changes worth knowing:

- No stored format changed. One key was added, `tg-react-walknotice` (the Walk
  reminder switch, default on). The history cap is now 1,000.
- The Chorus shaper "Motion" is labelled **Swell**, so it can't be confused with
  the Keeper's Motion setting. The key in the mix is unchanged.
- "Start again from Forest" keeps your volume (it used to reset it to 8).
- Saving the API key no longer closes the Keeper.
- The Locus is a one-line ticker (it briefly wrapped instead; that cost the card
  three rows). `?sep=` still previews separators; the default is the sparkle.
- The card is wider: up to 440px and to the page's side padding, instead of 86vw
  and 360px, and its height budget counts one Locus line.
- The Tonight readings and the almanac line run the full card width; only their
  heading stays clear of the sun or moon.
- Type on the card face scales with the card (`5.7cqi` of its inner width,
  16–20px; every face size is in `em`), so a bigger card means bigger words.
- The Threshold spreads over everything below the sun or moon: the sky reading
  sits up under the disc, the invitation and button stay at the foot, and any
  slack is shared a third above the reading and two thirds before the
  invitation. The text area never starts higher than ~29% down the card unless
  the words need the room; on short screens the heading's width cap (56%) keeps
  it left of the disc. Checked across seven sizes × day/night × three readings:
  no text touches the disc or its glow, nothing scrolls.

Validation: `npm test` (632 files, 8,284 tests), `npm run typecheck`,
`npx eslint src/touch-grass`, and `vite build` all pass. Playwright, against
`vite dev`: 27 scripted checks over the Keeper, the Chorus, Back and Escape, a
walk with a failing oracle and one with a working oracle (double-tapped), the
Reliquary's reading view, export → remove all → import, and a reload. Denied
notification and location states, keyboard focus, OS reduced motion and the
app's own Motion switch were each checked. Screens were inspected at 375×667,
360×600, 740×360 and 1280×800.

Not verified here: real iOS/Android notification delivery, geolocation timeouts
indoors, AudioContext recovery after a lock, and Safari's storage eviction.
`navigator.storage.persist()` is only ever called from the Keeper button, because
Firefox shows a prompt for it.

## 9. Visual pass on the card art (2026-12-08)

Same positions and sizes for every element (sun and moon at 226,82 r41/r43,
the constellation box, grass heights); only how each is drawn changed. Still
hand-drawn SVG in `CardScene.jsx`: no drawing library would keep this flat
folk-tarot look, and each would add weight.

- **Sun.** A soft corona, a disc lit from the upper left, rays that pale toward
  their tips, and a very slow turn of the rays (one revolution every four
  minutes; frozen with Motion off).
- **Moon.** A halo that brightens with the phase, limb-darkened disc, a few faint
  craters kept clear of the face, and the phase shadow in deep earthshine blue
  with a softened terminator. **Bug fixed:** the shadow was drawn inverted (a
  waxing crescent looked gibbous, a full moon came out fully shaded). The
  geometry moved to `moonShape.js`, with tests.
- **Stars.** Uneven twinkle (quick rise, held glow, dip) with a tempo per star,
  three colour temperatures, mostly tiny points with a few sparkles, near-still
  instead of drifting up to 30px. The sign's stars breathe in size and light;
  its lead star carries a faint cross-glint. A pale bloom of light sits around
  the sun or moon.
- **Clouds.** One scalloped outline in three tones (underside, body, lit crown),
  coloured by the hour: sunlit, warm at dawn and dusk, moonlit at night.
- **Ground.** Two rows of grass, tips catching the light, the front row swaying
  in three loose groups (more on a windy day); two-tone bushes; after dark the
  meadow is dimmed so it no longer glows green.
- **Life.** Fireflies glow as fireflies do (dark, a quick swell, a slow fade);
  butterflies beat their wings; meteors burn out along a tapering trail; a few
  city lights flicker.

Checked: 12-scene before/after gallery; moon phase measured at eight phases
(lit side and share match the real phase); no text touches the disc or its
glow on the Threshold (42 combinations) or the Wandering and Discovery faces
(28, with a realistic longest find); no console errors.


## 10. Second visual pass and date audit (2026-12-09)

**Visual, judged against the card's own spirit (sizes and style unchanged).**
- Stars: 26 seeded positions instead of fewer; bright moonlight hides up to 65% of them, so a full moon still reads as a washed sky. Twinkle stays irregular, never in sync.
- Clouds: three silhouettes (heap, bank, puff) with random mirroring, three-tone shading by hour. Drift slowed (90–170 s a pass, faster with wind) and the bob cut to 1–2.6 px; the earlier 4–11 px bob read as jitter on a phone.
- Sun behind cloud: the disc stays opaque and a soft veil sits over it, instead of letting blue sky show through a half-transparent disc (it read as olive).
- Moon halo breathes slowly (11 s).
- Points of interest, kept rare: a lone shooting star on clear non-shower nights (every 48–78 s, first within 10–30 s), and three birds crossing on fair days (every 62–92 s, first within 8–25 s). Both freeze with Motion off.
- Bug found and fixed: the birds' opacity `keyTimes` did not end at 1, so browsers dropped the animation and the birds never showed. Every SMIL animation in nine scenes is now validated.

**Special days, computed instead of looked up (`astro.js`).**
- Equinoxes, solstices and the Sun's entry into each sign fall on the local day the Sun reaches the longitude (Meeus ch. 25). Fixed dates were wrong in more than a third of sign changes and contradicted each other (solstice on the 21st, Capricorn on the 22nd).
- Perihelion and aphelion from Meeus ch. 38; the fixed 4 Jan / 4 Jul was wrong in 5 of 6 cases for 2026–2028.
- New and full moon only on the day of the exact instant (the ±0.025 phase window spilled onto the day before).
- The ticker's sign and full-moon counts use the same instants, in calendar days.
- Draconids copy no longer says "low in the north".
- Not added: eclipses (a feature, offered to the owner).

**Eclipses (added 2026-12-09, at the owner's ask).** `moments.js` carries a table of the 20 solar and lunar eclipses of 2026–2030 from NASA's decade tables (Espenak, GSFC), greatest-eclipse instants converted from TT to UTC, each with NASA's visibility region in its theme. Penumbral lunar eclipses are left out. The app does not claim an eclipse is visible from the user's location. The table needs extending past 2030.
