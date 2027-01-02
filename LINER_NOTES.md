# Liner Notes

What is on the owner's music player, how good each copy is, and what still has to be done to it. The companion of the
`music-library` skill (a Claude plugin, not in this repo). App: `src/liner-notes/`, page `liner-notes-react.html`,
guide `public/liner-notes-guide.html`.

## The bargain

- **The app reads; the skill works.** The app opens the player's drive in the browser, measures every file and says what
  is wrong. Copying, tagging and removing is the skill's: it makes backups, compares hashes and never overwrites. The app
  asks the browser for `mode: 'read'` and never for more. Keep it so.
- **No tokens.** No model is called, so `joins.claude` is false. The one outside service is a public music catalogue, Deezer's and then MusicBrainz's, free and without a key, asked only when the button is pressed (`lib/published.ts`). The only thing that costs is the conversation with the
  skill, and the brief is written to keep it short.
- **Managing files, nothing else.** No recommendations, ratings, playlists or listening history (the owner's words:
  "Nothing more").

## The round

1. **Read the player** (`lib/scan.ts`, `lib/merge.ts`). The first reading opens each file; later ones open only what has another size or date.
   What was there and isn't is let go, after a question when that is much of it (`looksWrong`: another card, a half-mounted drive).
   When a file fails, the drive itself is asked whether it is still there (`alive`): a pulled cable stops the reading and changes nothing (`Unplugged`), a damaged file is `unread`, not missing.
   What was heard is put away as it goes, so a reading that was stopped carries on. `app/connected.ts` looks every few seconds whether the player is there, where the browser may look without asking, and a green or red dot in the top bar says so on every screen. With permission already given it reads by itself, once each time it is connected and not within half an hour of the last reading, and never asks anything then.
2. **What needs a look** (`lib/checks.ts`), as stickers. A full dot is wrong, a hollow one is a question. "It's fine" silences one trouble of one album; "Check again" (`recheck`) reads that album's folder alone and drops the finding if it is solved.
3. **To do** (`lib/suggest.ts`): *To find* (needs files) → *Ready for the skill* → *Done*.
4. **New music.** While the app is open it looks in the music folder every four seconds (`app/musicFolder.ts`, `lib/watch.ts`); a page can't while it is closed, so what came meanwhile is found on opening.
   A release is read once its files have stopped changing. `takeUp` in `lib/arrivals.ts` then gives it to the *To find* job it answers, or makes a job of it if it passes; anything else waits for a decision. What has been acted on is remembered by its files,
   so a job taken off by hand stays off. The first time a folder is chosen nothing new is put on the list, only jobs that waited are answered. *Check again* (`lib/arrivals.ts`) runs the same checklist on the music folder and compares with the player: already there, every track, lengths within 5 seconds, better or not, and whether it fits (`fits`). If the player is plugged in and still allowed, it is read as well (`checkNew`), so what was put right in between, by the skill or by hand, is ticked off and named. Those that pass go on the list with one button (`passing`).
5. **Copy for the skill** (`lib/brief.ts`): one message with every decision in it.
   The skill's answers come back through a file in the music folder (*For the skill*, below): done, not done and why, how far it is. Then the player is read by itself.
6. The next reading **settles** the list (`settle` in `lib/merge.ts`): what it finds done is ticked off with what came of it, and an album
   that still has something wrong is offered as a new to-do. Nobody has to tell the app anything.

**The player's top folders** (`CATEGORIES` in `domain.ts`): `Album/Artist/Year - Title`, `OST/Year - Title` (or `OST/Show/…`),
`Classical/…` as agreed each time, and since 2026-12-29 `VA/Year - Title` (or `VA/Series/…`) for compilations, whose artist is
Various Artists unless a series folder names it (`fromFolder`). A release is guessed VA (`suggest`, after OST and Classical) by the
compilation flag (TCMP, COMPILATION), an album artist of Various Artists or VA, a compilation series (`COMPILATION_SERIES`: **Late
Night Tales always goes to VA**, the owner's word, and DJ-Kicks, Back to Mine, fabric and their like), many artists with few
tracks by the album's own (`manyArtists`: four tracks or more, three lead artists or more, the album artist leading fewer than
half, guests after "feat." not counted), or, with no album artist, more than two artists. The skill guesses the same way. A
Late Night Tales job still waiting under Album is moved to VA when the app opens (`seriesToVA`). Notion's
Category select takes the new option on the first row that carries it.

## The checks

| | Rule |
|---|---|
| Low bitrate | under 192 kbps; variable under 144 on average (a V2 is about 190, a V4 about 165), unless LAME wrote its own setting: V0 to V4 pass however quiet the music |
| Missing tracks | a gap in the numbers, or fewer than "of N" says. Where a published list is known, it alone decides (`absent`) |
| Unreadable | the file is there and can't be opened |
| Cut off | the length in the file's own header (Xing/Info/VBRI, FLAC STREAMINFO) is longer than what is there |
| Very short | under 20 seconds. A question, never a fault: its to-do is *Check the published track lengths*, not *Better copy*. With a published list it is answered: quiet if meant to be so, *Better copy* if less than half is there |
| Mixed quality, Tags, No cover, Cover won't show, Twice | questions, never "wrong" |
| The sound test | decodes three tracks of middling length and looks for the pitch where the treble ends (`lib/audio/ceiling.ts`). A wall under 18.5 kHz is an encoder's; a slope is quiet or old music and says nothing |

192 is the owner's floor, and it is the skill's too: change it in both. An album is as good as its worst track.

**Files Chrome hides** (found on the owner's player, 2026-12-28). A folder given with `showDirectoryPicker` is listed without
the files whose names hold a control or format character (`hidesFile` in `lib/names.ts`), and nothing says so: three tracks
of a Japanese album were called missing, and the last one wasn't even missed. An `<input webkitdirectory>` lists them, so *Read every
file* reads that way, and their names are flagged under Tags. Later quick readings can't see them either, so `stillHidden` keeps them until
something visible takes their place or everything is read again.

**What the buttons say** (the owner, 2026-12-28: "take off from music album, what does it mean?"). A button names the thing it does and where:
*Remove from the player*, never *Take off*. A removal is moved to the laptop, so the form says that it isn't deleted. Whatever goes on the to-do list says so, and that the player hasn't changed yet.
*Remove* is for the player only; a job is *deleted* and a finished one *cleared*. Notion's old "Take off" is still read (`WAS_REMOVE`).

**Variable MP3** (the owner, 2026-12-28) is not a mix: tracks at different averages, or next to a constant 320, are left alone
unless one is too low (`sources` in `lib/quality.ts`). Without a Xing or VBRI header the rate is taken from twelve places in the file.
When a check changes its mind, raise `RULES` in `merge.ts` so that Notion is told; when files are measured better, `HEARING` in `scan.ts`.

**Published lists.** Of an album's many editions the one that asks for the least speaks, a track of another name in the same place is another version and not a hole,
and no sure match means no claim: a false alarm is worse here than a silence. On an edition sold as deluxe, anniversary and the like, what comes after the album's own last track is an extra and not missing (`withoutExtras`).
Deezer is asked first since 2026-12-28, three albums at a time: MusicBrainz turned away four questions of five that evening and got nowhere with a whole player, where Deezer knew 27 of 30 test albums at their exact length in seven seconds.
Deezer lets no other site's page read its answers, so two rewrites in `vercel.json` pass them on (no serverless function); `vite.config.js` does it in development. MusicBrainz is the second try, for a single album only (`deep`). The skill's script does the same, and where a short track is
as long as published it adds "Very short" to the row's *Marked fine*, the one thing it writes to Notion. The app takes that over
at its next sync, and the reading after ticks the to-do off (`settle`).
A missing track stands in the album's track list by name (`absent`), and a job names every one of them (`missingWords`). A job written before the names were known is reworded when they are, and when one of the tracks comes (`reworded` in `merge.ts`); the words around it stay.

**Limits, all of them told in the guide:** reading needs Chrome or Edge on a computer to remember the drive (elsewhere a
folder is chosen each time, and a phone shows what Notion has); a browser can't ask for free space, so it is the card's size less the files;
an MP3 with no header can't be known to be cut off; a mono 128 keeps its treble, so the sound test passes it (the bitrate check doesn't).
MP3 and FLAC only.

### What the player can show

The player is a Hidizs AP30. Its limits are in `lib/shows.ts`, from [an independent reading of its firmware](https://github.com/ensui-dev/hidizs-ap30-docs):
unofficial, mostly from code, and not tried on the owner's own player. The skill has the same numbers; change them in both.

- **A cover** shows up to 600 × 600 pixels, up to 256 KB and as an ordinary (baseline) JPEG. Anything else is the default picture, and
  the player doesn't say why. The app reads only a picture's first markers (`lib/audio/picture.ts`), and claims nothing when they don't tell.
- **In a FLAC**, a track number like "1/12" runs into the year, and a title, artist, album, genre or album artist over 127 characters
  into the tag after it. MP3 is not affected. A plain 104 can't be written shorter and is left alone.
- **One job, not a hundred.** Most of a collection can have this at once, so *Make all N fit the player* puts a single job on the list (`EVERY`,
  known by its title), which a reading ticks off when no album is left with it. An album's own job works too.
- **It isn't news.** The first reading that looks for it changes a hundred verdicts and no file, so the albums aren't listed as changed (`renew`).
- **New music isn't warned about it**: the skill makes covers fit on the way to the player, and the laptop keeps the full size.

## Data

What Marginalia, its sibling for books, needs as well (the drive, the databases on a page, the trail, the light of a cover) is in `src/shared/`,
with the read button, the sign in the top bar, reading by itself and the folder watch (`DriveStatus`, `useReadsItself`, `useFolderWatch`);
the old paths here re-export it.

On the device in IndexedDB (`store/`), and in Notion when connected: `joins.data` is both. Settings, theme and the
demo/own choice are `liner-notes:*` in localStorage; the filter and where each list was scrolled to last as long as the tab (`app/nav.ts`). The history of readings (`past`) is on the device and in its backup, not in Notion. The demo (`data/demo.ts`) is invented, kept apart, and never sent.

**Two databases, found by name on one page** (`store/schema.ts` is the list of columns; the app adds a missing one and
says so when one has the wrong type):

- **Liner Notes — Albums**, a row an album. *Track list* holds the tracks as lines a person can read and the app reads back
  (`lib/lines.ts`; a round-trip test holds it), so 1,500 tracks cost about 120 rows and not 1,500.
  The database's description says when the player was last read.
- **Liner Notes — To do.**

A reading owns the facts; *Note*, *Marked fine* and to-dos are the person's and can be changed in Notion too. What is
changed here and not yet sent wins over what is there. A row Notion refuses is named in Settings and the rest goes on. Another page in Settings
means everything is sent there anew (`elsewhere`), and the old page is left as it was. So does a database made anew on the same page (`SENT_TABLES`).

**Who read the player last decides** (31 December 2026). The page's description says when that was, and is looked at with every sync. The device that did
the last reading knows what is on the player: a row missing in Notion is written again. Every other device, a phone above all, takes the rows at their word,
also those of a second reading on the same day, and an album whose row is gone has left (`absorb`, `reads`). Before this a phone sent a removed album back, and it
returned everywhere. A published list goes with the music it was compared with, on every device (`keepsList`).

An album whose folder is gone is looked for elsewhere before it counts as gone (`mergeReading`): by name, by its music (`sameMusic`: as many tracks,
each as long), then as the same title and year under another artist (`sameAlbum`; a soundtrack's or a compilation's artist is whatever its folder says). It keeps its
row, note and dates, and its jobs follow it. `reunite` puts back together the ones an earlier version took for two.

One tab sends at a time (`oneTab`, a browser lock): two open tabs once sent every new job twice within the same second. Before it
sends, a tab takes in what the other has kept (`catchUp`). A row that a query leaves out is asked for by itself before it is taken for deleted,
because Notion's index runs a little behind (`late`). Two open jobs that say the same word for word become one (`oneEach`), the same one on every device, and so does an album with two rows (`oneRowEach`).

Live page: Dev → App Databases → Liner Notes. A new column goes in the Starter Template on the same day.

## Look

The frame, the menu, sections, buttons and the light are in [`src/collection/`](src/collection/CLAUDE.md), taken from this app and shared with Marginalia and End Credits: change them there.

A listening room lit by the record in front (the owner, 2026-12-28: "more spectacular and inviting … music oriented", and no notes or staves). The header of
`styles/palette.css` rules it and `palette.test.ts` keeps the orange to itself; `src/collection/collection.test.ts` holds the contrast for every hue a cover can give. `lib/light.ts` finds the colour, `app/lights.ts` keeps it and lights the page.
The things in the room (`styles/stage.module.css`): the crate and its fader (`Crate.tsx`), the record with a groove a track and its arm (`Record.tsx`), the groove (`Groove.tsx`), the level meter for the card (`Meter.tsx`).
Orange means "this needs you" and nothing else. From 1180px the pages stand in the top bar, below that in a dock at the bottom (low and in one line on a phone held sideways). A message shows above an open form, never over it.
**Nothing is put in a box** (the owner, 2026-12-28: "fluid … lighter … more peaceful"). A section is set apart by space, a large heading and light; a button is a wash of ink, a field is a line. The tests fail on a framed panel.
**Nothing is stranded** (same day). The *Player* page hangs from its middle, as the crate does, so one finding or nine sit alike; what can be done with an album stands right under its words, never across the page; lists, *New music* and *Settings* take two columns where there is room.

**It talks like a person** (same day, about "Numbers skipped, or fewer than were published": "make it sound like a human talking to a human"). Say what it means for the music, not what the program found: "A song stops before it's over". Two kinds of wording stay as they are, because something reads them:
the names in `TROUBLE[…].filter` and `TIER_LABEL` are Notion's options, and a job's `LENGTHS` and `Tracks 4 … not there` are read by the skill; `plain` in `checks.ts` says the latter in words for the screen.
A `view-transition-name` on an element with a blurred child switches the blur off: name the child.

## For the skill

The skill is a plugin on the owner's account, not in this repo. Since 2026-12-28 its script does all the work on files, for the
whole list at once: `music.py jobs <file>` previews, `go` carries out and picks up after a pulled cable, `undo` puts it all back.

- **`jobs` reads the message of *Copy for the skill* as it is.** The verbs in `KIND` and the lines written by `line` in
  `lib/brief.ts` are what it looks for: change their wording there and in the script's `from_app` together.
- An *Add* carries `artist:` and `album:` on lines of their own, since the files' tags may say something else and the name can't be taken apart again. A note is one line, however it was typed.
- **The script judges by the app's rules**, ported to Python: `quality.ts`, `checks.ts`, `sameKey` in `names.ts`, the readers and the sound test in `lib/audio/`,
  and `published.ts`. Change a rule in both, or the two will disagree about the same album.
- *Fit the covers and track numbers of every album on the player* is the one line that names no album. The script rewrites only what stands
  before the music, in the room that is there, and keeps the old tags on the laptop for `undo`. It needs Pillow, a free Python package.
- Asked to "do what's in Liner Notes" with no list, the skill reads "Liner Notes — To do", Status "Ready for the skill". It answers
  questions about the player from "Liner Notes — Albums", so renaming a column there is a change to the skill too.
- For missing tracks it reads `Tracks 4 “Title” (3:28), 9 “Title” (4:01) not there` in the note (`wanted`) and finds the files by name and length. That wording is `missingWords` in `checks.ts`.
- **It answers in `liner-notes.json`**, at the top of the music folder, which the app watches anyway (`lib/answers.ts`): no Notion, no tokens. Each job of the message ends in `ref: <the to-do's id>`, or for a list read from Notion the row's App ID or page id.
  `{"answers": [{"ref", "how", "at", "text"}], "work": {"at", "done", "total"} | null}`. `how` is `aside` (not done, and why), `files` (not done, other files are needed), `done` (believed once the player has been read after it), `open` (put back by undo) or
  `answer` (to a question). The latest answer to a job stands. The app writes what it heard to the *From the skill* column, so the phone knows it too. A job the skill gave back isn't copied again until the owner decides.
- It writes one thing to Notion: "Very short" in *Marked fine*, where the published length agrees.

## Roadmap

- **A second copy of the player's music in Google Drive** (the owner's idea, 2026-12-28; not started). A memory card fails without warning, and an album that is only on the player would be gone. In outline:
  1. The skill gets a job *Keep a copy*: it copies albums that are only on the player into the laptop's library, with the same hash checks as everything else.
  2. Google Drive for desktop, set to back up that library folder, does the uploading. No upload code, no Google sign-in in this app and no tokens; Claude's own Drive connector is not made for gigabytes of music.
  3. The app shows which albums have no second copy, by comparing the player with the library folder it may already read, and puts them on the list with one button.

  To settle first: a free Google account holds 15 GB, shared with mail and photos, which is less than a full card, so either a larger plan or a choice of albums; and whether the laptop has room for everything.

## Tests

`npm test -- src/liner-notes`. Most MP3s are made from nothing by `lib/audio/fixtures/make.ts`; the four files beside it are a few seconds of generated sound. No real music is in the repo.
`store/fixtures/fakeNotion.ts` refuses what the real one would.
- **VA, a fourth top folder (29 December 2026, the owner's ask).** Compilations by various artists go under `VA/Year - Title` (or `VA/Series/…`); see *The player's top folders* above. The `music-library` skill files them the same way (script version 7).
- **Track names in OST and VA (29 December 2026, the owner's ask).** The `music-library` skill names a soundtrack's and a compilation's tracks `NN - Artist - Title`, by each track's own artist tag, said once when the title repeats it; with no artist tag it proposes the one in a `1-01 - Artist - Title` file name. Older soundtracks keep their names. The app reads albums by folder and tags, so it needed no change.
- **Late Night Tales always to VA, and a stricter compilation guess (29 December 2026, the owner's word).** See *The player's top folders*: the compilation flag, a series title and `manyArtists` join the album-artist rule, in the app and the skill alike (script version 8 on the owner's account); jobs already waiting under Album for a series volume move to VA when the app opens (`seriesToVA`).
- **New music lists its tracks (29 December 2026, the owner's ask).** A release in the music folder shows the same track list as an album on the player (`components/TrackList.tsx`, shared by both): a missing track stands in its place in the warning colour, "missing", by name once a published list knows it. The demo's *Low Lamps* lacks track 6 to show it.
- **An album that is there twice loses one copy (31 December 2026).** A *Remove* job is about its folder and nothing else: it is done when that folder is gone, also while the other copy stays or its row still waits to leave Notion (`settle`). A fix for several albums at once never asks for both copies to go: the better one, by the same measure as the *Space* page, is left alone (`fixable`).
- **No "no longer on the player" (29 December 2026, the owner's word: "i don't want to track that").** A reading that doesn't find an album lets it go: off the list, its Notion row trashed, nothing kept as gone. The filter, the album page's panel and *Put it back*, the Player's "No longer there" line and History's *Gone* group are gone. `forgetLeft` lets go what an earlier version kept (after `reunite`, which still pairs a moved album first). The wrong-card guard stays: more than 5 and over a fifth missing still asks first, now "they'll be taken off the list". The `gone` field stays in the type and in Notion's *On the player* / *Left on* columns, only so older rows and backups still read.
