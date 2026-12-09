# Loom — product, UX and technical audit (2026-12-09)

**Scope.** `loom-react.html`, `src/loom/` (all 64 files), `LOOM.md`,
`LOOM_RHYTHM_DESIGN.md`, `public/loom-guide.html`, `public/loom-sw.js`,
`api/notion.js`, `api/_shared.js` and `src/shared/notionClient.ts`. Loom was compared
with Radar-B, Marquee, Wanderlist, Journal of Delights and Silva.

**Constraints kept.** Nothing in the app was changed, nothing was committed, and no
Notion data was written. The live Loom database was read once (schema only) to check
an id.

**How each finding was established.** Every finding carries one of these marks:

| Mark | Meaning |
|---|---|
| **[V-test]** | Verified by a throwaway test whose result demonstrates the defect. The probes are kept outside the repo at `/tmp/claude-0/s/029526043388/scratchpad/audit-probes/`, ready to become regression tests. |
| **[V-browser]** | Verified in headless Chromium against `vite` at 360, 390, 412, 600, 820, 1024, 1280 and 1440 px, in both themes, on the demo board and on a seeded overloaded week (14 threads a day). |
| **[V-code]** | Read from the source with no ambiguity, but not executed. |
| **[V-docs]** | Checked against Notion's developer documentation, read today. |
| **[H]** | Hypothesis: likely, but not demonstrated. |
| **[O]** | Opportunity, not a defect. |

**Baseline.** `npm test` passes (641 files, 8,391 tests; Loom alone is 11 files and
185 tests). `npm run typecheck` is clean, and `npx eslint src/loom` is clean.

---

## 1. Executive product assessment

Loom's founding idea is genuinely good, and most of it is intact. There is one
collection of threads, read three ways. Rank is set by hand and shown as heat. Capture,
weaving and moving all happen inline, and history is told descriptively. The pure logic
(heat, ranks, grouping, rhythms, drafts, the Tapestry) is well factored and well
tested. The Twilight and Parchment palettes, Cinzel lettering and Alegreya thread text
give it an identity no other app in the collection has.

**Where the promise slips:**

1. **The weekly view is not a week.** At common laptop widths you see three or four
   days: 255 px column floors × 7 = 1,785 px [V-browser]. Tablets and phones show one
   day per screen. The desktop opens snapped to today, so Monday and Tuesday sit
   off-screen. The mirrored scrollbar works [V-browser], but it is a workaround for a
   layout that doesn't fit. The central planning experience is the weakest view.

2. **Reliability doesn't match the tactile speed.** The UI is optimistic, but the
   layer underneath has no write queue, pacing, retry or re-sync. That produces
   **nine verified ways to lose, duplicate or misreport data**:
   - an edit made during a create is lost;
   - a thread deleted during its create comes back, and undo then duplicates it;
   - a failed write reverts a later successful one;
   - a restore can be reported as failed when it worked;
   - bulk casts land partly done;
   - deleting a rhythm template wipes its history without undo;
   - the distaff strips dates from other weeks' threads;
   - drafts duplicate the whole backlog on every cast;
   - Re-warp forgets to reset between openings.

   Silva and Journal of Delights already solved most of this class of problem, and
   their code can be shared.

3. **The five-minute philosophy is eroding at the edges.** The core loop is still
   fast. Around it, there are now:
   - three banners (rhythm, repeat drafts, plus Reset banners in Settings);
   - six icon-only toolbar buttons with no labels on touch;
   - three interface styles × two themes × two vocabularies;
   - rhythm day-masks, ×N counts, "Rhythm order" and a long-press menu.

   Each is reasonable alone. Together they ask a new user to learn about 17 invented
   words (thread, skein, warp, weave, unravel, re-ravel, distaff, spin, unspun, cast,
   draft, rhythm, re-warp, tapestry, trace, fold, the Guild) before planning a week.
   Nothing on first run explains anything, and the guide is reachable only from
   Settings.

4. **The heatmap, Loom's signature, has three integrity gaps:**
   - Heat follows the *filtered on-screen* index, so search and the "unwoven only"
     toggle recolour threads.
   - Woven threads occupy hot slots.
   - In Parchment the ramp inverts: ranks 2–5 fall to 2.1–2.8:1 contrast while the
     cold grey tail is the boldest mark on the row (7.3:1) [V-browser].

   Colour is also the only carrier of rank.

5. **The documentation has drifted.** The guide describes a toggle that no longer
   exists, skein sorts that no longer exist, a header ◐ button that was never there,
   and rhythm behaviour that contradicts the code. It also tells every visitor to
   "leave the database blank", which works only for the owner.

The **trash and recovery** feature is correct in its main path: undo restores the same
record, which I verified end to end. It shares the reliability weaknesses above.

**What Loom should become.** The same product, made trustworthy and legible:

- a week that fits the screen it is on;
- writes that never get lost;
- a heat that means one thing;
- one guided Sunday/Monday ritual instead of four separate buttons;
- a first run that teaches the three gestures in ten seconds.

No new object kinds and no new analytics. The thread model stays as it is.

---

## 2. Product integrity

| Question | Verdict | Evidence |
|---|---|---|
| Is the core workflow immediately understandable? | **Partly.** Add, tick and drag are obvious; swipe gestures and ↑/↓ reorder are invisible. | No first-run hint; gesture help lives only in the guide [V-browser] |
| Can a new user plan without the manual? | **Barely.** The demo board teaches by example, but an empty board says only "The loom stands bare. Spin a thread above to begin." | [V-browser] empty states |
| Is the terminology intuitive? | **No, but it is optional.** The Plain voice fixes it, yet it is buried in Settings → Vocabulary, and hard-coded strings ("Skein…", "Edit in rhythm", "No threads match your trace.", "The loom is out of reach.") ignore it | [V-code] |
| Do the views work together? | **Yes, conceptually.** In practice the Warp and Skeins share one `Order` field, so reordering inside Tuesday changes the thread's rank in its skein for reasons invisible there | [V-code] `orderForMove`, single `Order` |
| Is the aesthetic balanced with usability? | **Mostly.** The palette and type serve reading. The 142 px header (ornament + wordmark + tagline) costs 18% of a phone screen on every view, and icon-only controls trade clarity for a single toolbar row | [V-browser] |
| Is the five-minute philosophy maintained? | **Strained** (see §1.3). There is no single ritual: review, carry-over, rhythm cast and draft cast are four separate entry points | [V-code] |

**Features that add more administration than they save:**

- **Interface style (three variants).** It triples CSS surface (`Toolbar`, `VerbBar`
  and `WeekView` nav each have three styles) and every layout change must be tested
  three times, for a preference few will change. Recommend keeping one style, the
  slim row, and retiring the others [O].
- **"Reset warp banners".** It exists because banners can be dismissed by accident
  and never return. Better banners make it unnecessary (P2-11).
- **The "Rhythm order" toggle.** It exists because rhythm-block order and heat
  disagree. Make the block always follow skein order and retire the toggle (P2-8).
- **Template ×N counts with the "Counts cover this week onward" caveat.** The caveat
  explains a number users didn't ask for. Show the day pattern (M T W T F) instead;
  it says what matters.

---

## 3. Functionality audit

### 3.1 Skeins (project view)

| Area | Finding | Status |
|---|---|---|
| Creating skeins | Skeins exist only through threads. The composer is two fields (skein name, then thread), and nothing tells you the first is optional or what happens if you leave it empty (the thread goes to Loose threads). There is no way to rename, merge or retire a skein; renaming in Notion orphans its rhythm config, which is keyed by name. | [V-code] [V-browser] |
| Adding to a skein | An inline adder at the foot of each skein works well. | [V-browser] |
| Inline editing | Tap the title, Enter/blur saves, Escape cancels. Good. The title button's tooltip says "Tap to edit" rather than the title text, so a truncated title can only be read by editing it. | [V-code] |
| Skein ordering | Pointer drag on the grip, saved in `prefs.skeinOrder`, which is **device-local**. A second device shows a different order. | [V-code] |
| Thread ordering | Drag is correct. **↑/↓ is wrong** whenever woven, filtered or rhythm threads share the group: the index from the visible list is resolved against the full group (P0/P1-6 below). | [V-test M1] |
| Heatmap | See §4.1. | |
| Woven handling | Woven threads are hidden by "unwoven only" (on by default), shown inline, or folded with "Fold woven". Three states across two toggles; the fold toggle does nothing while "unwoven only" is on, which reads as broken. | [V-code] |
| Rhythm skeins | The ∿ toggle on each header, a day picker (Daily / M–F / S–S + 7 chips) and template rows with ×N. Template rows **cannot be reordered** (no grip is passed), contrary to `LOOM.md`. Deleting a template deletes every instance across all weeks, with no undo. | [V-code] [V-test U2] |
| Empty / populated | Empty: one italic line. Populated: the skein chip "Weaving" repeats on every row of the Weaving group (11×), which is visual noise. | [V-browser] |
| Discoverability | Rhythm toggle: icon only. Skein drag handle: 16×23 px. Long-press "Edit in rhythm": no affordance. | [V-browser] |

*Is the project ↔ thread relationship apparent?* Yes: grouped sections with headings
and counts. The skein header is the weakest element (small Cinzel title, count chip,
icon). It should carry the actions (rename, rhythm, collapse).

### 3.2 The Warp / Week

| Area | Finding | Status |
|---|---|---|
| Seven-day layout | Columns have `minmax(255px, 1fr)`. **Days fully visible: 1 at 390–820 px, 3 at 1024, 4 at 1280, about 5 at 1440.** The week is never seen whole on a laptop. | [V-browser] |
| Prev / next / this week | Work. The "back to this week" action is the week label itself (a hidden affordance); its title says "Back to this warp". | [V-code] |
| Add to a day | Inline at the **bottom** of each column. On a busy day it sits below the fold, and on a phone it is hidden behind the keyboard once focused. | [V-browser] |
| Move between days | Day mover (letter chip + popover), cross-column drag, or Re-warp. | [V-code] |
| Distaff | Shows **every dated thread outside the visible week** as well as day-less ones. Dragging one within the distaff sets `day: null` and erases its date. It starts 930–1,166 px down the page. | [V-test M2] [V-browser] |
| Cross-column drag | Works with mouse and touch through one controller. On a phone, dragging across days requires horizontal auto-scroll, which doesn't exist. | [V-code] |
| Prioritisation within a day | Drag correct; ↑/↓ wrong (as above). | [V-test M1] |
| Rhythm presentation | A tinted block at the top of each day. Its heat comes from the template rank, not the local index. Daily rhythms have no day mover. Reasonable. | [V-code] |
| Desktop horizontal scrolling and the mirrored scrollbar | The mirror stays in step both ways and starts in step [V-browser]. It is a fix for the layout's overflow, and it shows only at 900 px and up. Its boolean-flag loop guard can swallow one scroll event if an assignment doesn't change `scrollLeft` [H, not observed]. | |
| Overloaded days | 14 threads a day render, with the grey tail. Long titles clamp to two lines with no way to read them. On Twilight the tail is effectively invisible (overflow grey 1.57:1 on the surface), so the overload signal is "missing bars", not "grey bars". | [V-browser] |

### 3.3 The Tapestry

| Area | Finding | Status |
|---|---|---|
| This week | Three tiles: woven, still on the loom, hottest skein. "On the loom" is easily confused with Re-warp's "carried". | [V-code] |
| 4/8/12 weeks | Range pills; the choice isn't remembered. "This week" wraps to two lines at 390 px, and so does the "The Tapestry" heading. | [V-browser] |
| Weekly chart | Recharts bar of woven per week. The best week is highlighted in a brighter accent, a mild "personal best" cue at odds with the ethos. There is no y-axis or values, only a hover tooltip, which doesn't exist on touch. | [V-code] [V-browser] |
| Day heatmap | Cells use `title` tooltips only (nothing on touch, nothing for screen readers). The "open" dot is colour and shape, which is good. | [V-code] |
| Completion rate | Shown first and largest ("14% woven rate"). It is the most scoreboard-like element, and rhythm instances dominate it (four daily rhythms = 28 threads a week). | [V-browser] |
| Hottest skein / busiest weekday | Clear. | |
| Unfinished from past weeks | Tile styled `danger` (red) when above zero. That is a guilt cue, and it contradicts "descriptive, never judgemental". It also excludes nothing; rhythm leftovers count here even though Re-warp excludes them. | [V-code] |

### 3.4 Re-warp ritual

| Check | Result |
|---|---|
| Identifies unfinished past threads | ✔ `carryThreads`: dated before this Monday and not done, **excluding rhythm skeins** [V-code] |
| Suggested weekday | ✔ the same weekday is pre-lit. ⚠ "All → their weekday" can land a thread on a day already past this week [V-code] |
| Individual decisions | ✔ place / distaff / weave / leave |
| Batch actions | ✔ but parallel, unpaced writes (P0-4) |
| Dismissal and retention | ✘ **the position is never reset.** Close after "Leave it" ×2, reopen, and it says "done" while both threads are still waiting [V-test R1]. The component stays mounted and `i` is only ever incremented. |
| Interaction with rhythms | ⚠ rhythm leftovers are excluded (deliberately; a comment explains the "Long walk ×3" bug). **The guide and `LOOM_RHYTHM_DESIGN.md` both promise the opposite** ("Re-warp will offer to carry it forward") [V-code] |
| Duplicate prevention | ✘ none: placing a carried thread where an identical title already sits creates a twin [V-code] |

### 3.5 Drafts

| Check | Result |
|---|---|
| Save, name | ✔ (default "Untitled week") |
| **What is saved** | ✘ **the whole distaff is swept in.** `draftItemsFromWeek` includes every day-less open thread, so each cast duplicates the backlog [V-test D1] |
| Cast onto another week | ✔ maps weekday → date. Orders are copied raw, so they can collide with existing ranks [V-code] |
| Repeating drafts | ⚠ offered on **every week you visit, including long-past ones** [V-test B1] |
| Duplicates | ✘ no guard at all. Casting from the modal doesn't mark the week settled, so the repeat banner then offers the same draft again, and accepting it doubles the week [V-code] |
| Rhythm exclusion | ✔ [V-code, existing tests] |
| Device-local | ✔ as documented. It is a real limitation once Notion is connected (P1-3) |
| Editing | ✘ a draft can't be renamed, updated or previewed; ✕ deletes it with no confirm or undo [V-code] |

### 3.6 Rhythms

| Check | Result |
|---|---|
| Multiple rhythm skeins | ✔ |
| All days / selected weekdays | ✔ the mask is a UI over `days` |
| Duplicate prevention | ✔ per skein + title + day [V-code, tests] |
| Independent completion | ✔ each instance is a real thread |
| Ordering across rhythm skeins | ⚠ by cast order, or by skein order behind the "Rhythm order" toggle; heat uses template rank. Three notions of order for one block |
| Editing canonical templates | ✘ rename/delete act on **all instances in all weeks**, rewriting or erasing history, with no undo [V-test U2, V-code]. Templates can't be reordered |
| A perfect week | ✘ if a skein was flagged after its threads were dated, weaving every instance leaves no template and **next week casts nothing** [V-test M3] |
| Last seven days | ✔ descriptive strip, last seven days including today |
| With Re-warp | ⚠ excluded; contradicts the guide |
| With Drafts | ✔ excluded |
| Banners on past weeks | ✘ offered for any unsettled week, past included [V-test B1]. Casting onto a past week manufactures historical "unfinished" rows |
| Device-local config | ✘ rhythms don't exist on your other device; casting from a second device is the only cross-device route (P1-3) |

### 3.7 Trash and recovery

| Check | Result | How |
|---|---|---|
| 30-day retention, demo | ✔ purged on read | existing tests |
| 30-day retention, live | ✔ Notion's own | [V-docs] |
| Rows deleted in Loom **and** in Notion | ✔ both are trashed pages under the same parent | [V-code], tests |
| `filter.in_trash` | ✔ `{property:'object', value:'page', in_trash:true}` is valid; the filter combines with the object filter ([Search reference](https://developers.notion.com/reference/post-search)) | [V-docs] |
| Version | ✔ asks for `2026-03-11` (documented). Search now also lists `2026-12-01`. Whether `2022-06-28` honours the filter is undocumented; the 400 fallback plus the "each result must itself be trashed" guard makes that safe | [V-docs] |
| Narrowing to Loom's database | ✔ `DEFAULT_DATABASE_ID` is the **database** id (data source `ec41328d-…`), and on 2026-03-11 a row's parent carries `database_id` as well as `data_source_id`. The code comment calling it a "data-source id" is wrong and invites a breaking "fix" | Notion fetch; [V-docs] |
| Restore with `archived:false` | ✔ on the classic version used for PATCH. `2026-03-11` and later **removed `archived`** in favour of `in_trash` ([upgrade guide](https://developers.notion.com/guides/get-started/upgrade-guide-2026-03-11)). If PATCH ever moves version, delete and restore must switch together | [V-docs] |
| Undo restores the original record | ✔ **end to end** through the real `App` in the demo store: unravel → re-ravel → same id, once, and the trash emptied | [V-test U1] |
| Undo of a thread still being created | ✘ resurrects it, then duplicates it (P0-2) | [V-test A2] |
| Ordering after restore | ✔ bottom of skein **and** day (`orderForRestore`); undo puts it back at its own old rank | tests, [V-code] |
| Search-index lag | ✔ live ids are filtered out of the list; a seconds-old delete may not show yet (the undo toast covers that) | [V-code] |
| Partial failure | ✘ the page is restored but the rank write fails, so the row is dropped and the toast says "Couldn't bring that one back" (P0-7) | [V-test A4] |

---

## 4. Planning mechanisms in detail

### 4.1 Ivy-Lee heatmap

| Check | Result |
|---|---|
| Position determines heat | ⚠ **the on-screen index determines heat**: `ThreadList` passes `i` from the filtered list. Typing in search, or toggling "unwoven only", recolours threads [V-code] |
| Reordering changes colour | ✔ for drag. ✘ ↑/↓ can move a thread to the wrong slot (M1) |
| Woven threads | ✘ with woven shown inline, a woven thread keeps its hot slot and pushes open work into the tail [V-browser] |
| Top six clearly distinguished | Twilight ✔ ranks 1–5 at 3.1–5.4:1, but rank 6 (slate) is only 2.45:1 and overflow 1.57:1. Parchment ✘ ranks 2–5 are **2.1–2.8:1**, below the 3:1 non-text minimum (WCAG 1.4.11) [V-browser, computed against `--color-surface`] |
| Grey tail visible | Twilight: barely (a missing bar). Parchment: **inverted**, the tail is the darkest, most visible mark (7.32:1) [V-browser] |
| Rank 6 vs overflow | 1.56:1 between slate and overflow grey: "sixth" and "seventh" look the same [V-browser] |
| Colour as sole carrier | ✘ no rank number, no text, nothing for screen readers |

**Recommendation (P1).**

- Compute heat from the thread's position among **open** threads in the **unfiltered**
  group, so it is stable under search and toggles. Woven threads get no dye.
- Add a non-colour channel: a tiny rank numeral (1–6) on the heat edge on focus or
  hover, plus `aria-label="Rank 2 of 9"`, or a bar whose width steps down 6 → 2 px.
- Give each theme its own ramp tuned to ≥3:1 for ranks 1–6 against `--color-surface`,
  and an overflow that is *visibly quieter* than rank 6 in both themes, such as a
  dashed hairline. "Dye is dye" was a good idea, but the dye must read on both cloths.
- *Files:* `lib/model.js` (`heatColor`, ramps per theme), `ThreadList.jsx`,
  `ThreadRow.jsx` and `.module.css`, `loom.css`.

### 4.2–4.5

Re-warp, Drafts, Rhythms and Trash are covered in §3.4–3.7. The findings carry into §8.

---

## 5. UX and visual design assessment

**Typography.** The hierarchy is clear and characterful: Cinzel for ceremony,
Alegreya for threads, Inter for meta. Problems:

- Cinzel is used for functional labels too (skein titles, the bottom nav, section
  heads, the Tapestry heading). In small caps at 13–15 px it reads slowly and wraps
  badly ("The Tapestry" on two lines at 390 px).
- Recommendation: keep Cinzel for the wordmark, view titles and day names only, and
  use Inter for nav and section chrome.
- Alegreya at its current size and line height is comfortable for thread text [V-browser].

**Breathing room and density.**

- Rows are generous on phones.
- On desktop, columns are wide but titles truncate at two lines, because the trailing
  controls (day chip, ✂, grip) take about 80 px of each row.
- Recommendation: on pointer devices, show ✂ and the day chip on row hover or focus
  only. The grip and knot stay.

**Decoration vs function.**

- The header (rule, ✦, wordmark, tagline) is 142–168 px on every view.
- Recommendation: keep it on first load and in the Tapestry. Elsewhere, shrink it to
  a 44 px sticky bar (small wordmark + week label) once the page scrolls, or always
  under 600 px.
- The faint loom-thread background texture is fine.

**Icon-only controls.**

- The toolbar has six icons (○ ∿ ⌂ ↺ ⧉ 🗑). On touch there are no tooltips, so
  meaning comes only from guessing. The "Fold woven" glyph reads as a house or up-arrow.
- The flash line ("Unwoven only · Fold woven") helps after the fact.
- Recommendation:
  - Move the three filters into one "View" popover with labelled switches.
  - Keep Re-warp (with its badge) and Trash as icons.
  - Drafts goes into the Monday ritual (§8).
  - That takes the toolbar from six icons to search + three.

**Thread rows.** Rows are well built: knot, title, chips, ✂ and grip, with the heat
edge on the left. On touch, ✂ sits 4 px from the day chip and is 20 px wide. Swipes
already cover delete, so move ✂ into a long-press row menu (Rename, Move to day,
Move to skein, Delete), which also makes those actions discoverable.

**Skein headers.** Small, and the actions hide behind icons. Recommendation: Cinzel
title, open/total count, and a "⋯" menu (Rename, Make rhythm, Days, Collapse).

**Quick add.**

- Dashed "✚ thread" pills, visually calm.
- Day adders at the bottom of columns are hard to reach.
- The Skeins composer's two-field split is unclear.
- Recommendation:
  - One global capture field at the top of every planning view, accepting a light
    syntax ("Call Ana #Work tue" → skein Work, Tuesday). Parsing stays local and
    deterministic, with no new metadata.
  - Keep the per-column adders as secondary.

**Modals.**

- DS `Modal`, themed, fine at 360 px [V-browser].
- They don't use `useBackToClose`: Android back closes the PWA instead of the dialog.
- Re-warp's state survives closing (R1).
- Drafts deletes with no confirmation.

**Context menu.** The long-press "Edit in rhythm" menu has `role="menu"` but no focus
management, no Escape handling and no outside-click close [V-code].

**Search and filter.**

- One field: title and skein substring.
- On the Warp, search filters per column, but a match on another week is invisible.
- No result count; Esc doesn't clear it.

**Tapestry charts.**

- Bars have no values.
- The heatmap has no touch read-out.
- Recommendation: tap a week row to see "Week of 1 Dec: 23 woven, 4 open", plus a
  list of what was woven. Replace the danger red with neutral ink. Move the
  completion rate after the descriptive tiles, or replace it with "23 of 31 woven".

**States.**

- Loading: "Warping the loom…" (fine).
- Error: "The loom is out of reach." plus the raw message, Retry and Settings. There
  is no mapping of 401/404/429 to fixes.
- Success: nothing. A rhythm cast or draft cast happens silently, and if 6 of 21
  creates fail you get six toasts that each replace the last.
- Undo: single slot, 5 s, and the toast isn't announced to screen readers (it is
  inserted with `role="status"`).

**Animation and feedback.**

- Haptics exist (`lib/haptics.js`), and swipe resistance is nice.
- Missing:
  - a short settle animation when a thread changes rank, so heat changes can be read
    (FLIP, 150 ms);
  - a woven "ripple" on the knot;
  - a reveal for the undo toast.
- Respect `prefers-reduced-motion` (no check exists today) [V-code].

**Coherence across views.** The Skeins and Warp views share rows and adders. The
Tapestry has a different card style (tiles, cards) that resembles a generic dashboard
more than the rest of Loom. Recommendation: render the Tapestry as a woven cloth (the
heatmap as the hero, figures as a single sentence beneath it) rather than five tiles.

---

## 6. Mobile responsiveness assessment

| Width | Overflow | Days visible | Notes |
|---|---|---|---|
| 360 | none | 1 | 142 px header; toolbar fits but its last icon touches the edge; distaff at about 930 px |
| 390 | none | 1 | 99 of 112 controls under 44 px |
| 412 | none | 1 | same |
| 600 / 820 (tablet) | none | 1 (a 443 / 615 px column) | a portrait tablet shows **one day**; a 3- or 4-day grid would fit |
| 1024 | none | 3 | snapped to today; Mon–Tue off-screen; mirror bar visible |
| 1280 | none | 4 | |
| 1440 | none | about 5 | two-line title truncation with empty space |

[V-browser, all rows.]

**Seven-day navigation.** On phones it is a horizontal snap strip with no day
indicator. You can't see which day comes next or jump to Friday without four swipes.
Recommendation: a sticky M T W T F S S strip under the week nav, showing each day's
open count and a dot for today. Tap to jump; swipe still works.

**Swipe gestures vs day swiping.** Each row sets `touch-action: pan-y` and claims
horizontal pans, so a sideways swipe on a thread weaves or deletes it, while the same
swipe beside it changes day [V-code]. Columns are mostly rows, so this is a real
accidental-delete path. Recommendations:

- Day navigation goes to the strip.
- Row swipes require 40% of the width and show the action label before commit, via
  `src/shared/useSwipeAction`.

**Drag and drop on touch.** It works within the visible column. There is no edge
auto-scroll, so cross-day drag on a phone is impossible. The day mover covers it,
and should be labelled "Move…" in the row menu.

**Touch targets.**

| Control | Size |
|---|---|
| Knot | 22×22 |
| ✂ | 20×26 |
| Grip | 20×28 |
| Day mover | 25×22 |
| Toolbar | 28×28 |
| Skein handle | 16×23 |

The ✂ and grip are below WCAG 2.2's 24 px minimum. Recommendation: 44 px hit areas
through padding or pseudo-elements, with the visuals unchanged.

**Editing and keyboard.**

- Inline edit inputs don't zoom (good).
- A day's adder sits at the bottom of a tall column, and the column doesn't scroll it
  into view above the keyboard.
- There is no `visualViewport` handling for the sticky bottom bar, which can ride
  over the focused input on iOS [H].

**Modals and bottom nav.**

- Modals fit at 360 px.
- The verb bar is clear.
- The mode dot (demo/live) is a 6 px circle with an aria-label, which is
  undiscoverable.

**Skein organisation on mobile.** Dragging a skein by a 16 px handle on a phone is
hard. Add "Move up / Move down" to the skein menu.

---

## 7. Technical and data-integrity audit

### 7.1 Architecture

- React 18 function components, one store hook (`useLoom`), and three context
  providers (theme, lexicon, UI style).
- The DS is used for Modal, Field and Button; everything else is Loom's own CSS
  modules, reskinned through `[data-theme]` tokens. That is clean and respects the DS
  boundary.
- The pure logic in `lib/model.js` (570 lines) is the strongest part.
- View components are large (`WeekView` 416 lines, `SkeinView` 355) and recompute
  groupings on every render without memoisation. That is fine at today's sizes.
- Rhythms are loaded via a dynamic `import()` inside handlers (`App.jsx`) for no
  reason; it is already statically imported.

### 7.2 Findings (P0)

| # | Finding | Evidence | Fix | Files |
|---|---|---|---|---|
| P0-1 | **Edits made during a create are lost.** Patching a `tmp-` id returns early; the create's result replaces the row | [V-test A1] | Keep per-thread pending patches; merge and send them when the create lands | `lib/useLoom.js` |
| P0-2 | **Delete during a create resurrects the thread; undo then duplicates it** | [V-test A2], [V-code] `App.reravel` | "Delete on arrival": archive as soon as the create resolves; undo restores that real id | `lib/useLoom.js`, `App.jsx` |
| P0-3 | **A failed write reverts a later successful one** (whole-row snapshot revert) | [V-test A3] | Revert only the failed fields, and only if they still hold the optimistic value; serialise writes per thread | `lib/useLoom.js` |
| P0-4 | **Bulk writes outrun rate limits and land partly.** The relay allows 20 req/10 s/IP; Notion averages 3 req/s ([limits](https://developers.notion.com/reference/request-limits)). Rhythm cast (e.g. 21 creates), draft cast, Re-warp batch, template rename/delete and multi-restore all fire in parallel with no retry. The relay drops `Retry-After` | [V-code], [V-docs] | Promote Silva's `lib/requestQueue.ts` (token bucket, burst 12, about 1.6/s, 4 attempts, honours Retry-After) to `src/shared/`, and route Loom's client through it. Forward `Retry-After` in `api/notion.js`. Show one progress toast per batch | `src/silva/lib/requestQueue.ts` → `src/shared/`, `api/notion.js`, `lib/notionClient.js` |
| P0-5 | **Rhythm-template delete and rename act on every instance in every week, with no undo.** History erased or rewritten in one swipe | [V-test U2], [V-code] | Scope to this week onward; confirm with a count; batch undo | `App.jsx`, `SkeinView.jsx` |
| P0-6 | **The distaff holds other weeks' dated threads; dragging one strips its date.** It also grows without bound with woven history | [V-test M2] | Distaff = `day == null` only; a quiet "Later: 3" link for future-dated threads | `lib/model.js`, `WeekView.jsx` |
| P0-7 | **A restore can succeed and still vanish** when the follow-up rank write fails | [V-test A4] | Treat the restore as success; queue the rank write | `lib/useLoom.js` |
| P0-8 | **Drafts sweep in the whole distaff; every cast duplicates it.** Casting from the modal doesn't settle the repeat banner, so the same draft can be cast twice | [V-test D1], [V-code] | Snapshot dated threads only (or make "include distaff" an explicit unchecked option). Guard casts by title + day. Settle the week on any cast | `lib/model.js`, `DraftsModal.jsx`, `WeekView.jsx` |
| P0-9 | **Load time grows without bound.** `listThreads` pages through the **entire** database at every launch. Rhythms add 7 × N rows a week, so a year of four daily rhythms is about 1,500 rows, i.e. 15+ sequential requests. Sequential pages share the relay's 20-per-10 s budget with every other call, so a large board risks a failed load [H] | [V-code] for the unbounded load; [H] for the failure threshold | Query a window: `Day` empty, or `Day ≥ 12 weeks ago`, or not done (a Notion filter, no schema change). Fetch older history only when the Tapestry asks | `lib/notionClient.js`, `Tapestry.jsx` |

### 7.3 Findings (P1)

| # | Finding | Evidence | Fix | Files |
|---|---|---|---|---|
| P1-1 | ↑/↓ reorder uses the visible index against the full group | [V-test M1] | Pass `meta.tasks` to `orderForMove` | `WeekView.jsx`, `SkeinView.jsx` |
| P1-2 | A perfect week deletes a routine (templates = undone threads only) | [V-test M3] | One template definition for cast and display; make the day-less seed the explicit template | `lib/model.js` |
| P1-3 | Rhythms, drafts, skein order and cast logs are device-local while threads sync | [V-code] | Store config on one Notion page (no property change; see §10), with `localStorage` as cache | `lib/rhythm.js`, `lib/drafts.js`, `store.js` |
| P1-4 | No re-sync after load: other devices' and Notion edits are invisible until reload | [V-code]; Wanderlist, JoD, Silva and Radar-B all refresh on focus | Refetch on focus after 60 s away; merge by id, keeping pending rows; show "synced n min ago" | `lib/useLoom.js`, `VerbBar.jsx` |
| P1-5 | Re-warp's position persists across openings | [V-test R1] | Reset `i` when `open` turns true | `RewarpRitual.jsx` |
| P1-6 | Rhythm and repeat banners are offered on past weeks | [V-test B1] | Offer for this week and future weeks only | `WeekView.jsx` |
| P1-7 | Heat follows the filtered index; woven threads take hot slots; Parchment ramp contrast; colour-only | [V-code], [V-browser] | §4.1 | `model.js`, `ThreadList.jsx`, `ThreadRow.*`, `loom.css` |
| P1-8 | **Live mode is not offline-capable.** "Local-first" holds only for the demo store. Offline launch in live mode is the error screen; offline writes fail and revert | [V-code] | Cache the last list in `localStorage`; queue writes offline and replay with JoD's outbox rules ("not now" vs "no"); show an offline badge | `useLoom.js`, `localClient.js` |
| P1-9 | Invalid list markup (`ul > div`, nested `li`), toasts not announced, no `prefers-reduced-motion` | [V-browser], [V-code] | `li` slots; a persistent `aria-live` region; motion query | `ThreadList.jsx`, `SkeinView.jsx`, `App.jsx`, CSS |
| P1-10 | No export; demo data can't move to Notion | [V-code] | JSON/CSV download; "Bring demo threads to Notion" with a dry-run count, through the queue | `SettingsModal.jsx`, `localClient.js` |
| P1-11 | Single-slot undo; draft delete with no undo; context menu without focus or Escape | [V-code] | Stacked undo toast; confirm or undo for drafts; menu a11y | `App.jsx`, `DraftsModal.jsx`, `WeekView.jsx` |

### 7.4 Notion integration and proxy

- **Mapping.** `notion.js` is defensive (datetime days are trimmed, missing properties
  get defaults) and well tested.
- **Partial patches.** `patchProps` writes only the touched fields, so a reorder never
  clobbers a title. ✔
- **Proxy.** Stateless, an origin allow-list, a methods allow-list, a version
  allow-list and no logging. ✔ It doesn't forward `Retry-After` (P0-4). Its in-memory
  rate limiter is per serverless instance, so the effective limit varies [H].
- **Errors.** `notionProxy` carries `status` and `retryAfter`; Loom uses neither
  except the trash's 400 fallback.
- **API version risk.** PATCH relies on `archived`, which 2026-03-11 removed. That is
  fine while pinned to 2022-06-28. When the pin moves, Loom must switch to `in_trash`
  in `removeThread`/`restoreThread`. Add a test that pins the field to the version.

### 7.5 Demo vs live consistency

Same surface, same optimistic layer. ✔ The differences:

- Demo writes can't fail, so none of the P0 write races show in demo.
- The demo trash records its own `trashedAt`; live uses `last_edited_time`.
- Demo is genuinely offline-first; live isn't (P1-8).

Recommendation: a "chaos" test client (latency, 429s, failures) in the test suite so
demo-grade tests exercise live-grade behaviour.

### 7.6 PWA and service worker

- Scoped to `/loom-react.html` with its own manifest `id` and cache prefix. ✔
  Enforced by `scripts/pwa-scope.test.js`.
- Navigations are network-first with a cache fallback ✔. Assets use
  stale-while-revalidate into a fixed `loom-cache-v1` ✔. Because the cache name never
  changes, **old hashed bundles from every deploy accumulate forever** [V-code].
  Prune entries not referenced by the latest navigation response, or version the
  cache name at build time.
- `skipWaiting` + `clients.claim` means a new worker takes over mid-session. That is
  safe with network-first HTML.
- Nothing tells the user an update is ready [O].

### 7.7 Security and configuration

- The token lives in `localStorage` on the one origin all apps share, so an XSS in any
  app reads every app's token. This is repo-wide. A CSP in `vercel.json` is the cheap
  mitigation [O].
- `DEFAULT_DATABASE_ID` is the owner's private database. For anyone else, leaving the
  field blank gives a 404 "object not found". The guide nonetheless tells every
  reader to leave it blank (§8).

### 7.8 Test coverage gaps

- Covered: the pure model, the mapping, the Notion and local clients, `useLoom`'s
  basics, and the trash modal.
- Missing:
  - App-level undo (U1);
  - in-flight create interactions (A1–A3);
  - rhythm-template batch actions (U2);
  - the reorder wiring in either view (M1);
  - `groupByWeek` off-week semantics (M2);
  - Re-warp reopening (R1);
  - draft content and duplicate casts (D1);
  - banners on past weeks (B1);
  - heat stability under filters;
  - any browser-level layout test (days visible, targets).

Each [V-test] probe in the scratchpad is ready to become a regression test.

---

## 8. Documentation consistency audit

| Statement | Where | Reality |
|---|---|---|
| "top of each group (just the hot few)" toggle | guide, `LOOM.md`, rhythm design | removed; `topOfGroup` is dead code |
| "Only whole skeins can be reordered (by heat, size or name)" | guide | manual drag only; the sort modes are dead code in `sortSkeinGroups` |
| "The ◐ button (top-right here and in the app)"; "header ⚙" | guide, `LOOM.md`, Settings text | the app has no header buttons; theme lives in Settings only |
| "Tap the ∿ wave → Set as your rhythm"; "your rhythm" (singular) | guide, rhythm design | multiple rhythms, day masks, history, Rhythm order and long-press are undocumented in the guide |
| "Miss one on Thursday? … Re-warp will offer to carry it forward" | guide, rhythm design | rhythm skeins are **excluded** from Re-warp |
| "if a rhythm thread already exists on a day (from a carry-over)" | guide | carry-over can't produce rhythm threads |
| "Editing the rhythm … never mutate threads already placed" | rhythm design | template rename/delete mutates every instance, past ones included |
| Rhythm templates reorderable ("turning Deep work red") | `LOOM.md` | no grip on template rows |
| "Leave the database blank to use the app's built-in default" | guide, Settings hint | works only for the owner's token |
| "It runs offline" / "local-first" | guide, `LOOM.md` | true for the demo only (P1-8) |
| "The Week" view | guide, rhythm design | the app says "The Warp" (Plain: "Week") |
| Distaff = "unspun (day-less) threads" | `LOOM.md`, guide | also every off-week dated thread (P0-6) |
| `DEFAULT_DATABASE_ID` "is a data-source id" | `store.js` | it is the database id |
| Recently unravelled, Rhythm history, interface style, Re-warp batch rules | — | **missing from the guide** |
| Troubleshooting (401 token, 404 not shared, 429, nothing appears, wrong database) | — | **missing** |

**Recommended structure (no duplication):**

- **`public/loom-guide.html`** is the user manual and the single source for "how to
  use".
  - Sections: Start in a minute (three gestures), The three views, The Monday ritual
    (review → re-warp → cast → rank), Rhythms, Drafts, Trash, Two moods / two voices,
    Connect Notion, Troubleshooting.
  - Linked from the first-run hint and from Settings.
- **`LOOM.md`** is the maintainer's document: architecture, invariants (heat, ranks,
  distaff semantics, template rules), data model, file map and decisions. It links to
  the guide for behaviour instead of restating it.
- **`LOOM_RHYTHM_DESIGN.md`**: mark as *historical design record (V1)*, with a header
  pointing to the current behaviour in `LOOM.md`. Don't keep updating it in parallel.
- **This audit** becomes `LOOM_AUDIT.md`, following the repo's `TEMPO_AUDIT.md` /
  `SILVA_AUDIT.md` pattern.
- **Drift guard:** a small test that asserts that every lexicon key the guide names
  exists, and that the guide doesn't mention removed controls (`top of each group`,
  `by heat, size or name`, `◐`). This is cheap and catches exactly the drift found
  here.

---

## 9. Product improvement opportunities

All of these stay inside the thread model: title, skein, day, order, done.

1. **One Monday ritual (P2).** Replace four entry points with one guided pass, opened
   by a single "Weave the week" button (badge-aware), steppable and skippable:
   - *Look back*: last week in one sentence and its woven list, no score.
   - *Carry*: the Re-warp cards.
   - *Cast*: rhythms and repeat drafts as checkboxes, one paced batch.
   - *Rank*: Today's top six (drag).

   Banners disappear. Drafts and Re-warp stay reachable from the menu.
2. **A week that fits (P1).** Desktop: seven columns at `minmax(150px, 1fr)` from
   1,100 px (wrapping titles, trailing controls on hover). Tablet: 3–4 day columns
   plus the strip. Phone: the day strip. Snap to today only on phone. The mirrored
   scrollbar then retires on most screens.
3. **Today focus (P2).** A one-tap "Today" lens: today's open threads, large, top six
   dyed, the rest folded. The daily companion to the weekly plan; most phone sessions
   are "what now?".
4. **Faster capture (P2).** A global capture field with light syntax (`#skein`,
   weekday words, `today`/`tomorrow`). Add a PWA share target and an `?add=` URL for
   iOS Shortcuts and Android share, both landing in the distaff.
5. **Unfinished work (P2).** Count carries on the thread locally. After the third
   carry, the Re-warp card adds a gentle "Still want this?" with *Let it go* (to the
   trash, undoable). This is honest triage without guilt metrics.
6. **Better drafts (P2).** Preview before cast, rename, "update from this week",
   duplicate-safe casts, and an explicit "include distaff" option.
7. **Routines (P2).** Explicit templates (the day-less rows) with drag order; scoped
   edits; and the block always in skein order (retire the toggle).
8. **History that answers questions (P2).**
   - Tap a week in the Tapestry to see what was woven.
   - Show rhythm and work separately ("routines 24 of 28 · work 11 of 19").
   - Neutral styling; drop the danger red and the best-week highlight.
9. **Discoverability (P1).**
   - A ten-second first-run overlay on the demo board: swipe right, swipe left, drag
     the grip.
   - The vocabulary choice offered there ("Loom words / Plain words").
   - Row and skein "⋯" menus that list every action.

**Deliberately not proposed:** notes or tags, backlinks, recurrence rules beyond
weekday masks, per-thread metadata, streaks, scores, charts per habit, or project
management features.

---

## 10. Design-system and collection alignment

| Pattern | Reference apps | Loom today | Action |
|---|---|---|---|
| Paced queue + 429 retry | Silva `requestQueue.ts`, JoD client | none | Promote Silva's to `src/shared/` (read `src/shared/CLAUDE.md`; reconcile with JoD's copy) |
| Offline outbox | JoD (`offlineClient.js`, "not now" vs "no") | none in live mode | Reuse the rules, not necessarily the code |
| Refresh on focus | Wanderlist, JoD, Silva, Radar-B | none | Adopt |
| `useSwipeAction` | Radar-B, Marquee, Wanderlist | own swipe | Adopt for rows; keep Loom's elastic feel via its options |
| `useBackToClose`, `useDialog` | JoD, Wanderlist, Radar-B, Silva | none | Adopt for all five modals |
| Export | Click Deck, InFlow, JoD, KeyPath, Mat Days… | none | Adopt |
| 44 px targets, labelled icon menus | the refreshed apps | 20–28 px icons | Adopt |
| Audit doc with P-levels | Tempo, Silva, WhereItWent | this file | ✔ |

**Keep distinctly Loom:** the two palettes, Cinzel, Alegreya thread text, the heat
edge, the verbs and both voices, and the woven background. Alignment belongs in
behaviour (gestures, dialogs, sync, pacing, targets), not in surface. Loom should not
adopt Journal/Wanderlist's six-palette system or the DS's default component look.

---

## 11. Prioritised roadmap

Each step ends with `npm test`, `npm run typecheck` and `npx eslint src/loom`. Each P0
step starts by turning its probe into a failing test.

### Phase 1: integrity (P0)

| # | Work | Probes | Files |
|---|---|---|---|
| 1 | Shared paced queue; relay forwards `Retry-After`; Loom routes every call through it | — | `src/shared/`, `api/notion.js`, `lib/notionClient.js` |
| 2 | Per-thread serial writes in `useLoom`: patch-during-create, delete-on-arrival, field-level revert, restore success semantics | A1–A4 | `lib/useLoom.js`, `App.jsx` |
| 3 | Rhythm template edits scoped to this week on; confirm; batch undo | U2 | `App.jsx`, `SkeinView.jsx` |
| 4 | Distaff semantics; "Later" link | M2 | `lib/model.js`, `WeekView.jsx` |
| 5 | Drafts: dated-only snapshot, duplicate-safe cast, settle on any cast | D1 | `lib/model.js`, `DraftsModal.jsx`, `WeekView.jsx` |
| 6 | Windowed load (12 weeks + undated + open) | — | `lib/notionClient.js`, `Tapestry.jsx` |

### Phase 2: correctness, phone, heat (P1)

| # | Work | Files |
|---|---|---|
| 7 | Reorder wiring (M1); Re-warp reset (R1); banners only on current and future weeks (B1); one template definition (M3) | views, `RewarpRitual.jsx`, `model.js` |
| 8 | Heat: stable index, woven undyed, per-theme ramps ≥3:1, non-colour rank | `model.js`, `ThreadList.jsx`, `ThreadRow.*`, `loom.css` |
| 9 | The week that fits (desktop 7-up, tablet 3–4, phone day strip); row swipes via `useSwipeAction`; 44 px targets; row "⋯" menu | `WeekView.*`, `ThreadRow.*` |
| 10 | Refresh on focus; offline cache + outbox for live mode | `useLoom.js` |
| 11 | Config to a Notion page (rhythms, drafts, skein order) | `rhythm.js`, `drafts.js`, `store.js` |
| 12 | A11y: list markup, live region, menu focus, reduced motion; back-to-close | components |
| 13 | Export and demo → Notion | `SettingsModal.jsx` |
| 14 | Documentation: rewrite the guide per §8, fix `LOOM.md`, mark the rhythm design doc historical, add the drift test | docs |

### Phase 3: product (P2)

- The Monday ritual.
- Today focus.
- Global capture with light syntax.
- Header collapse.
- A toolbar of search + three icons, with a View popover.
- Skein "⋯" menu (rename, merge, rhythm, days, move).
- Explicit rhythm templates; retire "Rhythm order".
- Draft preview and editing.
- Tapestry: week drill-down, routines vs work, neutral styling, the cloth as hero.
- Retire two of the three interface styles.

### Phase 4: refinements (P3)

- Rank renumbering when a gap falls below 1e-6. [V-test M4]: 51 inserts exhaust the
  gap between ranks 4000 and 5000.
- SW cache pruning and an update toast.
- CSP.
- Share target and `?add=` URL.
- A carry counter with "let it go".
- FLIP rank animation.
- Remove dead code (`topOfGroup`, the sort modes, the dynamic `import()` of
  `rhythm.js`).

---

## 12. Schema decisions that need your call

**No P0 or P1 item requires a change to the five properties.**

| Option | Why | Consequence |
|---|---|---|
| Config on a separate Notion page (recommended for P1-3) | Sync rhythms, drafts and skein order | No property change. One more page to share with the integration (a guide step). Last-write-wins between devices is acceptable for config |
| `Day order` number (optional) | Separate day rank from skein rank (§2) | Additive; null falls back to `Order`, so no migration; Starter Template and guide update |
| Windowed query (P0-9) | Load time | No schema change; a filter on the existing `Day` and `Done` |

Renaming or retyping any existing property would break every installed copy, so none
is proposed. No thread notes or tags are proposed, in keeping with the product's scope.

---

## 13. Implementation status (2026-12-09)

All four phases were implemented in one pass, then the whole diff was reviewed
for bugs and the bugs found were fixed before release.

**Phase 1 (P0): done.** Shared paced queue (`src/shared/requestQueue.ts`,
promoted from Silva; the relay forwards `Retry-After`). Per-thread write rules
in `useLoom` (patch during create, delete on arrival, field-level revert,
restore semantics). Template edits scoped to this week on, with a confirmation
and batch undo. Distaff shows day-less threads only, plus "Later: N". Drafts:
dated-only snapshot (distaff opt-in), duplicate-safe cast. Windowed load (13
weeks plus everything undated).

**Phase 2 (P1): done**, except that row swipes keep Loom's own handler (with
a 40%-of-row threshold and an armed state) rather than `useSwipeAction`, and
there is no per-row "⋯" menu. M1, R1, B1 and M3 fixed. Heat: stable open-thread
ranks, woven undyed, per-theme ramps, width steps and a screen-reader rank. The
week fits each screen (phone strip, 3/4-up tablet, 7-up desktop). Refresh on
focus, offline cache and outbox. Settings-page sync. A11y: list markup, one
live region, menu focus, reduced motion, back-to-close. Export and demo →
Notion. Docs rewritten, with a drift test (`src/loom/docs.test.js`).

**Phase 3 (P2): done**, except a separate Today lens: returning to the
current week already scrolls to today. Plan sheet; capture shorthand
(`#skein`, `@day`); compact phone header; toolbar = search + View + Plan +
More; skein ⋯ menu (rename/merge, move, rhythm); "Rhythm order" retired;
draft rename and editing; Tapestry rewritten without Recharts (drill-down,
routines counted apart, no rate); two of three interface styles retired.

**Phase 4 (P3): partly done.** Done: rank re-spacing (`moveRanks`), service
worker cache cap, share target and `?add=`, dead code removed. Not done: CSP
(no app in the repo has one, and a wrong policy on the inline theme script or
Google Fonts would break production in a way that can't be checked locally;
needs a repo-wide decision); update toast (navigations are network-first, so a
reload always gets the newest page); FLIP animation; a separate carry counter
(Re-warp's "leave it" covers it).

**Final review: bugs found and fixed.**
1. Outbox replay dropped edits made while an op was in flight. The op is now
   marked `busy`, nothing merges into it, and it's removed by that mark.
2. A replayed create searched for its *edited* title, so it could make a twin.
   It now stores what it first sent, and adopts only a single match.
3. Any error without an HTTP status counted as "offline", so a code bug could
   jam the outbox for good. Transport failures are now tagged, and only they
   wait.
4. The offline cache could save rows whose create was still on the wire. It
   no longer does.
5. Undo of an offline delete that had since been sent showed a phantom row.
   It now restores from the trash.
6. Settings sync could let a stale device overwrite newer rhythms and drafts.
   It now pushes only after a successful read, and the page wins if another
   device wrote since.
7. Re-spacing worn-out ranks covered only visible threads. It now covers the
   whole group.
8. Renaming a skein left saved drafts on the old name. They're renamed too.
   Older history outside the load window keeps the old name (documented).
9. "Saving…" could stick after a queued create was deleted. Fixed.
10. At 360–390 px the status chip overlapped the Tapestry tab. On phones it
    now shows only while saving or offline.

**Checks:** `npm test` 651 files / 8,510 tests pass; `npm run typecheck`
clean; `npx eslint` on all changed paths reports no errors (one warning, in an
untouched file); `npm run build` succeeds. In the browser at 360, 390, 412,
820 and 1440 px, in all three views: no horizontal overflow, no overlap in
the bottom bar, no page errors, and `?add=` captures once and strips the URL.
