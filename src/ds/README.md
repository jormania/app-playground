# Design System (`src/ds/`)

The fresh, reusable design system that **new** apps build on. All existing apps
and resources (see [`LEGACY.md`](../../LEGACY.md)) are out of scope and must never
import from here.

## Layout (grows as the system matures)

```
src/ds/
  tokens.css        ← single source of truth for colour/type/space/radius
  components/        Button, Field, Modal, NumberStepper, Card, SegmentedControl,
                      ChoiceChips, ChoiceGroup, HintedAction, IconButton … prop-driven, app-agnostic, each with its own
                      .module.css and a render/smoke test
  showcase/           the live workbench rendered at /ds-showcase.html
  index.ts            re-exports everything consumers import
```

## Rules

- **Tokens only, never raw values.** Components read `var(--color-*)`,
  `var(--space-*)`, etc. Rebranding = editing `tokens.css` alone.
- **App-agnostic.** A DS component knows nothing about any specific app. The test:
  could it drop into a totally different app unchanged? If not, it's an app
  screen, not a DS component.
- **A control that changes its label must not change its size.** Swapping
  "Save" for "Saving..." on press made `ModalFooter`'s button grow, which on a
  phone was enough to wrap the whole footer onto a second line mid-save. Render
  both labels stacked in one grid cell and hide the inactive one, so the
  element is laid out for its widest state from the start.
- **Add new components to the showcase.** `/ds-showcase.html` (`npm run dev`,
  then open that path) renders every component in every state with a
  light/dark toggle — it's both the live workbench and the proof a new
  component's API actually works. A future Storybook over these components is
  what would let `/design-sync` publish them to claude.ai/design.

## Status

Seven components shipped and in use by the apps built on this system (Tempo,
Law of the Day, The Cabinet): `Button`, `Field`, `Modal`, `NumberStepper`,
`Card`, `SegmentedControl`, `IconButton`. Each has a CSS Module, a render/smoke
test, and a showcase entry. Extend this list by following the workflow above.
(Sol Odyssey is a "new" app too, but keeps its own self-contained component
set on the Claude Design System convention — see its own `DESIGN.md` — rather
than importing this generic `src/ds/`.)

**Choices (2026-12-10).** `ChoiceChips` is a wrapping row of pill choices: `mode="one"` is a radio group whose
chosen option's `hint` is said beneath; `mode="many"` is a row of toggles. Use it where options are words, more
than three, or longer than a segmented track holds; keep `SegmentedControl` for a compact two- or three-way
switch. `ChoiceGroup` heads one such row (a small accent heading, an optional line on what it's for), and
`HintedAction` puts a line under a button saying what it does — for a form where two buttons are a real choice.
Its heading reads the app's `--font-label`, `--label-size` and `--label-track` when they are set. First used by
The Long Listen's sitting card; the rest of the apps move over through REFACTOR_BACKLOG R-063 and R-064.

## What the redesigns taught (December 2026)

Learned app by app in the 2026-12 redesigns and carried across. They are about reading and
touching, not style: each app keeps its own palette, type and character.

- **One family of colour, and one warm or strong colour with one meaning.** Shares of a whole are
  told by depth, in the order their key lists them (InFlow). Hold it with a `palette.test`.
- **4.5:1 for text, 3:1 for lines and edges, in both themes; nothing under about 11.5 px**, a
  chart's labels included. Draw a chart at its real width: a 640-wide drawing scaled to a phone
  had 6 px labels.
- **Names wrap, figures never do.** Cut with "…" only where one line is the point (Loom's
  threads, The Long Listen's date line).
- **A choice may be outlined.** An app drawn in hairlines sets `--segment-on-bg`,
  `--segment-on-ink` and `--segment-on-edge` in its palette. Raised-key and tile apps
  (WhereItWent, Lexi5, KeyPath) keep the fill.
- **Apps that serve one errand share one look** (`src/city/`: Radar-B, Marquee, Wanderlist; `src/collection/`: Liner Notes, Marginalia, End Credits), and are
  told apart by a family of colour, a mark, and one screen of their own.
- **`ToastStack` is a slip of the app's paper** with a mark for how it went, not a coloured slab.
- **A tap is not a hover.** A phone sends `mouseenter` just before a tap, so a chart that both
  previews on enter and toggles on click undoes itself. Preview for `pointerType === 'mouse'` only
  (`src/inflow/components/usePick.ts`).
- **Dates as people write them**, never `2026-12-05`, outside exports.
- **Room under the last line** for whatever floats at the foot of the screen.
- **Back closes what is on top.** Wrap the app's root in `<BackCloses.Provider value>` and every DS
  dialog closes on the phone's Back instead of leaving the app; an overlay or screen of the app's
  own calls `useBackToClose`. Where leaving by accident costs something (a practice, a night),
  the first Back warns and the second leaves (Tempo's Player, Yoru's Session).
- **What removes something offers Undo**, in the app's own message, for long enough to reach it.
- **A gesture nobody can see gets a card, once** (Loom's `FirstRunHint`, WhereItWent's `RowHint`).
- **Tapping the tab you are on goes back to its top**, and a page opens at its top.
- **Name the font you load.** `main` imports 'Inter Variable'; `'Inter'` alone falls back to
  whatever the device has, silently. Check with `document.fonts`.
- **Contrast has a test**: beside the palette, or in `looks.test.js` for the apps without one.
- **Where prose is written, it can be spoken** (`src/shared/Dictated.tsx`), and the app's guide says
  where the sound goes.
