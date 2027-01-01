# `src/collection/`: the design Liner Notes, Marginalia and End Credits share

Three apps about what you keep: **Liner Notes** for the music on the player, **Marginalia** for the books on the Kobo, **End Credits** for the films
and series you watched. They read as siblings, as the three in `src/city/` do. Only these import from here. **Liner Notes is the parent** (the owner, 2026-12-30): in doubt, it is done as it is there.

**The same in all**, and changed here, never in one app:

- `Shell`: the name at the left, the places in the middle (at the foot below 1180 px), how Notion and the device are, the guide and Settings at the right.
  The demo's line under it. The names at the end of every page, so each leads to the others.
- `Backlight` and `lamp.ts`: the page is lit by the cover in front, and `--lamp` is that colour wherever something is chosen or measured.
- `flick.ts` and `Fader.tsx`: a row to flick through and the fader under it (Liner Notes' crate, Marginalia's shelf, End Credits' posters). The app draws its things and says where each stands.
- The front page, in the same order in both: the row, a sentence that says how things stand (`.hero`), the search (`SearchFor`, first on a phone), then one matter after another, centred (`.bands`). `.start` is what it is before there is anything.
- `bits.tsx`: `Panel` (a section: its sign, a name and air, never a box), `More`, `FirstFew`, `Leds`, `PageHead` (back, and the neighbours in the list), `ShowAs`, `Halves` (two sides of one page, for a page that has come to answer two questions), `Ask`.
- `Levels.tsx`: how many of each, as a name, a number and a row of lights (*Quality*, *Your interests*, *Prize winners*). A row leads somewhere or opens
  in place, never both. `then` lights a second part, turned down (read, then waiting), `under` is a line below, and `on` marks the one chosen. `Timeline.tsx`: *History*, what each reading of the device brought. `Start.tsx`: the front page before there is anything.
- `Entry.tsx`: the head of the page of an album, a book or a title, in one order: the picture, its name, by whom and when, how it stands with you, the one thing you most likely came to do; then
  `Particulars` (what is known of it, each thing under its name) and what else you can do. A record and a book on its stand fill a phone's width and have the words under them. A poster doesn't, so they stand `beside` it.
- `collection.module.css`: the classes of all that, and the words, buttons and links. `collection.css`: tokens, and how `src/ds/`'s fields, choices, toasts and dialogs look here.
- Search and filters are `src/shared/FilterBar.tsx`: search, *Filters*, *Order*, then what was found with *Show as* at the right.
- `checks.ts` and `Checks.tsx`: what is wrong with a thing you own and how it is put right. `Sticker`, `Checklist` (on its own page), `NeedsALook` (on Liner Notes' front page; Marginalia has it in one line), `Stations`
  (where the jobs stand), `Working` (a run of the skill), `HandOver` (*Copy for the skill*), and the file a skill answers in (`parseAnswers`). Each app has its own checks and its own skill
  (`music-library`, `book-library`); how they look and what they are called on *To do* is one. A finding always has a way out in the app.
- `kin.ts` and `SameName.tsx`: on the page of an album, a book or a film, what goes by the same name in the other two, as links that open it there.
  It reads the sisters' own libraries on this device, by name alone, and writes nothing. An app that changes how it keeps its titles changes `HOW` there too.
- `Settings.tsx`: *Showing* and *Look* first, what stands under Notion, and erasing at the end. The demo is called the demo.

**How an app adds to it.** Its `styles/index.ts` is `styled(own)`: a class they both have gives both, the app's last, so an app writes only what differs. What is shared
gets the same classes from `Look`, which `Shell` provides. `main.tsx` loads `collection.css` before the app's `palette.css`.

**What tells them apart**, and stays in each app:

| | Liner Notes | Marginalia | End Credits |
|---|---|---|---|
| Ground | cool: near-white, near-black | warm: paper, the same with the lights down | a cinema's dark with a breath of green, its foyer by day |
| Its one strong colour | orange: this needs you | pencil red: your hand | subtitle yellow: something is missing |
| Typeface | Archivo throughout | Archivo for the app, a serif for what comes from a book | Archivo throughout |
| Its things | crate, record, groove, meter | shelf, a book that turns to show its cover, fore-edge, spines, the fold, drawn jackets | a row of posters, an evening in its month, an episode as a light in its season |

A cover never lights the page in the app's own strong colour (`notOrange`, `notPencil`, `notYellow`). `collection.test.ts` holds the contrast of every palette under
every hue, keeps boxes out, and fails when an app draws a shared part again or anybody else imports this folder.

**A class name is one name across the shared sheet and the app's own**: `styled` joins the two, so an app's `.again` also gets whatever the shared `.again` says. Marginalia's *Reread a passage* stood in bold for that reason (2026-12-31). Before naming a class in an app, look for it in `collection.module.css`; use the same name only to change the same thing.
