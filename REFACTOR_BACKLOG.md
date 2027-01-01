# Backlog — refactors, modernisation, and enhancements

The queue the **Daily refactor** Routine burns through — two items every
morning, each landing as its own PR off fresh `main`. Every Friday is a
discovery run: nothing is fixed, the agent reads the codebase, adds at most three
findings (each with a `Fails when:` line, bugs at the top) and prunes up to three
weak items instead. The other six mornings take items.
Process lives in [`.claude/skills/daily-refactor/SKILL.md`](.claude/skills/daily-refactor/SKILL.md).

**`CLAUDE.md` was split on 2026-10-25** to cut what every session loads. The
`src/shared/` catalogue moved to [`src/shared/CLAUDE.md`](src/shared/CLAUDE.md), the
deploy and build-size detail (fonts, the function cap, Deployment Storage) to
[`DEPLOY.md`](DEPLOY.md), and The Long Listen's and KeyPath's rows to their own
`src/<app>/CLAUDE.md`. An item written before then that cites a `CLAUDE.md` section
means that section's new home. Keep the root file to rules that apply anywhere.

Edit by hand freely. Reorder to change priority — the agent always takes the
topmost eligible item, so the order of this file is the steering wheel.

**States:** `open` · `claimed` (an open PR names it) · `done` · `blocked` · `dropped`.
An `open` item may also carry **not agent-executable** in its header — work only a
human can do, which the agent passes over and names in its PR. Progress notes may
follow the state (`` `open` — step 1 done ``); the state token itself stays third.

**One item = one `## ` header.** A big item that splits into slices gets one
header per slice, in the order they should be taken — nesting them as bullets
hides them from the footer's backlog count and makes "the topmost eligible item"
ambiguous.

**The order is absolute.** The agent takes the topmost eligible item — never a
lower one because it seems a better fit for the morning, and never by reasoning
about the classes around it. It names every item it passes over in its PR, and
the only valid reasons are the four in the skill's pick rule.

**Interleaving is advice for whoever arranges the queue, not a rule the agent
applies.** `refactor` and `modernise` items merge themselves once the workflow's
independent run is green; `qol` and `visual` never do — they wait for a human. So
a run of review-needed items at the top means that many mornings in a row of PRs
waiting on you. When adding or reordering, it is usually worth putting a `qol`
or `visual` item between self-merging neighbours. But if you *want* three visual
items first, put them first: the agent will take them in that order. (It once
didn't — on 2026-09-23 it passed over three `visual` items to take a
self-merging one, on the strength of an older wording of this paragraph. That
wording is gone.)

**Classes** decide the burden of proof. Since 2026-12-10 the agent queues
every class itself and every PR merges itself once the independent check passes:

| Class | What it is | Proof |
|-------|-----------|-------|
| `refactor` | Behaviour-preserving restructuring | suite green |
| `modernise` | Dep currency, deprecated APIs, coverage, doc drift | suite green, release notes |
| `qol` | Small user-visible improvement | a pinning test, screenshots |
| `visual` | SVG, icons, spacing, motion, empty states | screenshots |

Steering is by deletion: remove an item from the main list to stop it before a
morning takes it, or revert its PR afterwards. The Proposed section at the end
of this file is kept but stays empty.

## R-067 — The suite is red since 1 January: Silva's ThingCard test expects "20 Aug" for a 2026 date · `modernise` · `open` — **bug**

**Impact:** none visible. `npm test` is the first gate on every task and the daily run's merge check, so until this is fixed every PR fails verification.

**Fails when:** the clock is in 2027 or later. `src/silva/components/ThingCard.test.tsx:22` asserts `getByText('20 Aug')` for a link `kept: '2026-08-20'`, but `src/silva/lib/dates.ts:10` drops the year only for the current year, so it renders "20 Aug 2026" (seen on the 2027-01-01 run). Fix the test, not `dates.ts`: pin the clock with `vi.useFakeTimers({ toFake: ['Date'] })` / `vi.setSystemTime('2026-09-01')`, or assert both forms. Check `src/silva` for other tests that pass a 2026 date through `dates.ts` (`grep -rn "2026" src/silva --include=*.test.*`).

## R-068 — The suite is red since 1 January: WhereItWent's "offers to take a delete back" test finds too few transactions · `modernise` · `open` — **bug**

**Impact:** none visible. Same gate as R-067: the daily run's merge check fails while it is red.

**Fails when:** the clock is past the demo data's last month. `src/where-it-went/App.saveNotice.test.jsx:78` waits for more than three `Edit …` buttons on the Transactions tab (failed with 2 on the 2027-01-01 run, and again when run alone). `src/where-it-went/models/demoData.js` holds fixed December 2026 dates (`"date": "2026-12-28"` and others), and the tab shows the current period, so in January 2027 only part of it matches. Pin the clock in that test (`vi.setSystemTime('2026-12-30')` with `toFake: ['Date']`, leaving timers real, as the file's comment about real timeouts requires) rather than touching the demo data. Then grep the WhereItWent tests for other specs that lean on the demo dates, since this one only failed because January arrived.

## R-062 — KeyPath's "ends a session when KeyPath leaves the screen" test fails about once in a few full runs · `modernise` · `done 2026-12-12`

**Done 2026-12-12:** the flake did not reproduce (3/3 alone), so the cause stays unconfirmed. The test now steps through the sequence, waiting for each event (first `session_start`, then `session_end`) before the next visibility change, instead of firing hide and show back to back. The app's log writes are already serialised by `EngagementLog`'s queue, so the app was left alone.

Moved to the top 2026-12-10: a test that fails at random can fail any run's gates and throw good work away.

**Impact:** none visible. A red full suite stops the workflow's independent check, so a
flake here can hold back a night's otherwise green auto-merge.

**Fails when:** `npm test -- --run` over the whole repo, under load. Seen on 2026-12-09:
`src/keypath/app/Shell.test.tsx:97` failed once in the full suite, then passed 3/3 alone and
in a full rerun. The failure message was not kept, so the cause is unconfirmed. Two likely
suspects: `waitFor`'s default 1 s timeout expiring while the four engagement-log writes
(`profile_created`, `session_start`, `session_end`, `session_start`) are still landing, or
the hide/show pair firing back to back so that `session_end` and the second `session_start`
are written out of order. Reproduce first, e.g. a loop of full runs or
`npm test -- --run src/keypath --sequence.shuffle`, and keep the message. Then fix the test,
not the timeout (await the `session_end` write before showing again), unless the order
really can flip in the app. In that case stop: it is a `qol` bug, not this item. Test-only
otherwise. Sibling of R-057, the same file's other flake.

## R-063 — The Long Listen's other chip rows onto the design system's ChoiceChips · `visual` · `done 2026-12-12`

**Done 2026-12-12:** FeedbackPanel (target, reaction, want-more), ShapeNextWeek (where, feel), Week (tune), Library (views), Words (shelves) and Concerts (soloists per work) now use `ChoiceChips`; ShapeNextWeek, Week use `ChoiceGroup` headings. Left as they were: `Going.tsx` (a single toggle) and FeedbackPanel's "Add to the note" phrases (one-shot actions, not a choice), so `.chip`/`.chipOn` stay for those two; `.chipRow`, `.shelfRow` and the old `.chips` flex rule are gone. Screenshots cover Words only; the other screens need seeded data.
Added 2026-12-10 at the owner's ask: chips and choice rows are one shared pattern, not a one-off per screen.

**Impact:** every row of chips in The Long Listen looks and behaves the same, with a heading where it lacks one and
a hint line where a choice needs explaining; the app's hand-written `.chip`/`.chipOn` buttons and their roles go.

**Do:** move each hand-built chip row to `ChoiceChips` (`mode="one"` for a radio group, `"many"` for toggles),
headed by `ChoiceGroup` where the row has, or needs, a visible name; a button whose effect isn't plain from its
label gets `HintedAction`. The reference is `components/SittingCard.tsx`. Files: `FeedbackPanel.tsx`,
`ShapeNextWeek.tsx`, `screens/Week.tsx`, `screens/Library.tsx`, `screens/Words.tsx`, `screens/Concerts.tsx`,
`Going.tsx` (a single toggle: leave it if a group of one reads worse). Keep each control's accessible name and
role, so the audit tests' queries still find them; then delete `.chip`/`.chipOn`/`.chipRow` from
`styles/editorial.module.css` once nothing uses them. Screenshots before and after, light and dark.

## R-064 — Other design-system apps' chips onto ChoiceChips, one app a morning · `visual` · `done 2026-12-26`

Added 2026-12-10, after R-063. Same pattern, the other apps on `src/ds/`: InFlow, Mat Days, Fit Check, Loom, Silva,
Marquee, KeyPath, Radar-B, Lexi5, Tempo, Yoru, WhereItWent, The Cabinet, Daily Stoic (grep for `chip` in each).
Take one app per run, in that order, and note here which are done. Not legacy or self-styled apps (Journal,
Touch Grass, Kettlebell, Wanderlist, Click Deck): the design-system boundary keeps them out. Where an app's chips
carry something ChoiceChips can't (an icon, a count, a colour per option), extend the DS component and its
showcase entry rather than keep a local copy. Screenshots before and after.

**Done so far:** InFlow (2026-12-13): the import review's "Show" filter and the entry form's "Usual amounts" are now `ChoiceChips` under a `ChoiceGroup` heading. Its other `.chip` buttons are one-shot actions (copy a reminder, Add, Clear, Got it, remove-a-filter), not choices, so they stay. **Mat Days (2026-12-14)**: `ChipGroup` in `components/ui.tsx` (Explore's filter sheet, the session editor, Settings → Your practice, Surprise Me) is now a `ChoiceGroup` heading over a `many`-mode `ChoiceChips`; its numeric options (intensity, rating) map to strings and back, and every chip keeps its button role and `aria-pressed`. `Chip` stays for the Discover shortcuts (one-shot actions) and the Good-for sheet, whose sage/lavender tone per option ChoiceChips has no way to carry; the DS component is not extended for it today. **Fit Check (2026-12-15)**: Today's mood row (tap the chosen mood to clear it, kept), the tag editor's four rows and both wardrobe pickers (add garment, garment details) are `ChoiceChips`; `many` rows are now `aria-pressed` buttons rather than `role=checkbox`. The wardrobe filter keeps its own `.fc-chip` row: it is a single non-wrapping, horizontally scrolling line, which ChoiceChips (it wraps) would change. The mood chips lose their larger size. **Loom and Silva (2026-12-16)**: reviewed, nothing converted. Loom's only choice row is the rhythm skein's day picker (Daily / M–F / S–S presets and seven one-letter day toggles, 22 px, one non-wrapping scrolling line); its other `chip` classes are one-shot buttons (day mover, skein chip). Silva's `KindChips` in `FindKit.tsx` scrolls sideways on a phone by design (`finding.module.css`: "rather than wrapping into three rows"), and its other chip is one toggle. ChoiceChips wraps and is larger, so converting either would change the layout the way it would for Fit Check's wardrobe filter. **Marquee (2026-12-17)**: reviewed, nothing converted. The filter cascade (`FilterCascade.jsx`, `.cascade__track`) and the status facets (`.facets__track`) are each a label in a fixed gutter beside a non-wrapping, sideways-scrolling track, with counts in the chips and re-tap-to-clear; ChoiceChips wraps and is larger, so converting would change the layout as for Fit Check's wardrobe filter. Every other `.chip` (Programme, VenueList, PosterGrid) is a read-only status badge, not a choice. **Radar-B (2026-12-19)**: the filter sheet's category, area and signal rows (`many`, counts kept in the labels) and its price ceiling (`one`; the ceiling goes through as a string, "any" for no ceiling) are `ChoiceChips`. The price chips are now `radio`s, not `aria-pressed` buttons; the tests' queries follow. Radar-B's other `chip` buttons (Clear, the lens suggestions in the empty state, Ask) are one-shot actions and stay. Chips are a little taller and spaced wider, as in the other apps. **Lexi5 (2026-12-20)**: reviewed, nothing converted. It has no chip rows: its only choice control is the theme picker in `Settings.jsx`, a DS `SegmentedControl` (three exclusive options in one track), and its `activePill` is a read-only badge. Nothing in `src/lexi5` is a hand-built chip. **Tempo (2026-12-21)**: reviewed, nothing converted. Its only chip row is the routine picker in `CustomSetup.jsx` (`.routines`/`.chip`), one non-wrapping, sideways-scrolling line with ellipsised names and a dashed "+ New" one-shot action in the same row; ChoiceChips wraps, is larger and has no place for that action, so converting would change the layout as for Fit Check's wardrobe filter. **Yoru (2026-12-22)**: reviewed, nothing converted. Its only chips are the blends in `Settings.jsx` (`.mixPreset`, `.mixChip`): each one loads a mix when tapped and has no chosen state, and a saved one carries a delete ×, which ChoiceChips has no place for. The scene picker is already a DS `SegmentedControl`. **WhereItWent (2026-12-23)**: its one chip row, the split modal's quick percentages (10–90%), is a one-choice `ChoiceChips` (the chip matching the Custom % field is chosen; typing 40 leaves none). They are now `radio`s, not `aria-pressed` buttons; the test's query follows, and a new test pins the group. Nothing else in `src/where-it-went` is a hand-built chip. **The Cabinet (2026-12-24)**: the apps table's "Show" filter in `Glance.jsx` (All / In Notion / Only here / Claude, counts in the labels) is a one-choice `ChoiceChips`; its chips are now `radio`s, not `aria-pressed` buttons, and the tests' queries follow. The old `.filters` rules are gone. The "On this page" links are navigation, not a choice, and the rest of the Cabinet uses `SegmentedControl`. **Next, in one run (2026-12-24): KeyPath and Daily Stoic, the last two.** KeyPath was skipped: the runs went from Marquee straight to Radar-B. Review both apps in the same run, record the one with nothing to convert here, and convert at most one; if both need converting, do KeyPath and leave Daily Stoic for the next run. Then mark this item done. (Most apps reviewed so far had nothing to convert, and a run spent on a review alone opens a PR that changes only this file.) **KeyPath and Daily Stoic (2026-12-26)**: reviewed, nothing converted; item closed. KeyPath's chip rows (`con.chips` in `app/console/console.module.css`: the "Together" partner picker with avatars, the song's parts row that scrolls sideways past seven) are drawn as tracks at the height and colours of the `SegmentedControl` rows beside them, with an avatar inside and the other-hand/click toggles sharing the row; ChoiceChips' pills are taller and wrap, so converting would break that console's rhythm as for Fit Check's wardrobe filter. Daily Stoic's `.hb-chip` rows (concerns, virtues, acceptance tags, Unsorted concerns) are part of the printed-handbook look set on 2026-12-22 (`DAILY_STOIC.md`, "Choices look pressed"; square 4 px chips with an accent underline, an icon and a hover `title` each), which ChoiceChips' pills would undo four days after it was drawn. The Unsorted-concerns pair and the Commitments pair are one-shot actions.

## R-065 — `FormError`, `FormField` and `SelectField` have no test, and `SelectField` has eight importers · `modernise` · `done 2026-12-16`

**Done 2026-12-16:** `src/ds/components/FormPrimitives.test.tsx` (14 tests) pins `FormError` (alert, nothing for empty), `FormField` (label wiring, required mark, hint replaced by an alert error) and `SelectField` (accessible name with and without an id, `onChange` value, `aria-invalid`/`aria-describedby`/`aria-required`, ref and className forwarded).

Split out of R-033 on 2026-12-15. **Impact:** none visible; coverage under the DS form primitives.
Files: `src/ds/components/FormError.tsx`, `FormField.tsx`, `SelectField.tsx`. Pin: label wiring to the control,
the error text shown with `role="alert"` (or as the component does), and `onChange` passing the chosen value.
House style: `src/ds/components/Dialogs.test.tsx`.

## P-007 — Daily Stoic gives two days the same number when summer time starts, and the second overwrites the first · `qol` · `done 2026-12-09` — **bug**

Approved 2026-12-05 and put at the top.

**Impact:** on the Monday after the clocks go forward, Daily Stoic opens on a fresh day
instead of Sunday's reflection, and writing there no longer overwrites Sunday. Every
other day reads the same as now, except that through the summer a winter-started
cycle stops running one day behind. **Deadline: 2027-03-28**, the last Sunday of March.

**Fails when:** the cycle start date falls in winter time (any "Start Over" or
onboarding between 2026-10-25 and 2027-03-28) and the calendar reaches
**2027-03-29**. `getCycleDay('2026-11-02', <2027-03-28>)` and
`getCycleDay('2026-11-02', <2027-03-29>)` both return **147** (checked on this read
with `npm test`, `TZ=Europe/Bucharest`). The day number is the localStorage key
(`daily-stoic:reflection-147`, `fate-input-`, `acceptance-tags-`, `full-day-`) and the
Notion `QuoteID` that `fetchReflectionForDay` / `upsertReflection` look a day up
by. So Monday morning loads Sunday's reflection as its own, and saving replaces it
in both stores. Sunday's entry is lost. Then in October a number is skipped
(2026-10-24 → 292, 10-25 → 293, 10-26 → **295**), and the 7-day virtue weeks
stop starting on Monday.

**Why:** `src/daily-stoic/utils/date.ts:57-61` subtracts two *local* midnights in
milliseconds and floors: `Math.floor((todayD - startD) / 86400000)`. Across a
spring-forward, the span is 23 hours short of a whole number of days, so the floor
drops a day. `getDayOfYear` four lines up already does it right: `Date.UTC` on the
civil parts. The no-start-date fallback at `:51-55` has the same flaw. It also
starts again at 1 every 1 January (2026-12-31 → 365, 2027-01-01 → 1). That path
only applies to an install whose `daily-stoic:cycle-start-date` is empty: one
onboarded 2026-07-11 to 07-15, before `98b644e6` anchored new users, or one whose
key was cleared. For such an install, from 2027-07-11 each day's key collides with
the same date's 2026 entry. Settings → Cycle Start Date shows whether yours is set.

**Fix:** count civil days in UTC
(`Date.UTC(y, m, d)` for both ends, as `getDayOfYear` does) in both branches of
`getCycleDay`. Check `cycleDayToDateStr` (`:144`) still inverts it: it builds dates
with the `Date` constructor, so it is right today. Pin it in
`src/daily-stoic/utils/date.test.ts` with a winter start and dates either side of
2027-03-28 and 2026-10-25. Today's tests never cross a DST change. It is `qol`, not
`refactor`, because a winter-started cycle reads one day higher all summer once
fixed. Whether the empty-start fallback should keep resetting each January is the
owner's decision, so write it on the PR. No migration is needed for the
spring bug, since no install can have hit it yet: the app shipped in July, so no
winter start date has lived through a spring change.

## R-058 — The suite goes red the moment the backlog has no open item · `modernise` · `done 2026-11-30`

**Impact:** none visible. Without it, clearing the queue (which is the goal) turns every gate red, including the daily merge check.

**Fails when:** `REFACTOR_BACKLOG.md` has no open item in the main list. `scripts/pick-model.test.js:50`, *"reads the real backlog to an item with a known class"*, asserts `topmostEligible(...)` is not null, so an empty queue fails with `expected null not to be null`. Fix: when the result is null, assert the backlog has no eligible header (parse it independently), and keep the class check for a non-null result; or pin a fixture copy. Found 2026-11-29 when R-057 was the last open item.

## R-057 — KeyPath's "PIN … can be forgotten" test fails about once in a few hundred runs · `modernise` · `done 2026-11-29`

**Impact:** none visible. Without it, an unrelated PR's gates, or the daily merge check, go red at random.

**Fails when:** the random salt or SHA-256 hash stored for the PIN happens to contain the four hex characters `1234`. `src/keypath/app/Shell.test.tsx:176` asserts `JSON.stringify(nora.pin)` does not contain `'1234'`, but that string is hex, which can spell it. Seen once on 2026-11-28 (`"salt":"8b97fae1-…"`); passes on re-run. Fix: assert on the shape instead, e.g. that `nora.pin` has only `salt` and `hash` keys and no `pin`/`digits` field, or use a PIN of non-hex characters such as `'7392'`-style digits plus `JSON.stringify` check against a delimiter-bound string. Test-only.

## R-056 — The suite goes red on Monday 2026-12-28, when The Long Listen's first season ends · `modernise` · `done 2026-11-28`

**Impact:** none visible. Without it, every gate goes red on 28 December. That
includes the daily run's merge check, so every refactor PR stops until somebody
works out that the clock caused it, not the change.

**Fails when:** the clock reads Monday **2026-12-28** (ISO week 53) or any later
date. `src/long-listen/__audit__/journal-weeks.audit.test.tsx`, *"links no season
under way"* (line 78), then fails with `expected <a href="#/season/1"> to be null`.
The test seeds a journey whose first week is 2026-W41, then renders `App` against
the **real** clock. Season one is `SEASON_WEEKS = 12` weeks long
(`src/long-listen/domain/season.ts:9`), W41 to W52, and `season().complete` turns
true the week after W52. From then on, `screens/Journal.tsx:136` correctly shows
the "Season one in review" link the test says is absent. The app is right and the
test is stale.

Found on the Friday read, 2026-11-27, by running the whole suite with `Date`
shifted forward. Shifted 30 days (27 Dec) the suite was green. Shifted 31 days
(28 Dec), 35, 400 and 800 days (into 2029), this test was the **only** failure
out of 7,322 tests. Nothing else in the suite is waiting on a date until at least
2029.

The fix is the one its neighbour already uses: `screens-ui.audit.test.tsx:516`
pins the clock with `vi.useFakeTimers({ toFake: ['Date'] })` and
`vi.setSystemTime(...)`, then `vi.useRealTimers()` in `afterEach`. Pin the three
App-rendering tests in this `describe` to a date inside season one, e.g.
`2026-10-15T09:00:00Z` (W42, after the seeded W41/W42 activity). Fake only
`Date`, because `findByRole` needs real timers. Keep every assertion as it is. To
prove it, run the file with the system clock set past 2026-12-28 and check it
still passes. Test-only. It has to land before 28 December, which is why it sits
at the top.

## P-006 — A Sol Odyssey reflection over 2000 characters fails to save · `qol` · `done 2026-11-25`

Approved 2026-11-24 and put at the top.

**Impact:** a long weekly reflection, check-in, charter field or harvest note saves
instead of being rejected by Notion. Below 2000 characters, nothing changes.

Proposed on the Friday read, 2026-11-20. This is the bug `src/silva/lib/richText.ts`'s
header describes and fixed for Silva: Notion rejects the whole write with a 400
when one rich-text element's `content` exceeds 2000 characters. Sol Odyssey has
four private, identical `richText(value)` helpers that each emit **one unbounded
element**: `src/sol-odyssey/lib/charter.ts:175`, `reflections.ts:98`,
`checkins.ts:123` and `harvest.ts:50`. They feed free-text fields like
`Break Points`, `Risk + Plan`, `Outcome Picture` and Harvest `Notes`, and no input
in the app sets a `maxLength`. It is worse offline: `lib/sync.ts`'s `flushQueue`
stops at the first failure and keeps the item, so a queued over-long reflection
would sit at the head of the queue and block every write behind it.

The fix: one `lib/richText.ts` in Sol Odyssey that keeps today's `.trim()` and
chunks at 2000 characters, as Silva's does. The four helpers become imports. It
stays inside the app: Sol Odyssey's `CLAUDE.md` makes the directory
self-contained, so read it and `DESIGN.md` first. Test: a 4500-character value
writes three elements, and the empty and whitespace-only cases still write `[]`.
No screenshots, since nothing on screen changes. It is filed as `qol`, not
`refactor`, because a save that failed now succeeds.

## R-013 — The suite goes red for a week whenever the clock walks past a fixture date · `modernise` · `done 2026-09-18`

**Impact:** none visible in any app. But **`main`'s suite is red right now**, and
while it is, the daily pass's independent verify step fails and *nothing
auto-merges* — so this sits at the top of the list ahead of everything else.

Found on the Friday read, 2026-09-18, by the gates failing on a Markdown-only
change. It reproduces on a clean `origin/main` checkout, so it is not this run's
doing:

```
src/marquee/Programme.test.jsx > a swipe starting on a real control … fires neither
  Unable to find an accessible element with the role "button" and name /Sep/
```

**Why, exactly.** The test's fixture hard-codes `date: '2026-09-23'`
(`src/marquee/Programme.test.jsx:9-21`) and then matches the date button by
`/Sep/`. The label comes from `formatDay` in `src/marquee/format.js:29`, whose
`now` **defaults to the real system clock**: at 2 to 6 days out it returns a bare
weekday (`'Wednesday'`), and only outside that window does it return the
`"Wed 23 Sept"` form the matcher needs. So the test passed the day it was
written, quietly became a time bomb, started failing on 2026-09-17, and will go
green again on its own around 2026-09-25 — a week of red that looks exactly like
a real Marquee regression and is not one.

**The fix is small and behaviour-preserving** — `formatDay` already takes an
explicit `now`, so nothing in the app changes:

1. Freeze the clock for this file (`vi.setSystemTime` in a `beforeEach`, restored
   after), **or** match on the label the component actually renders rather than
   on a month abbreviation. Freezing is the better answer: it fixes every
   assertion in the file at once and documents what date the fixtures assume.
2. **Then sweep for the same shape.** Any test with a hard-coded `2026-…` fixture
   date and no frozen clock is the same bomb with a different fuse. Marquee,
   Radar-B, Loom and WhereItWent all reason about "today". List what you find on
   the PR even if you only fix Marquee.

Read [`MARQUEE.md`](MARQUEE.md) first. Do **not** reach for the forbidden fix:
skipping, quarantining or loosening the assertion is not on the table — the test
is correct about the behaviour, it is only wrong about what day it is.

### What happened — fixed in #75, 2026-09-18

Step 1 done: the clock is frozen at `2026-09-01` in a `beforeEach`, restored
after. `main` is green again, 4488 passing. It also defused the `/27 Sept/`
assertion later in the same file, which was four days from the identical fate.

Two corrections to the diagnosis above, both checked against
`Math.round((startOfDay(date) - startOfDay(now)) / DAY)`:

- It **started failing on the 18th, not the 17th.** On the 17th the `09-24`
  fixture was exactly seven days out, which falls past the `days < 7` branch and
  still rendered `"Thu 24 Sept"`, so one match survived. The 2026-09-17 run
  verified green, which settles it.
- It would have **self-healed on the 24th, not the 25th** — once a fixture is one
  day past, `days = -1` falls through to the month form and matches again.

Step 2, the sweep, is **not** done and is now R-018. What was established:
every direct `formatDay` call in the suite already pins `now`, so the unit tests
were written correctly and the defect only existed where `formatDay` is reached
through a rendered component. `Changes`, `WeekStrip` and `App` were run against a
clock six months ahead and pass.

## R-001 — Root triage, slice 1: the inert data dumps · `refactor` · `done 2026-09-14`

**Impact:** a repo root someone can read. Nothing user-facing.

Deleted `diff.txt` (a UTF-16 `git diff` capture), `lexi5_dump.txt` and
`memento_dump.html` (regenerable output of `dump.cjs` and `debug_memento.cjs`),
`lint-output.txt` (a captured `eslint .` run), `notes.json` (a one-shot Click
Deck payload, no reader) and the empty `results.json`. Each was committed once,
incidentally, alongside unrelated work; none is read by any code. All remain
recoverable from git history.

Left alone on purpose: `mcp-payloads.json`, which was not in this item's scope. Removed
2026-12-25 with four redesign screenshots (`z-*.png`) left at the root by direct pushes.

## P-002 — A bundle-size gauge in the footer, beside the function one · `qol` · `done 2026-09-16`

**Impact:** the second Vercel ceiling this repo has hit becomes visible before
it is hit, the way the function count now is.

Deployment Storage is 10 GB on Hobby, charged per retained deployment, and it
filled once already (2026-09-09). The retention policy sweeps old builds, but
that only holds because `dist/` stays around 10 MB — the two are one mechanism.
Nothing on any surface says what `dist/` currently weighs, so the drift that
matters (a `@fontsource` family imported by bare name, a dependency's
`new URL(…, import.meta.url)` dragging in a `.wasm`) is invisible until the
quota complains.

The footer's build line already carries the function gauge, hidden until it has
something to say. Same treatment: show the built size from some threshold up —
20 MB is a reasonable first guess, given ~10 MB is normal and the known
incidents were 17 MB and 23 MB of a single accidental asset.

**The catch, and the reason this is not a five-minute job.** The existing gauges
ride on `buildMetaPlugin`'s `transformIndexHtml`, which runs *before* the bundle
exists — the size is not knowable at that point. This one needs a `closeBundle`
hook that measures `dist/` and rewrites the emitted HTML afterwards, which is a
different and uglier mechanism than a `<meta>` tag stamped on the way through.
Whoever takes it should decide whether one gauge is worth that second mechanism,
and say so on the PR either way; "measured it, not worth the hook" is a fine
outcome. Counting logic belongs in `scripts/build-meta.js` with the others, and
tested — the point of a guardrail gauge is that it cannot quietly under-report.

Being `qol`, it changes what you see: not auto-merged however green, and needs
before/after screenshots (both themes, phone and desktop).

Proposed 2026-09-15, alongside the footer work that added the function gauge.
**Promoted by Gabriel on 2026-09-16** and placed at the head of the list, so
it is the next item taken. Being `qol` it is still never auto-merged: it waits
for his eye on the screenshots however green it comes back.

**Built 2026-09-16.** The second mechanism was worth it, but only because it was
not actually second: `stripStraySolOdysseyManifestPlugin` already rewrites emitted
HTML from `closeBundle`, so `stampBuildSizePlugin` is a second tenant of a hook
this config already runs rather than a new idea. `directorySizeBytes` and
`withBuildSizeMeta` live in `scripts/build-meta.js` with the other counts, tested.

One thing the item did not anticipate, and the reason a naive version would have
under-reported: vite-plugin-pwa generates its service workers from a **post**-ordered
`closeBundle`, so a plain hook — at any position in the plugin array — measures
`dist/` before `sol-odyssey-sw.js`, `click-deck-sw.js` and their two workbox
runtimes exist, and reads ~42 kB light. Measured that, then ordered the hook `post`
too. What remains is the tag stamping itself: 20 pages × ~45 bytes ≈ 0.9 kB it
cannot include, against a threshold in megabytes.

Thresholds: visible from 20 MB, rose from 40 MB, against today's 9.4 MB — so it
shows nothing right now, which is the point. The front page is dark-only (no
`prefers-color-scheme` anywhere in `index.html`), so "both themes" did not apply;
the PR carries both widths, plus both fired states rendered from a patched tag.

## P-001 — 38 hand-rolled inline `<svg>` blocks while lucide-react sits in the deps · `visual` · `slice 1 (audit) done 2026-09-16`

**Impact:** icons that finally look like one family instead of twelve people's
handwriting; a smaller bundle where a hand-rolled path duplicates a lucide one.

Promoted by Gabriel on 2026-09-14. Being `visual`, no slice of this is ever
auto-merged however green it comes back — each waits for his eye on the
screenshots.

### What the audit found

Inline `<svg>` is in **44 `.jsx`/`.tsx` files across eighteen app directories**
(the "38 / twelve apps" figure was measured 2026-09-13 and has drifted up). They
are not one population but two, and only one of them is worth touching:

**Group 1 — pasted Feather/lucide markup, in apps that already bundle
lucide-react.** The tell is markup no human types: `<line x1= y1= x2= y2=>`,
`<polyline points=>`, `rx="2" ry="2"`, and Feather's 700-character `settings`
gear path. `src/where-it-went/components/CategorySelect.jsx` and its two
siblings inline `m6 9 6 6 6-6`, which is lucide `ChevronDown` character for
character. Worse, the duplication is *within* one app: WhereItWent imports
lucide in seven files (`CategoryIcon.jsx` alone pulls 23 glyphs) while pasting
Feather markup into nine others, so one screen can show both drawing
conventions. And it crosses apps — the sun and moon in
`src/where-it-went/components/Settings.jsx` are byte-identical to two of the
three in `src/lexi5/components/Settings.jsx`. Replacing
these is near-free — lucide is already in those bundles — and it is the only
part of this item that delivers the stated "one family" win.

**Group 2 — deliberate, documented, app-specific glyph families, in apps with no
lucide dependency at all.** Cabinet, Loom, Law of the Day, Radar-B, Tempo and
Wanderlist each hand-draw a coherent set at a 1.6–1.7 stroke, and several carry
comments explaining why they are *not* the standard glyph: Tempo's header says
"deliberately organic/quiet rather than mechanical (no gears, no wrench)";
Radar-B's `SettingsIcon` documents that a gear reads as a sun at 20px;
Cabinet's sort marks document why Manual is deliberately not arrows. lucide
0.460's drawings are also a visibly looser family — `Star` is a
rounded-corner path with 2.12 radii where Cabinet's `IconPopular` is a sharp
five-point star, `Search` is r=8 where Radar-B's is r=7. So converting Group 2
would **not** unify anything; it would swap six coherent sets for a seventh
look, contradict written design decisions, and *add* lucide's runtime
(`createLucideIcon` + `Icon` + `defaultAttributes`, ~2.3 kB unminified before
the icons) to six bundles that currently carry none of it.

**The "smaller bundle" half of the Impact line above is therefore only true for
Group 1, and is backwards for Group 2.**

### The slices

Each is its own top-level item below — **P-001a**, **P-001b**, **P-001c** — in that
order, though no longer consecutive: they are spaced out among the `refactor`
items so that no two mornings in a row produce a PR waiting on a human. They live
out there rather than as bullets in here because the queue is read by header: a
sub-item is invisible to the footer's backlog count, and "the topmost eligible
item" stops meaning anything when one sits nested inside a finished parent.

### Explicitly not doing, so nobody re-audits this

Cabinet, Loom, Law of the Day, Radar-B, Tempo, Wanderlist — Group 2 above.
Touch Grass, Journal of Delights, Kettlebell — legacy and design-locked
(`LEGACY.md`); their glyphs are part of a look nobody may restyle.
Silva's four, Sol Odyssey's `Logo`/`Sparkline`, Yoru's `MoonGlyph`, Tempo's
`CountdownRing`, Click Deck's watchlist mark, `src/ds/components/GuideNote.tsx`,
`src/ds/showcase/Showcase.tsx`, Fit Check's guide mark — genuine one-off
drawings (graphs, rings, avatars, logos) that no icon library contains.

## R-010 — Root triage, slice 2: the `patch-*.cjs` family · `refactor` · `done 2026-09-17`

**Impact:** a repo root someone can read. Nothing user-facing.

`patch-accounts.cjs`, `patch-bulk.cjs`, `patch-categories.cjs`,
`patch-currency.cjs`, `patch-forms.cjs`, `patch-modal.cjs`,
`patch-remaining.cjs` — seven files, none referenced by `package.json`. Delete
the one-shot migrations, move anything still earning its keep under `scripts/`.
Check `git log` on a file before deleting — a script someone reruns yearly is
not junk.

**Done 2026-09-17.** All seven deleted; nothing moved to `scripts/`, because none
of them earned it. `git log` puts every one in a single commit — 3930c68,
2026-07-31, *"feat(mobile): replace account emojis with lucide icons and add
currency flags"* — the same commit that carries their output. They are the
codemods that performed that one migration, written to be run once against
WhereItWent and committed by accident alongside the result. The migration is
fully landed: `AccountSelect.jsx`, `CategorySelect.jsx`, `CurrencySelect.jsx`,
`CategoryIcon.jsx` and `AccountIcon.jsx` all exist and are imported by the
components these scripts were rewriting.

Worth recording that they are not merely dead but **actively unsafe to run
now**: each is a set of regex/string replacements over `src/where-it-went/`
source that assumes the pre-migration text. `patch-modal.cjs` prepends a
`lucide-react` import and re-injects the `CATEGORY_ICONS` map that
`patch-categories.cjs` deleted; `patch-categories.cjs` blanks
`notionClient.js`'s emoji mapping. Anyone who found one at the root and ran it
to see what it did would corrupt the app. Deleting them removes a trap, not just
clutter. All recoverable from history at 3930c68.

No search outside `REFACTOR_BACKLOG.md` finds these names — no `package.json`
script, no workflow, no doc.

## P-001a — WhereItWent: retire the pasted Feather markup · `visual` · `done 2026-09-21`

**Impact:** one drawing convention per screen instead of two. Part of P-001,
Group 1 — see that item's audit for why this group and not the other.

Nine files, ~17 glyph sites, in an app already importing lucide in seven others.
`components/Navigation.jsx` is the bulk (7 glyphs: dashboard, transactions,
insights, settings, filter, calendar, plus×2); then `Settings.jsx` (sun, moon),
`PeriodSheet.jsx` (calendar), `TransactionForm.jsx` (Feather `file-text`), and
`ChevronDown` in `AccountSelect.jsx`, `CategorySelect.jsx`, `CurrencySelect.jsx`.

Leave `Sparkline.jsx` and `NoraAvatar.jsx` alone — one-off drawings, not icons.
Read `WHERE_IT_WENT.md` first. Being `visual`: screenshots in both themes at both
widths, and never auto-merged.

**Done 2026-09-21.** Seven files, seventeen glyph sites, all seven of the named
files converted; `Sparkline.jsx` and `NoraAvatar.jsx` are now the only `<svg>`
left in the app, as intended. Sizes preserved exactly (20/16/14/12px), and
`TransactionForm`'s `strokeWidth={2.5}` passed through as a prop.

Two things worth keeping for whoever takes P-001b and P-001c:

- **Only three of the seven glyphs actually change shape.** `Filter`,
  `Calendar`, `ChevronDown` and `ChartNoAxesColumn` in lucide 0.460 are the same
  coordinates as the Feather markup they replaced, to the character. The visible
  differences are the gear (lucide's is flatter), the grid (`rx="1"` on each
  square) and the sun (r=4 vs Feather's r=5). So a "before/after" here is much
  quieter than the file count suggests — check the shape before promising a
  reviewer a difference.
- **`flairLucideIcons` is a different thing and must not be confused with this.**
  That feature toggle ("Use Lucide Icons", off by default) swaps the *emoji* on
  category and account rows — `CategoryIcon.jsx` and `AccountIcon.jsx` only. The
  chrome icons were never emoji and were never behind it. Nothing here was put
  behind that flag, and nothing should be.

## R-011 — Root triage, slice 3: the remaining scratch scripts · `refactor` · `done 2026-09-22`

**Impact:** a repo root someone can read. Nothing user-facing.

`cleanup.cjs`, `debug_crash.cjs`, `debug_memento.cjs`, `dump.cjs`,
`find-covers.cjs`, `generateDemoData.cjs`, `scratch-fix.cjs`, `scratch_debug.js`,
`scratch_test.mjs`, `screenshot.js`, `steam-search.js`, `test-urls.cjs`,
`update-seed.cjs`, `validate-covers.cjs`. Same method as R-010. Note that
`dump.cjs` and `debug_memento.cjs` only ever wrote the dumps R-001 removed.

**Done 2026-09-22.** Thirteen of the fourteen deleted; **one earned its keep and
moved.** No file outside this backlog referenced any of them except
`CLICK_DECK.md` and `eslint.config.js`, both updated below.

**`generateDemoData.cjs` was the exception, and it is not a scratch file.** It is
the generator for `src/where-it-went/models/demoData.js` — 94 kB of committed
fixture that `App.jsx` and `lib/notionClient.js` both import and that Demo Mode
serves. Nine commits across a week of July iteration, against one commit for
every other file here. It now lives with the repo's other generators as
`scripts/generate-where-it-went-demo-data.mjs`, with an
`npm run gen:where-it-went-demo-data` entry beside the `gen:*-icons` ones, and a
header comment saying what it writes. Converting `require('fs')` to
`import fs from 'node:fs'` was the only edit to its body — `scripts/` is `.mjs`
by convention, and as a root `.cjs` it had been silently excluded from lint.
Verified by running it and passing `models/demoData.test.js` (11 tests) against
the regenerated file, then restoring the committed one; the output is randomised
per run, so it never reproduces byte for byte and the fixture guard is what
proves a new one valid.

The other thirteen fall into four groups, all one-shot:

- **Codemods, like R-010's `patch-*` family and equally unsafe to re-run now** —
  `cleanup.cjs` (injected `afterEach(cleanup)` into four Click Deck test files)
  and `scratch-fix.cjs` (rewrote `fireEvent.change` into click-a-button for two
  WhereItWent form tests). Both assume pre-migration source text; running either
  today would corrupt tests that already carry the result.
- **The Click Deck cover-art migration** — `find-covers.cjs`, `steam-search.js`,
  `update-seed.cjs`, `test-urls.cjs`, `validate-covers.cjs`: scrape a cover URL,
  regex it into `seed-data.js`, check for 404s. Superseded by
  `scripts/backfill-covers.py` and `api/steam-search.js`. The root
  `steam-search.js` is unrelated to the endpoint of the same name.
- **Browser-debug one-offs against `localhost:5173`** — `debug_crash.cjs`,
  `debug_memento.cjs`, `scratch_debug.js`, `screenshot.js`. The last one writes
  to a hard-coded `C:\Users\Gabriel\...` path, so it has not run on anything but
  one machine since 2026-07.
- **Dump writers whose output R-001 already deleted** — `dump.cjs`, plus
  `scratch_test.mjs` (a two-line `console.log` probe of `generateInsights`).

Two things worth carrying forward:

- **`eslint.config.js` named two of these files in its `ignores`** —
  `'steam-search.js'` and `'scratch_debug.js'` — both now removed, since a
  suppression naming a file that does not exist is a trap for whoever reads it
  next. Checked first that neither pattern reached anything else: `*.cjs` and
  these two are root-anchored in flat config, so `api/steam-search.js` was
  already being linted and stays that way. The `'*.cjs'` entry is left alone
  deliberately — it is a class of file, not a named one, and R-002 is where the
  root's future is decided.
- **R-014's step 3 is now unblocked.** `scratch_debug.js` was `puppeteer`'s only
  consumer in the repo; with it gone, `puppeteer` has none. See that item.

## R-022 — WhereItWent's empty-state float animation reaches almost nothing · `visual` · `done 2026-09-24`

**Impact:** empty states that were meant to float and no longer do. Small, but
it is a user-visible flair toggle that silently does less than it claims.

Found while doing R-020, 2026-09-22 — the fragility R-020 flagged has already
fired, so this is a live defect rather than a tidy-up.

`src/where-it-went/index.css`, the `float-icon` block under `.flair-empty`
(the `flairEmpty` feature toggle, on by default). Two rule blocks feed it:

1. `[style*="font-size: 48px"] svg`, `[style*="height: 48px"] svg`,
   `[style*="width: 48px"] svg`, `.empty-state-icon svg` — the inline-style
   selectors do match the empty-state containers in `TransactionsList.jsx:295`,
   `Dashboard.jsx:683`, `InsightsView.jsx:121` and `App.jsx:690`, but **those
   containers hold an emoji, not an `<svg>`**, so the descendant never resolves.
   `.empty-state-icon` appears nowhere in the markup at all.
2. `main > div > svg[width="48"]`, `main > div > svg[width="64"]` — these
   matched pasted Feather markup. The 2026-09-21 icon pass (P-001a) moved those
   sites to lucide components, which render a `size` prop rather than literal
   `width`/`height` attributes. `grep` finds no `width="48"` or `width="64"`
   left in the app.

So the whole block is inert today. Decide what it should do before deleting
anything: either give the four empty states a real `.empty-state-icon` hook and
let the animation work as intended, or drop the block and the keyframes with it.
The first is probably right — the toggle exists and users can turn it on.

Being `visual`: before/after screenshots in both themes, phone and desktop, on
`claude/shots`, and never auto-merged. Screenshot it with `flairEmpty` on, or
the diff shows nothing either way.

**Done 2026-09-24 — and it was not "almost nothing", it was nothing.** This
item's group 1 was too generous to the inline-style selectors: `[style*=
"font-size: 48px"] svg` does match the empty state's container, but the
container holds an **emoji** and the descendant `svg` never resolves. All four
empty states are emoji. So together with the dead `width="48"` attributes from
group 2, **`float-icon` had never once run on any screen** since it was written
— which the before shots prove rather than argue: `getComputedStyle(icon)
.animationName` is `none` on `main` and `float-icon` after.

Took the first of the two options, as the item guessed: the four empty states
now carry `className="empty-state-icon"` (`TransactionsList.jsx`,
`Dashboard.jsx`, `InsightsView.jsx`, `App.jsx`'s load error) and the six
selectors collapse to one, `.flair-empty .empty-state-icon`.

Three things worth carrying forward:

- **It animates the container, not an icon inside it.** That is what makes it
  work for an emoji, and an `<svg>` dropped in later floats identically —
  whereas animating a descendant is precisely what broke twice. The rule now
  matches a hook, never a markup shape; don't reintroduce one.
- **Turning it on meant it needed a `prefers-reduced-motion` guard**, since it
  is the first motion `.flair-empty` has ever actually produced. It is in the
  consolidated block near the top of `index.css`, with `!important` — the float
  rule sits further down the same file at equal specificity, so source order
  would otherwise beat the guard. The **other two flair animations,
  `fab-pulse` and `slideRight`, are still outside that block**; proposed
  separately rather than fixed here.
- **Playwright cannot screenshot this the obvious way.** `scrollIntoViewIfNeeded`
  and `locator.screenshot()` both wait for the element to be *stable*, which an
  infinite 4s float never is — the run times out. Park the animation first
  (`animationDelay = '-2s'`, `animationPlayState = 'paused'`), which also puts
  the still frame at the -8px peak rather than a random point on the curve.

`src/where-it-went/emptyStateFloat.test.jsx` (7 tests) pins the join the two
earlier versions had no way to notice was broken: three empty states rendered
and asserted to carry the hook, App's error state checked as source, and the
stylesheet parsed to assert the animation hangs off that class and on nothing
attribute- or `svg`-shaped. Mutation-checked both ways — dropping the class
from one component, and reverting the selector to `… .empty-state-icon svg`.

## R-026 — The theme mechanism's second half: following the OS · `refactor` · `done 2026-09-22`

**Impact:** none visible. One copy of the OS-follow effect instead of three, and
the two providers R-015 left that can still adopt `useThemeSync`.

**Rewritten 2026-09-22, hours after being filed**, because `7ca3e9f` (Law of the
Day, from a separate session) changed the answer. The original version of this
item recommended keeping `useThemeSync` narrow and recording Tempo and Daily
Stoic as deliberate exceptions, on the grounds that promoting the OS-follow
listener wanted a third app needing it. A third app turned up the same
afternoon.

### Where the six providers stand on current `main`

| App | `useThemeSync` | OS-follow listener | Lines |
|---|---|---|---|
| Cabinet | yes | — | 28 |
| Loom | yes | — | 30 |
| **Law of the Day** | **yes** | **yes** | 68 |
| Tempo | — | yes | 50 |
| Daily Stoic | — | yes | 62 |
| Sol Odyssey | — | — | 66 |

### What Law of the Day settled

It did **not** extend `useThemeSync`. It kept the hook for persist-and-cross-tab
sync and added the OS-follow effect beside it, in its own `useEffect`. So the
two concerns compose without touching the shared hook — which is the answer to
the question the first version of this item posed, and it is the answer R-015
would have wanted: the hook stays narrow.

**So the promotion is a second, separate hook** — call it `useSystemThemeFollow`
— not a `followSystem` option bolted onto `useThemeSync`. Three apps now carry
the effect and `src/shared/`'s own bar is "once a second app needed it".

**Promote Law of the Day's version, not the older two.** It is the only one that
wraps `matchMedia` in a `try`/`catch` and falls back to `addListener` for
Safari < 14; Tempo's and Daily Stoic's have neither, so folding them onto the
shared one is a small fix as well as a de-duplication.

The callback differs per app and belongs in the caller, not the hook: Tempo
calls `applyTheme(resolveTheme('system'))`, Daily Stoic calls
`syncThemeColor('system')` because its palette swaps in CSS and only the
browser-chrome tint goes stale, Law of the Day applies *and* sets state. The
hook's job is the listener's lifecycle; what to do on a change is the app's.

### The other half: two more `useThemeSync` adopters

Separate from the listener, and unchanged from the first version of this item:

- **Sol Odyssey fits `useThemeSync` as-is** — `useState(loadPreset)`, one effect
  that applies then saves, one `storage` listener. Its 66 lines are a richer
  value object (`current`, `mode`, `cycle`) the hook never touches. A clean
  conversion.
- **Daily Stoic fits too**, once the listener above is its own hook —
  `applyTheme(theme)` / `saveTheme(theme)` is exactly the hook's shape.
- **Tempo still does not.** Its effect **applies one value and saves another**
  (`applyTheme(resolved)`, `saveThemePref(pref)`) where `useThemeSync` applies
  and saves the same value. Leave it, or widen the hook deliberately and say so.

### Suggested order

One run each, in this order, so no run is both a promotion and a conversion:

1. ~~`useSystemThemeFollow` into `src/shared/theme.ts`, with Law of the Day
   importing it.~~ **Done 2026-09-22.**
2. ~~Tempo and Daily Stoic onto it.~~ **Done 2026-09-22.**
3. ~~Sol Odyssey onto `useThemeSync`.~~ **Done 2026-09-22.**
4. ~~Daily Stoic onto `useThemeSync`.~~ **Done 2026-09-22.**

`src/shared/theme.test.ts` is where each step is proven.

**Step 1 done 2026-09-22.** `useSystemThemeFollow(active, onChange)` is in
`src/shared/theme.ts` and Law of the Day imports it; its provider keeps the
callback, as designed — `applyTheme('system')` plus its own `setTheme`.

Two things the promotion settled beyond de-duplicating:

- **`onChange` is held in a ref**, so the subscription depends on `active`
  alone. Every caller passes an inline arrow and a naive dependency on the
  callback would tear the listener down and rebuild it on each render. Pinned
  by a test that changes only the callback and asserts nothing was removed,
  while the newest callback still wins.
- **The effect had no test anywhere**, in any of its three copies. It has seven
  now: subscribe while active, never while inactive, fire on change,
  unsubscribe on unmount, unsubscribe when `active` goes false (a sunset flip
  must not repaint an app the user pinned to light), the Safari < 14
  `addListener` path, and mounting anyway when `matchMedia` throws. Four
  mutations were run against the hook — dropping the Safari fallback, depending
  on `onChange`, ignoring `active`, and never cleaning up — and each was
  caught.

**Step 2 done 2026-09-22.** Tempo and Daily Stoic now call
`useSystemThemeFollow` too, so **no provider carries its own `matchMedia`
listener any more** — `grep -rn matchMedia src/*/lib/themeContext.*` comes back
empty. Both gained the Safari < 14 `addListener` fallback and the `try`/`catch`
they never had, which is the small bug fix that rode along with the
de-duplication.

Each kept its own callback, as designed: Tempo repaints
(`applyTheme(resolveTheme('system'))`), Daily Stoic re-syncs only the
browser-chrome tint (`syncThemeColor('system')`) because its palette swaps in
CSS. Neither provider had a test touching that effect before or after — the
hook's seven tests are what proves the move, which is the whole reason step 1
wrote them first.

**Steps 3 and 4 done 2026-09-22.** Sol Odyssey and Daily Stoic are on
`useThemeSync`. Where the six providers finished up:

| App | `useThemeSync` | `useSystemThemeFollow` | Own effects | Lines |
|---|---|---|---|---|
| Cabinet | yes | — | 0 | 28 |
| Loom | yes | — | 0 | 30 |
| Daily Stoic | yes | yes | 0 | 54 |
| Law of the Day | yes | yes | 1 | 58 |
| Sol Odyssey | yes | — | 0 | 61 |
| Tempo | **no** | yes | 2 | 48 |

Law of the Day's one remaining effect is app-specific derived state
(`setTheme(resolveTheme(pref))`), not mechanism.

Both conversions needed the same small thing: eslint cannot see that the setter
returned by `useThemeSync` is `useState`'s own, so it warns on a `useMemo` that
closes over it. Naming it in the deps is correct and free — it is stable — and
every converted provider now carries a line saying why.

**Tempo stays unconverted, and this is where it gets interesting.** It cannot
use `useThemeSync` because it applies one value and saves another
(`applyTheme(resolved)`, `saveThemePref(pref)`). But that incompatibility is
only with the *apply-and-save* half — Tempo's `storage` listener is still a
verbatim copy of the one inside the hook, duplicated because the hook bundles
three concerns and Tempo can only use two.

So there is a residue: one app still hand-writes cross-tab sync. The fix would
be splitting `useThemeSync` into a `useCrossTabSync(key, onExternalChange)` and
a thin apply-and-save layer over it, which Tempo could then use half of.
**Not filed as an item** — one duplicated listener is a thin case for splitting
a hook that four apps use happily, and R-015's warning about the obvious large
version applies. Recorded here so the next person weighing it has the evidence
rather than the impulse.

## P-001b — Lexi5: the sun/moon/monitor triple · `visual` · `done 2026-09-30`

**Impact:** three fewer pasted glyphs, in an app that already ships the library
they were copied from. Part of P-001, Group 1.

`src/lexi5/components/Settings.jsx` — three pasted Feather glyphs in an app
already importing lucide in three files. Its sun and moon are byte-identical to
WhereItWent's, so P-001a settles the convention and this follows it.

Note `src/lexi5/App.jsx`'s two `<svg>` are data-URI favicons, not icons — out of
scope. Being `visual`: screenshots, and never auto-merged.

**Done 2026-09-30.** One file, three glyph sites: `Monitor` / `Sun` / `Moon`
from `lucide-react` at `size={16}`, following P-001a's convention
(named import, `size` prop) rather than re-pasting markup. `App.jsx`'s two
data-URI favicons are now the only `<svg>` left in the app, as intended. The
theme picker's values (`system` / `light` / `dark`) and the `null`-for-system
mapping in `onChange` are untouched.

Two notes for whoever takes P-001c:

- **Only one of the three actually changes shape at a glance.** lucide's
  `Monitor` is the Feather markup to the coordinate (`ry="2"` on a rect that
  already has `rx="2"` is redundant, so even that is not a rendering
  difference). `Sun` is r=4 against Feather's r=5 with the rays pushed out to
  match, and `Moon`'s crescent is cut by a 6-radius arc instead of a 7-radius
  one, so it reads very slightly fatter. At the 16px they render at, all of it
  is subtle — the PR carried a 96px side-by-side because the real screenshots
  genuinely do not show it.
- **Group 1 ends with P-001c.** Swept the tree for the same pattern while here:
  every other app that bundles lucide and still holds an inline `<svg>` holds
  one the P-001 audit already excluded by name — Sol Odyssey's `Logo` and
  `Sparkline`, WhereItWent's `Sparkline` and `NoraAvatar`, Daily Stoic's
  `Ornament`, Fit Check's `fc-guide-link-mark`. Nothing new turned up, so there
  is no P-001d to write.

## R-002 — Stop the root from refilling with scratch files · `refactor` · `done 2026-09-22`

**Impact:** none visible; prevents R-001 from needing doing again.

Follows R-001, R-010 and R-011. `.gitignore` has no pattern for the dumps and debug scripts that
keep landing at the root. Add narrow ones (`/scratch_*`, `/debug_*`, `/*_dump.*`,
`/diff.txt`, `/lint-output.txt`) — narrow, so nothing real gets swallowed.

Add `/patch-*.cjs` to that list too (noted while doing R-010 on 2026-09-17): all
seven of those arrived in one commit as a side effect of the migration they
performed, which is exactly the accident this item is meant to stop.

And `/test-results/` (noted while doing R-011 on 2026-09-22) — Playwright's
default output directory, which is why a `.last-run.json` is tracked there. See
R-021 for the two files themselves; this item is only about stopping the next
one.

**Done 2026-09-22.** All seven patterns are in `.gitignore`, root-anchored and
narrow: `/scratch_*`, `/debug_*`, `/*_dump.*`, `/diff.txt`, `/lint-output.txt`,
`/patch-*.cjs`, `/test-results/`. Verified with
`git ls-files | git check-ignore --no-index --stdin -v` that no tracked file
matches any of them — note the `--no-index`, without which `check-ignore` stays
silent about tracked paths and the check proves nothing.

## R-029 — The most-imported module in `src/shared/` has no test · `modernise` · `done 2026-10-01`

**Impact:** none visible. Puts coverage under the one shared module whose promise
another app's test already depends on.

Found on the Friday read, 2026-09-25. `src/shared/storage.ts` is imported by
**23 files across seven apps** (Silva, Lexi5, WhereItWent via its re-export,
Marquee, Radar-B, Fit Check, KeyPath) — the widest reach of anything in
`src/shared/` — and there is no `src/shared/storage.test.ts`. The only test file
that names `readJson` at all is
`src/where-it-went/components/TransactionForm.test.jsx`, which uses it as a
fixture helper rather than testing it.

**Why this one matters more than an ordinary coverage gap.** The module's whole
reason to exist is that it *cannot throw* — its header says so, and
`src/lexi5/lib/storageBoundary.test.js` is a boundary test whose entire job is
forcing Lexi5 through these helpers because an unguarded `setItem` in a React
effect once blanked the app in Safari private mode. So the repo already has a
test enforcing "use this module" and no test proving the module keeps its side of
the bargain. Weaken a `catch` here and the boundary test still passes.

Write `src/shared/storage.test.ts` against all six exports. What is worth pinning
is the defensiveness, not the round-trip: `setItem` throwing (quota / private
mode) returning `false` rather than propagating, malformed JSON reading as the
fallback, a missing `localStorage`/`sessionStorage` binding, `removeJson`
swallowing a throw, and — the subtle one — **a stored literal `null` reading as
the fallback**, which is what `parsed ?? fallback` does and what R-030 below
turns out to depend on. Mutation-check by removing a `catch` and confirming a
test goes red.

**Do this before R-030**, which points four more apps at this module.

**Done 2026-10-01.** `src/shared/storage.test.ts` — 21 tests, run once per store
(local and session) against all six exports: round-trip, missing key, malformed
JSON, stored `null` → fallback, `setItem` throwing, unserialisable value,
`removeItem`/`getItem` throwing, binding undefined, binding null. Mutation-checked:
swapping the `writeJson` catch for a `finally` turns two tests red.

## P-001c — Daily Stoic: three inline glyphs in an app that imports lucide in 23 files · `visual` · `done 2026-10-05`

**Impact:** the smallest of the three, and the one most likely to come back
"leave it". Part of P-001, Group 1.

`src/daily-stoic/App.tsx`. **The 64×64 one is the app's own mark — check before
assuming it is an icon at all.** `components/Ornament.tsx` stays hand-drawn.

If the audit on contact says these are deliberate rather than pasted, mark the
item `dropped` with the reason and move on; that is a correct outcome, not a
failed run. Being `visual`: screenshots, and never auto-merged.

**Done 2026-10-05.** Two of the three were pasted; one was not.

- **The 64×64 is the app's mark** — the column temple beside the "Daily Stoic"
  title, drawn at a 3.5 stroke on its own grid. Not an icon, no library has it;
  it stays hand-drawn, alongside `Ornament.tsx`.
- **The other two are Feather's `bar-chart-2`** (the Stats & Progress button in
  the desktop bar, and the same entry in the phone's dashboards menu). lucide
  0.460 ships it as `ChartNoAxesColumn` — the current name, the one WhereItWent's
  `Navigation.jsx` already uses — and its three lines match the pasted markup to
  the coordinate. Imported as `StatsIcon` beside the file's other aliased lucide
  imports; the bar one takes `size={18}` plus the same `sm:` class as its sibling
  tab icons, the menu one `size={14} strokeWidth={2.5}` to keep the stroke it had.

So the change is invisible: before/after screenshots, both themes, 390px and
desktop, came back **byte-identical PNGs**. Left alone on purpose: that menu
entry's 2.5 stroke is heavier than the 2.0 on every other row of the same menu —
an existing inconsistency, not one this item names.

`App.tsx` now holds one `<svg>`, the mark. **That closes P-001's Group 1.**

## R-012 — Audit the stale `claude/*` branches · `refactor` · `done 2026-09-22`

**Scope narrowed 2026-09-16:** `claude/refactor-*` branches now prune themselves
at the top of every run — merged ones go automatically, and anything with an open
PR or no PR at all is left alone. So this item is about the other ~35 branches,
which came from ordinary sessions rather than the daily pass and have no such
rule. The two refactor branches this item originally named are gone.

**Impact:** none visible. A branch list someone can actually read, and a
defensible answer to "has this work landed or not?"

`git branch -r` shows 33 `claude/*` branches, most from finished sessions. The
naive test is worthless here: `git log main..branch` reports unmerged commits
for anything that was **squash-merged**, which is most of them — the squash
creates a new commit, so the original is never an ancestor of `main`.

**This run audits. It does not delete anything.** For each branch establish,
in this order:

1. Its PR, via the API (`gh pr list --state all --head <branch>`). A merged PR
   is authoritative: the content landed, the branch is disposable.
2. No PR, or a PR closed unmerged: compare content, not ancestry —
   `git diff --quiet main...<branch>` means the tree is already in `main`
   whatever the history says.
3. Anything left is genuinely unlanded work. Name what it was about in one
   line, from the branch name and its commit subjects, so Gabriel can tell at a
   glance whether it is worth recovering or was abandoned on purpose.

Put the table in the **PR body**, not in a new file — a repo-root audit file
would be a fresh instance of exactly the mess this item is clearing.

Then append a follow-up item under `## Proposed` listing only the branches the
audit found disposable, with their PR numbers. **It goes under `## Proposed`
regardless of class**, because deleting 33 remote branches in one unreviewed
push is not something that should happen on an agent's own authority — a
deleted branch whose content did *not* land is work lost with no obvious trace.
Gabriel promotes it when he has read the table.

Note for whoever runs it: branch deletion from this repo's tooling has been
refused by the git proxy before (2026-09-14), so phase two may end up being a
list Gabriel clicks through in the GitHub UI rather than a push. Check whether
`git push origin --delete` works from a runner before promising otherwise.

**Done 2026-09-22.** 44 `claude/*` branches audited, not 33 — the list grew
while this item waited. The table is in **R-024**, under `## Proposed`, where
the disposal decision now sits.

Three things the run learned that this item did not know:

- **Deletion really is refused**, and it was tested rather than assumed: a
  throwaway branch pushed fine, and `git push origin --delete` on it died with
  *fatal: the remote end hung up unexpectedly*. The GitHub MCP tools have
  `create_branch` and no delete. The probe branch is still there, on R-024's
  list, because the delete that should have removed it is the broken thing.
- **Three branches share no merge base with `main` at all.** The prescribed
  `git diff main...<branch>` fails outright on them, and `git log main..<branch>`
  reports 413–658 commits that are not unlanded work but a different history
  line. This item was right that the naive ancestry test is worthless; on those
  three it is worse than worthless, because it looks like an answer.
- **`claude/shots` must never be deleted**, and would be the first casualty of a
  naive sweep: it is an orphan screenshot branch, so it reads as 1,479 files of
  pure deletion against `main`.

## R-007 — `CLAUDE.md` misstates the typecheck scope · `modernise` · `done 2026-09-22`

**Impact:** none visible. Fixes a doc a cold session trusts and would be misled by.

`CLAUDE.md` says tsconfig covers five directories. It covers seven —
`src/lexi5/lib` and `src/silva` were added and the prose never caught up. Correct
it, and check the rest of that section against `tsconfig.json` while you are
there. Documentation drift is what makes a codebase hostile to someone reading
it cold, model or human.

Found while auditing P-001 (2026-09-16): the drift is wider than the typecheck
sentence. **`src/silva/` is not mentioned anywhere in `CLAUDE.md`** — no row in
the per-app map, no link to its `SILVA.md`, absent from the typecheck list —
despite being one of the seven typechecked directories and having four
components of its own. Whoever takes R-007 should add that row too.

Wider still, found on the Friday read (2026-09-18) — **the "Cross-app shared
logic" section documents 8 of the 15 modules in `src/shared/`.** It names
`weather.ts`, `photo.ts`, `storage.ts`, `notionId.ts`, `useWakeLock.ts`,
`findings.js`, `share.js` and `installFlag.ts`; undocumented are **`anthropic.ts`,
`audio.ts`, `axisLockSlider.js`, `haptics.ts`, `mediaSession.js`, `qrCode.ts` and
`useSwipeAction.ts`**. That section exists to stop an app hand-rolling something
`src/shared/` already has, which it can only do if it is complete — so add a
clause for each in the same shape as the existing entries, naming which apps use
it. Doing this with the typecheck sentence keeps one PR per file.

One thing to write into that prose rather than file as its own item:
`src/shared/haptics.ts` exports `triggerHaptic(type)`, while
`src/lexi5/lib/haptics.js`, `src/loom/lib/haptics.js`, `src/tempo/lib/haptics.js`
and `src/wanderlist/haptics.js` each keep a local `tap(pattern)`-shaped copy.
Four apps not using the shared module — but the APIs are genuinely different (a
named intent versus a raw vibrate pattern), so this is **not** a mechanical
re-export like R-004 or R-005 and must not be filed as one. Record it as an
unreconciled overlap and leave the code alone.

**Done 2026-09-22.** All four parts:

- **The typecheck sentence** now says seven paths and names them, with a
  paragraph on why `src/lexi5/lib` is the half-measure it is.
- **`src/silva/` has a row** in the per-app map, placed beside the other
  strict-TS apps rather than in the legacy block where it would have been
  misread.
- **All seven undocumented `src/shared/` modules are documented**, each with the
  apps that use it, so the section can do the job it exists for.
- **The `haptics` overlap is recorded as an overlap**, in the words this item
  asked for: a named intent versus a raw vibrate pattern, genuinely different
  APIs, not a mechanical re-export.

Two findings the sweep turned up that this item did not anticipate:

- **`src/shared/audio.ts` has no importers at all**, and its `playChime()` is
  unrelated to the `playChime(volume, variant)` in `src/tempo/lib/sound.js` that
  every caller actually uses. Documenting it as part of the shared surface would
  have been worse than leaving it out — someone would adopt the dead one. Filed
  as **R-025** rather than deleted inside a doc sweep, and CLAUDE.md warns about
  it in the meantime.
- **The test-running caveat was half-written.** It warned about
  `NODE_OPTIONS=--no-experimental-webstorage` and said nothing about
  `TZ=Europe/Bucharest`, which the `test` script also sets. Running `npx vitest`
  bare during R-003 turned Radar-B's `detail` and `wanderlist` suites red with a
  clean three-hour shift — indistinguishable from a real date bug until you spot
  the offset. Both are now named.

## R-003 — Promote the `/api/notion` fetch wrapper to `src/shared/` · `refactor` · `done 2026-09-22 — and it was five apps, not twelve`

**Impact:** none visible. Twelve copies of one wrapper become one.

`CLAUDE.md` has flagged this for a while: the same wrapper is copied across
twelve app clients (`src/*/notionClient.{js,ts}`, `src/*/lib/notionClient.*`,
`src/daily-stoic/services/NotionService.ts`, `src/sol-odyssey/lib/notion.ts`).

Follow the promotion pattern the repo already uses: move the canonical
implementation to `src/shared/notionClient.ts`, leave each old path as a thin
re-export, and let the app's existing tests prove the move was
behaviour-preserving. **One app per run.** Start with a JSX app, not with
Fit Check or Sol Odyssey — those are strict TS and deserve a settled API first.

Update the `src/shared/` section of `CLAUDE.md` when the first slice lands.

**Slice 1 done 2026-09-22 — Loom.** `src/shared/notionClient.ts` now holds
`notionProxy(token, path, method, body?, version?)` and `PROXY_URL`, and nothing
else: each app keeps its own database ids, mappers and `createNotionClient`
shape. Loom re-exports `PROXY_URL` and aliases `proxy = notionProxy`, so its
module's API is unchanged.

Two things for whoever takes slice 2:

- **The `version` parameter reconciles the two shapes.** Journal and Wanderlist
  pass a `version`; Loom, Marquee and Radar-B do not. An absent one never
  survives `JSON.stringify`, so the shared function serves both without a
  branch. Pinned by a test.
- **The clients' own tests do not prove this move**, unlike R-004's. Every one
  of them injects a `fetchImpl` seam, so the real fetch path never ran in any
  app's suite — outside Sol Odyssey's separate `relay.ts`, the most-copied
  function in the repo had no coverage at all. `src/shared/notionClient.test.ts`
  now covers it once: the POST shape, the token header, version present and
  absent, Notion's `message`, the `error` fallback, and a non-JSON error body
  falling back to the status code.

**WhereItWent is not a slice.** Its client is 639 lines with retries, a
`NotionError` class and a `this.token` method shape — a different animal that
happens to share ten lines. Take the five remaining JSX clients (Journal,
Marquee, Radar-B, Wanderlist, then Fit Check and Sol Odyssey last as this item
already says) and leave WhereItWent to a considered item of its own.

**Slices 2–5 done 2026-09-22 — Journal, Wanderlist, Marquee, Radar-B.** All
four now import `notionProxy` and re-export `PROXY_URL`; `version` is the only
thing that differed between them and the shared function takes it optionally,
so no branch was needed.

**And the item's own premise was wrong: "twelve app clients" is five.** Reading
the other three before converting them showed they are not copies of this
wrapper at all —

- **WhereItWent** (`lib/notionClient.js`, 639 lines) and **Fit Check**
  (`lib/notionClient.ts`) are retrying client *classes*: `MAX_RETRIES`, backoff
  between attempts, a `NotionError` carrying a status, `this.token` rather than
  a token argument, and in Fit Check's case a second multipart endpoint and a
  per-call Notion version. They share about ten lines with `notionProxy` and
  differ everywhere else.
- **Sol Odyssey** (`lib/notion.ts`) has no fetch wrapper to promote. Its
  `buildRelayInit(token, req)` is a *pure* function returning a `RequestInit`,
  with the fetch performed by the caller — which is why it is the one app whose
  relay call was already tested.

So R-003 is **done**, at five apps. Folding those three in would mean changing
how they work, which is a different item and probably not a wanted one. Noted
while reading them: Sol Odyssey also carries a **fourth** `notionId` variant —
`normalizeNotionId` takes the *last* 32-hex run rather than the first. Same
family as R-004 and R-019; recorded here rather than filed, because like
WhereItWent's it is deliberate and nothing is broken.

## R-004 — Fold the two stale `notionId` copies into `src/shared/notionId.ts` · `refactor` · `done 2026-09-22`

**Impact:** none visible.

`CLAUDE.md` records that Wanderlist and Journal still carry their own older
copies. Diff them against the shared one first — if either handles a URL shape
the shared version misses, the shared version is what needs fixing. Legacy
Journal may import from `src/shared/`; that boundary only covers `src/ds/`.

**Done 2026-09-22.** Both copies turned out to be character-for-character the
shared implementation, comments aside. Proved before touching anything with a
throwaway differential test running all three against 26 inputs — bare id,
dashed UUID in both cases, slug URL, `?v=` view parameter, hash fragment,
trailing slash, a 31- and a 33-character string, an id embedded in prose — all
three agreed on every one. Then both became
`export { parseNotionId } from '../shared/notionId.ts'`, the pattern Loom's
`notion.js` already used, and each app's own `notion.test.js` still passes
unchanged, which is what proves the move.

## R-005 — Same for Journal's legacy `photo.ts` copy · `refactor` · `done 2026-09-22, partially — read why`

**Impact:** none visible.

`CLAUDE.md`: "Wanderlist re-exports it, Journal keeps its older legacy copy."
Same method as R-004, same caveat about which copy is actually correct.

**Done 2026-09-22, and it was not the same method as R-004.** Two of the three
exports folded cleanly — `isImageFile` is behaviourally identical, and
`resizePhoto` differs only in taking an options argument Journal never passes,
whose defaults are Journal's own `MAX_EDGE` and `JPEG_QUALITY` unchanged. Both
now re-export from `src/shared/photo.ts`.

**`photoFilename` did not, and must not.** Same name, different function: the
shared one slugifies an arbitrary *name*, Journal's takes a *date key* and
prefixes `delight-`. Folding it in would have renamed every photo Journal
uploads from `delight-2026-09-22.jpg` to `2026-09-22.jpg` — a change in the
Notion file list, not a refactor. It stays local, `src/journal/photo.test.js`
is new and pins the difference (Journal had no photo test at all), and the
comment at the top of `src/shared/photo.ts` — which claimed Journal kept its
copy "deliberately… nothing to gain from touching it" — now says what is
actually true.

## R-006 — Guard the Vercel 12-function cap in CI · `modernise` · `done 2026-09-16 (already in main)`

**Impact:** none visible. Turns a deploy failure into a test failure.

Already satisfied in `main` and the item was never closed: commit c94743b added
`scripts/build-meta.test.js`, whose `keeps this repo at or under the Vercel
Hobby cap of 12` asserts `countServerlessFunctions('api') <= 12`. It lives
outside `api/`, so it does not itself count as a function. Verified during the
P-001 audit run, not worked — nothing was changed for it.

## R-008 — Bring the dependency floor up, one family per run · `modernise` · `done 2026-12-03` — closed as a sweep; Tailwind 4 and TypeScript 7 split out as R-060 and R-061

**Impact:** none visible if done right. That is the whole risk.

Measured 2026-09-13. Majors behind: `lucide-react` 0.460 → 1.45, `eslint` 9 → 10
(with `@eslint/js`), `jsdom` 29 → 30, `@types/node` 22 → 26, `@types/react` and
`@types/react-dom` 18 → 19, `@anthropic-ai/sdk` 0.110 → 0.125. Plus a long tail
of patch-level drift across `@fontsource*`, `@tanstack/react-query`,
`@testing-library/*`, `@vercel/blob`, `@vitejs/plugin-react`, `happy-dom`,
`idb-keyval`, `globals`, `autoprefixer`.

**One family per run, never a blanket `npm update`.** Read the release notes for
a major and say in the PR what actually changed. The React 19 types are the one
to leave until last — they will surface type errors across five typechecked
directories, and that deserves its own week rather than a morning.

Watch the `@fontsource` bumps for the subset trap in `CLAUDE.md`: never import a
family by bare name or weight entry point.

**Only a family marked done that is a major behind again is worth a run
(rule added 2026-11-24).** Before taking anything else, check what is left
against `npm outdated`: a family this item already brought up and that is now
only minor or patch versions behind is not work — skip it, and do not open a PR
for it. #239 was exactly that: the lint toolchain bumped again from eslint 10.13
to 10.15 days after #205, which used a run and did nothing for the item. What is
left is React 19 (`react`, `react-dom`, `@types/react`, `@types/react-dom`), so
that is the next run's work. If it is too big for one PR, split it into slices
here, as step 4 of the skill says, and do the first slice.


**jsdom done 2026-09-22 — 29.1.1 → 30.1.1.** The 25 test files carrying an
`@vitest-environment jsdom` pragma all pass unchanged; full suite 4601, typecheck
clean, build green.

The one breaking change, cited from the package rather than a summary: **the Node
floor moved** from `^20.19.0 || ^22.13.0 || >=24.0.0` to
`^22.22.2 || ^24.15.0 || >=26.0.0`. Node 20 is dropped entirely and the 22 line
moved up nine patch releases. Both workflows say `node-version: '22'`, which
`actions/setup-node` resolves to the newest 22.x and therefore satisfies it — but
it is a constraint now, and pinning an older 22.x anywhere would fail `npm ci` on
engines. The container this ran in is exactly v22.22.2, the minimum.

**jsdom 30 ships no changelog in the package** (README only), and GitHub is not
reachable from this environment, so the release notes this item asks for could not
be read. Said plainly rather than paraphrased from memory: what is verified above
is the engines change and the suite.

**`@anthropic-ai/sdk` done 2026-09-23 — 0.110.0 → 0.128.0**, eighteen minors in
one step. Suite 4646, typecheck clean, build green, `eslint` clean.

**What changed, read from the package's own `CHANGELOG.md`** rather than
paraphrased — unlike jsdom above, this one ships a full changelog, so the release
notes this item asks for were actually available:

- **Exactly one breaking change in the range, and it misses this repo entirely.**
  0.122.0 moved the beta Files and Skills namespaces (`client.beta.files`,
  `client.beta.skills`) onto GA shapes: renamed types, `display_name` for
  `display_title`, cursor pagination, `beta.skills.delete()` now cascading.
  `api/generate-law-of-the-day.js` never touches `client.beta` — it calls
  `client.messages.create` and nothing else.
- **Three changes that do land in this handler's path**, all fixes: 0.117.0
  honours a per-request timeout in the non-streaming long-request check (this
  call is non-streaming), and 0.126.0 reworked retries — invalid or
  out-of-range `Retry-After` values are ignored for the default backoff,
  `maxRetries` is validated, and an aborted request stops waiting immediately.
- 0.126.0 also added `"sideEffects": false` and pure-class annotations. Of no
  consequence here: this dependency is only ever imported by a serverless
  function, never by anything Vite bundles into `dist/`.
- 0.122.0 documents **TypeScript 5.0 as the minimum**. Irrelevant in passing —
  the handler is plain JS and not in any of the seven typechecked paths — but
  worth knowing before a strict-TS app ever adopts the SDK.

**The suite did not prove this bump, and now it does.**
`api/generate-law-of-the-day.js` was the repo's only `@anthropic-ai/sdk`
consumer *and* the only `api/` handler with no test whatsoever, so "green suite"
said nothing at all about the one file the bump could break — the first signal
would have been a 502 from a Vercel cron at 03:00 UTC.
`api/_tests/generate-law-of-the-day.test.js` is new, 11 tests, and it runs the
**real** SDK against a stubbed `globalThis.fetch`: the endpoint, `x-api-key` and
`anthropic-version`, the `thinking: {type:'adaptive'}` and `json_schema`
`output_config` body, the blob path and its `allowOverwrite`, the leak-check
retry as a real three-message turn, the give-up-after-two path, and a 400
becoming a 502 rather than a throw.

**That test was run against 0.110.0 as well as 0.128.0** — `npm install
@anthropic-ai/sdk@0.110.0 --no-save`, same 11 passing, then restored. Identical
wire call on both versions is what actually makes this behaviour-preserving,
rather than the absence of a breaking-change heading.

Two notes for whoever writes the next test against an SDK call:

- **A `Response` body can be read once.** `mockResolvedValue(messageResponse(…))`
  hands the same object to both attempts of the retry loop and the second fails
  with *Body has already been read*, which reads like a handler bug. Use
  `mockImplementation(async () => …)` so each call builds a fresh one.
- **Freeze the clock.** `getGeneratorLawId()` defaults to the real `new Date()`,
  so which of the 48 laws is generated — and therefore which words count as a
  leak — walks with the calendar. That is exactly the shape R-013 and R-018
  swept for, and it would have been a fresh instance of it.

**`@types/node` done 2026-10-06 — 22.20.0 → 26.6.4** (range `^22.9.0` → `^26.6.4`).
`npm run typecheck` clean across all eight paths with no source change, suite and
eslint green. Blast radius was typecheck-only: it is a types package, nothing in
`dist/` or any handler changes. It pulls `undici-types` 6.21 → 8.9 along with it
(the `fetch`/`Response` globals' types), which is also why vite, vitest and
happy-dom's own `@types/node` peers now resolve to 26. The release-notes ask could
not be met the usual way: DefinitelyTyped packages ship no changelog, only the
declarations, so what is verified is the typecheck, not a list of changes.

**One honest caveat:** the runtime is Node 22 (both workflows say `'22'`), so these
declarations now describe Node 26 APIs that a 22 runtime lacks. Typecheck cannot
see that — a handler that reached for a Node 23+ API would compile and then fail
in production. Nothing in the repo does today; worth knowing before one does.

**`eslint` + `@eslint/js` done 2026-10-07 — 9.39.4 → 10.12.0 / 10.0.1.** `eslint .`
clean, suite, typecheck green. Only the config changed. ESLint 10's `recommended`
adds two rules that flag **17 existing lines** (11 `no-useless-assignment`, 6
`preserve-caught-error`, in Daily Stoic, Lexi5 dictionaries, Silva indexer, Sol
Odyssey notion/settings, WhereItWent `aiParser.js`); both are set `'off'` in
`eslint.config.js` with a comment, since fixing them edits runtime code (defensive
defaults, thrown-error shapes) inside a behaviour-preserving bump. Release notes
were not reachable from here; what is verified is the lint, suite and typecheck.
Taking those two rules back on is R-036 below.

**`lucide-react` done 2026-10-08 — 0.460.0 → 1.52.0** (range `^0.460.0` → `^1.52.0`).
Suite 5396, typecheck clean across all eight paths, build green, no source change.
Proof that the 1.0 "expect renames" worry did not land: a script resolved every
named import of `lucide-react` under `src/` (83 files) against the 1.52 module's
exports — the only names absent are `LucideIcon`, which is a type and erased at
build. No deep imports (`lucide-react/...`) or namespace imports exist. The package
ships no changelog (README only) and GitHub is unreachable from here, so the release
notes could not be read; what is verified is import resolution, suite, typecheck and
build. Peer range still allows React 18. **Not checked: pixels** — an icon whose
path data changed between 0.460 and 1.52 would pass every gate; P-001's remaining
slices should eyeball icons when they next touch an app.

**`@testing-library/{dom,react,user-event}` done 2026-10-12 — 10.4.1 → 10.4.2, 16.3.2 → 16.3.3, 14.6.1 → 14.6.7** (floors raised in `package.json` to match). All in-range patch releases; suite 5696 across 460 files, typecheck clean. They are dev-only, so nothing in `dist/` or any handler changes. Release notes not reachable from here; what is verified is the suite and typecheck. `eslint` had no changed source paths to lint.

**`jsdom` + `happy-dom` done 2026-10-14 — 30.1.1 → 30.1.2, 20.10.6 → 20.14.6** (floors raised in `package.json`). The two test DOM environments, in-range. Suite 5718 across 463 files, typecheck clean; dev-only, nothing in `dist/` or any handler changes. The lockfile also hoists jsdom's nested `undici` to the top level. Release notes not reachable from here; what is verified is the suite and typecheck. `happy-dom` 21 is a major and left for its own run. `eslint` had no changed source paths to lint.

**`@fontsource*` done 2026-10-16 — all seven packages to 5.3** (alegreya, fraunces, inter, jetbrains-mono, cinzel 5.2 → 5.3.0; zen-kaku-gothic-new, zen-old-mincho → 5.3.1; floors raised in `package.json`). Suite 5854 across 479 files, typecheck clean, build green; `dist/` is 11860 KB before and after, so no subset or legacy `.woff` came in with the bump. Import lines untouched (the bare-name imports are still R-027's). Release notes not reachable from here; **not checked: glyph shapes** — a redrawn font would pass every gate. `eslint` had no changed source paths to lint.

**`autoprefixer` + `postcss` done 2026-10-21 — 10.5.2 → 10.6.1, 8.5.15 → 8.5.31** (floors raised in `package.json`, were `^10.4.20` / `^8.4.49`). The CSS toolchain, in-range; it also refreshed the `browserslist` / `caniuse-lite` data underneath, which is what could in principle change emitted prefixes. Suite 5884 across 479 files, typecheck clean, build green; `dist/` is 11860 KB before and after. Dev-only. Release notes not reachable from here; **not checked: the emitted CSS byte for byte** — a prefix added or dropped by the newer data would pass every gate. `eslint` had no changed source paths to lint.

**`eslint` + `typescript-eslint` + `globals` done 2026-10-26 — 10.12.0 → 10.13.0, 8.62.1 → 8.72.0, 17.7.0 → 17.13.0** (floors raised in `package.json`). The lint toolchain, all in-range. `eslint .` clean over the whole repo with no config change (the two rules R-008 turned off are still off), suite 5970 across 485 files, typecheck clean; dev-only, nothing in `dist/` or any handler changes. Release notes not reachable from here; what is verified is the lint, suite and typecheck. Still in-range and untouched: `vite`, `vitest` 4.1.x, `@vitejs/plugin-react`, `@tanstack/react-query`, `lucide-react` 1.61, `playwright`.

**`eslint` + `typescript-eslint` + `globals` done 2026-11-23 — 10.13.0 → 10.15.0, 8.72.0 → 8.73.0, 17.13.0 → 17.14.0** (floors raised in `package.json`). The lint toolchain again, all in-range. `eslint .` clean over the whole repo with no config change, suite 6782 across 519 files, typecheck clean; dev-only, nothing in `dist/` or any handler changes. Release notes not reachable from here; what is verified is the lint, suite and typecheck.

Remaining: the React 19 family (runtime and types together), last, as this item says.

**React 19 done 2026-11-25 — `react` / `react-dom` 18.3.1 → 19.3.1, `@types/react` 18.3.31 → 19.3.2, `@types/react-dom` 18.3.7 → 19.3.0** (runtime and types together, as this item asked). It needed **no source change**: `npm run typecheck` clean across every path, suite 6799 across 520 files, `eslint .` clean, build green, and `npm ls react` shows one deduped copy (no peer conflicts in react-query, testing-library, speed-insights, lucide-react, react-markdown or recharts 2.15). `dist/` 12412 → 12492 KB. Checked against react.dev's React 19 upgrade guide, which was reachable this time: no `propTypes`/`defaultProps` on function components, no legacy context, string refs, `createFactory`, `ReactDOM.render`/`hydrate`/`findDOMNode`/`unmountComponentAtNode`, `react-dom/test-utils`, `react-is` or `javascript:` URLs anywhere in `src/`. The one silent runtime change that typecheck can't see in the JSX apps is that a ref callback's return value is now a cleanup. The only arrow ref callback with an expression body (`src/loom/components/ThreadList.jsx:70`) returns `undefined`. The three error boundaries (Daily Stoic, Lexi5, KeyPath) are class components and still supported. **Not checked: behaviour the suite does not cover**: render errors now go to `window.reportError` instead of being re-thrown, and Strict Mode's double render reuses `useMemo` results.

**`jsdom` done 2026-11-26 — 30.1.2 → 31.0.1** (floor raised in `package.json`; a major behind again, so a run by the 2026-11-24 rule). `engines` is unchanged (`^22.22.2 || ^24.15.0 || >=26.0.0`), so no Node-floor change this time. Suite 7041 across 539 files, typecheck clean; dev-only, nothing in `dist/` or any handler changes. jsdom ships no changelog in the package, so release notes were not read; what is verified is the engines field, the suite and typecheck. Left in the table: `vitest` 5, `typescript` 7, `tailwindcss` 4 + `tailwind-merge` 3, `recharts` 3, `happy-dom` 21, `sharp` 0.35.

**`happy-dom` done 2026-11-28 — 20.14.6 → 21.0.4** (floor raised in `package.json`; a major behind). The 139 test files carrying a `@vitest-environment happy-dom` pragma pass unchanged: suite 7349 across 561 files, typecheck clean; dev-only, nothing in `dist/` or any handler changes. Its `engines` is `node >=20`, so no Node-floor change. Release notes not read; what is verified is the engines field, the suite and typecheck. Left in the table: `vitest` 5, `typescript` 7, `tailwindcss` 4 + `tailwind-merge` 3, `recharts` 3, `sharp` 0.35.

**`sharp` done 2026-12-01 — 0.33.5 → 0.35.6** (range `^0.33.5` → `^0.35.6`; a major behind in 0.x terms, so a run by the 2026-11-24 rule). Dev-only: its only importers are the 19 `scripts/generate-*-icons.mjs`, which nothing in the suite, the build or a handler runs, so the gates prove little here and the proof is the scripts themselves. Release notes **were** read this time (sharp's `docs/src/content/docs/changelog/v0.34.0.md` and `v0.35.0.md`): the breaking changes are a Node floor of `>=20.9.0` (CI and the container are on 22), the removed `install` script, `limitInputChannels` defaulting to 5, removed deprecations (`failOnError`, `paletteBitDepth`, old `sharpen` properties, `format.jp2k`), AVIF tuning, multi-image input arrays, `removeAlpha` and GIF-loop defaults, and the `background` metadata shape. The scripts use only `sharp(svg, { density })`, `resize`, `flatten`, `png` and `toBuffer`, which none of those touch. Ran `gen:tempo-icons`, `gen:kettlebell-icons` and `gen:loom-icons` on 0.35.6: all twelve PNGs decode **pixel-identical** to the committed ones, but the files come out larger (the 512s 3–4 KB more each), so the regenerated files were not committed. `@huggingface/transformers` keeps its own nested sharp 0.34.5, unchanged. Suite, typecheck and eslint green. Left in the table: `vitest` 5, `typescript` 7, `tailwindcss` 4 + `tailwind-merge` 3, `recharts` 3.

**`vitest` done 2026-12-02 — 4.1.9 → 5.1.2** (range `^4.1.9` → `^5.1.2`; a major behind). Dev-only: it is the runner every gate goes through, so nothing in `dist/` or any handler changes. Release notes **were** read (GitHub's v5.0.0 release). The breaking changes that could reach this repo: Node 22 / Vite 6.4 floors (CI and the container are on 22, vite is 8); mocks cleared before each test by default; an un-awaited async assertion now fails its test; a hoisted `vi.mock` outside the top level now throws; `toThrow("")` reverted; `test.for` titles lose quotes; no config lookup from ancestor directories; and **the happy-dom/jsdom window is now the real, mutable one**. That last one was the only one that bit: two tests assigned `localStorage` directly, which the environment's getter now refuses (`src/law-of-the-day/lib/theme.test.js`, `src/click-deck/components/SettingsModal.test.jsx`). Both now `Object.defineProperty` the same stub, as the Click Deck connector tests already did. No assertion changed. **563 files and 7418 tests on 4.1.9, and the same 563 and 7418 on 5.1.2**, so no test silently stopped running. The `test` script's `NODE_OPTIONS` / `TZ` handling goes through `cross-env` and is unchanged. Typecheck and eslint are green. **Not checked: `test:live` and `check:curation`**, which need the owner's key. Both configs still load, and `vitest list` reads the live test. Left in the table: `typescript` 7, `tailwindcss` 4 + `tailwind-merge` 3, `recharts` 3.

**`recharts` done 2026-12-03 — 2.15.4 → 3.11.3** (range `^2.12.7` → `^3.11.3`; a major behind). Loom's `Tapestry.jsx` is the only importer and uses `ResponsiveContainer`, `BarChart`, `Bar`, `XAxis`, `Tooltip` and `Cell` — all still exported in 3.x, no source change. Peer range covers React 19 (`react-is` is auto-installed by npm). Suite 7463 across 571 files, typecheck clean, `eslint src/loom` clean, build green. Release notes not read; what is verified is the peer range, the suite, typecheck and build. Not visually checked: the chart is a bare bar chart with animation off, but a reviewer opening Loom's Tapestry once is the real proof. Left in the table: `typescript` 7, `tailwindcss` 4 + `tailwind-merge` 3.

**What's still left is the 2026-10-02 table** and later re-measurements, each its own run: `vitest` 5, `typescript` 7, `tailwindcss` 4 + `tailwind-merge` 3, `recharts` 3, `jsdom` 31, `happy-dom` 21, `sharp` 0.35 (`vite-plugin-pwa` 2 is R-046).

**The 2026-09-13 inventory above is incomplete — re-measured 2026-10-02** with
`npm outdated` on the Friday read. Five majors behind that this item never
listed:

| Package | Installed | Latest | Note |
|---|---|---|---|
| `react` / `react-dom` | 18.3.1 | 19.3.0 | The **runtime**, not just the types. "React 19 types last" really means React 19, types and runtime in one family: `@types/react@19` over a React 18 runtime describes APIs that are not there |
| `vitest` | 4.1.9 | 5.0.3 | The test runner every gate goes through. Read its release notes for the `test` script's `NODE_OPTIONS` / `TZ` handling before trusting a green run |
| `typescript` | 5.9.3 | 7.0.2 | Two majors. `npm run typecheck` is one of the three gates |
| `tailwindcss` / `tailwind-merge` | 3.4.19 / 2.6.1 | 4.3.3 / 3.7.0 | v4 replaces the JS config with CSS-first configuration; bump the pair together |
| `recharts` | 2.15.4 | 3.10.1 | Loom is the only importer, so this is a one-app blast radius |

Also drifted since: `lucide-react` latest is now **1.49**, `@anthropic-ai/sdk`
0.128 → 0.131, `sharp` 0.33 → 0.35, and the `@fontsource*` family 5.2 → 5.3
across all seven packages. Same rule as before: one family per run, and the
React family last.

**Re-measured on the Friday read, 2026-11-06**, with `npm outdated`. The table's
latest versions have moved again: `vitest` 5.0.3 → **5.1.0**, `react` /
`react-dom` 19.3.0 → 19.3.1, `tailwindcss` 4.3.3 → 4.3.4. One new major is not
listed anywhere: **`jsdom` 30 → 31.0.0**. Do it as its own run, and check its
`engines` floor against the Node 22 CI runs before trusting a green suite
(R-047 is the item that writes that version down). `happy-dom` 21 is still
waiting, as the 2026-10-14 note says. In-range drift since the last bumps:
`vite` 8.0 → 8.3, `@vitejs/plugin-react` 6.0 → 6.2, `lucide-react` 1.52 → 1.69,
`@tanstack/react-query` 5.101 → 5.106, `playwright` 1.61 → 1.65.
**Closed 2026-12-03 as a sweep, not finished.** An item like this never ends: a
new major ships somewhere every few weeks, so it took a slot nearly every
morning (six of fifteen PRs from 2026-11-25 to 12-03) without the open count
ever moving. What it did: jsdom, the Anthropic SDK, `@types/node`, eslint,
lucide-react, testing-library, the lint toolchain, React 19, happy-dom, sharp,
vitest and recharts. `npm outdated` on 2026-12-03 leaves four majors: the
Tailwind pair is **R-060**, TypeScript 7 is **R-061**, `vite-plugin-pwa` 2 was
already **R-046**. From now on a dependency that falls a major behind gets its
own item, filed by the Friday read — never an umbrella item kept open.

## R-009 — Kettlebell Training has no tests at all · `modernise` · `done 2026-10-26`

**Impact:** none visible. Makes the one untested app safe to change later.

Every other app under `src/` has test files; `src/kettlebell/` has none. It is
legacy and design-locked, but that lock is about styling — adding tests touches
no styling and imports nothing from `src/ds/`. Start with whatever holds the
session/timer state, not the render tree.


**First tests landed 2026-09-22 — `src/kettlebell/exercises.test.js`, 8 tests.**
Kettlebell no longer has zero.

This item said to start with whatever holds the session/timer state. **There is
none** — Kettlebell is a browse app, not a workout timer. `App.jsx`'s only state
is `active`, set by an `IntersectionObserver` scroll-spy. So the equivalent of
"not the render tree" here is `exercises.js`, the data module every screen is a
projection of.

They are invariants rather than a transcription: rewording a step or adding a
thirteenth exercise must not fail them. Unique ids (`App.jsx` keys cards `ex-${id}`
and the scroll-spy reads it back, so a duplicate makes one nav chip unreachable),
`num` consecutive from 1 in list order, difficulty inside the 1–3 the
`Difficulty` pips can draw, accents drawn from the `ACCENTS` palette rather than
a one-off hex, **every `phases[].pose` present in `POSES`** — a renamed pose
renders an empty frame today and nothing complains — and `flip` only on a pose
that actually repeats in its own filmstrip. Five mutations were run against the
data and each was caught by exactly one test.

**Second slice landed 2026-10-26 — `src/kettlebell/App.test.jsx`, 6 tests.**
Renders `App` under happy-dom with a stubbed `IntersectionObserver`: one card and
one chip per exercise linked by `#ex-<id>`, first chip active on load, every card
observed, an intersecting entry moves the highlight (and a non-intersecting one
does not), the observer is disconnected on unmount, and the app still renders
where `IntersectionObserver` is missing. Inverting the `isIntersecting` check was
caught. `poses.jsx` is covered only through the data test's `POSES` key check
and the render here.

Kettlebell now has tests for its data and its one piece of state, which is what
this item asked for.
## R-014 — Two dependencies that nothing imports, and one in the wrong list · `modernise` · `done 2026-09-22`

**Impact:** none visible. A `package.json` whose dependency list is true.

Found on the Friday read, 2026-09-18. Distinct from R-008, which raises versions
— this one **removes and reclassifies entries**, and should be done first so
R-008 never spends a morning bumping something with no importer.

Three separate findings in `package.json`, in descending order of how clear-cut
they are:

1. **`react-chartjs-2` (^5.3.1) has zero importers.** `grep -rn "react-chartjs"`
   over the whole repo minus `node_modules` and `package-lock.json` matches the
   `package.json` line and nothing else. It arrived in b3b93b2 alongside
   WhereItWent's chart work, but `src/where-it-went/components/Dashboard.jsx`
   drives `chart.js/auto` imperatively through a `useRef` — the React wrapper
   was never wired up. Straight removal.
2. **`playwright` (^1.61.1) sits in `dependencies`, not `devDependencies`** — a
   browser-automation library declared as a production dependency of a static
   site. Nothing under `src/` or `api/` imports it; its consumers are
   `screenshot.js`, `debug_crash.cjs` and `debug_memento.cjs` at the root (all
   three are R-011 targets) plus this skill's own screenshot step, which is why
   it must stay installed — `npm ci` installs `devDependencies` too, so the move
   is safe. `.claude/skills/daily-refactor/SKILL.md` already *calls* it a
   devDependency; this makes that sentence true. `node_modules/playwright` plus
   `playwright-core` is ~18 MB.
3. **`puppeteer` (^25.3.0, devDependency) has exactly one consumer:
   `scratch_debug.js`** — also an R-011 target. Once R-011 lands it has none, and
   the repo carries two browser-automation stacks for one screenshot step.
   **Sequence this after R-011**, or check the file is gone before removing it.
   **R-011 landed 2026-09-22 and deleted that file**, so the precondition is met:
   `grep -rn puppeteer` over the repo minus `node_modules` and
   `package-lock.json` should now match `package.json` alone. Re-run it to
   confirm before removing, rather than trusting this note.

Do 1 and 2 in one run; 3 is a one-line follow-up once R-011 has landed. Prove it
the usual way — the suite, typecheck, and a `npm run build` that still succeeds.

**Done 2026-09-22**, all three in one run rather than two — step 3's
precondition was already met, and `grep -rn puppeteer` over the repo minus
`node_modules` and `package-lock.json` matched `package.json` alone, as this
note predicted. `playwright` turned out to have no code consumer at all: the
three root scripts named above are gone, so only the skill's screenshot step
invokes it. Suite, typecheck and a full build all pass; the lockfile lost 350
lines.

## R-015 — The theme plumbing is written out six times · `refactor` · `done 2026-09-22 — mechanism moved, three of six providers adopted`

**Impact:** none visible. One copy of the persist-and-sync mechanism instead of six.

Found on the Friday read, 2026-09-18. **Read this carefully before starting: the
duplication is narrower than a file count suggests, and the obvious large version
of this item is the wrong one.**

Ten apps have a `theme.{js,ts}` (`src/cabinet/lib/`, `src/law-of-the-day/lib/`,
`src/loom/lib/`, `src/tempo/lib/`, `src/where-it-went/lib/`,
`src/daily-stoic/lib/`, `src/silva/lib/`, `src/sol-odyssey/lib/`,
`src/wanderlist/`, `src/journal/`) and six have a `themeContext.{jsx,tsx}`
(cabinet, daily-stoic, law-of-the-day, loom, sol-odyssey, tempo). Their
*vocabularies genuinely differ* and must stay put: Cabinet and Law of the Day are
light/dark, Tempo and Daily Stoic are three-way with `system`, Loom is a
two-preset palette system with its own `PRESETS` array and `nextTheme`. Do not
flatten those into one API — that is a behaviour change wearing a refactor's
clothes, and Loom's presets and Daily Stoic's `normalizeTheme` legacy mapping
would both lose.

What **is** duplicated, verbatim or near enough:

- `systemPrefersDark()` — the same seven-line `matchMedia` probe in a `try` in
  **seven** files (`tempo`, `wanderlist`, `where-it-went`, `daily-stoic`,
  `sol-odyssey`, `journal`, and `silva` with a `win` parameter added).
- The `themeContext` body — `useState(loadThemePref)`, an effect that applies
  and saves, a `storage`-event listener keyed on `THEME_KEY` for cross-tab and
  guide-page sync, a `useMemo`'d value. `src/cabinet/lib/themeContext.jsx` and
  `src/law-of-the-day/lib/themeContext.jsx` differ only in a comment's wording;
  Loom's differs only in naming its state `themeId` and exposing `cycle`.

So the promotion is **`systemPrefersDark` plus a `useThemeSync(key, {load, save,
apply})` hook** into `src/shared/` — the mechanism, not the vocabulary — with
each app's `theme.js` keeping its own key, palette and preference type. Follow
the repo's promotion pattern: move it, leave each old path re-exporting, let the
existing tests prove the move. **One or two apps per run**, starting with Cabinet
and Law of the Day since they are the identical pair.

`src/journal/` is legacy but may import from `src/shared/` — that boundary only
covers `src/ds/` (see `LEGACY.md`). Update the `src/shared/` section of
`CLAUDE.md` when the first slice lands.


**Done 2026-09-22, in the narrow form this item argued for.**
`src/shared/theme.ts` now holds exactly two things:

- `systemPrefersDark(win?)` — **all seven** copies now re-export it. Silva's
  signature won, because the explicit `win` parameter is a superset of the six
  that took none; the six keep calling it with no argument and it defaults to
  the real window. Note a re-export alone was not enough in four of them: they
  call the function internally, so each needed an `import` as well as the
  `export`.
- `useThemeSync(key, {load, save, apply})` — the `useState(load)` / apply-and-save
  effect / `storage`-listener trio, returning a plain `[value, setValue]` so each
  caller keeps its own vocabulary on top.

**Three of six providers adopted it**: Cabinet, Law of the Day and Loom, which
were the three that differed only in a comment's wording and, for Loom, in
naming its state `themeId` and exposing `cycle`. Tempo, Daily Stoic and Sol
Odyssey are left as they were — at 50, 62 and 66 lines against these three's 34
they carry more than the mechanism, and the item's own warning about the obvious
large version applies to them most. A follow-up should read each before assuming
it fits.

**That follow-up is R-026, and reading them showed this paragraph is half
wrong.** Sol Odyssey's provider is the same three parts as Cabinet's — its 66
lines are a richer value object the hook never touches — so it converts cleanly.
Only Tempo and Daily Stoic genuinely carry more, and what they carry is one
named thing: a `matchMedia('change')` listener for following the OS while the
preference is `system`. Judging by line count is the exact mistake this item's
own header warns about; see R-026.

The cross-tab listener had **no test anywhere in the repo** before this — six
providers, six copies, zero coverage. `src/shared/theme.test.ts` now covers the
initial load, apply-before-save ordering, an updater function, a `storage` event
on the key, a `storage` event on some other key, and unmount. That, rather than
the line count, is what the promotion bought.

## R-016 — Loom imports four `@fontsource` weight entry points · `modernise` · `done 2026-09-22`

**Impact:** ~16 font files in `dist/` where 4 would do. The only literal
violation of `CLAUDE.md`'s own font rule left in the repo.

Found on the Friday read, 2026-09-18, by auditing every `@fontsource` import
against the rule in `CLAUDE.md`'s deploy-guardrail section.

`src/loom/main.jsx:4-7` imports `@fontsource/cinzel/500.css`, `/600.css`,
`/700.css` and `/900.css` — weight entry points, named in `CLAUDE.md` as exactly
the thing not to do. Each pulls **four** files: a `latin` and a `latin-ext`
subset, each in `.woff2` *and* legacy `.woff`. Sixteen emitted assets for four
weights of a display face used on Loom's headings; the `latin-ext` files alone
are 40 kB. `@fontsource/cinzel/latin-500.css` is the per-subset form and halves
it; dropping the legacy `.woff` too needs a hand-written `@font-face` block, and
`src/yoru/fonts.css` is the worked example of that already in the repo.
Check Loom renders unchanged — Cinzel is latin-only in practice, but confirm no
heading uses a `latin-ext` glyph before removing that subset.

**While in there, correct the rule itself.** `CLAUDE.md` tells you to import
`/wght.css` for a variable family instead of the bare name. For
`@fontsource-variable/*` that is a no-op: `node_modules/@fontsource-variable/inter/index.css`
and `wght.css` reference an identical set of seven subset files, and the package
exposes no per-subset entry point at all. So the fourteen bare-name
`@fontsource-variable/{inter,fraunces,jetbrains-mono,alegreya}` imports across
eleven apps are **not** the violation the rule implies, and the next person to
audit this will waste the morning I did. Say what is actually true: for a
variable family the bare name is the correct import, and latin-only means a
hand-written `@font-face` against `files/*.woff2`.


**Done 2026-09-22 — 16 files and 232 kB become 8 and 104 kB**, via
`src/loom/fonts.css` on Yoru's pattern rather than the per-subset imports this
item and `CLAUDE.md` both recommended. **That recommendation is wrong for Loom,
and the reason is now in `CLAUDE.md`:** fontsource's per-subset files carry no
`unicode-range` — only the bare and weight entry points declare it. Importing
`latin-500.css` and `latin-ext-500.css` together would have made every browser
fetch both files unconditionally: a runtime regression bought with a build-size
win.

Loom needs both subsets. Its own source carries Romanian, and the letters
straddle the boundary — `â` (U+00E2) and `î` (U+00EE) are latin, while `ș`
(U+0219), `ț` (U+021B) and `ă` (U+0103) are latin-ext. Dropping latin-ext would
have fallen back to Georgia mid-word in display text.

So the eight `@font-face` blocks are declared by hand with fontsource's own
ranges, copied from its entry points rather than retyped, **woff2 only** — the
legacy `.woff` twins were exactly half the 232 kB. Verified in a real build: 8
Cinzel files, ranges intact in the emitted CSS, suite green.

**The four weights are unchanged, deliberately.** Which weights Cinzel actually
renders at cannot be settled from the CSS: most `--font-display` rules inherit
their weight, there is no heading reset so `h1`–`h3` are 700, and `--weight-bold`
is 700 from the DS. Dropping one is a visual judgement needing browser evidence,
not a build-size tidy-up.
## R-017 — Loom is 36 source files behind 4 test files · `modernise` · `done 2026-11-09` — every `lib` module with logic is now tested

**Impact:** none visible. Makes the least-covered non-legacy app safe to change.

Found on the Friday read, 2026-09-18. With `src/kettlebell/` handled by R-009,
Loom is the thinnest coverage left: `src/loom/lib/` has tests for `model.js`,
`rhythm.js`, `notion.js` and `notionClient.js`, and **nothing else in the app is
tested at all** — no component has a test, and these `lib` modules have none:

- `store.js` and `useLoom.js` — where the app's state actually lives
- `drafts.js` — unsaved-draft persistence
- `localClient.js` — the demo-mode data path
- `lexicon.js` / `uiStyle.js` — the word and style vocabularies

Start with `store.js` and `drafts.js`, not the render tree — same rule as R-009.
Read [`LOOM.md`](LOOM.md) and [`LOOM_RHYTHM_DESIGN.md`](LOOM_RHYTHM_DESIGN.md)
first; `rhythm.test.js` is the house style to copy. **One module per run** — a
single PR adding tests for six modules is not a ten-minute review.


**`drafts.js` done 2026-09-22 — 17 tests**, following this item's "one module per
run" and `rhythm.test.js`'s house style (the same `localStorage` stub, same shape).

What they pin, beyond the round-trip: the id counter (`Date.now()` base-36 **plus
a sequence** — without the counter two drafts saved in one tick collide and
`updateDraft` patches both), the `Untitled` fallback for a blank or whitespace
name, corrupt or non-array storage reading as "no drafts" rather than throwing on
open, and the whole cast log — settling a draft for one week only, so the offer
returns the next week, which is the entire reason the log is keyed by week rather
than flagged on the draft. Four mutations were run against `drafts.js` and each
was caught.

**`store.js` done 2026-10-28 — 15 tests** (`store.test.js`, same stub). They pin
the rule the file exists for (saved token ⇒ live client, none or whitespace-only ⇒
demo), token trimming, the database id parsed from a pasted URL and reverting to
the built-in one when blank or unparseable, view prefs filling keys an older save
lacks and reading corrupt JSON as defaults, every accessor surviving a throwing
`localStorage`, and `testConnection` probing the typed-but-unsaved values without
saving them (via a stubbed `fetch`). Four mutations run: three caught; the fourth
(`if (id)` → `if (true)` in `setDatabaseId`) is an equivalent mutant, since a stored
empty string reads back as unset.

**`useLoom.js` done 2026-10-30 — 16 tests** (`useLoom.test.jsx`, happy-dom, `store.js`
mocked so the hook runs against a fake client). They pin the optimistic contract:
add shows a pending `tmp-` thread and swaps in the saved one, a failed create rolls
it back, a failed patch reverts to the previous thread, a failed delete restores it,
patch/remove of a still-in-flight temp id never reaches the client, and the flashed
error clears itself after ~4.2s or on `dismissError`. Four mutations run (drop the
roll-back, drop the temp-id guard, drop the revert, never clear the flash); each caught.

One thing for the next person writing a hook test here: `patchThread` and
`removeThread` capture `prev`/`removed` *inside* the `setThreads` updater, which React
runs lazily at render. A fake client that rejects immediately beats that render and
the revert silently does nothing. Real network failures arrive later, so the tests
reject on a later macrotask (`failLater`) — not a hook bug, but worth knowing.

**`localClient.js` done 2026-11-02 — 13 tests** (`localClient.test.js`, same stub). They
pin first-run seeding (once), respecting a stored board over reseeding, a cleared
board staying empty (the `loom_seeded` flag), corrupt stored JSON falling back to the
seed, create ignoring a caller-supplied id, update keeping the id and returning
`null` for an unknown one, remove touching only its thread, `replaceAll` marking the
board seeded, and every method surviving a throwing `localStorage`. Four mutations
run (id overwritten by the patch, the seeded-flag guard dropped, caller id winning on
create, remove inverted); each caught.

**`lexicon.js` done 2026-11-04 — 11 tests** (`lexicon.test.js`, same stub). They pin the
invariant the file's header promises (every key carries both voices, non-empty), `pickLexicon`
returning the same keys for both voices and falling back to `loom` for an unknown voice,
`loadVoice` ignoring a stored non-voice, `saveVoice` coercing to `loom`/`plain`, and both
survive a throwing `localStorage`. Wording itself is deliberately not transcribed, so
rewording a term fails nothing. Three mutations run (drop the stored-value check, drop the
voice fallback, delete one key's `plain`); each caught.

**`uiStyle.js` done 2026-11-09 — 10 tests** (`uiStyle.test.js`, same stub). They pin a stored valid style
winning, an unknown stored value falling to the default (`row`), the pre-coordination
`loom:barstyle` carry-over (and the current key beating it), a throwing `localStorage`
reading as default and saving without throwing. Three mutations run (drop the stored-value
check, drop the legacy branch, change the default); each caught.

**Still untested:** the render tree (components) — out of scope for this item; propose separately if wanted.
---

## R-018 — Sweep for the rest of the date-dependent tests · `modernise` · `done 2026-09-22 — swept clean`

**Impact:** none visible. Stops a repeat of R-013, where the suite went red on a
calendar roll and every daily run idled until someone looked.

R-013's second half, split out because it needs a different instrument than the
obvious one. **The obvious one does not work here**, and that is the finding worth
keeping: injecting a global frozen clock via a setup file produces 50 failures
across 3 files that are all the harness, not the code. `smartParser.test.js:36-49`
builds its expected dates by calling `getYesterday()` at *module load* under the
real clock, then the subject runs under the injected clock — expectation and
subject land on different days. `radar-b/App.test.jsx` has the same shape. Those
tests are correct; a global clock is simply the wrong tool.

So the sweep wants something narrower. The shape to look for is a test that
**asserts on a rendered relative label** (a weekday name, a month abbreviation,
"Today"/"Tomorrow") while its fixture date is **hard-coded** and no clock is
pinned — which in practice means component tests, since every direct `formatDay`
call already passes `now`. Candidates worth reading: Radar-B, Loom, WhereItWent
and Journal all reason about "today".

Already cleared: `src/marquee/` — `Changes`, `WeekStrip` and `App` pass under a
clock six months ahead; `Programme` is frozen as of #75.


**Done 2026-09-22, and the sweep found nothing.** That is a result, not a
shrug — it means R-013 was the only one.

The instrument is now `scripts/clock-shift.mjs`, and it is the piece worth
keeping. This item recorded that a vitest setup file calling `vi.setSystemTime`
produces 50 false failures, because a test that builds its expected dates at
*module load* computes them under the real clock and then runs the subject under
the injected one. Patching `Date` through `--import` happens **before any test
module loads**, so module load and subject see the same day and that whole class
of false failure disappears.

Proven rather than assumed: a probe test asserting the real month passes
unshifted and fails shifted, which is how we know the patch reaches vitest's
worker processes rather than only the parent.

Twelve offsets, all green at 4601 tests: **+1, +2, +3, +4, +5, +6, +7, +9, +30,
+90, +365 and +700 days** — every weekday, several month boundaries and two year
boundaries. 1–9 matters most because that is where R-013 lived, at the 2-to-6-day
window where `formatDay` switches from a bare weekday to the month form.

Re-run it before any release that worries you; the usage line is in the script's
header.
## R-019 — A third, quietly different `notionId` parser, in WhereItWent · `refactor` · `done 2026-09-22 — recorded, not reconciled`

**Impact:** none visible if done right — but read the caveat, because the naive
version *is* a behaviour change.

Found while doing P-001a, 2026-09-21. R-004 names Wanderlist and Journal as the
apps still carrying their own `notionId` copies. There is a **third**:
`extractNotionId` in `src/where-it-went/components/Settings.jsx:79`, used at nine
call sites to normalise the six database-ID fields as they are saved.

It is not the same function under another name. Against
[`src/shared/notionId.ts`](src/shared/notionId.ts)'s `parseNotionId`, it differs
in three ways that all reach storage:

1. **It keeps the dashes** — returns the matched dashed UUID as-is, where the
   shared one strips them and returns the compact 32-char form.
2. **It does not lowercase.**
3. **On no match it returns the whole trimmed input**, where the shared one
   returns `''`. So pasting nonsense into the Token-adjacent DB fields currently
   stores the nonsense, and after a swap would store nothing.

(3) is the one to think about: a stored empty string and a stored bad string
fail differently downstream, and the Notion API is what rejects them either way.
(1) and (2) matter only if anything compares saved config values as strings —
check `notionClient.js` and the config-shape tests before assuming not.

So this is **not** a mechanical re-export like R-005. Either reconcile it
deliberately, with a test pinning each of the three differences, or record it as
an unreconciled overlap the way R-007 does for `haptics` — both are correct
outcomes. Sequence it with R-004 so one PR settles the whole family, or take it
alone; do not do it *inside* R-004 without saying so.

**Done 2026-09-22 — recorded, not reconciled**, and taken alone rather than
inside R-004. Difference (3) turned out to be larger than this item knew.
`App.jsx:147` computes `hasNotionConfig = !!config.token && !!config.transactionsDb`,
so an empty string is not merely a different value downstream — it is the gate
between the configured app and the setup screen. Under `parseNotionId` a paste
that isn't id-shaped would save empty, the app would fall back to unconfigured,
and the text the user typed would disappear from the field on the next render.
A `refactor`-class item does not get to do that.

So `extractNotionId` stays, now exported and commented with the reasoning, and
`Settings.notionId.test.jsx` pins all three differences *against* the shared
parser — each test asserts both functions, so a future swap fails loudly rather
than silently. `CLAUDE.md` and `src/shared/notionId.ts` both say WhereItWent is
a deliberate exception rather than an outstanding promotion.

(1) and (2) were checked as this item asked: nothing compares saved config values
as strings — `notionClient.js` passes them straight into request URLs.

## R-020 — A CSS rule with no declarations, left behind by a heuristic that was abandoned · `refactor` · `done 2026-09-22`

**Impact:** none visible. Six lines of dead CSS and one misleading comment.

Found while doing P-001a, 2026-09-21. `src/where-it-went/index.css:682-686`:

```css
.flair-empty svg[stroke="currentColor"][fill="none"] {
  /* Simple heuristic: if it's a large unstyled SVG in an empty state, float it.
     We don't want to target small icons in buttons. We will target SVGs > 32px height if possible,
     or we can target specific empty state container paths. */
}
```

An empty rule body — it selects every icon in the app under `.flair-empty` and
then does nothing to them, which is why nothing broke. The comment is a design
note in the future tense for work that was then done differently three lines
below (`svg[width="48"]`, `svg[width="64"]`). Delete the rule; if the note is
worth keeping, keep it as a comment attached to the rules that *did* the job.

While in there: those `svg[width="48"]` / `svg[width="64"]` attribute selectors
are the fragile part of that block — they match on a literal attribute value, so
any empty-state icon that moves to a component with a `size` prop silently stops
floating. Worth one sentence in `WHERE_IT_WENT.md` rather than a fix, unless a
cleaner hook (`.empty-state-icon`, already selected two rules above) covers all
four call sites.

**Done 2026-09-22.** The empty rule is gone and the surviving part of its note
moved onto the rules that do the work. The `WHERE_IT_WENT.md` sentence turned
out to need a stronger claim than "worth one sentence" — see R-022, filed
because the fragility this item predicted has already fired.

## R-021 — Root triage, slice 4: two tracked files that are not source · `refactor` · `done 2026-09-22`

**Impact:** none visible. The last two accidental commits at the top of the tree.

Found while doing R-011, 2026-09-22 — both survived slices 1–3 because neither
is a script and neither sits loose at the root.

1. **`test-results/.last-run.json`** — three lines of Playwright state
   (`{"status": "failed", "failedTests": []}`) from a run in 2026-07, committed
   in 9d6a8f7 alongside the Daily Stoic debug scripts R-011 just removed. It is
   the *only* file in that directory. Nothing reads it; Playwright rewrites it
   from scratch on every run. Delete the directory, and add `/test-results/` to
   `.gitignore` under R-002 so the next local Playwright run does not re-add it.
2. **`scratch/test-curation.cjs`** — 2.6 kB simulating Lexi5's parse of a raw
   model response against `src/lexi5/data/words.json`, last touched in d069a2c
   (2026-08-08, *"…and remove mock"*). Judgement call rather than an obvious
   delete: it is a throwaway harness, but it encodes the fallback chain the app
   uses when the JSON array does not parse. **Read `LEXI5.md` and the live
   parser first** — if that logic has no test, the right outcome is a real test
   in `src/lexi5/` and then deleting this, not deleting this alone. `scratch/`
   is already in `eslint.config.js`'s ignores, so nothing has ever linted it.

Once both are gone the repo root is clear and R-002 can close the door behind
it. Same method as R-010 and R-011: check `git log` on a file before deleting,
and say in the PR what each one turned out to be.

**Part 1 done 2026-09-22**, together with R-002 so nothing could re-add the
file between two merges. `test-results/` was the whole directory; `git log`
confirms the tracked `.last-run.json` last changed in 92c7eb9 and nothing
reads it.

**Part 2 done 2026-09-22**, the long way round, because the check said to.
`Settings.test.jsx` covered the happy path — dedupe, case, length — and none of
the three shapes the harness documented. Six tests added for the parse chain
(prose-wrapped array, truncation before the closing bracket, the discard count
in the toast, nothing parseable, everything invalid, a bracketed body that is
not JSON), each one mutation-checked against the code it pins, and *then* the
harness deleted. `scratch/` is now gone entirely; its entry in
`eslint.config.js`'s ignores is left in place for the next one.

Two things the harness turned out to be wrong about, which is the argument
against keeping a file like it as documentation: its comment claimed the
filtering was "exactly as it is in Settings.jsx" while wrapping `JSON.parse` in
a try/catch the app has never had, and it labelled `starr` a hallucination when
it is in the guess list. See R-023 for the behaviour that divergence exposed.

## R-023 — Lexi5 shows the player a V8 parser message when curation returns bad JSON · `qol` · `done 2026-09-22`

**Impact:** one error message, in the one Lexi5 feature that talks to a model
and therefore fails most often. `LEXI5.md` line 153 promises "a readable error
inline in Settings"; this is the case where that promise is not kept.

Found while doing R-021 part 2, 2026-09-22, and pinned by
`Settings.test.jsx` — "surfaces the raw parser message when the bracketed body
is not valid JSON". That test records current behaviour rather than endorsing
it; whoever takes this item should change the test with the code.

`src/lexi5/components/Settings.jsx`: the curation reply is matched for a
bracket span, and `JSON.parse(match[0])` runs **unguarded**. A reply like
`["brave", "crazy",]` — a trailing comma, which models produce — throws, the
outer `catch` assigns `err.message` straight to `curateError`, and the player
reads something like *Unexpected token ']', ..."crazy",]" is not valid JSON*.

The fix the deleted `scratch/test-curation.cjs` harness had already sketched:
wrap the parse, and on failure fall through to the same
`matchAll(/"([a-zA-Z]+)"/g)` sweep that already handles a reply truncated
before its closing bracket. That path is tested and recovers exactly this
shape. Failing that, at minimum replace the message with the wording the
no-bracket branch already uses.

Being `qol`: it changes what the player sees, so it may be **proposed and
worked but never auto-merged**. No screenshots needed beyond the error state
itself — one theme is enough for a line of text, unlike a `visual` item.

**Done 2026-09-22**, promoted by Gabriel rather than auto-merged, which is the
only route a `qol` item has.

The fix is the one sketched above: `JSON.parse(match[0])` is wrapped, and on
failure falls through to the same `matchAll(/"([a-zA-Z]+)"/g)` sweep the
no-bracket branch already used. That sweep moved into a `recoverQuotedWords()`
helper so both paths share the "no words at all" error rather than each
carrying a copy.

What did **not** change: a reply that parses to an empty array still reaches
"AI did not return any valid 5-letter words." rather than the parse error. The
length check lives inside the recovery helper, not after the branch, precisely
so that case keeps its own message.

`Settings.test.jsx`'s pinning test was rewritten with the code, as this item
asked — `["brave", "crazy",]` now curates both words instead of showing a
parser message — and a second test covers the case the recovery must **not**
swallow: a bracketed body that is unparseable *and* holds no quoted words
(`[ 1, 2, 3, ]`) still errors. Both were mutation-checked; removing the
try/catch fails both.

**No screenshots were taken.** The change removes an error state rather than
restyling one, and reproducing it in a browser needs a real API key and an
intercepted response; the two tests show the before and after more precisely
than an image would. Flagging it rather than quietly skipping it, since `qol`
items are supposed to carry them.

## R-025 — `src/shared/audio.ts` is dead, and shadows the chime that isn't · `modernise` · `done 2026-09-22`

**Impact:** none visible today. Prevents a future app adopting the worse of two
functions with the same name.

Found during R-007's documentation sweep, 2026-09-22.
`grep -rn "shared/audio"` over `src/` matches nothing: the module has **zero
importers**. It exports one function, `playChime()`, which takes no arguments and
builds a fixed C5 sine envelope on a module-level `AudioContext`.

The hazard is the name. `src/tempo/lib/sound.js` exports
`playChime(volume = 'normal', variant = 'sitwalk')` — volume-aware, with variants,
and used from `Player.jsx` and `SettingsModal.jsx`. An app reaching for a chime
and finding the one in `src/shared/` would get the poorer of the two and think it
was the shared standard.

Check `git log` on the file before removing it — it was last touched in 92c7eb9
(Silva's share-sheet work), so confirm nothing half-built is waiting on it. If
nothing is, delete it; if Silva does want a chime, the honest move is to promote
**Tempo's** implementation and let this one go. Either way the outcome is one
`playChime` in `src/shared/`, not two functions of that name with different
signatures.

Also worth a glance while in there: it is the one file in `src/shared/` with a
`console.warn` and trailing whitespace, which is its own small signal about where
it came from.


**Done 2026-09-22 — deleted.** The `git log` check this item asked for came back
clean: added in 92c7eb9 (Silva's share-sheet work, 2026-09-02), never referenced
since, and `grep -rni 'chime|audio|sound'` over `src/silva/` and `SILVA.md`
matches nothing at all — so no half-built feature was waiting on it. Tempo's
`playChime(volume, variant)` is untouched and remains the only one.
## R-027 — Four variable font families imported by bare name · `modernise` · `done 2026-11-18` — slices: JetBrains Mono 2026-11-11, Fraunces 2026-11-13, Alegreya 2026-11-16, Inter 2026-11-18

**Impact:** none visible. ~590 kB of `dist/`, charged against Vercel's
Deployment Storage on every push.

Found while doing R-016, 2026-09-22. With Cinzel fixed, these are what is left
of the `@fontsource` rule in `CLAUDE.md`:

| Import | Where | Files in `dist/` |
|---|---|---|
| `@fontsource-variable/inter` | Loom, and three other apps | 7 |
| `@fontsource-variable/alegreya` | Loom | 7 |
| `@fontsource-variable/jetbrains-mono` | — | 5 |
| `@fontsource-variable/fraunces` | — | 3 |

All four are imported by **bare name**, which pulls the family's `index.css` and
therefore every subset it ships — cyrillic, cyrillic-ext, greek, greek-ext,
latin, latin-ext, vietnamese. 22 `.woff2` files, ~590 kB. At runtime this costs
nothing (the ranges are intact, so a browser fetches only what it needs); the
cost is entirely build size.

Unlike Cinzel there is **no legacy `.woff` to drop** — the variable packages are
woff2-only already. So the whole win here is subsetting, which means deciding
per family which subsets an app can actually need. Read R-016's note first: the
per-subset files carry no `unicode-range`, so anything needing more than one
subset wants hand-declared `@font-face` blocks, not two imports.

**Inter is the one to be careful with** — four apps share it, so this is not a
one-app change, and any of them may render user text. Romanian alone needs
latin *and* latin-ext. Cyrillic and greek are the safe removals; vietnamese
probably.

Sequence it after R-016's lesson is settled, and do **one family per run** —
same reason R-008 does.

**Slice 1 done 2026-11-11 — JetBrains Mono.** It had five importers, not zero
(Radar-B, Wanderlist, Tempo, Daily Stoic, Sol Odyssey). All now use
`src/shared/fonts/jetbrains-mono.css`: latin + latin-ext declared by hand with
fontsource's ranges, family name unchanged. `dist/` loses three woff2 files
(cyrillic, greek, vietnamese), ~36 kB; text in those scripts in a monospace
slot now falls back to the system mono. Left: Inter, Alegreya, Fraunces — the
"Where" column above undercounts users (grep before starting each).

**Slice 2 done 2026-11-13 — Fraunces.** Five import sites, not zero: Silva,
Wanderlist, Sol Odyssey (`styles/fonts.css`), Daily Stoic (`main.tsx` and
`styles/fonts.css`). All now use `src/shared/fonts/fraunces.css`: latin +
latin-ext declared by hand, family name unchanged. Bare import emitted three
faces (the wght axis only), so `dist/` loses just the vietnamese file, ~11 kB;
Vietnamese text in a Fraunces slot falls back to the next serif. The Long Listen
already declares its own `LL Fraunces` and was left alone. Left: Inter and
Alegreya (Loom, Radar-B and Marquee import Alegreya).

**Slice 3 done 2026-11-16 — Alegreya.** Three import sites: Loom, Radar-B,
Marquee. All now use `src/shared/fonts/alegreya.css`: latin + latin-ext declared
by hand, upright only (as the bare import was), family name unchanged. `dist/`
loses five woff2 files (cyrillic, cyrillic-ext, greek, greek-ext, vietnamese);
none of the three apps' sources contains Cyrillic, Greek or Vietnamese text
(grepped). The Long Listen declares its own `LL Alegreya` and was left alone.
**Left: Inter only** — Silva, Fit Check, Radar-B, Loom, Cabinet, Wanderlist,
Law of the Day, WhereItWent, Tempo, Marquee, plus `@import`s in Sol Odyssey's and
Daily Stoic's `fonts.css`; any of them may render user text, so decide per app.

**Slice 4 done 2026-11-18 — Inter.** Twelve apps (Silva, Fit Check, Radar-B,
Loom, Cabinet, Wanderlist, Law of the Day, WhereItWent, Tempo, Marquee, plus
Sol Odyssey's and Daily Stoic's `fonts.css`), all now on
`src/shared/fonts/inter.css`: latin + latin-ext declared by hand, wght axis
only as before, family name unchanged. No source file in any of the twelve
contains Cyrillic, Greek or Vietnamese text (grepped); such text typed or
fetched at runtime (e.g. from Notion) would fall back to the system sans.
`dist/` loses the cyrillic, cyrillic-ext, greek, greek-ext and vietnamese woff2
files. R-027 is complete.

## R-028 — Eight of the eleven serverless functions have no test at all · `modernise` · `done 2026-12-09` — every handler now has a test

**Impact:** none visible. But every one of these is a path whose first failure
signal today is a user seeing an error, or — for the two cron targets — nobody
seeing anything.

Found while doing R-008's Anthropic bump, 2026-09-23. Measured by matching each
`api/<name>.js` against an import of it under `api/_tests/`:

| Handler | Test |
|---|---|
| `marquee-scan.js` | yes |
| `wanderlist-remind.js` | yes |
| `generate-law-of-the-day.js` | yes — new, R-008 |
| `clickdeck-pricing.js` | — |
| `clickdeck-studio-search.js` | — |
| `law-of-the-day-content.js` | — |
| `notion-photo-proxy.js` | — |
| `notion-upload.js` | — |
| `notion.js` | — |
| `places.js` | — |
| `steam-search.js` | `mode=hltb` only (folded in from `clickdeck-hltb.js`, 2026-10) |

**`api/notion.js` is the one to take first.** It is the relay five apps reach
through `src/shared/notionClient.ts`, so a single handler carries Loom, Journal,
Wanderlist, Marquee and Radar-B. R-003 gave the *client* half of that call its
first coverage; the server half still has none.

R-008's new test is the worked pattern and is cheap to copy: stub
`globalThis.fetch`, mock the one npm side-effect, drive the handler through the
same `makeRes()` stand-in `wanderlist-remind.test.js` uses. What is worth pinning
is the part a refactor could silently break — the `originAllowed` / `rateLimited`
gate, the method check, and what an upstream error turns into.

**One handler per run**, and **tests go in `api/_tests/`, never beside the
handler** — every `api/*.js` is a Vercel function and the repo is at the cap of
twelve.

**Corrected on the Friday read, 2026-10-23.** #136 deleted
`generate-law-of-the-day.js` and `law-of-the-day-content.js`, so the table above
has two rows for files that no longer exist. It is now **six of nine** untested,
or seven counting `steam-search.js`'s partial coverage. **The worked pattern named
above is gone too**: `api/_tests/generate-law-of-the-day.test.js` was deleted
with its handler. Copy `api/_tests/wanderlist-remind.test.js` instead. It has
the `makeRes()` stand-in, and it is where the stubbed-`fetch` shape lives now.
`api/notion.js` is still the one to take first.

**`api/notion.js` done 2026-11-23** — `api/_tests/notion.test.js`, 17 tests, run
against the real `_shared.js` guards with only `fetch` stubbed: 405, origin 403
(foreign vs localhost vs `*.coneofcold.vercel.app`), the 429 on the 21st call from
one IP, 401 without a token, path/method 400s, string-body parsing, the Bearer and
pinned `Notion-Version` (only the two known versions honoured), GET carrying no
body, status/body passthrough, empty body → `{}`, network failure → 502. Handler
untouched. The item stays open: `clickdeck-pricing`, `clickdeck-studio-search`,
`notion-photo-proxy`, `notion-upload`, `places` and `steam-search` (non-hltb
modes) are still untested — one per run, `notion-upload.js` next since it shares
`_shared.js`.

**`api/notion-upload.js` done 2026-11-26** — `api/_tests/notion-upload.test.js`, 16
tests, real `_shared.js` guards, only `fetch` stubbed: 405, origin 403, the 429 on
the 21st call, 401 without a token, 400 for a missing/short/traversal/array upload
id, 400 on an empty body, 413 above 8 MiB (across chunks; exactly 8 MiB passes),
the multipart re-wrap (URL, Bearer, pinned `2025-09-03`, filename decoded, content
type, bytes joined), default filename and a malformed `x-filename`, status/body
passthrough, empty body → `{}`, network failure → 502. Handler untouched. Still
open: `clickdeck-pricing`, `clickdeck-studio-search`, `notion-photo-proxy`, `places`
and `steam-search` (non-hltb modes) — one per run, `notion-photo-proxy.js` next.

**`api/notion-photo-proxy.js` done 2026-12-01** — `api/_tests/notion-photo-proxy.test.js`,
42 tests, real `_shared.js` guards, only `fetch` stubbed. Gates: 405, origin 403, the
429 on the 21st call, and link-preview gated the same way. Default mode: 400 for a
missing/array/unparseable url, the host allowlist refusing an arbitrary host, plain
http, lookalike and suffix-match hosts and another S3 bucket without fetching; relay
of S3 and `notion-static.com` bytes with the upstream content type (octet-stream
fallback), upstream status passthrough, 413 above 8 MiB (exactly 8 MiB passes), 502
on network failure. Link-preview: 400 for bad urls, non-http(s) and eight private
hosts (including `169.254.169.254`), the UA/Accept/redirect/signal request shape,
parsed OG metadata, an empty preview (200) for an error page, a non-HTML type, an
unreachable host and the 6 s timeout, and the ~300 KB bounded read cancelling the
stream. Each of six hand-made breakages of the handler (anchor, https check, SSRF
check, read bound, timeout, size cap) turned at least one test red. Handler
untouched. Still open: `clickdeck-pricing`, `clickdeck-studio-search`, `places` and
`steam-search` (non-hltb modes) — one per run, `places.js` next.

**`api/places.js` done 2026-12-02**: `api/_tests/places.test.js`, 21 tests, using the real
`_shared.js` guards with only `fetch` and `GOOGLE_PLACES_KEY` stubbed. Gates: 405,
origin 403, the 429 on the 21st call, the 501 `configured:false` fallback with the key
unset, and 400 for an unknown or missing action or an unparseable body. Autocomplete:
the URL, the key in `X-Goog-Api-Key` and never in the URL, the body with and without a
session token, string-body parsing, suggestion mapping (query predictions and ones with
no `placeId` dropped), and Google's error message or a status fallback as a 502.
Details: 400 without a `placeId`, the encoded place path, the field mask and the session
token, the name→address fallback, a Maps search link built from coordinates when Google
sends no `googleMapsUri`, a bare place, and upstream errors as 502. A network failure
becomes a 502 in both actions. Each of five hand-made breakages turned a test red:
origin gate, 501 gate, `encodeURIComponent`, the `placeId` filter and the key header.
Handler untouched. Still open: `clickdeck-pricing`, `clickdeck-studio-search` and
`steam-search` (non-hltb modes), one per run, `clickdeck-pricing.js` next.

**`api/clickdeck-pricing.js` done 2026-12-03**: `api/_tests/clickdeck-pricing.test.js`, 15
tests, real `_shared.js` guards and `_lib` resolvers, with `fetch`, KV and the politeness
delays (fake timers) stubbed. `?status=1`: 403 for a foreign origin, the 429 on the 21st
call, last-run and `kvConfigured` returned without the cron secret. Gates: 501 with the
database id unset, 401 without the secret (Bearer, `?secret=` and `?key=` accepted), `?test`
skipping auth, no `CRON_SECRET` meaning open. Sync: "no games" writes nothing to KV,
Notion pagination followed, one App ID per Steam request, the cents-to-dollars PATCH with
the pinned Notion headers and the summary persisted to KV, a failed Steam call skipped
while the rest go through, a refused PATCH not counted, and a Notion query failure or network
error becoming a 502. Three hand-made breakages (auth check, pagination cursor, KV write)
each turned a test red. Handler untouched. Not covered: the review-recheck and
Coming Soon flip branches inside the loop (their resolvers have their own tests) and the
journal-dramatize pass. Still open: `clickdeck-studio-search` and `steam-search` (non-hltb
modes), one per run, `clickdeck-studio-search.js` next.

**`api/clickdeck-studio-search.js` done 2026-12-05**: `api/_tests/clickdeck-studio-search.test.js`, 23
tests, real `_shared.js` guards and `_lib` resolvers, with `fetch` routed by URL and the
politeness delays (fake timers, pinned clock) stubbed. Gates: 405, origin 403, the 429 on the
21st call, 400 for a missing/empty/non-array studio list or bad JSON, string body parsed.
Search: raw plus quoted term, nameless studios skipped, nothing found means no appdetails call,
a failed search page as empty, dedupe by appid with quoted hits first, `excludeAppIds`, the
15-hit cap, first studio wins an appid. Verification: accent/case/suffix-insensitive developer
match, publisher and `steamDeveloper` alias, a weak containment match refused, non-`game` types
and failed appdetails dropped, the 20-year filter by date and by bare year, Coming Soon never aged
out and "To be announced" as TBA, the candidate's shape (price in dollars, tier, header-image
fallback, review summary), reviews fetched for released games only; a network error as a 502, a
non-OK appdetails call skipped. Four hand-made breakages (origin gate, appid dedupe, 20-year
filter, type filter) each turned a test red. Handler untouched. Still open: `steam-search`
(non-hltb modes), the last one, `steam-search.js` next.

**`api/steam-search.js` done 2026-12-09, which closes the item**: `api/_tests/steam-search.test.js`,
25 tests beside the existing `steam-search-hltb.test.js`, real `_shared.js` guards and
`_lib/clickdeckReviews.js`, with `fetch` routed by URL and the politeness delays (fake timers)
stubbed. Gates: 405, origin 403, the 429 on the 21st call, 400 with no term/appId/appids.
`?term=`: the encoded storesearch URL, the body relayed verbatim as JSON with the upstream
status, an empty body as `{}`, a network failure as a 502. `?appId=`: the `basic,release_date`
filters, header image plus review summary, no review call for a confirmed Coming Soon game but
one when the state is unclear, the CDN cover fallback, a failed review call as a null summary,
a 502. `?appids=`: one request per id with the widened filters, non-positive and non-numeric
ids dropped, 400 when none survive, the merged map with `reviewSummary` on released entries
only, a refused id skipped, the 200 ms wait between requests, a 502. Mode precedence
(appids > appId > term) and `mode=hltb` never touching Steam. Seven hand-made breakages
(origin gate, `encodeURIComponent`, the Coming Soon check, the id filter, the refused-id skip,
the `{}` fallback, the delay) each turned a test red. Handler untouched. All nine handlers
now have a test.

## R-024 — Delete the 41 spent `claude/*` branches · `refactor` · `done 2026-12-27`

**Done 2026-12-27, at Gabriel's word:** `prune-claude-branches.yml` run as a dry run, then with `delete` (run 52163207022). By then 48 branches met the rule (every pull request merged); all 48 were deleted, none refused, and 19 were kept: no pull request, an unmerged one, or on the protect list. Run it again the same way whenever the list grows.

**Impact:** none visible. A branch list someone can read.

The follow-up R-012's audit asked for. It sat under `## Proposed` until Gabriel
had read the table, because a branch whose content did *not* land is work lost
with no obvious trace. **As of the promotion nothing has been deleted yet.**

> **Daily agent: do not take this item.** Skip it and pick the next one. It is
> in the open list because Gabriel is working it by hand, not because it is
> yours. Nothing you can do will make the delete succeed, and burning a morning
> proving that again is the one outcome this note exists to prevent.

**Deletion is blocked from a session here**, and it was tested rather than
assumed. Twice on 2026-09-22: pushing a throwaway branch succeeded both times,
`git push origin --delete` on it failed both times — first as *fatal: the
remote end hung up unexpectedly*, then, more usefully, as **`RPC failed; HTTP
403`** on send-pack. Ordinary pushes and branch creation work; only the delete
403s. The session proxy's own README says a 403 is a policy denial that must be
reported rather than retried or routed around, and the GitHub MCP tools have
`create_branch`, `create_or_update_file` and `delete_file` — no delete-ref.

So this item has two real executors, neither of them an agent in this
environment:

1. **Gabriel, in his own clone**, where his credentials apply — one
   `git push origin --delete` with the list below, or the GitHub UI's branch
   page.
2. **A `workflow_dispatch` job** using `REFACTOR_PAT`, which runs on GitHub's
   runners and never touches this proxy. **This now exists:**
   [`.github/workflows/prune-claude-branches.yml`](.github/workflows/prune-claude-branches.yml).
   Run it from the Actions tab — `dry-run` is the default and prints a table of
   what it would remove; re-run with `delete` once that reads right.

   It deliberately does **not** carry the 41 names from the table below. A
   baked-in list is wrong the moment the next pull request merges, so the rule is
   re-derived every run, and it is the audit's own rule: a branch is spent only
   when it has at least one pull request and **every** one of them merged. No
   pull request means keep — that branch may be the only copy. An unreadable
   answer means keep. `claude/shots`, the three no-merge-base branches and
   `claude/daily-refactoring-agent-*` are refused outright whatever their pull
   requests say. A refused delete fails the run rather than passing quietly.

   The table below therefore stops being the instruction and becomes the record
   of what the audit saw on 2026-09-22.

**Promoted 2026-09-22** at Gabriel's word, after he read the table.

That probe left `claude/prune-probe-delete-me` behind, pointing at `main`'s own
commit. It is harmless, and it is on the list below; it exists because the
delete that should have removed it is the thing that does not work.

### Disposable — the content is in `main` (41 branches)

| Branch (`claude/` prefix dropped) | Why it is spent |
|---|---|
| `apollo111-and-venue-notes-fix` | merged via #44 |
| `badge-links-main` | merged via #78 |
| `badges-pin-main` | merged via #77 |
| `bucharest-event-discovery-6zeadz` | merged via #22 |
| `cabinet-webapk-minting-dnb8x2` | merged via #24 |
| `cinema-europa-teatrul-metropolis-l86rd6` | merged via #31, #32, #38, #39, #40 |
| `daily-refactoring-agent-kf8sqm` | merged via #60, #61, #62, #66 |
| `daily-stogie-lite-td0ujl` | merged via #45, #46 |
| `fit-check-recommendation-audit-plda82` | merged via #9 |
| `fix-r013-clock` | merged via #75 |
| `free-tier-optimization-qx8xau` | merged via #50, #51 |
| `gate-counts-outcomes` | merged via #80 |
| `interleave-backlog` | merged via #69 |
| `latest-card-normal-size` | merged via #76 |
| `lexi5-wake-lock-word-list-i3hjg4` | merged via #6 |
| `marquee-bot-check-issue-n7i6dl` | merged via #63, #64 |
| `marquee-filter-cascade-rebuild` | merged via #35 |
| `marquee-filter-scroll-breadcrumb` | merged via #34 |
| `marquee-filters-full-menu` | merged via #33 |
| `marquee-metropolis-prices` | merged via #37 |
| `marquee-read-through-bad-status` | merged via #36 |
| `next-app-recommendation-pr9fpj` | merged via #16 |
| `production-ci-failure-tczeu8` | merged via #25 |
| `promote-p002-backlog` | merged via #67 |
| `prune-refactor-branches` | merged via #72 |
| `radar-b-wanderlist-opwy25` | merged via #26, #27, #28, #29, #30, #56, #57, #58 |
| `raise-turn-limit` | merged via #71 |
| `recital-cameral-marquee-display-y9688r` | merged via #52, #53, #54, #55 |
| `rhythm-last-7-days-view-2v3rkg` | merged via #4 |
| `silva-audit-enhancement-62n9ko` | merged via #17, #19, #20 |
| `silva-link-sharing-audit-fyp1wd` | no PR; tree identical to main |
| `silva-link-title-prefill-qhojwq` | merged via #21 |
| `silva-walk-and-intake-62n9ko` | merged via #18 |
| `split-p001-slices` | merged via #68 |
| `tag-presentation-audit-8w6ucd` | merged via #42, #43 |
| `tickets-on-sale-discrepancy-osqpkx` | merged via #47, #48 |
| `wanderlist-dedupe-fix` | merged via #41 |
| `whereitwent-ai-transactions-1flz78` | merged via #10, #11, #12, #13, #14, #15 |
| `yoru-atmosphere-settings-bug-xfapr2` | merged via #7, #8 |
| `yoru-sound-stage-realism-m0909s` | merged via #49 |
| `prune-probe-delete-me` | the deletion probe above; points at `main` |

`daily-refactoring-agent-kf8sqm` is on that list because every one of its PRs
merged — but it is also the branch this repo's session instructions nominate for
development work. Delete it last, or re-cut it from `main`.

### Not disposable — read before touching (4 branches)

- **`shots`** — **never delete.** The screenshot branch P-001 and P-002 write
  their before/after images to, deliberately never merged, which is why it reads
  as 1,479 files of pure deletion against `main`. It is doing its job.
- **`click-deck-audit-refactor-g3o8hy`** (no PR),
  **`loom-app-design-as6ftd`** (PR #3, closed unmerged) and
  **`vercel-ci-failures-9wo5yq`** (PR #5, closed unmerged) — all three **share
  no commit at all with `main`**. `git merge-base` returns nothing, so R-012's
  prescribed `git diff main...<branch>` cannot run on them, and a naive reading
  of `git log main..<branch>` reports 413–658 "unmerged" commits that are
  nothing of the sort. They are snapshots of a history line that predates the
  one `main` is on.

  Their subject matter — Loom's SCUMM themes and Notion default database, Click
  Deck's audit, a WhereItWent test-copy fix — is all in `main` today, so the work
  almost certainly landed by another route. "Almost certainly" is why they are
  not on the list above: confirming it means reading three old trees, which is a
  separate afternoon rather than a line in a table.

## R-030 — Four apps hand-write the storage triple `src/shared/storage.ts` already is · `refactor` · `done 2026-12-14` (Cabinet, Tempo, Yoru and Law of the Day)

**Impact:** none visible. Four private copies of the same six lines become three
one-line wrappers each.

Found on the Friday read, 2026-09-25, while checking R-029's reach. Cabinet,
Tempo, Yoru and Law of the Day each open their own `lib/storage.js` with a
private `read(key, fallback)` / `write(key, value)` / `remove(key)` triple that
is character-for-character the body of `readJson` / `writeJson` / `removeJson`,
down to the `// private browsing / quota exceeded — persistence is a
nice-to-have, skip silently` comment:

| File | Lines | Key prefix | Public exports |
|---|---|---|---|
| `src/cabinet/lib/storage.js` | 71 | `cabinet:` | 9 |
| `src/tempo/lib/storage.js` | 81 | `tempo:` | 11 |
| `src/yoru/lib/storage.js` | 226 | `yoru:` | 10 |
| `src/law-of-the-day/lib/storage.js` | 93 | `lawofday:` | 16 |

`src/cabinet/lib/storage.js`'s own header says *"Same read/write shape as Tempo's
storage"* — the duplication is acknowledged in the code. Tempo's says the copy is
kept *"per the repo's per-app convention for small pure utils"*, and **there is no
such convention**: `CLAUDE.md` says the opposite in as many words — "Promoted here
once a second app needed them — **extend these rather than copying an app's local
copy**". That sentence needs deleting along with the copy.

**This is the R-004 shape, not the `haptics` shape.** Unlike `haptics` (a named
intent versus a raw vibrate pattern, genuinely different APIs), these four take
the same arguments and mean the same thing. The only structural difference is that
the private helpers take a key *suffix* and prepend `PREFIX`, where the shared
ones take a whole key. So each app's three private functions collapse to
`const read = (k, fb) => readJson(PREFIX + k, fb)` and the app's own 9–16 public
exports (`loadOrder`, `loadModeConfig`, `loadSeason`, …) are untouched. Yoru's 226
lines are mostly its mixer vocabulary, not storage.

**Two real behavioural differences, and one of them bites** — so this is not a
blind `git mv`:

1. **A stored literal `null`.** The shared `readJson` returns `parsed ?? fallback`,
   so `'null'` in storage reads as the *fallback*. The private `read` returns
   `raw ? JSON.parse(raw) : fallback`, and `'null'` is a truthy string, so it
   returns **`null`**. Verified in node. Any of these apps that persists a
   deliberate `null` — `loadOrder()` returns `read('order', null)`, so the two
   agree there by luck — changes answer. Check each key before converting.
2. **`writeJson` returns a boolean**; the private `write` returns nothing. Adopting
   the shared one is strictly more information and no caller reads it today.

**None of the four apps has a storage test** (`ls src/{cabinet,tempo,yoru,law-of-the-day}/lib/*.test.*`
— no `storage.test.js` anywhere), so the existing suite will *not* prove this move
the way R-004's did. That is the main cost of the item: each conversion needs its
own test first. **One app per run**, and take Cabinet first — it is the smallest
and its header already admits the copy.

**Cabinet done 2026-12-05**: `src/cabinet/lib/storage.test.js` (8 tests: defaults,
round trips under `cabinet:`, the opened-stats count, corrupt JSON, a throwing
`setItem`/`getItem`) written first and green against the old copy, then
`read`/`write` became one-line wrappers over `readJson`/`writeJson`; the same 8 stay
green. The `'null'` difference does not bite here: no Cabinet key ever stores a
literal `null` (`order` is only saved as an array). Still open: Yoru and Law of
the Day, one per run, **Yoru next**.

**Tempo done 2026-12-10**: `src/tempo/lib/storage.test.js` (9 tests: fallbacks,
round trips under `tempo:`, the array-only `order`, active-session clear, routines,
opened stats, corrupt JSON, throwing `setItem`/`removeItem`/`getItem`) written first
and green against the old copy, then `read`/`write`/`remove` became one-line wrappers
over the shared triple; the same 9 stay green. The `'null'` difference does not bite:
every Tempo key that can hold a stored `null` (`order`, `active`, `routines`,
`activeRoutine`) has a `null` fallback, and the keys with a non-null fallback
(`config:*`, `preferences`, `lastOpened`) are never saved as `null`. The false
"per-app convention" note went with the copy.

**Yoru done 2026-12-13**: `src/yoru/lib/storage.test.js` (9 tests: defaults and the
persisted migration, round trip under `yoru:settings`, an old-curve mix reset, corrupt
JSON, the same-night session rule, a non-object `active`, throwing
`setItem`/`removeItem`/`getItem`) written first and green against the old copy, then
`read`/`write`/`remove` became one-line wrappers over the shared triple; the same 9 stay
green. The `'null'` difference does not bite: Yoru has two keys, `settings` (fallback is
an object, never saved as `null`) and `active` (fallback `null`). Law of the Day is the last.

**Law of the Day done 2026-12-14**: `src/law-of-the-day/lib/storage.test.js` (7 tests:
every key's fallback, round trips under `lawofday:`, a saved streak of 0, the one-entry
fresh-scenario cache, corrupt JSON, throwing `setItem`/`getItem`) written first and
green against the old copy, then `read`/`write` became one-line wrappers over the shared
`readJson`/`writeJson`; the same 7 stay green. The `'null'` difference does not bite: the
keys with a `null` fallback (`season`, `lastShownDate`, `lastAnsweredDate`, `fresh`) are
never saved as `null`, and the others (`streak`, `bestStreak`, `history`, `difficulty`,
`seasonsCompleted`, `anthropicKey`) have non-null fallbacks and are never saved as `null`.
All four apps are now on the shared triple.

## R-031 — `formatRelativeTime` is byte-identical in Cabinet and Tempo · `refactor` · `dropped 2026-12-04` — duplication nobody would notice: two 12-line copies, each with its own passing test, and neither can lose data

**Impact:** none visible. The cleanest duplicate in the repo: twelve lines and a
27-line test file, twice.

Found on the Friday read, 2026-09-25. `src/cabinet/lib/relativeTime.js` and
`src/tempo/lib/relativeTime.js` are the same function character for character
(comments aside), and `src/cabinet/lib/relativeTime.test.js` and
`src/tempo/lib/relativeTime.test.js` are both 27 lines of the same assertions.
One importer each — `src/cabinet/components/AppTile.jsx` and
`src/tempo/components/ModePicker.jsx` — both rendering a "last opened" line.

This is the R-004 pattern with nothing in the way: promote to
`src/shared/relativeTime.ts`, leave both app paths as thin re-exports, and **both
apps' existing tests prove the move** — which is exactly what R-030 above cannot
offer. It is the smaller and safer of the two, so it is the better warm-up.

`now` is already an injectable second parameter defaulting to `Date.now()`, so
there is no R-013-shaped clock hazard here. Add the `src/shared/` clause to
`CLAUDE.md` when it lands.

**Tempo's copy carries the same false convention note as R-030's** — *"kept as a
separate local copy, not shared, per the repo's per-app convention for small pure
utils"*. Delete it rather than move it; whichever of these two items lands first
should take the sentence out of `CLAUDE.md`'s way for the other.

**One more of the same family, recorded rather than filed** — `useHashRoute` is
duplicated in `src/sol-odyssey/lib/useHashRoute.ts` (31 lines) and
`src/daily-stoic/lib/useHashRoute.ts` (33), differing only in the
service-worker message type it listens for (`sol-odyssey:navigate` vs
`daily-stoic:navigate`) and its doc comment. It would promote as
`useHashRoute(navigateMessageType)`. Not filed as its own item because **neither
copy has a test in either app** — `grep -rln useHashRoute --include='*.test.*'`
is empty — so it is a promotion *and* first coverage for the thing that routes
two apps, which is a bigger morning than this item. Written down here so the
evidence survives; promote it to a real item if it is wanted.

## R-032 — `src/ds/index.ts` omits four components that four apps import past it · `refactor` · `done 2026-12-10`

**Impact:** none visible. Makes the design system's documented front door tell the
truth.

Found on the Friday read, 2026-09-25. `src/ds/index.ts` opens with *"Public entry
for the design system. Consumers import from here"*, and mostly they do — **88
import sites** use the barrel (`from '../../ds'`). But **73 sites reach past it**
to `ds/components/<X>`, and for four components that is not a style preference,
it is the only option, because the barrel does not export them at all:

| Component | In `index.ts` | Importers | Apps |
|---|---|---|---|
| `SelectField` | no | 8 | WhereItWent, Lexi5, Marquee, KeyPath |
| `FormError` | no | 6 | WhereItWent |
| `ModalFooter` | no | 5 | WhereItWent |
| `FormField` | no | 2 | WhereItWent |

So the barrel exports all fourteen of the components an app *could* reach either
way and none of the four it *must* reach around. A new app following
`src/ds/README.md` and importing from `'../../ds'` finds no select field and
concludes the DS has none.

The fix is four `export` lines plus their prop types, in the shape the existing
entries use. Whether to then convert the deep-path call sites is a separate
question and probably a no — 73 rewrites is not a ten-minute review, and mixed
styles are not a defect once both work. **Add the exports, leave the call sites,
and say so on the PR.** Behaviour-preserving: nothing currently importing these
changes path.

**Done 2026-12-10**: four exports plus prop types added to `index.ts`; the 73 deep-path call sites are deliberately left alone.

Check `src/ds/boundary.test.js` still passes unchanged — it enforces the one-way
DS → new-apps rule and a new export must not give a legacy app a new way in.

## R-033 — The DS confirm/alert dialogs have no test, in five apps that delete things with them · `modernise` · `done 2026-12-15`

**Done 2026-12-15:** `src/ds/components/Dialogs.test.tsx` (11 tests) pins `ConfirmModal` (confirm and cancel each fire only their own callback, Escape cancels, primary by default and danger when asked), `PromptModal` (confirm disabled until the exact phrase; cancel clears the field; always danger) and `AlertModal`. The other three components went to R-065.

**Impact:** none visible. Coverage under the component that asks "are you sure?"
before something is destroyed.

Found on the Friday read, 2026-09-25. `src/ds/components/Dialogs.tsx` (119 lines,
`ConfirmModal` / `PromptModal` / `AlertModal`) has **no test file**, and it is
reached from **48 call sites in five apps** — WhereItWent 22, Silva 13, Lexi5 6,
Fit Check 5, Marquee 2. `src/ds/components/Modal.test.tsx` mentions `ConfirmModal`
exactly once, in a comment, and never imports it.

`ConfirmModal` takes `variant: 'primary' | 'danger'` and an `onConfirm` /
`onCancel` pair, and it is what stands between a tap and a deleted transaction,
specimen or garment. The failure worth pinning is not a crash — it is
`onConfirm` firing on the cancel path, or `variant="danger"` silently rendering as
primary after a `Button` change, neither of which any current test would catch.

Three other DS components have no test either, and they are — not coincidentally
— three of R-032's four: `FormError`, `FormField`, `SelectField`. `SelectField`
has eight importers across four apps. Every other component under
`src/ds/components/` has one.

**Take `Dialogs.tsx` first**, as the item title says; the other three are a
follow-up run, not this one. `src/ds/components/Modal.test.tsx` is the house style
to copy — it already renders a nested dialog, so the harness is there.

## R-034 — Lexi5's Settings test mocks the theme picker away entirely · `modernise` · `done 2026-12-17`

**Done 2026-12-17:** the mock now renders each `options[]` entry; four tests pin the three values and order, `null` shown as System, light/dark stored as strings, and `system` stored as `null`.

**Impact:** none visible. Closes a gap where the app's only theme control could
lose an option, or stop mapping `system` to `null`, with the suite still green.

Noticed while doing P-001b on 2026-09-30.
`src/lexi5/components/Settings.test.jsx:14` replaces DS's `SegmentedControl`
with a bare `<select>` that reads `value` and `onChange` and **drops `options`
on the floor**. So nothing in 5,000-odd tests asserts that the theme picker
offers three choices, that their values are `system` / `light` / `dark`, or —
the load-bearing one — that `onChange` stores `null` rather than the string
`'system'` (`Settings.jsx:299`). `config.ts`'s effect branches on
`config.theme ? config.theme === 'dark' : query.matches`, so a falsy value is
what makes the app follow the OS. Were that mapping ever to regress to the
string `'system'`, it would be truthy and not `'dark'` — the app would pin
itself to light for anyone on the System setting, and the suite would stay
green.

The mock is right to exist — this test is about the settings panel, not about
DS's control. The fix is to make it forward what it is given: render each
`options[]` entry as an `<option value>` with a `data-testid`, then add one test
that picks each of the three and asserts the resulting `updateConfig` call.
Roughly a dozen lines, no production code touched.

## R-035 — The service-worker `PROD` guard is a hard rule with no test · `modernise` · `done 2026-12-19`

**Done 2026-12-19:** `scripts/pwa-scope.test.js` now fails for any `src/` registration whose nearest preceding `if (` lacks `import.meta.env.PROD`; the `public/touch-grass*.html` pages are exempt by path. Mutation-checked by dropping the guard from `src/yoru/main.jsx`.

**Impact:** none visible. Turns a broken dev server, which is how you find out
today, into a red suite.

Found on the Friday read, 2026-10-02. `CLAUDE.md` ("Service workers & dev") and
the daily-refactor skill both make it a hard rule that every service-worker
registration is gated on `import.meta.env.PROD`, because a cache-first worker
under `vite dev` serves the first-cached copy of every unhashed URL forever.
Commit 593ea15 added the guard everywhere. **Nothing checks it stays.** All 19
`src/*/main.{jsx,tsx}` entries are guarded today, checked by hand on this read.
A twentieth app that copies a registration snippet from anywhere but a sibling's
`main` would go unnoticed until someone's localhost went stale.

`scripts/pwa-scope.test.js` already collects every `serviceWorker.register(…)`
call in `src/` (its `calls` array, with `where`) to check scopes. Extend it:
for each call under `src/`, assert the source text before it contains an
`import.meta.env.PROD` condition. A regex over the enclosing `if (…)` is enough.
The house pattern is `if (import.meta.env.PROD && 'serviceWorker' in navigator)`.
Mutation-check by dropping the guard from one `main` file.

**Scope it to `src/` only.** The three `public/touch-grass*.html` pages also
register `/sw.js`, but Vite serves them untransformed and there is no
`import.meta.env` there to test. Exempt them by path and say why in a comment.

One trap when checking this by hand. Six entries (Journal, Yoru, Silva, Sol
Odyssey, Fit Check, WhereItWent) write `navigator.serviceWorker` and `.register(`
on separate lines, so a line-based `grep` for the call misses them. The test's
own regex uses `\s*`, which crosses the newline, and finds all 19 (checked with
node on this read). The guard check therefore needs to look back across lines
too, not just at the register call's own line.

## R-036 — `src/shared/useWakeLock.ts` has no test, in four apps that keep a screen on with it · `modernise` · `done 2026-12-20`

**Done 2026-12-20:** `src/shared/useWakeLock.test.ts` (11 tests) pins request/no-request, release on unmount and on `active` false, re-acquire on visibility after an OS drop, the late-sentinel race, listener removal and a rejected request. Mutation-checked: removing the `cancelled` early-release, and the `release` listener, each fail one test.

**Impact:** none visible. Coverage under the hook whose whole job is a promise
the suite never checks: it re-takes the lock after the OS drops it, and it never
throws.

Found on the Friday read, 2026-10-02. Same shape as R-029 was for `storage.ts`.
The hook is reached from five call sites in four apps: Tempo's `Player.jsx` and
Yoru's `Session.jsx` (through their re-exports), Lexi5's `App.jsx`, and
KeyPath's `App.tsx` and `app/Shell.tsx`. The only assertion anywhere is
`src/keypath/App.test.tsx:12`, which checks that `request('screen')` was called
once on mount. Nothing covers the 54 lines' actual logic:

- **re-acquiring on `visibilitychange`** after the sentinel fires `release`.
  This is what keeps Tempo's timer screen awake after a notification shade, and
  it hangs on the `sentinelRef.current === sentinel` check at line 30;
- **the `cancelled` race**: a `request()` that resolves *after* unmount or after
  `active` goes false must release the sentinel it got, not keep it;
- releasing on unmount and when `active` flips false, and removing the
  `visibilitychange` listener;
- no request at all while `active` is false, or with no `navigator.wakeLock`;
- a rejected `request()` (denied, or a hidden tab) degrading silently.

Write `src/shared/useWakeLock.test.ts` with a fake `navigator.wakeLock` whose
sentinel is an `EventTarget` with a `release` spy. `src/shared/theme.test.ts`'s
`useSystemThemeFollow` block is the house style for a listener-lifecycle hook.
Mutation-check: remove the `cancelled` early-release and the `release` listener,
one at a time, and each should go red.

`src/shared/mediaSession.js` (Tempo, Yoru) is untested too. It is a follow-up
run, not this one.

## R-037 — Six apps still hand-write the Anthropic request `src/shared/anthropic.ts` was promoted to replace · `refactor` · `done 2026-12-27`

**Done so far:** Fit Check (2026-12-21): `suggestTags` calls `requestAnthropic`; a new test pins its URL, four headers, method and abort signal. **Lexi5 (2026-12-22):** `Settings.jsx` calls `requestAnthropic` with the proxy `endpoint`; a new test pins its URL, four headers, method and abort signal. **WhereItWent (2026-12-23):** `callClaude` in `lib/aiParser.js` calls `requestAnthropic`; a new test pins its URL, four headers, method and abort signal. **Sol Odyssey (2026-12-24):** `requestCompanionReflection` in `lib/companion.ts` calls `requestAnthropic`, and its local `ANTHROPIC_ENDPOINT` const is gone; the existing test now pins the method and all four headers (it already pinned the URL). The table's second Sol Odyssey site (`:172`) no longer exists: the file has had one request site for some time, and nothing else in `src/sol-odyssey` names the endpoint. **Daily Stoic (2026-12-26):** `requestMentor` in `lib/mentor.ts` calls `requestAnthropic` (key trimmed first, `fetchImpl` passed through), and its local `ANTHROPIC_ENDPOINT` const is gone; the existing test now also pins the method and the version and content-type headers. The table's second Daily Stoic site (`:389`) no longer exists: `mentor.ts` has one request site. **Touch Grass (2026-12-27), the last:** `fetchDiscovery` in `engine.js` and `fetchThreshold` in `DeparturePanel.jsx` call `requestAnthropic`; the new `anthropicRequest.test.js` pins URL, method, four headers and the abort signal for both. `anthropic.ts`'s header now says all the apps use it. **Item finished.**

**Impact:** none visible. Nine copies of the endpoint and four headers become
one. The next `anthropic-version` change is one line instead of ten.

Found on the Friday read, 2026-10-02. `src/shared/anthropic.ts`'s header says
it was *"promoted from six apps hand-rolling this fetch call: fit-check/lib/tagging,
lexi5, where-it-went/lib/aiParser, sol-odyssey/lib/companion,
daily-stoic/lib/mentor, touch-grass/engine"*. Those six import its model ids and
`extractAnthropicText`, but **every one still writes the request out itself**.
Only Silva and KeyPath call `requestAnthropic`. The nine hand-written sites:

| File | Sites | Endpoint |
|---|---|---|
| `src/fit-check/lib/tagging.ts:183` | 1 | literal URL |
| `src/lexi5/components/Settings.jsx:120` | 1 | `/api/anthropic-proxy/v1/messages` |
| `src/where-it-went/lib/aiParser.js:26` | 1 | literal URL |
| `src/sol-odyssey/lib/companion.ts:145, :172` | 2 | local `ANTHROPIC_ENDPOINT` const |
| `src/daily-stoic/lib/mentor.ts:355, :389` | 2 | local `ANTHROPIC_ENDPOINT` const |
| `src/touch-grass/engine.js:205`, `DeparturePanel.jsx:100` | 2 | literal URL |

**All nine send exactly the four headers `anthropicHeaders()` builds**, checked
site by site. The only difference is Daily Stoic passing `apiKey.trim()`, which
it keeps by trimming before the call. `requestAnthropic` already takes
`endpoint`, `signal` and `fetchImpl` options, and its doc comment names Lexi5's
proxy as the reason `endpoint` exists. So each conversion is
`requestAnthropic(key, body, { endpoint?, signal, fetchImpl })`, and each app
keeps its own timeout, status handling and parsing, as the shared header says
it should.

**One app per run.** Start with Fit Check (one site, strict TS). Daily Stoic and
Sol Odyssey inject `fetchImpl` in their tests, so their suites prove the move
directly. For the others, check whether a test asserts the fetch's URL and
headers before relying on it. If none does, add that assertion first. Touch
Grass is legacy, but it already imports from `src/shared/anthropic`, and that
boundary only covers `src/ds/`. Sol Odyssey has its own `CLAUDE.md`, so read it
first. Delete each local `ANTHROPIC_ENDPOINT` const as its app converts. When
the last one lands, correct `anthropic.ts`'s header, which today claims the
promotion already happened.

## R-038 — `CLAUDE.md`'s `src/shared/` section undercounts who uses what · `modernise` · `done 2026-10-25 — lists removed, not corrected`

**Done 2026-10-25, by removal.** The section moved to
[`src/shared/CLAUDE.md`](src/shared/CLAUDE.md), and its "used by" lists were then
dropped rather than corrected: they drifted every time an app adopted a module, and
a grep answers the question exactly. The file keeps only what a grep can't tell
you: the apps that deliberately keep their own version, and why. The `models.js`
wording this item flagged now says apps reach the ids through `anthropic.ts`. The
table below is kept as the record of the drift.

**Impact:** none visible. Fixes the section whose only job is telling the next
session what already exists, and who would break if it changed.

Found on the Friday read, 2026-10-02, by matching each module against its real
importers. R-007 made the module *list* complete. The "used by" clauses have
drifted since, always the same way: a newer app (mostly KeyPath and Fit Check)
started importing, and the prose never heard.

| Module | `CLAUDE.md` says | Actually (non-test importers) |
|---|---|---|
| `anthropic.ts` | "Used by Silva and KeyPath" | **eight apps**: those two call `requestAnthropic`, and Daily Stoic, Fit Check, Lexi5, Sol Odyssey, Touch Grass and WhereItWent import ids / `extractAnthropicText` (see R-037) |
| `models.js` | "Every app that calls Claude imports from it" | only `api/generate-law-of-the-day.js` imports it directly. Every app reaches it through `anthropic.ts`'s re-export |
| `useWakeLock.ts` | Tempo, Yoru re-export; Lexi5 direct | also **KeyPath**, directly, in `App.tsx` and `app/Shell.tsx` |
| `haptics.ts` | Daily Stoic and Silva | also **KeyPath** (`app/celebrate/celebrate.ts`) |
| `photo.ts` | Wanderlist and Journal re-export | also **Silva** and **Fit Check**, directly |
| `weather.ts` | Touch Grass wraps it | also **Fit Check** (`lib/useWeather.ts` plus four type imports) |
| `notionId.ts` | Loom, Wanderlist, Journal re-export | also **Marquee**, **Radar-B** and **Fit Check**, directly |
| `storage.ts` | WhereItWent re-exports it | seven apps (R-029 counted them) |

The `models.js` row matters most. `models.test.js` is how a stray model id gets
caught, and a reader trusting "every app imports from it" would look for imports
that are not there. Reword it to say apps reach the ids through `anthropic.ts`.

Do not change any code in this run. Do not fold R-037's correction to
`anthropic.ts`'s header in here either. That header becomes true only when
R-037 finishes, so leave it to R-037's last slice. Re-run the importer check
before writing, since R-037 slices may have landed first:
`grep -rnE "shared/<module>" src api` minus `src/shared/` and `.test.`.

**Also, from the Friday read, 2026-10-09:** The Long Listen (#128) has arrived
since this table was written, and three more clauses miss it.
`useSystemThemeFollow` is said to be used by "all three apps that follow the OS"
(Law of the Day, Tempo, Daily Stoic), but `src/long-listen/app/services.tsx:94`
makes four. Its repaint is `applyTheme('system')`, the Law-of-the-Day shape.
`notionClient.ts`'s "Loom, Journal, Wanderlist, Marquee and Radar-B all use it"
leaves out `src/long-listen/notion/mirror.ts:6`. And `storage.ts` gains
`src/long-listen/app/settings.ts`. Fold these into the same pass.

## R-039 — Turn ESLint 10's two new recommended rules back on · `refactor` · `done 2026-12-27`

**Done 2026-12-27, in one pass rather than one app per run:** by then only 25 hits were left, each a one- or two-token edit. Dead initial values (`let x = default` overwritten on every path) became `let x`; the 8 caught-and-rethrown errors got `{ cause }`. The two `'off'` lines and their comment are gone from `eslint.config.js`.

*Renumbered and moved on the Friday read, 2026-10-09.* R-008's eslint run (#126)
filed this as **R-036**, an id #120 had already given to the `useWakeLock` test
item, and appended it after `## Proposed`, where no run would ever take it. A
`refactor` item belongs in the main list (the skill's step 8), and two items
sharing an id would let one PR's `Backlog-Item: R-036` line appear to claim
both. The text below is unchanged.

**Impact:** none visible. Lint catches two more classes of mistake again.

Left off by R-008's eslint bump (`eslint.config.js`): `no-useless-assignment` (11
hits) and `preserve-caught-error` (6). Locations: `src/daily-stoic/Journal.tsx`,
`src/lexi5/lib/dictionaries.js:100`, `src/silva/lib/indexer.ts:76`,
`src/sol-odyssey/lib/notion.ts:545`, `src/sol-odyssey/lib/settings.ts:104`,
`src/where-it-went/lib/aiParser.js` and a few more — run `npx eslint .` with the
two `'off'` lines removed for the full list. Do it one app per run; sol-odyssey has
its own CLAUDE.md. Attaching a `cause` is behaviour-preserving for callers that read
`.message`, but check each catch site first.

## R-040 — `src/shared/mediaSession.js` has no test, in the two apps that keep running with the screen locked · `modernise` · `done 2026-12-28`

**Impact:** none visible. Puts tests under the hook that keeps Tempo's
lock-screen controls and Yoru's soundscape alive once the phone sleeps. Today a
regression there shows up only when a night's audio cuts out.

Found on the Friday read, 2026-10-09. R-036 flagged this as "a follow-up run,
not this one", and nobody had filed it. `useMediaSession` (70 lines) is reached
from `src/tempo/components/Player.jsx:53` (via the `src/tempo/lib/mediaSession.js`
re-export) and `src/yoru/components/Session.jsx:127`. `grep -rln mediaSession
--include='*.test.*' src` is empty: no test mentions it, not even as a mock.

Worth pinning:

- with `active` true, the shared silent `Audio` is created once (`loop = true`)
  and `play()`ed, and a rejected `play()` (autoplay blocked) is swallowed;
- each of the five actions is set to the handler given, or to `null` when left
  out (the comment's "the OS hides that control rather than showing a dead
  button"), and all five are reset to `null` with the audio paused on cleanup
  and when `active` flips false;
- `status` maps to `playbackState`: `running` → `playing`, `paused` → `paused`,
  anything else → `none`;
- with no `navigator.mediaSession`, or no `MediaMetadata`, nothing throws.

**One thing to record, not fix.** The header says *"any failure … degrades
silently"*, but the five `setActionHandler` calls aren't wrapped. Per the spec a
browser throws a `TypeError` for an action name it doesn't know, and `stop` is
newer than the other four. A throw inside the effect would take the player down
with it. That doesn't affect the owner's Chrome on Android. Guarding it would
change behaviour, so the test run should pin what happens today and leave a
note. If it's wanted, it is a `qol` proposal of its own.

**Done 2026-12-28:** `mediaSession.test.js` already held the WAV and hold-audio cases (#354); this run added the action handlers (given / `null` / reset on cleanup and on `active` false), the `status` → `playbackState` map, metadata, no-`mediaSession`, a refused `play()` and the once-only looping audio. The throwing `stop` is deliberately not pinned: P-005 changes it.

Write `src/shared/mediaSession.test.js` with a fake `navigator.mediaSession`
(a `setActionHandler` spy, writable `metadata` / `playbackState`) and a stubbed
global `Audio`. Reset the module between tests (`vi.resetModules()`), since
`sharedAudio` is module state. `src/shared/theme.test.ts` is the house style for
a hook test.

## P-005 — An unknown media-session action can take Tempo's or Yoru's player down · `qol` · `done 2026-12-28`

Approved 2026-11-24, placed straight after R-040, whose test it extends.

**Impact:** on a browser that does not know the `stop` action, the lock-screen
controls stay up without it instead of the player throwing. On the owner's
Chrome on Android, nothing changes.

R-040 flagged this and said that *"if it's wanted, it is a `qol` proposal of its
own"*. Proposed on the Friday read, 2026-11-06. `src/shared/mediaSession.js:45-56`
calls `navigator.mediaSession.setActionHandler` ten times (five to set, five to
clear), and none of the calls is wrapped. Per the Media Session spec, a browser
throws a `TypeError` for an action it does not support. `stop` is newer than the
other four. A throw there escapes the effect in `Player.jsx` (Tempo) or
`Session.jsx` (Yoru), with no error boundary to catch it. The module header
already promises that *"any failure … degrades silently"*.

The fix is one small `setHandler(action, fn)` helper with a `try`/`catch`, used
by all ten calls. Take R-040 first: its test pins today's behaviour. This item
would then add one case, a `setActionHandler` that throws for `'stop'`, and the
hook should still set the other four. No screenshots needed, since nothing on
screen changes on a browser that supports every action.

## R-041 — The Long Listen's `app/settings.ts` has no test, and it is what keeps demo mode out of production · `modernise` · `done 2026-12-29`

**Impact:** none visible. Gives coverage to the 56 lines that hold the
listener's Anthropic key and Notion token, and that decide whether the curator
is real or canned.

Found on the Friday read, 2026-10-09. `loadSettings` / `saveSettings` are
imported only by `src/long-listen/app/services.tsx` (lines 13, 62, 67, 87), and
no test imports `app/settings` at all. Every line of `loadSettings` is a
sanitising decision a refactor could drop without anything going red:

- **`demo: Boolean(import.meta.env?.DEV) && raw.demo === true`.** This is the
  one that matters. If it regressed, a production build with a leftover
  `demo: true` in storage would answer from `dev/demoCurator.ts`'s canned
  programmes instead of Claude, with no error to say so. Vitest runs with
  `DEV` true, so the production branch needs `vi.stubEnv('DEV', false)`;
- the theme lives under its own key (`THEME_KEY`) and `saveSettings` splits
  it out of the settings blob. Anything but `light` / `dark` reads as
  `system`. The inline pre-paint script in `long-listen-react.html` reads
  that key too;
- an invalid stored `timeZone` falls back to `DEFAULT_TIME_ZONE`;
- an empty stored `spotifyClientId` falls back to the
  `VITE_LONG_LISTEN_SPOTIFY_CLIENT_ID` build env;
- `textSize` is `large` or `standard`, nothing else, and non-string
  credentials read as `''`.

Write `src/long-listen/app/settings.test.ts`, round-tripping through jsdom's
`localStorage` (via `npm test`, so the webstorage flag is set). Strict TS. No
production code changes.

## R-042 — An orphaned doc comment in The Long Listen's `curator/validate.js` documents the wrong function · `refactor` · `dropped 2026-11-27` — comment-only drift (a misplaced JSDoc); nobody reading LONG_LISTEN.md is misled, and the suite can't tell

**Impact:** none visible. A reader of the "a returning theme expands, never
restarts" rule (LONG_LISTEN.md) finds its enforcement documented where it is
actually written.

Found on the Friday read, 2026-10-09. In `src/long-listen/curator/validate.js`,
just above `enforceVariety` (~line 224), there are **two JSDoc blocks back to
back**. The first, *"Last resort after a retry: drop unjustified repeats if
what remains is still a programme … a repeat never survives silently"*,
describes `stripRepeats`, which comes after `enforceVariety` and has no comment
of its own. Editors and TS's JS inference attach only the second block to
`enforceVariety`, so the first documents nothing. Move it down onto
`stripRepeats`. Comment-only. `curator.test.js` covers both functions
("strips repeats that survive the retry …"), so the suite will stay green
without changes.

## R-043 — Two process docs say the repo is at the 12-function cap; it has been at 11 since the HLTB fold · `modernise` · `dropped 2026-11-27` — doc drift that errs safe: the stated reason is out of date but the rule it backs (no new `api/*.js` from an agent) is right, and `scripts/build-meta.test.js` enforces the real cap

**Impact:** none visible. The rule an agent reads before every run states the
real headroom.

Found on the Friday read, 2026-10-09. `ls api/*.js | grep -v '^api/_' | wc -l`
is **11**. `clickdeck-hltb.js` was folded into `steam-search.js` as
`mode=hltb` (R-028's table records it). Two places still say otherwise:

- `.claude/skills/daily-refactor/SKILL.md:161`: *"The repo sits at the Vercel
  Hobby cap of 12 functions."*
- `DAILY_REFACTOR.md:147`: *"(the repo sits at the Vercel Hobby cap of 12)"*.

The rule itself, "never add a new top-level `api/*.js`" in an autonomous run,
should **stay**. One slot of headroom is a human's to spend, not the agent's.
Only the stated reason is wrong. Reword both to say the cap is 12 and the
count is checked by `scripts/build-meta.test.js`, without writing a number that
will drift again. `CLAUDE.md`'s deploy section already words it that way.
Docs only.

**Also, from the Friday read, 2026-10-23:** the count is **9** now, not 11.
#136 removed `generate-law-of-the-day.js` and `law-of-the-day-content.js` when
Law of the Day moved to the listener's own key. That makes this item's advice
to write no number stronger, not weaker. The stale comments that removal left
behind are R-044.

## R-044 — Three comments still describe the two Law of the Day handlers #136 deleted · `modernise` · `dropped 2026-11-27` — comment and doc drift about two deleted handlers; nothing imports or runs the dead paths, so nothing can break

**Impact:** none visible. A reader stops looking for a server function and a
cron that no longer exist, and stops trusting a reason for a file's shape that
no longer applies.

Found on the Friday read, 2026-10-23. #136 (*"Law of the Day on your own key
(no server)"*) deleted `api/generate-law-of-the-day.js` and
`api/law-of-the-day-content.js`. Today's scenario is now written in the browser
by `src/law-of-the-day/lib/generate.js`, as `CLAUDE.md`'s map says. Three places
still describe the old shape:

- **`src/shared/models.js:7-8`**: *"Plain JS, with models.d.ts beside it,
  because api/generate-law-of-the-day.js imports it too and the serverless
  functions import only .js from src/."* Nothing under `api/` imports it now.
  `grep -rn "shared/models" api` is empty. Reword it so it no longer names a
  deleted file. Keep the general point that `api/` can import only `.js` from
  `src/`, since that is why the file should stay JS if a handler ever needs a
  model id. **Do not convert the file to `.ts` in this run.** The Long Listen
  imports it as `models.js` in two places, and `models.test.js` and
  `AI_MODELS.md` both name the path.
- **`src/law-of-the-day/lib/leakCheck.js:7`**: *"api/generate-law-of-the-day.js
  rejects any generated scenario that leaks."* The second user of the rule is
  now `lib/generate.js:12`, which imports `titleLeakWords` and
  `scenarioLeaksTitle`. Name that file instead. The comment's whole point is
  "used two ways so the rule can never drift", and it currently names a user
  that no longer exists.
- **`SILVA.md:903-905`**: *"`api/generate-law-of-the-day.js` is not an option
  to extend — it holds a real `ANTHROPIC_API_KEY` …"* It is not an option
  because it is gone. The list of functions at `SILVA.md:886` is fine: it is
  dated history ("when Silva was built"). Leave it, or add one line saying two
  of them have since gone.

**R-028 had the same drift and is corrected in place** in this PR: its table
listed both deleted handlers, and it pointed at
`api/_tests/generate-law-of-the-day.test.js` as the pattern to copy. That test
was deleted with its handler.

Comments and docs only. Prove it the usual way. The suite will not notice,
which is the point of saying so here.

## R-045 — Tempo's mode table has no test, and `ModePicker` indexes it blind · `modernise` · `dropped 2026-12-25` — tests for a mode table that holds no user data; a bad default shows on the home screen at once

**Impact:** none visible. Puts tests under the table that defines all six of
Tempo's timers: their defaults, their field limits, and the order the home
screen lists them in.

Found on the Friday read, 2026-10-23. Tempo has 24 source files and **3 test
files** (`relativeTime`, `segments`, `useTimerEngine`). That is the thinnest
ratio of any non-legacy app now that Loom has R-017. The untested module that
carries the most is `src/tempo/lib/modes.jsx` (175 lines). It holds `MODES`,
`DEFAULT_ORDER` and `reconcileOrder`, and no test file names any of them.

Worth pinning, as invariants rather than a transcription (R-009's
`exercises.test.js` is the model, so rewording a blurb must not fail anything):

- **`DEFAULT_ORDER` and `Object.keys(MODES)` are the same set.**
  `src/tempo/components/ModePicker.jsx:91` does `const mode = MODES[id]` for
  every id `reconcileOrder` returns, and reads `mode.summarize` from it. A mode
  added to `MODES` but not to `DEFAULT_ORDER` never appears. One in
  `DEFAULT_ORDER` but not in `MODES` is `undefined` and takes the home screen
  down.
- **`reconcileOrder`**: it keeps a saved order, drops ids no longer known,
  appends modes added since the save, and treats `null` / `undefined` as "no
  saved order". This is the migration path for anyone whose stored order
  predates a mode.
- **Every preset mode's `defaults` sit inside its own `fields[].min` / `max`.**
  `PresetSetup.jsx:30` clamps each value to that range on Start. So a default
  outside it would show one number on the setup screen and quietly run
  another. `custom` is the exception and the test should say so: it carries
  `isCustom` and has no `defaults`, `fields` or `build`.
- **`summarize(null)` returns `null` for all six.** `ModePicker.jsx:38`
  calls it with `loadModeConfig(mode.id, null)`, so a first-run user hits that
  path for every mode. `custom`'s also returns `null` for an empty list.
- **`build(defaults)` returns segments with positive integer `seconds`** for
  the five preset modes, and
  `sumSeconds` from `src/tempo/lib/duration.js` (also untested, 16 lines)
  leaves out the `countin` segment, as its comment promises.
  `formatDuration`'s `59 min` / `1h` / `1h 5min` boundaries can go in the
  same file.

Write `src/tempo/lib/modes.test.js`. No production code changes. Mutation-check
by dropping an id from `DEFAULT_ORDER` and by moving one default out of its
range.

## P-003 — Two WhereItWent flair animations ignore `prefers-reduced-motion` · `qol` · `done 2026-12-29`

**Impact:** someone who has asked their OS to reduce motion stops seeing a
pulsing Add button and a sliding budget bar. Nobody else notices anything.

Found while doing R-022 on 2026-09-24. `src/where-it-went/index.css` has a
consolidated `@media (prefers-reduced-motion: reduce)` block (~line 296) whose
comment claims it covers "every animated affordance in the app". It does not:

- **`fab-pulse`** — `.flair-pulse .nav-add-btn:hover` and
  `.nav-add-btn-classic:hover`, a 1.5s infinite box-shadow pulse.
- **`slideRight`** — `.flair-budget .budget-bar-fill` and
  `.budget-bar-fill-large`. The block already names `.budget-bar-wrapper > div`
  and kills its `transition`, but the `fill` element's `animation` is a separate
  declaration and survives.

R-022 added the guard for `float-icon` because it was switching that animation
on for the first time and would otherwise have shipped a regression; it
deliberately left these two alone as adjacent scope. Both need the same
`animation: none !important;` treatment — `!important` because all three rules
are declared further down the file at equal specificity, so source order beats
the guard without it.

Cheap, but `qol` rather than `refactor`: it changes what a real user sees, just
only the ones who asked for it. Worth pairing with a test in
`src/where-it-went/emptyStateFloat.test.jsx`'s stylesheet style — parse the
reduced-motion block and assert every `@keyframes` name the file declares is
switched off somewhere inside it, which would stop the next animation from
arriving unguarded too.

## R-046 — `vite-plugin-pwa` 1.3 → 2.0, the one major R-008's inventory never listed · `modernise` · `done 2026-12-30`

**Impact:** none visible if done right. This is the plugin that writes Sol
Odyssey's and Click Deck's service workers. Two hooks in `vite.config.js` are
ordered against its internals.

Found on the Friday read, 2026-10-23, by `npm outdated`: `vite-plugin-pwa`
1.3.0 → **2.0.0** (published 2026-10-03, the day after R-008's re-measure).
R-008's table has no row for it. It is filed on its own rather than as an
R-008 line because the risk is not the usual "suite green, ship it". The risk
is **build output the suite never sees**:

- `stampBuildSizePlugin` (`vite.config.js` ~line 247) is ordered
  `closeBundle: { order: 'post' }` **because** vite-plugin-pwa generates its
  workers from a post-ordered `closeBundle`. If 2.0 moved generation to another
  hook, the footer's size gauge silently reads ~42 kB light again. That is the
  failure P-002 measured and fixed.
- `stripStraySolOdysseyManifestPlugin` (~line 198) exists because the plugin
  injects Sol Odyssey's `<link rel="manifest">` into **every** HTML page,
  after `transformIndexHtml`. If 2.0 changed when or where it injects, the
  stripper can miss it. Every app would then fetch `sol-odyssey.webmanifest`
  again, or worse, Sol Odyssey's own page could lose it.
- `scripts/pwa-scope.test.js` checks the workers' `scope` and `CACHE_PREFIX` in
  **source**. It does not read what the plugin emits into `dist/`.

So the proof for this bump is a **build diff**, not only the three gates. Run
`npm run build` before and after, then compare: the file list under `dist/`
(both `*-sw.js` and their workbox runtimes present), the `<link
rel="manifest">` tags across every emitted `.html` (exactly one, on
`sol-odysseys-react.html`, for Sol Odyssey's), and the `stamp-build-size` meta
value (within a few kB of before). Peer ranges checked on this read: vite `^8`
and `workbox-build` / `workbox-window` `^7.4.1` are both allowed, with Node
`>=20.19`. Read its release notes for the breaking list before starting, and
say on the PR if they could not be reached. Sol Odyssey has its own
`CLAUDE.md`, so read it first.

## R-047 — Node's version is written three times, and nowhere Vercel or a laptop reads it · `modernise` · `blocked 2026-12-30`

**Impact:** none visible. Moving off Node 22 before it reaches end of life
(April 2027) becomes a one-line change instead of a hunt. It also means a fresh
clone says what Node it needs.

Found on the Friday read, 2026-10-23. `node-version: '22'` is written
separately in `.github/workflows/ci.yml:16`, `daily-refactor.yml:192` and
`ai-models.yml:80`. The repo has no `.nvmrc`, no `.node-version` and no
`engines` field in `package.json`. Two facts now depend on that number and are
recorded nowhere a tool reads:

- jsdom 30 needs `^22.22.2 || ^24.15.0 || >=26` (R-008's jsdom note). A local
  Node 22 older than 22.22.2 fails `npm ci` on engines with nothing in the repo
  saying why.
- `@types/node` is at 26 while CI runs 22 (R-008's caveat), so the typecheck
  describes APIs the runtime lacks. Writing the runtime version in one place is
  the first step to keeping those two in step.

The agent-executable part is behaviour-preserving: add `.nvmrc` containing
`22`, and switch all three `actions/setup-node@v5` steps from `node-version:
'22'` to `node-version-file: .nvmrc`. CI then resolves the same newest 22.x it
does today. **Do not add `engines.node` to `package.json` in that run.**
Vercel reads `engines` to choose the **serverless functions' runtime**. What
the project's dashboard setting is today cannot be seen from the repo, so
adding the field could change production. That half is Gabriel's to decide
with the Vercel setting in front of him. Say so on the PR.

Blocked 2026-12-30: the change is ready (`.nvmrc` with `22`; four workflows, a fourth
— `refresh-skills.yml` — has appeared since the read) but the run's token has no
`workflow` scope, so GitHub refuses any push touching `.github/workflows/`. Question
for Gabriel: give the run's token `workflow` scope, or apply this by hand?

## P-004 — Daily Stoic's Stats row draws heavier than the menu around it · `visual` · `dropped 2026-12-31` — already fixed: the menu was rebuilt in 9ee7ead0 and the Stats row now uses the same `<Icon size={18}>` as every other row, with no `strokeWidth`

**Impact:** the phone's dashboards menu reads as one set — the bottom row stops
looking bolder than the six above it.

Noticed doing P-001c, 2026-10-05. In `src/daily-stoic/App.tsx`, the mobile
dashboards menu renders six rows with `<Icon size={14} />` (lucide's default
2.0 stroke) and a seventh, Stats & Progress, with
`<StatsIcon size={14} strokeWidth={2.5} />` — a weight the pasted Feather markup
carried and P-001c kept on purpose so that slice stayed pixel-identical. The fix
is deleting `strokeWidth={2.5}`. Small, but it changes a pixel Gabriel sees, so
it waits here. Screenshots: phone width, both themes, menu open.

## R-048 — CI never runs ESLint, but the daily run's merge check does · `modernise` · `open`

**Impact:** none visible. A lint error stops being able to reach `main` without
anyone noticing, and then quietly block every agent PR after it.

Found on the Friday read, 2026-11-06. `.github/workflows/ci.yml` runs
`npm test -- --run` and `npm run typecheck`, and nothing else. `CLAUDE.md` makes
ESLint the third gate before any task is done, and `package.json` has
`"lint": "eslint ."` ready. But no workflow that runs on a human's PR or a push
to `main` calls it.

`.github/workflows/daily-refactor.yml`'s "Verify it independently" step (~line
390) **does** run `npx eslint .` over the whole repo, on a clean clone of the
agent's branch. So a lint error that reaches `main` some other way (a hand
commit, or a PR merged on a green CI) passes CI. Then it fails the next
agent run's verification over code that run never touched, and the run is
reported as a failure. `npx eslint .` is clean on `main` today (exit 0, checked
on this read), so adding the step turns nothing red.

The change is one line in `ci.yml`, after the typecheck: `- run: npm run lint`.
Using the script rather than `npx eslint .` keeps one definition of "lint" in the
repo. Workflow-only, behaviour-preserving for every app. Say on the PR that it
makes lint a required check on `main` from then on.

## R-049 — `api/_shared.js` guards all nine serverless functions and has no test of its own · `modernise` · `open`

**Impact:** none visible. Coverage under the origin allowlist and rate limiter
that every server endpoint answers through. Its header comment would also stop
undercounting them.

Found on the Friday read, 2026-11-06. `api/_shared.js` (29 lines) exports
`originAllowed`, `rateLimited`, `clientIp` and `NOTION_BASE`, and **all nine**
top-level handlers import it (`grep -ln _shared api/*.js`). The two handler
tests that reach it, `api/_tests/marquee-scan.test.js:10` and
`wanderlist-remind.test.js:25`, both `vi.mock('../_shared.js', …)`. So the real
regexes and the real limiter never run under the suite. R-028 asks each handler
test to pin the gate *through* its handler. That is one handler per run, with
six still to go. This item is the module on its own, in one sitting.

Worth pinning, in `api/_tests/shared.test.js` (in `_tests/`, never beside it —
a `.test.js` directly in `api/` counts against the function cap):

- `originAllowed`: no origin is allowed (same-origin and server calls send none);
  `https://coneofcold.vercel.app` and a subdomain of it are allowed;
  `http://localhost:5173` is allowed; **`https://coneofcold.vercel.app.evil.com`
  and `https://evilconeofcold.vercel.app` are refused**. Those two are the regex
  mistakes a refactor would make.
- `rateLimited`: the 21st call inside 10 s from one IP is limited and the 20th is
  not; another IP is unaffected; after the window passes (fake timers) the IP is
  free again. `hits` is module state, so `vi.resetModules()` between tests.
- `clientIp`: first `x-forwarded-for` entry, trimmed; falls back to
  `socket.remoteAddress`, then `'unknown'`.

**One comment fix in the same run.** The header says the module is for
*"the Notion proxy endpoints (notion.js, notion-upload.js)"*. Nine import it now.
Reword it without a list that can drift. Comment-only. Mutation-check by dropping
the `$` from the first allowlist regex.

## R-050 — Yoru's `useDescent` drives the whole session and has no test · `modernise` · `dropped 2026-12-25` — a timer hook whose failure is visible the first night it happens and loses no data

**Impact:** none visible. Puts tests under the loop that decides when a night's
session ends and what the breathing orb is doing.

Found on the Friday read, 2026-11-06. Yoru has 19 source files and 4 test files,
and all four are pure `lib/` helpers. `src/yoru/lib/useDescent.js` (71 lines) is
the one `requestAnimationFrame` loop behind `src/yoru/components/Session.jsx`.
It returns `progress`, `remainingSec`, the orb's `scale` and `phase`, and calls
`onDone` when the session ends. `breath.test.js` covers the `cyclePhases` /
`scaleFor` it calls. No test names the hook itself (`grep -rn useDescent
--include='*.test.*' src` is empty).

Worth pinning, with fake timers and a stubbed `requestAnimationFrame`:

- **`onDone` fires exactly once** when elapsed reaches `totalSec`, and the loop
  stops after it. Also once after a re-render that hands in a new `onDone`
  (it is read through a ref);
- `progress` clamps to 1 and `remainingSec` to 0 past the end. A `startedAt` in
  the past, which is the resume-mid-night path, starts part-way through rather
  than at 0;
- `totalSec` of 0 reads as `progress: 1` and does not divide by zero;
- `running: false` requests no frame, and unmounting cancels the pending one;
- a large time jump (a tab hidden for an hour) advances through phases without
  spinning. The `guard < 400` cap is what holds that.

Write `src/yoru/lib/useDescent.test.js`. No production code changes.
`src/shared/theme.test.ts` is the house style for a hook test. Mutation-check by
removing the `firedDone` check and by dropping `cancelAnimationFrame` from the
cleanup.

## R-051 — `useHashRoute` routes two apps, exists twice, and has no test in either · `modernise` · `dropped 2026-12-25` — two 30-line routers with one importer each; a wrong route is seen on the first notification tap and loses nothing

**Impact:** none visible. First coverage under the router that a notification
tap uses to open Daily Stoic or Sol Odyssey on the right screen. It also clears
the way to promoting the two copies into one.

Recorded under R-031 on 2026-09-25 as *"promote it to a real item if it is
wanted"*, and still true on the Friday read, 2026-11-06.
`src/daily-stoic/lib/useHashRoute.ts` (33 lines) and
`src/sol-odyssey/lib/useHashRoute.ts` (31) differ only in their doc comment and
the service-worker message type they accept (`daily-stoic:navigate` versus
`sol-odyssey:navigate`). Each has one importer, its app's `App.tsx`. `grep -rln
useHashRoute --include='*.test.*' src` is still empty.

This item is **tests first, one app per run**, and Daily Stoic first: Sol
Odyssey has its own `CLAUDE.md` and `DESIGN.md`, so that run should read them
first. Worth pinning in `src/daily-stoic/lib/useHashRoute.test.ts`: the initial
route is `location.hash` with the `#` stripped, and `/` when the hash is empty;
a `hashchange` updates it; `navigate(to)` sets the hash, and still updates the
route when `to` is the current one; a `message` event from
`navigator.serviceWorker` with the right `type` and a string `hash` navigates,
while the other app's type, or a non-string `hash`, is ignored; no
`navigator.serviceWorker` throws nothing; and both listeners are removed on
unmount.

**The promotion is a separate, later item and is not filed here.** It would be
`src/shared/useHashRoute.ts` taking the message type as an argument. File it
when both apps' tests exist, since those tests are what prove that move.

## R-052 — Silva's `richText.ts` merged the write side; the read side is still four identical `plainText` copies · `refactor` · `dropped 2026-12-04` — four one-line private copies inside one app, all covered by the mapping tests; nothing breaks if they stay

**Impact:** none visible. Four private copies of the same five lines become one
export beside the encoder that already replaced their write-side twins.

Found on the Friday read, 2026-11-20. `src/silva/lib/richText.ts` exists because
Silva's four mappings each had *"its own identical `richText` helper"* and they
needed to stop drifting apart. Its header says so. The reverse helper was left
behind: `src/silva/lib/notion.ts:70`, `sources.ts:32`, `loci.ts:33` and
`paths.ts:42` each define a private `plainText(runs: unknown): string`, and the
four bodies are byte-identical (`Array.isArray(runs) ? runs.map(r => r?.plain_text || '').join('') : ''`).

The move: export `plainText` from `richText.ts`, delete the four copies, and import
it in each. Update the header comment's "in one place" claim so it covers reading
too. Keep the `|| ''` exactly (it differs from `src/shared/findings.js`'s
`richTextToPlain`, which falls back to `text.content`), so don't reconcile with the
shared one in this run. The four mappings' existing tests are the proof. Add a
`plainText` case to the existing `src/silva/lib/richText.test.ts`: a non-array is
`''`, and a run with no `plain_text` contributes `''`. Strict TS, so
`npm run typecheck` covers it.

## R-053 — `src/shared/notify/` is imported by seven apps; three of its five modules have no test · `modernise` · `dropped 2027-01-01` — coverage of notification feature-detection; nothing here holds or loses the owner's data, and a broken reminder is seen the first time one is set

**Impact:** none visible. First coverage under the feature detection that decides
whether a reminder can be scheduled at all, in every app that offers one.

Found on the Friday read, 2026-11-20. `src/shared/notify/` has tests for
`dayKey.ts`, `schedule.ts` and `useDiagnosticsReveal.ts` only. `permission.ts`
(38 lines), `periodicSync.ts` (49) and `diagnostics.ts` (30) have none. They are
imported by Daily Stoic, Journal, KeyPath, Marquee, Sol Odyssey, Touch Grass and
WhereItWent (`grep -rln 'shared/notify/' src`). The two component tests that reach
them, `src/daily-stoic/Settings.test.tsx` and
`src/where-it-went/components/ReminderSettings.test.jsx`, mock them away.

Worth pinning, with `vi.stubGlobal` for `Notification`, `navigator` and
`PeriodicSyncManager`:

- `permission.ts`: with no `Notification`, `notificationPermission()` is `'denied'`
  and `requestPermission()` resolves `'denied'` without throwing.
  `requestPermission()` only calls `Notification.requestPermission` when the
  permission is `'default'`. `capabilities().supported` needs both halves.
- `periodicSync.ts`: `registerPeriodicSync` does nothing without a service worker,
  without `reg.periodicSync`, or when the permission query says anything but
  `'granted'`. It **still registers when `permissions.query` throws** (an
  unsupported permission name). That branch is the one a tidy-up would delete.
  A rejected `register` never escapes. `getPeriodicSyncTags` is `[]` on every
  failure path.
- `diagnostics.ts`: `permission` is `'n/a'` without `Notification`, and `values`
  maps each requested key to what the store returned. Mock `./idbKv` here.

Leave `idbKv.ts` out of this item. It needs a fake IndexedDB, and the repo has no
`fake-indexeddb` dev dependency. Adding one is a separate decision. Files:
`src/shared/notify/permission.test.ts`, `periodicSync.test.ts`,
`diagnostics.test.ts`. No production code changes. Mutation-check by deleting the
inner `try`/`catch` around `permissions.query`.

## R-054 — `src/shared/fonts/` is missing from both catalogues of `src/shared/` · `modernise` · `dropped 2026-12-04` — catalogue doc drift; `DEPLOY.md:51`, where `CLAUDE.md` sends anyone touching a font import, already names all four stylesheets

**Impact:** none visible. An agent that reads the shared catalogue before adding a
font finds the four subset stylesheets R-027 built, instead of writing a fifth.

Found on the Friday read, 2026-11-20. R-027 left four hand-subset stylesheets in
`src/shared/fonts/` (`alegreya.css`, `fraunces.css`, `inter.css`,
`jetbrains-mono.css`), imported from 13 places: eleven entry points plus Daily Stoic's and Sol
Odyssey's own `styles/fonts.css` (`grep -rln shared/fonts src`). `CLAUDE.md`'s "Today it has:" list of
`src/shared/` names 19 entries and not `fonts/`. `src/shared/CLAUDE.md` has a
bullet for every module except this one (`grep -c fonts src/shared/CLAUDE.md` is
`0`). Only `DEPLOY.md:51` mentions it, which is the right home for *how* to
subset. The catalogue is where *"before writing a helper, look there"* sends you.

The change: add `fonts/` to `CLAUDE.md`'s list, and give `src/shared/CLAUDE.md` a
one-line bullet that names the four families and points to `DEPLOY.md` for the
rule. Docs only. Don't restate the subsetting rule in either place, because
`DEPLOY.md` owns it.

## R-055 — Click Deck spells its eight `localStorage` keys out as literals in five files · `refactor` · `dropped 2026-12-18` — duplication nobody would notice: the literals are pinned by three tests, and a typo forks a setting, not the owner's Notion data

**Impact:** none visible. A typo in one of twenty-four string literals stops being
able to fork a setting silently between the Settings modal and the code that reads
it.

Found on the Friday read, 2026-11-20. Click Deck reads and writes `cd_notion_token`,
`cd_notion_db`, `cd_studios_db_id`, `cd_theme`, `cd_crt_effect`,
`cd_random_weight`, `cd_sort_by` and `cd_status_filter` with raw
`localStorage.getItem('cd_…')` / `setItem` calls. There are 24 of them across
`src/click-deck/App.jsx`, `components/SettingsModal.jsx`,
`components/RandomGameModal.jsx`, `lib/mcp-connector.js` and
`lib/studios-connector.js`. The token alone is read in three files, and
`mcp-connector.js:5` and `studios-connector.js:18` each define the same private
`getToken()`.

The move: one `src/click-deck/lib/settingsKeys.js` that exports a frozen `KEYS`
object, plus `getToken()`. Replace every literal with `KEYS.*` and both private
`getToken`s with the import. **Do not route these through
`src/shared/storage.ts`.** Its `readJson` JSON-parses, while Click Deck stores raw
strings (`'true'`, a bare token). Switching would change what an existing install
reads back, so it isn't a refactor. Values, defaults (`|| 'union'`,
`=== 'true'`) and call sites stay as they are. The three test files that set
`cd_notion_token` directly (`lib/mcp-connector.test.js`,
`lib/studios-connector.test.js`, `components/SettingsModal.test.jsx`) keep their
literals: they pin the stored key name, and that is the point. Add a test that
`KEYS` values equal today's strings.

## R-059 — Nothing fails when a stray line hides the whole queue from the picker · `modernise` · `open`

**Impact:** none visible. Without it, a reflowed paragraph can quietly stop the daily run from taking anything, and every gate stays green.

**Fails when:** any line in `REFACTOR_BACKLOG.md` above the real section starts with `## Proposed`. That happened up to 2026-12-02, when inserting R-058 and R-057 split the "Anything under **`## Proposed`** is…" sentence so that a line began with `## Proposed`. `eligibleItems` in `scripts/pick-model.mjs` stops at the first line matching `/^##\s+Proposed\b/`, so the workflow reported no eligible item while R-008 and R-028 were open. R-058's empty-queue check in `scripts/pick-model.test.js:50` splits on the same regex, so it agreed and stayed green. The fix is test-only: in that `describe`, assert that the real backlog has exactly one line matching `/^##\s+Proposed\b/` and that it is the bare heading `## Proposed`. The 2026-12-02 PR for R-008 rejoins the sentence, so this only guards the next one.


## R-060 — Tailwind 3 → 4 and tailwind-merge 2 → 3, as one pair · `modernise` · `dropped 2027-01-01` — its own Fails-when admits it fails nothing today; a major-version bump of two apps' styling layer can be filed when Vite or PostCSS forces it

**Impact:** none visible if done right. Sol Odyssey and Daily Stoic are the only
apps on Tailwind (their `styles/index.css` and `lib/cn.ts`), so the blast radius
is two apps.

**Fails when:** left alone it fails nothing today; it is split out of R-008
(closed 2026-12-03) so it can be finished rather than circled. Two majors behind
on the styling layer of two apps means every later upgrade of Vite or PostCSS
has to keep v3's JS config working.

v4 replaces `tailwind.config.js` with CSS-first configuration and its own Vite
plugin; read the official upgrade guide and run its codemod rather than
hand-porting. Keep the `content` scoping the config's comment explains (legacy
apps must never be scanned). Bump `tailwind-merge` in the same PR. Screenshot
both apps before and after, light and dark — a `modernise` item that changes
pixels is not one, so any visible difference is a reason to stop and mark it
`blocked`. Too big for one PR: split it here, as the skill's step 4 says.

## R-061 — TypeScript 5.9 → 7 · `modernise` · `blocked` — no typescript-eslint release supports TS 7 yet

**Impact:** none visible. `npm run typecheck` is one of the three gates, so this
is about keeping that gate on a supported compiler.

**Fails when:** left alone, nothing yet; split out of R-008 (closed 2026-12-03).
**Blocked:** `typescript-eslint` 8.73's peer range is `typescript >=4.8.4
<6.1.0` (checked 2026-12-03 with `npm view`), so bumping TypeScript would put
the lint gate on an unsupported pair. Unblock by setting this back to `open`
once a `typescript-eslint` release covers 7.x, and bump the two together.

## R-066 — InFlow has no 2027 tax ruleset, and 2027 starts in a week · `modernise` · `done 2026-12-27`

**Done 2026-12-27 (#440, confirmed by the owner):** `RO-2027` in `src/inflow/tax/rules.ts`, counted in the 4,325 lei minimum wage in force on 1 January 2027 (HG 146/2026; the draft 4,600 lei starts 1 July). Every other figure carries over from RO-2026. Frozen in `frozen.test.ts`. If ANAF's 2027 guidance or an earlier raise changes a figure, ship `RO-2027.1`, never an edit.

**Impact:** from 1 January the reserve InFlow sets aside on each new payment is worked out on 2026's figures, and a stored reserve is never recomputed (INFLOW.md).

**Fails when:** a payment dated 2027-01-01 or later is recorded. `rulesFor(2027)` in `src/inflow/tax/rules.ts` returns the 2026 ruleset with `provisional: true` (pinned by `estimate.test.ts:32`), so the estimate says "No 2027 ruleset yet" and the reserve frozen onto that record uses the 2026 CAS/CASS thresholds. If the 2027 minimum wage or CASS ceiling differs, every January reserve is off and stays off.

The fix is a `RO-2027` entry (`id`, `year`, thresholds, `sources`) beside `RO-2026`, with the figures read from the 2027 legislation (minimum wage, CASS ceiling). An agent must not guess them, so this waits for Gabriel to supply or confirm the numbers, or for the sources to be published. The frozen-per-year test (`frozen.test.ts`) must keep passing.

---

## Proposed

Empty since 2026-12-10: the agent files items of every class straight into the
main list above. Kept so older links and the footer's counter still find it.
