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
