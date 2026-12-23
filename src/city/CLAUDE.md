# `src/city/`: the design Radar-B, Marquee and Wanderlist share

The three are one package for going out in Bucharest: **Radar-B finds, Marquee watches, Wanderlist
keeps**, and the first two feed the third. They read as sisters. Only these three import from here.

**The same in all three**, and changed here, never in one app:

- The skeleton: `Masthead` (name and state, the app's one action, search, funnel, ⋯), `Bar` (which part
  of the list, "Show as" at the right), the week, `KindRow`, then the list. `CityNav` is at the foot of
  a phone and above the masthead on a wide screen. The same control is at the same place in all three.
- The bar and the week are glass while the list scrolls under them (`.ct-stick::before`, Mat Days' values).
  Keep the blur on that layer: on the bar itself it would trap the menu's fixed scrim.
  The three names at the foot of a phone have the fainter one.
- `Card` is every event, in both sizes. Each kind of information has its own line and colour: when and
  price, name, about, where, facts. A tap opens it; right is the yes, left the other; the round
  button is the yes again. Marquee's nights and Wanderlist's stop are the only additions.
- `useDays` + `WeekStrip`: sections carry `data-day`; the marker follows the scroll and a tap goes there.
- `Notice` + `useNotices(app, stamp)`: a warning swipes away until the data is read again.
- `Sheet` (filters, in the order kind, where, when, state, price), `KeepSheet`, `Pager`, `Menu`.
- Names and headings in Alegreya; everything else in Inter. No capitals, no typewriter labels. Hairlines,
  no boxes. Words are in `words.js`, English and Romanian.

**What flows between them:**

- `handoff.js`: the day, kind, words or event in front of you go along in the link (`#/at?…`), once.
- `ledger.js`: Radar-B and Marquee each leave a brief of their list in localStorage, so the others can
  say "3 in Marquee" on a day and "also in" on an event. Nothing depends on it.
- `settings.js`: theme, swiping, full screen and compact are one choice, written to each app's own prefs.
- Notion's 429 is waited out with `patientProxy` (`src/shared/patient.ts`), since every app shares one relay allowance (20 in 10 s).

**What tells them apart**, and stays in each app:

| | Radar-B | Marquee | Wanderlist |
|---|---|---|---|
| Family of colour | honey | lobby violet | map blue |
| Mark | a cell of honeycomb | a ticket; inside the app a bulb, lit in brass: tickets left | a ring, a stop on a route |
| Its own screen furniture | Check, which runs the skill | posters, nights as bulbs, venues | the dashed route, the month, the map |
| The warm second colour | rust: be careful | brass: you can still get in | rose: time is running out |

A sister's colour appears in another app only on what leads to it: "in Wanderlist" is map blue in
Radar-B and Marquee; a "Source: Marquee" line in Wanderlist is violet. The marks differ in shape as well, since colour alone was not enough. `--city-radar`,
`--city-marquee` and `--city-wanderlist` hold them, in every palette. `city.test.js` checks
contrast, that each app keeps to its family, and that nobody else imports this folder.

`city.css` reads the design system's `--color-*` names, which each app's `palette.css` fills.
Wanderlist has eight palettes and doesn't load `src/ds/`, so use no `--space-*` or `--radius-*` here.
