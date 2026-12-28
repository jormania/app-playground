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
   What was there and isn't is marked as gone, after a question when that is much of it (`looksWrong`: another card, a half-mounted drive).
   When a file fails, the drive itself is asked whether it is still there (`alive`): a pulled cable stops the reading and changes nothing (`Unplugged`), a damaged file is `unread`, not missing.
   What was heard is put away as it goes, so a reading that was stopped carries on. `app/connected.ts` looks every few seconds whether the player is there, where the browser may look without asking, and a green or red dot in the top bar says so on every screen. With permission already given it reads by itself on opening, once a visit, and never asks anything then.
2. **What needs a look** (`lib/checks.ts`), as stickers. Filled is wrong, outlined is a question. "It's fine" silences one trouble of one album; "Check again" (`recheck`) reads that album's folder alone and drops the finding if it is solved.
3. **To do** (`lib/suggest.ts`): *To find* (needs files) → *Ready for the skill* → *Done*.
4. **Check the Music folder** (`lib/arrivals.ts`) runs the same checklist on the music folder and compares with the player: already there, every track, lengths within 5 seconds, better or not, and whether it fits (`fits`). If the player is plugged in and still allowed, it is read as well (`checkNew`), so what was put right in between, by the skill or by hand, is ticked off and named. Those that pass go on the list with one button (`passing`).
5. **Copy for the skill** (`lib/brief.ts`): one message with every decision in it.
6. The next reading **settles** the list (`settle` in `lib/merge.ts`): what it finds done is ticked off with what came of it, and an album
   that still has something wrong is offered as a new to-do. Nobody has to tell the app anything.

## The checks

| | Rule |
|---|---|
| Low bitrate | under 192 kbps; variable under 144 on average (a V2 is about 190, a V4 about 165), unless LAME wrote its own setting: V0 to V4 pass however quiet the music |
| Missing tracks | a gap in the numbers, or fewer than "of N" says. Where a published list is known, it alone decides (`absent`) |
| Unreadable | the file is there and can't be opened |
| Cut off | the length in the file's own header (Xing/Info/VBRI, FLAC STREAMINFO) is longer than what is there |
| Very short | under 20 seconds. A question, never a fault: its to-do is *Check the published track lengths*, not *Better copy*. With a published list it is answered: quiet if meant to be so, *Better copy* if less than half is there |
| Mixed quality, Tags, No cover, Twice | questions, never "wrong" |
| The sound test | decodes three tracks of middling length and looks for the pitch where the treble ends (`lib/audio/ceiling.ts`). A wall under 18.5 kHz is an encoder's; a slope is quiet or old music and says nothing |

192 is the owner's floor, and it is the skill's too: change it in both. An album is as good as its worst track.

**Files Chrome hides** (found on the owner's player, 2026-12-28). A folder given with `showDirectoryPicker` is listed without
the files whose names hold a control or format character (`hidesFile` in `lib/names.ts`), and nothing says so: three tracks
of a Japanese album were called missing, and the last one wasn't even missed. An `<input webkitdirectory>` lists them, so *Read every
file* reads that way, and their names are flagged under Tags. Later quick readings can't see them either, so `stillHidden` keeps them until
something visible takes their place or everything is read again.

**What the buttons say** (the owner, 2026-12-28: "take off from music album, what does it mean?"). A button names the thing it does and where:
*Remove from the player*, never *Take off*. A removal is moved to the laptop, so the form says that it isn't deleted, and the page of an album
that has left offers *Put it back on the player*. Whatever goes on the to-do list says so, and that the player hasn't changed yet.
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

## Data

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
means everything is sent there anew (`elsewhere`), and the old page is left as it was.

An album whose folder is gone is looked for elsewhere before it counts as gone (`mergeReading`): by name, by its music (`sameMusic`: as many tracks,
each as long), then as the same title and year under another artist (`sameAlbum`; a soundtrack's artist is whatever its folder says). It keeps its
row, note and dates, and its jobs follow it. `reunite` puts back together the ones an earlier version took for two.

One tab sends at a time (`oneTab`, a browser lock): two open tabs once sent every new job twice within the same second. Before it
sends, a tab takes in what the other has kept (`catchUp`). A row that a query leaves out is asked for by itself before it is taken for deleted,
because Notion's index runs a little behind (`late`). Two open jobs that say the same word for word become one (`oneEach`), the same one on every device, and so does an album with two rows (`oneRowEach`).

Live page: Dev → App Databases → Liner Notes. A new column goes in the Starter Template on the same day.

## Look

The back of a record sleeve; the header of `styles/palette.css` rules it and `palette.test.ts` holds it. Its two drawings are the
barcode (the player, a bar an album) and the groove (an album, a bar a track). Orange means "this needs you" and nothing else.

## For the skill

The skill is a plugin on the owner's account, not in this repo. Since 2026-12-28 its script does all the work on files, for the
whole list at once: `music.py jobs <file>` previews, `go` carries out and picks up after a pulled cable, `undo` puts it all back.

- **`jobs` reads the message of *Copy for the skill* as it is.** The verbs in `KIND` and the lines written by `line` in
  `lib/brief.ts` are what it looks for: change their wording there and in the script's `from_app` together.
- An *Add* carries `artist:` and `album:` on lines of their own, since the files' tags may say something else and the name can't be taken apart again. A note is one line, however it was typed.
- **The script judges by the app's rules**, ported to Python: `quality.ts`, `checks.ts`, `sameKey` in `names.ts`, the readers and the sound test in `lib/audio/`,
  and `published.ts`. Change a rule in both, or the two will disagree about the same album.
- Asked to "do what's in Liner Notes" with no list, the skill reads "Liner Notes — To do", Status "Ready for the skill". It answers
  questions about the player from "Liner Notes — Albums", so renaming a column there is a change to the skill too.
- For missing tracks it reads `Tracks 4 “Title” (3:28), 9 “Title” (4:01) not there` in the note (`wanted`) and finds the files by name and length. That wording is `missingWords` in `checks.ts`.
- It writes one thing to Notion: "Very short" in *Marked fine*, where the published length agrees.

## Tests

`npm test -- src/liner-notes`. Most MP3s are made from nothing by `lib/audio/fixtures/make.ts`; the four files beside it are a few seconds of generated sound. No real music is in the repo.
`store/fixtures/fakeNotion.ts` refuses what the real one would.
