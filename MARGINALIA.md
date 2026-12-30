# Marginalia

What is on the owner's Kobo, how far each book has been read, and every passage marked in it. App: `src/marginalia/`,
page `marginalia-react.html`, guide `public/marginalia-guide.html`. Built 2026-12-29 beside Liner Notes, with which it
shares its plumbing and not its look.

## The bargain

- **It only reads.** Calibre converts and sends the books. The app asks the browser for `mode: 'read'` and never for more.
- **No model.** *What next* is plain rules (`lib/next.ts`), so `joins.claude` is false. The owner may want a little Haiku or
  Sonnet later: ask first, then go through `ClaudePanel` like every app.
- **Say what is known, and from where.** A period taken from an edition's date is not a period: `isSure` is false, and no
  shelf, count or filter uses it. The book's own page says that the date is this edition's.
- **Nora's PocketBook is not in it.** Its books are kept apart, at the owner's wish.

## A reading

1. `lib/device.ts` finds `.kobo/KoboReader.sqlite` in the drive (or takes that file alone) and `metadata.calibre` beside it.
2. The write-ahead log is put back first (`src/shared/kobo/wal.ts`): `sql.js` sees one file, and the newest reading may be in `-wal`.
3. `lib/kobo.ts` reads books, places, marks and collections. Every column is asked for before it is used. Previews, Pocket
   articles, books that are only in the cloud and deleted marks are left out.
4. `lib/merge.ts` compares with what is kept and makes the news. A book sent again under another file name keeps its row and its
   notes: it is known by Calibre's id, or else by title and author. Without an author it isn't guessed. One that isn't there is marked
   `gone`, after a question when that is much of the library or all of it (`looksWrong`). Once finished it stays finished, whatever the
   Kobo says after a book was sent again. Its count of hours begins again then: in doubt too little is added, never the same hours twice.
   A mark that is missing while its book is still there is kept too: a Kobo can lose them when a book is sent again.
   A list of marks that can't be read at all changes nothing (`unmarked`), and the app says so.
5. `lib/epub.ts` opens each book's own file once, and again only when its size changes: words, contents, subjects, cover. It reads
   the few parts it needs out of the zip and not the whole file. This also places each note in the book. What was opened is kept
   every eight books, so a reading that was stopped goes on where it was.

Measured on an invented Kobo of 320 books (Chromium, a fast disk): the books appear in under a second, opening them all took
about 35 seconds, a second reading under one. A real cable is slower.

**The schema isn't published by Kobo.** What the code expects comes from Silva's import, from public descriptions by others, and from
memory. The tests and the invented Kobo are built on the same expectations, so they can't prove them.

### Pending device checks

To be looked at on the owner's Kobo the first time, and struck off here:

- [ ] The model is named right (`.kobo/version`; Libra 2 is id 388, Libra Colour 390).
- [ ] The number of books is that on the Kobo, with no previews or articles among them.
- [ ] A few percentages and chapters are those on its screen.
- [ ] *Time read* is plausible: `TimeSpentReading` is taken for seconds.
- [ ] A book sent again under the same name, and under another: what the Kobo then says of its hours, status and notes.
- [ ] Dates near midnight: does the Kobo write a zone (`Z`) with its times, and are they in UTC?
- [ ] Finished dates are there (`LastTimeFinishedReading`), and those read long ago aren't all one day.
- [ ] Covers come up for PDFs too: they are found by a hash of the image's id (`coverPaths`).
- [ ] Manga is sorted as such, from CBZ and from EPUBs made of pictures.
- [x] Open Library answers from the live site, ratings too (29 December 2026). It files a work under its first title and in its own script, so
  `lib/openLibrary.ts` asks in free text and matches editions; a year resting on fewer than three editions isn't used.
- [ ] *How it begins* shows the book's first words and not a preface or a note on the text (`beginningIn`).
- [ ] *Find it in Calibre* opens Calibre at the book (`calibre://show-book/<library>/<id>` once the library is read, else
  `calibre://search/<library>?q=…`), on the computer that has Calibre.
- [ ] The browser gives the Calibre folder and keeps it, `metadata.db` can be read while Calibre is open, and a changed tag arrives by itself.
- [ ] *In Calibre, not on the Kobo* holds nothing that is on the Kobo, a book sent a minute ago included.
- [ ] *What needs a look* has no false alarms in numbers, covers above all.
- [ ] On the phone, sharing a book's page to Marginalia opens *To find* with the title filled in.

## Calibre

`lib/calibre.ts` reads the library's own `metadata.db`, read only: tags, series, dates, for the books on the Kobo. `app/calibre.ts` looks at
the file every few seconds (`src/shared/useFolderWatch.ts`), reads it when it has changed and then stood still for one look, and waits
while Calibre's journal lies beside it. What it says goes over the older list on the Kobo (`enrich`): tags and series win, the rest fills what is
empty, and the Kobo's title stays. A book is matched by Calibre's id, then its name, ISBN, or title without the subtitle; two candidates are no match.

**Calibre is not a longer shelf** (the owner, 2026-12-29): "If I have something in Calibre and it's not on my Kobo, it's pretty much ignored … show
them, but don't recommend from that list." What is to be read is sent to the Kobo at once, so the rest is a leftover or for somebody else. It is listed on
`#/calibre` and is in nothing else: no count, no filter, no Insights, no *What next*, no Notion. Open Library's ideas leave those titles
out too. A book just sent isn't in the Kobo's database until it is unplugged, so the list Calibre leaves on the device counts as "on the Kobo".

The library as last read, and that list, stay on the device under keys of their own, out of the backup: they are read again.

## What needs a look

`lib/care.ts`, after Liner Notes' checks: a file that won't open, no cover, a title that is a file name, no author, a gap or a clash in a series, there
twice, not sorted. Each says how it is put right, which is always in Calibre. Nothing is ticked off by hand: a finding goes when it is no longer true.
*It's fine* (`Book.fine`) silences one, on this device and in its backup, which is why the list is linked only where the Kobo is read.

## Come across again

`lib/again.ts`: a passage for the day (the one on the front page) and others after it, this month in other years, and pairs from two books.
The pairs come from the Journal's connections engine, now `src/shared/connections.js`: words both passages have and you seldom marked elsewhere.
The words are shown, the bar is high (`ALIKE`), and no pair is better than a chance one.

## Sorting

`lib/kinds.ts`, in this order: what you set (`mine`) → tags from Calibre and subjects in the file → Open Library's subjects → the author
(`data/authors.ts`). Types and genres are closed lists in `domain.ts`, and are options in Notion: adding one is fine, renaming one is not.
The period comes from what you set, then the author's life, then Open Library. *Set it right* can give an author's other
books the same type and genres.

## Insights

What was read, where the interest is, how it is going: `lib/insights.ts` works all of it out of the library itself, so it is right after one
reading and on a phone. The months, the comparison with last year and the years need the Kobo's finish dates. *Lately* is the last
180 days: a book's time is spread evenly between its first day and its last. Nothing is said on too few books, and each threshold is beside its
sentence. *Put down* means given up, or untouched for sixty days before 90%. `lib/choose.ts` uses the same figures for *Worth knowing*.

## What next

Each unread book is weighed against the mood, the time, and what finished, loved and abandoned books say of authors and genres.
Every point has a reason that can be said in words, and the reasons are shown. Later volumes of a series wait for the
earlier ones. What is on the table stays while a book is put on the pile; a new wish or *Three others* deals again.
*Not on the Kobo yet* asks Open Library what else a loved author wrote, when pressed.

To choose with open eyes: the first words on each card, *Look inside* (the opening, what it is about, and what is worth knowing: the hours at
your pace and rate, a volume you skipped, a length or a genre you tend to put down, readers' rating). Reasons are for a book; *Worth knowing* may speak against it.

**To find** (`lib/wants.ts`) is what you want and don't have. A book gets there by hand, from an idea of Open Library's, or shared from another
app (`share_target` in the manifest, a first guess to put right, always on your own list). It is ticked off when the same work turns up on the Kobo.

## Links to other things

Each opens the other app (INTEGRATION_ROADMAP.md, 3). Silva gets a draft; Loom adds what it is sent as it opens:

- **Silva**: a passage with its source, through the address its share target reads. Silva's own Kobo import doesn't know it has that one, so
  importing the same book there as well makes a second seed.
- **Loom**: *Get the book: …*, through `?add=`.
- **Calibre**: finds the book, once Settings has the library's name (choosing the library fills it in). No name, no link.

## Copying notes

Reading and pasting the notes elsewhere is a main use (the owner, 2026-12-29). `lib/copy.ts` makes one note, a book's or everything found,
always with what was typed beside the passage, named *My note*, and with its source. It goes on the clipboard formatted and plain (`copyRich`).
The saved file is Markdown.

## Data

On the device in IndexedDB `marginalia`, and in Notion when connected: `joins.data` is both. Settings and theme are `marginalia:*` in
localStorage. The history of readings (`past`), and where each file begins (`starts`), stay on the device. The example
(`data/demo.ts`) is invented, kept apart, and never sent.

Three databases found by name on one page (`store/schema.ts` is the list of columns; the app adds a missing one):

- **Marginalia — Books**, a row a book. *Verdict*, *My note*, *Read next*, *Type*, *Genres*, *Year* can be changed in Notion.
  *Set by me* says which of the last three are yours and not worked out. The description says when the Kobo was last read.
- **Marginalia — Notes**, a row a mark, related to its book. *Star* and *Added later* can be changed there.
- **Marginalia — To find**, a row a book wanted. It can be typed there too: a name is enough. These belong to no device, and the latest change wins.

The facts belong to the device that read the Kobo last; what you say of a book goes everywhere (`store/notion.ts`). The rest (rows a
query leaves out, two tabs, another page) works as in LINER_NOTES.md, from the same `src/shared/notionTables.ts`.

What is missing in Notion, and what the app makes of it:

- **One row deleted**: a book on the Kobo gets a new one; a book that has left the Kobo is taken for thrown away, here too.
- **All the books gone, or more than twenty rows at once, or databases made anew**: cleared out, and no word on any one book. Everything stays here and goes back.
- **More than twenty missing, and some of them are there when asked for**: Notion's index is behind. Nothing is concluded, and the next sync looks again.
- **Two rows of one book or note**: joined, with what was said in both, and the second goes to Notion's trash. Where they disagree both stay, for you to choose.

A backup finds its rows by *App ID* again. It carries the choices in Settings but the theme, never the token, and its verdicts go over newer ones.
`store/years.test.ts` plays years of this at random. **Change `merge.ts` or `absorb` only with it green**, and see [`MARGINALIA_AUDIT.md`](MARGINALIA_AUDIT.md) for what it caught.

Live page: Dev → App Databases → [Marginalia](https://app.notion.com/p/445d3e6d60db81dfbe07e3bbf92dc10a).
[Starter Template](https://app.notion.com/p/445d3e6d60db81a2aeafdbabf489f69c): a new column goes there the same day.

## Look

A page: ink on paper by **day**, the same page with the lights down by **night**. The measure is Liner Notes: the app has no colour of its own,
nothing is in a box, and a section is held together by air and the size of its name.
**Books are hinted at and never staged.** The owner asked for character (2026-12-29), got a reading room with a lamp, oak shelves, cloth and
catalogue cards, and said the same day: "you're overdoing it with the graphics, only hint at books, take cue from Liner Notes in UI design and
themes, don't go overboard". The hints there are, and no others: a serif, the fold between the book you are reading and what you marked in it,
its fore-edge as the measure of progress, and spines on a line, as wide as the book is long, creased when read, with a ribbon while it is being read.
Colour comes from the books, and a faint tint at the head of the page from the one in front (`app/tint.ts`). Red means *your hand* (a mark, a
note, a verdict) and nothing else. The header of `styles/palette.css` rules it, and `palette.test.ts` holds the contrast and keeps the props out.
EB Garamond for titles, Literata for what was written, Instrument Sans for what the app says. A book without a cover gets a drawn jacket
(`components/jacket.ts`), always the same one.
