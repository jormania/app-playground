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
- `Cover` is every picture: three tries, then a tile in the app's colour with the sign of the event's kind.
  A ticket seller's logo counts as no picture (`isStock`). In a list the slot is always there; `EventHead`
  on the page has none when there is no picture, a poster beside the words, a wide one above them.
- An event's page has one order: Back, place in the list and Hide or Edit; picture, kind, name, state;
  when; where; cost and tickets; the other two apps; the words; then what only that app has. What you can
  do is in `Pager`, fixed at the foot, the main button last, with the previous and next at either side.
- From 1080 px the app's box takes `ct-two` (`Wide.jsx`) and `.ct-over` is the right half beside the
  list, not a layer over it: no focus trap, nothing inert, and the list marks its `current` card. The
  narrow page and the wide one are the same component.
- Only what changes a decision is marked in a list. The ordinary state goes without a word.
- `Card` is every event, in both sizes. Each kind of information has its own line and colour: when and
  price, name, about, where, facts. A tap opens it; right is the yes, left the other; the round
  button is the yes again. Marquee's nights and Wanderlist's stop are the only additions.
- `useDays` + `WeekStrip`: sections carry `data-day`; the marker follows the scroll and a tap goes there.
  A day's bar is measured against the fullest day of its week; in Wanderlist's blue, a ring is a day with a plan and a filled circle one you are going on (`plans.js`), the same in all three, beside a plan's name under a day and in Wanderlist's own list too. Something only kept in Wanderlist has no circle. A day with only a plan is in the list too, so a mark always leads somewhere.
- `sameEvent` needs the day where the title is only a kind of evening (`byDay`, "Concert simfonic").
- `KeptFold`: Radar-B and Marquee list what is still to be decided on, and put what is in Wanderlist under one
  line of its day. Every number leaves it out; a search folds nothing. `reveal` opens the fold a row is in
  before scrolling to it. `DayHead`'s `listed` keeps a plan from being named twice.
- `PlaceRow` goes under `KindRow` once a kind is chosen, never before (Marquee uses it).
- `Notice` + `useNotices(app, stamp)`: a warning swipes away until the data is read again.
- `Sheet` (filters, in the order kind, where, when, state, price), `KeepSheet`, `Pager`, `Menu`.
- Names and headings in Alegreya; everything else in Inter. No capitals, no typewriter labels. Hairlines,
  no boxes. Words are in `words.js`, English and Romanian.

**What flows between them:**

- `handoff.js`: the day, kind, words or event in front of you go along in the link (`#/at?…`), once.
- `ledger.js`: Radar-B and Marquee each leave a brief of their list in localStorage, so the others can
  say "3 in Marquee" on a day (what isn't kept yet) and "also in" on an event. Nothing depends on it.
- `settings.js`: theme, swiping, full screen and compact are one choice, written to each app's own prefs.
- Notion's 429 is waited out with `patientProxy` (`src/shared/patient.ts`), since every app shares one relay allowance (20 in 10 s).

**What tells them apart**, and stays in each app:

| | Radar-B | Marquee | Wanderlist |
|---|---|---|---|
| Family of colour | honey | lobby violet | map blue |
| Mark | a cell of honeycomb | a ticket | a ring, a stop on a route |
| Its own screen furniture | Check, which runs the skill | posters, nights, venues | the stops of what is planned, the month, the map |
| The warm second colour | rust: be careful | brass: you can still get in | rose: time is running out |

A sister's colour appears in another app only on what leads to it: "in Wanderlist" is map blue in
Radar-B and Marquee; a "Source: Marquee" line in Wanderlist is violet. The marks differ in shape as well, since colour alone was not enough. `--city-radar`,
`--city-marquee` and `--city-wanderlist` hold them, in every palette. `city.test.js` checks
contrast, that each app keeps to its family, and that nobody else imports this folder.

`city.css` reads the design system's `--color-*` names, which each app's `palette.css` fills.
Wanderlist has eight palettes and doesn't load `src/ds/`, so use no `--space-*` or `--radius-*` here.
