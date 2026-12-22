# `src/city/`: the design Radar-B, Marquee and Wanderlist share

The three are one package for going out in Bucharest: **Radar-B finds, Marquee watches, Wanderlist
keeps**, and the first two feed the third. They read as sisters. Only these three import from here.

**The same in all three**, and changed here, never in one app:

- The skeleton, top to bottom: the three names (`CityNav`), the masthead (name, what state it is in,
  round icons on the right), the bar that stays put while you scroll (outlined pills), the week,
  then the list.
- An event reads *when · name · where · about · small facts*, on every card (`ct-when`, `ct-name`,
  `ct-where`, `ct-about`, `ct-facts`). Hairlines between, no boxes.
- Names and headings in Alegreya; everything else in Inter. No capitals, no typewriter labels.
- `WeekStrip`: the next seven days, today first, a mark for how full each is; a tap goes there.
- Notices, the first-visit card, pills, the toast, the swipe reveal, the foot pager.

**What tells them apart**, and stays in each app:

| | Radar-B | Marquee | Wanderlist |
|---|---|---|---|
| Family of colour | honey | lobby plum | map blue |
| Mark | a cell of honeycomb: recommended | a bulb, lit in brass: tickets left | a stop on a route: yours to visit |
| Its own screen furniture | lenses by day | posters, nights as bulbs, filters by venue | the dashed route, ticks, the month |
| The warm second colour | rust: be careful | brass: you can still get in | coral: time is running out |

A sister's colour appears in another app only on what leads to it: "in Wanderlist" is map blue in
Radar-B and Marquee; a "Source: Marquee" line in Wanderlist is plum. `--city-radar`,
`--city-marquee` and `--city-wanderlist` hold them, in every palette. `city.test.js` checks
contrast, that each app keeps to its family, and that nobody else imports this folder.

`city.css` reads the design system's `--color-*` names, which each app's `palette.css` fills.
Wanderlist has eight palettes and doesn't load `src/ds/`, so use no `--space-*` or `--radius-*` here.
