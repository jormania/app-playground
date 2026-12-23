# Lexi5

**[coneofcold.vercel.app/lexi5-react.html](https://coneofcold.vercel.app/lexi5-react.html)**

A daily 5-letter word challenge built with React and Vite, featuring multiple curated dictionaries, comprehensive statistics, and a clean interface using the shared design system.

## Data & Curation
The game ships four dictionaries, ordered easiest to hardest, switchable in Settings:
- **Lite**: 344 hand-picked, everyday words — appropriate for a younger/less-practiced reader.
- **Standard**: The official original 2,309 word answers.
- **Expanded**: The 5,757 words from the Stanford GraphBase frequency list.
- **Expert**: The official list of 13,106 allowed guesses (including obscure words).

Standard/Expanded/Expert are generated via `scripts/curate-lexi5-dictionary.mjs`. Lite is
hand-curated directly in `src/lexi5/data/words.json` (not script-generated — word difficulty
isn't something the source lists encode, so it needed a human pass) and validated against the
guess list by the same script's invariants (5 letters, lowercase, real dictionary entries).

A fifth option, **Custom (AI Curated)**, is user-generated: with an Anthropic API key (the one every app
shares) in Settings → "AI Curation", configure your preferred Claude model (Haiku or Sonnet), the desired word count (up to 1,000 words), and an optional freeform theme (e.g., "Space", "Hard vocabulary"). The AI then curates a tailored list on the
fly. The key is never sent to or stored on our server — the request goes through a Vercel edge
rewrite (`/api/anthropic-proxy` → `api.anthropic.com`, see `vercel.json`) straight to Anthropic.
The **Custom** option is disabled in the dropdown until a list has actually been curated, so you
can't accidentally select a dictionary that silently falls back to Standard. You can easily reset a themed list back to a normal list using the "Curate Vanilla" button, or completely clear the list at any time from the Settings menu.

Switching dictionaries (built-in or Custom) always deals a fresh word immediately and shows a
toast confirming the switch — it never silently keeps playing the old word under a new label, and
it never counts as a loss.

### Non-repeating word cycles
Each dictionary's answer words are served from a deterministic shuffled order (seeded from the
list's own contents, so re-curating Custom reshuffles automatically) rather than a raw hash
lookup. This guarantees no word repeats until every word in that list has been used exactly once;
once a list's cycle completes it reshuffles and starts over, with a toast letting you know. This
also means Custom re-curation is the only way to avoid ever seeing a repeat past that list's size
— which was a real gap in the original implementation (words could collide well before the list
was exhausted). This position/cycle math (`getWordProgress` in `lib/gameState.js`) is a function
of `(dictionary, date, iteration)` — it doesn't matter how much you switch between dictionaries
and back; a given built-in dictionary's position on a given day is always the same, so nothing
needs "refreshing" just from navigating away and back.

Endless mode (`iteration > 0`) reports its own lap count through the list for progress/staleness
purposes, separate from Crown's calendar-anchored one — so a handful of Endless plays doesn't look
like the whole list got exhausted. `getWordProgress`'s `cycleNumber` used to fold a large offset
(`total * 100`) straight in for this, which meant it was always ≥100 for *any* Endless game — the
Custom "you've used every word" banner could fire after only two Endless plays on a 27-word list.
`getWordProgress` now reports Endless's real lap count (`floor((iteration - 1) / total)`) instead,
so the banner/toasts that key off it reflect how many words have actually been played.

That fix intentionally stops at *reporting*. `getWord` — which actually picks the word — does
**not** reuse `getWordProgress`'s numbers for Endless; it keeps computing its own cycleNumber/
position from that same `total * 100 + iteration` offset, unchanged, in a path of its own. Neither
Crown's nor Endless's word is persisted (both are re-derived from `(date/dictionary, iteration)` on
every load — see `App.jsx`), and a shared seed link (`handleShareBoard`) encodes `iteration` for
Endless games too, so changing *which* word an iteration maps to would silently corrupt an
in-progress Endless game's tile colors on its next load or resolve a previously-shared Endless link
to a different word — the same class of bug avoided for Crown, just less obvious since it needed
tracing through what `total * 100` was actually protecting. That offset was never the source of the
staleness bug in the first place: it already keeps Endless's shuffle order from colliding with
Crown's (Crown doesn't reach cycleNumber 100 for centuries on any real list size), so it didn't need
to change at all — only the number surfaced to the UI did.

For the built-in dictionaries, "cycle" is anchored to the Unix epoch — fine, since those lists
never change. **Custom is the one exception**: it's anchored to whenever it was last curated
(`markCustomDictionaryCurated`, storing `lexi5_custom_dict_epoch`), not the epoch. Without that
anchor, "cycle number" would be days-since-1970 divided by list length — since that's already
~20,000 days, a freshly curated list would look already-cycled on the day it's created. (This
shipped as a real bug once: refreshing the Custom list didn't clear the "used every word" banner,
because the banner was reading the un-anchored epoch-relative cycle number.) A list saved before
this anchor existed self-heals by anchoring to the first day it's read, rather than claiming
instant staleness.

Unlike the built-in lists (which just reshuffle silently once their cycle completes), Custom
requires the player to take an action to get fresh words — re-curate. So once Custom's cycle has
wrapped at least once *since it was curated*, a persistent banner stays up on the main screen (not
just the one-off toast, which is easy to miss) until you tap **Refresh Now**, which jumps straight
into Settings with the curation panel already open.

## Code layout
Game logic lives in focused modules under `src/lexi5/lib/`, with `gameState.js` kept as a
thin re-export barrel so every existing import path (and the whole test suite) works
unchanged — the same promotion pattern used for `useWakeLock`:
- `score.js` — **the** tile scorer (`scoreGuess`, `keyStatuses`). Board, the keyboard and
  the share card all call it. There used to be three separate implementations; the share
  card's skipped the letter-consumption step and painted yellows the board never showed.
- `hardMode.js` — `validateHardMode`, extracted from a 55-line block inlined in `App.jsx`.
- `words.js` — PRNG, shuffle cache, `getWord`/`getWordProgress`, `parseSeed`.
- `dictionaries.js` — built-in lists and the whole Custom-list lifecycle.
- `stats.js` — statistics schema, migrations, Crown-win history.
- `useGameState.js` — the React hook.
- `useToastQueue.ts` — the queued toast (see Toast notifications below).
- `undo.js` — one-step undo for the three destructive actions.
- `definition.ts` — `fetchDefinition`, the one call to `api.dictionaryapi.dev`. Classifies the
  outcome as `found` / `not-found` / `error` rather than collapsing everything into a catch
  block, so a word the API simply doesn't have an entry for (`not-found`, its own 404 or a
  200 with nothing usable) doesn't get reported to the player as a connectivity problem.
- `useShareResult.ts` — the one "share your result" action (see Sharing above).

`App.jsx` owns a single `definition` cache keyed by word (`{ word, status, text }`), fetched
through `requestDefinition`. Both the mid-game hint button and the post-game reveal in
`<Stats>` (passed down as props) read/write this same cache, so using a hint and then
finishing the game doesn't fetch the same word's definition from the API twice. The hint is
only marked used (`lexi5_hint_used`, burning the button) once `requestDefinition` actually
returns `found` — a failed or empty lookup no longer costs the player their hint.

The pure-logic modules are **TypeScript and covered by `npm run typecheck`** (`src/lexi5/lib`
is in `tsconfig.json`); the components remain JSX by repo convention. A closed `Config` type
is what stops a setting being read before it exists in `DEFAULT_CONFIG` — how the High
Contrast toggle shipped as an uncontrolled input.

**Word data is loaded on demand.** The four answer lists and the 13,106-word guess list
were one statically-imported `words.json` (277 KB raw / 97 KB gzipped) in the initial
bundle; they're separate chunks now, so only the selected dictionary is fetched.
`words.json` stays the hand-maintained source and `data/dataSync.test.js` pins the splits
to it — drift there would mean the app serving a different word than the source says.
There is deliberately **no fallback to another list** when one hasn't loaded: `main.jsx`
blocks first render on the active dictionary and switching awaits the new one, because
quietly substituting Standard would hand the player a different puzzle.

**All storage goes through [`src/shared/storage.ts`](src/shared/storage.ts)**, whose helpers
can't throw. An unguarded `setItem` inside an effect is an uncaught render error — in Safari
private mode or at quota it unmounted the app to a blank page. `lib/storageBoundary.test.js`
fails the suite if a direct `localStorage` write reappears, the same way
`src/ds/boundary.test.js` guards the design-system boundary. `components/ErrorBoundary.jsx`
catches whatever still gets through and offers to clear Lexi5's keys.

## Game State
State is entirely local to the device and tracked via `localStorage` keys:
- `lexi5_stats`: Lifetime statistics (played, won, streaks, guess distribution), one bucket per
  dictionary (`lite`, `standard`, `expanded`, `expert`, `custom`).
- `lexi5_game`: The current active game state, keyed to the current date and dictionary.
- `lexi5_config`: User preferences (theme, difficulty, dictionary).
- `lexi5_custom_dict`: The AI-curated word list, if one has been generated.

All of it except the game in play can also be kept in Notion as a full copy, to restore on another device
(`lib/copy.js`, on [`src/shared/notionCopy.ts`](src/shared/notionCopy.ts); 2026-12-23). One device at a time.

The daily word itself needs no server round-trip — it's derived deterministically from the local
date and the (statically bundled, so identical for every install) dictionary contents. The
optional Custom dictionary curation feature does call out through the Vercel edge rewrite
described above, so the app isn't *entirely* server-free, but nothing about normal gameplay
requires network access once loaded. The service worker precaches the entry document,
manifest and icons on install and serves navigations network-first with a cached fallback,
so the installed app opens offline — including from a `?seed=` share link, which falls back
to the cached shell.

## Toast notifications
The app surfaces state changes/errors via a lightweight in-app toast (not blocking native
`alert()`s) at these points:
- Invalid guess (wrong length / not in word list), Hard Mode rule violations.
- Switching dictionaries — confirms the new dictionary and that a fresh word was dealt.
- A custom dictionary running low on words (warns when 3 or fewer words remain).
- A dictionary's word cycle completing and reshuffling.
- Falling back off an unavailable Custom dictionary (storage cleared, or a shared seed link
  referencing a Custom list you don't have).
- Curating/refreshing the Custom dictionary (success, or a readable error inline in Settings).
  Every curation failure is worded by us, including the two shapes that used to be
  hostile: a reply truncated before its closing bracket, and a bracket span that
  isn't valid JSON (a trailing comma is the usual way). Both fall through to the
  same sweep for complete quoted words, and only a reply with no words in it at
  all produces an error — R-023, which until 2026-09-22 handed the player V8's
  own parser message.
- Copying/sharing the result (link copy and its failure path).
- A hint request that came back empty or failed (see Hints & definitions below) — the one
  toast that can fire from a `fetch`, so it's the one place a "check your connection"
  message has to actually mean that and not just "the API said no".
- Resetting statistics, clearing the Custom list, and refreshing it — these three carry an
  **Undo** action (see `lib/undo.js`), since each destroys unrecoverable local state and
  refreshing also discards the current list's cycle progress. The snapshot is a single slot
  and lives only as long as its toast.

Implemented by `lib/useToastQueue.ts`, and **portalled to `<body>` above the modal
z-index range** — `.app` is `position: fixed`, which creates a stacking context, so a toast
rendered inside it was painted over by any open modal. Every toast fired from Settings was
invisible until that was fixed. Toasts queue rather than overwrite: if one fires while another's still showing, it waits its
turn instead of silently clobbering the first (immediate repeats of the *same* message are
deduped against what's showing/queued, so e.g. mashing Enter on an invalid guess doesn't pile
up a run of identical toasts). The toast itself renders with `role="status" aria-live="polite"
aria-atomic="true"` so screen readers announce it.

## The look: letter tiles on a table (2026-12-21)
Bone and jade tiles on a green table. The rules that hold it together:

- **Light comes from above.** Raised things (tiles, keys, Play Again) carry a darker side
  below them (`--*-edge`) and a cast shadow; the empty cells are wells, shaded along the top.
- **A tile is a slab, not a card.** `Board.jsx` draws a scored tile as two faces 10px apart
  with top and bottom edges, turned in 3D by CSS alone. The un-revealed face draws its letter
  from `data-letter`, so each letter is in the DOM once. The edges are visible only while a
  tile moves; at rest they make the browser split the faces and draw hairlines.
- **Nothing gives the row away early.** The flip fills *backwards* as well as forwards, the
  keys wait 1.4s to take their colour, and Play Again appears at 1.7s. All three used to
  show the outcome the instant Enter was pressed. Retime the flip and they move with it.
- **Cinzel 700** is cut into the tiles, the wordmark, headlines and dialog titles
  (`fonts.css`); everything read as text, keys included, is Inter.
- `components/Tiles.jsx` is the small static version: wordmark, the answer after a loss,
  the How to play example.
- **The Archive's fortnight is fourteen tiles**, oldest first, jade when solved; Statistics says
  the distribution in a sentence above its bars (`lib/guessesInWords.ts`).
- **Landscape phones** get the board and keyboard side by side.
- `lib/palette.test.js` measures every fill/ink pair in all four palettes, reading
  `App.module.css` directly. Keep palette values as six-digit hex so it can.
- **The icon** is the wordmark's ends, a bone L and a jade 5 (`public/lexi5-icon.svg`, `lexi5-logo.svg` for the tab), with
  the letters as outlines; rebuild the PNGs with `node scripts/generate-lexi5-icons.mjs`. The
  installed app keeps the shared snowflake (CLAUDE.md, "PWA icon").
- `public/lexi5-guide.html` carries a copy of the palette and follows the app's theme.
- The table colour is also written in `lib/config.ts` and `lexi5-react.html` (browser bar)
  and in the manifest. Change them together.

## Theming gotcha: this app maps DS tokens onto its own palette
`App.module.css`'s `:root` block re-maps several `--color-*` custom properties
(`--color-surface`, `--color-ink`, `--color-border`, `--color-surface-2`, `--color-muted`) so
that `src/ds/` components (Modal, SegmentedControl, Field, etc.) render in Lexi5's own
palette instead of the design system's default Solarized/Tokyo Night theme.

Two things to watch if you touch this:
1. **Every mapping must be re-declared in the `:root[data-theme="dark"]` block too**, not just
   the base `:root`. DS's own dark-theme rule for these same properties is an attribute-qualified
   selector (`:root[data-theme="dark"]`), which is *more specific* than a bare `:root` — a mapping
   left only in the light block gets silently overridden by DS's own dark value. This exact bug
   shipped once already (Modal titles and stat numbers briefly rendered in DS's lavender ink
   instead of white).
2. **`--color-surface-2` is intentionally its own value, not an alias for another token.** DS
   pairs `--color-surface-2` with `--color-muted` as a background/foreground combo
   (SegmentedControl's track+inactive-label, Modal's close-button hover, IconButton). It was
   once aliased to a gray identical to dark mode's `--text-subtle`, which made muted text
   invisible. `main.jsx` also imports `../ds/tokens.css`
   *before* `./App` for the same reason — so Lexi5's own CSS loads later and wins same-specificity
   cascade ties (this matters for the light theme, where the DS/Lexi5 rules for these tokens are
   equally specific).

## Icons: lucide, never pasted markup
Every glyph in the app comes from `lucide-react` — the header actions in `App.jsx`, the
share and play marks in `Stats.jsx`/`Archive.jsx`, and the theme picker's
system/light/dark triple in `Settings.jsx` (`Monitor`/`Sun`/`Moon` at `size={16}`). That
last one used to be three blocks of pasted Feather markup; it was converted on 2026-09-30
(backlog P-001b) so the app draws one icon family rather than two. The library is already
in the bundle, so an import costs less than a paste.

The only `<svg>` left in `src/lexi5/` is the pair in `App.jsx` that builds the **data-URI
favicons** — those are not icons and must stay inline.

## Features & Polish
- **Crown Mode vs Infinite**: The first game played each day is the "Crown" word, which tracks its own special streak separate from infinite practice mode. The UI now intelligently displays the global session streak by default, enabling players of endless custom games to track their active win streaks continuously.
- **Smart Keyboard**: An optional setting that adds positional memory (small dots) to yellow keys, reminding you which positions you've already tried a letter in. The dots are decorative/`aria-hidden`; every key's actual Wordle status (correct/present/absent) is exposed to assistive tech via `aria-label` regardless of this setting, since color alone doesn't reach a screen reader.
- **High Contrast Mode**: An optional blue/orange palette swap for the green/yellow tiles, for players with color vision deficiencies that make the default palette hard to distinguish. Set as `data-high-contrast` on `<html>` (`lib/config.ts`), because dialogs portal to `<body>` and never saw it while it sat on the app shell.
- **Sharing**: One Share action (`lib/useShareResult.ts`), used identically by the result bar and
  the Statistics panel — a score, an emoji grid (`lib/share.ts`'s `buildShareText`), and a link to
  play the same word, never the answer. Used to be three: a rendered `html2canvas` image, a plain
  emoji grid, and a plain stats-text summary, each telling a friend a slightly different thing for
  the same game. The header's link-only "Share game link" is deliberately separate — it invites
  someone to *today's* word before you've necessarily finished, which a result share can't do.
- **Getting back to a new game**: A "Play Again" button sits below the board itself whenever
  `gameState.status !== 'playing'`, independent of the dismissible result bar above it. The
  result bar's own path back to a new game was through its "Stats" button; dismissing the bar
  (its `X` only hides the summary text, not the game-over state) used to leave the board frozen
  with no visible next step short of remembering to reopen Stats.
- **Animations & Haptics**: Letters are set down into their wells, guesses turn over tile by tile, an invalid word shakes, and a winning row is tossed and caught. Includes mobile `navigator.vibrate` haptics and tile-coloured confetti upon beating the Crown word. The layout features `overscroll-behavior-y: none` to prevent native browser pull-to-refresh from squishing viewport elements.
- **Hard Mode**: Revealed hints must be used in subsequent guesses (and green letters must remain in their exact positions).
- **Accessibility**: keyboard keys expose their Wordle status via `aria-label` (colour is
  otherwise the only signal); the toast is a `role="status"` live region; every animation
  and the confetti burst are skipped under `prefers-reduced-motion`; tile fills are paired
  with explicit `--tile-*-ink` tokens so text contrast follows the palette — High Contrast
  Mode previously kept white ink on its light fills and measured *worse* (1.93:1) than the
  default palette it replaces.
- **Screen Wake Lock**: The screen stays awake only while an active game is actually on screen
  (`gameState.status === 'playing'` and no Settings/Stats/Archive/forfeit modal is open) — moving
  to any menu, winning, or forfeiting drops back to default OS sleep behavior. Uses
  `src/shared/useWakeLock.ts`, promoted there once Lexi5 became a third app needing it (Tempo and
  Yoru re-export it from their old paths).
- **Statistics Management**: In-progress games are automatically forfeited if left unfinished past midnight (recorded as a loss against the dictionary that game was playing), and users have the option to securely reset their statistics via a destructive confirmation modal. Guess distributions intelligently omit the "0" text for empty bars for a cleaner look.
- **Daily Archive**: A modal accessible via the calendar icon allowing players to look up the past 14 days of Crown words for any dictionary. Built-in lists are derived (they never change); **Custom shows only days actually played**, recorded in `lexi5_served` — recomputing it against the current list meant re-curation made the Archive display words that were never that day's answer.
- **Result bar**: When a game ends, a dismissible card takes the keyboard's place and reports the outcome (with the answer in tiles after a loss) plus Share and Stats, so the board neither moves nor gets covered, rather than the Stats modal opening itself over the finished board mid-animation.
- **Reveal link stays lowercase in the DOM**: The post-game "The word was: WORD" Wiktionary link
  displays uppercase via CSS (`text-transform: uppercase` on `.wordRevealWord`) but its actual text
  content — and the link's `href` — stay lowercase. English Wiktionary treats a capitalized title as
  a *different, case-sensitive page* (often a surname/proper-noun entry, e.g. "Gully" vs "gully"). If
  the on-screen text itself were the literal uppercase string, a phone's "search selected text" /
  circle-to-search on that word would search the all-caps string directly — bypassing our correct
  lowercase `href` entirely — and could land on the wrong, unrelated entry.
- **PWA**: Fully installable as an offline-first app, registered in The Cabinet.

See [`LEXI5_ROADMAP.md`](LEXI5_ROADMAP.md) for deferred/optional follow-ups from the 2026-08-08 audit.
