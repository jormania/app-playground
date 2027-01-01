# Marginalia

What is on the owner's Kobo, how far each book has been read, and every passage marked in it. App: `src/marginalia/`,
page `marginalia-react.html`, guide `public/marginalia-guide.html`. Built 2026-12-29 beside Liner Notes, with which it
shares its plumbing and its design (`src/collection/`). Release 1 was declared on 2026-12-31.

## The bargain

- **It only reads.** Calibre converts and sends the books. The app asks the browser for `mode: 'read'` and never for more.
- **No model.** *Next* is plain rules (`lib/next.ts`), so `joins.claude` is false. The owner may want a little Haiku or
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
- [x] *Time read* is plausible, taken for seconds (30 December 2026: a novel of 350 pages is 5 to 20 hours).
- [ ] A book sent again under the same name, and under another: what the Kobo then says of its hours, status and notes.
- [ ] Dates near midnight: does the Kobo write a zone (`Z`) with its times, and are they in UTC?
- [x] Finished dates are there. Those read long ago do share a day (30 December 2026): see *What the real Kobo taught*.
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
- [ ] *Not in a collection* names only books that are in none (deleted collections are left out by `shelvesIn`).
- [ ] *Only on the Kobo* is empty, or right, once Calibre is read again (names stored surname first, 2026-12-30).
- [ ] *First lines* shows openings and no small print (tried on 100 of the owner's: 61 kept, 53 good enough to choose by).
- [ ] *Authors you enjoyed* on the owner's own list, new books first: *Vigil* by George Saunders is there, and nothing in it is an old book.
- [ ] The goal set on the laptop shows on the phone.
- [ ] The `book-library` skill on the laptop: one small job, then `undo`. Does Calibre's *send again* keep the place and highlights when only the cover or
  the description changed, and what does the Kobo keep under a new title?
- [ ] The monthly check of the prizes runs on GitHub's machines (first on 3 January 2027): a prize's site may refuse them.
- [ ] On the phone, sharing a book's page to Marginalia opens *Books to find* with the title filled in.

## Calibre

`lib/calibre.ts` reads the library's own `metadata.db`, read only: tags, series, dates, for the books on the Kobo. `app/calibre.ts` looks at
the file every few seconds (`src/shared/useFolderWatch.ts`), reads it when it has changed and then stood still for one look, and waits
while Calibre's journal lies beside it. What it says goes over the older list on the Kobo (`enrich`): tags and series win, the rest fills what is
empty, and the Kobo's title stays. A book is matched by Calibre's id, then its name, ISBN, or title without the subtitle; two candidates are no match.
Calibre writes a comma inside one name as a bar (`McEwan| Ian`), and `oneName` turns that round. Before a book is called the only copy, `maybeIn` looks once more and more kindly (a title without its
spaces, the article at the end, title and author swapped, *Unknown* as no author): a wrong "only on the Kobo" costs more than a missed one.

**Calibre is not a longer shelf** (the owner, 2026-12-29): "If I have something in Calibre and it's not on my Kobo, it's pretty much ignored … show
them, but don't recommend from that list." What is to be read is sent to the Kobo at once, so the rest is a leftover or for somebody else. It is listed on
`#/calibre` and is in nothing else: no count, no filter, no Insights, no *Next*, no Notion. Open Library's ideas leave those titles
out too. A book just sent isn't in the Kobo's database until it is unplugged, so the list Calibre leaves on the device counts as "on the Kobo".

The library as last read, and that list, stay on the device under keys of their own, out of the backup: they are read again.

## What needs a look

`lib/checks.ts`, in the shape of Liner Notes' checks and drawn by the same parts (`src/collection/Checks.tsx`): eleven checks, a file that won't open, no cover,
title, author, a gap or a clash in a series, there twice, form and genre, year, language, description, and a book in no collection. A finding goes when it is no longer true.
*It's fine* (`Mine.fine`) silences one of them on one book, and *Warn me again* undoes that. **Not in a collection** (`shelf`) is asked for by the owner, who has every book in at least one (2026-12-30). It speaks only when half the books
are in one, or a Kobo with a single list of favourites would warn about all the rest. Only the owner can do it, on the Kobo (`YOURS`), so it never goes on the skill's list. It shows on *Today* (the count), on *To do*, on the book's own page
and as a filter in *Books*. Poems, plays and comics need no genre. A year with only the edition to go by counts as missing.

**Each finding has a way out in the app** (`TROUBLE[t].what`): fill it in here (form, genres, year), put it on the list for the skill, find it in Calibre, or *It's fine*.
On *To do* a book stands once, under its worst finding, with the others beside it (`onceEach`).

**What the app says of a book is in English** (the owner, 2027-01-01, about Dutch first lines: "They should all be in English"). `lib/tongue.ts` tells a
language by its small words, asking nobody. A description in another language is a finding (*No description in English*), and the message to the skill says to write it in
English. Once there is one in English, here, in Calibre or in its Notion row, it stays: `englishFirst` in every merge, as the Kobo's own copy, which is never changed, would
otherwise bring the old one back with each reading. A book that is itself in another language isn't quoted (`openingToShow`), and its page says so first under *Good to know*
("This copy is in Dutch"): two of the owner's were Dutch translations under their English titles. `languageOf` believes the first lines over the file's own word, as some
English books call themselves Arabic or nothing at all (`und`). The app translates nothing: it calls no model.

## For the skill

The `book-library` skill is a plugin on the owner's account, not in this repo. Its script, `books.py`, changes Calibre and nothing else: it previews, keeps a
copy of each book, and can undo. The app stays read only, there and on the Kobo. `lib/fixes.ts` is the app's side:

- **A job** is a book's `Mine.fix`: which checks, a note in the owner's words, since when. *Copy for the skill* (`brief`) writes them as one message. The script
  reads that text, so its shape is a contract: `N. Title`, then lines indented by three spaces, `author:`, `isbn:`, `calibre:`, `uuid:`, `format:`, `fix:` (the ids of the
  checks), one `id: reason` each, `copy:`, `note:` on one line, `on the Kobo:`, `ref:`. A blank line ends the jobs. The library's name stands between “ ” in the first line.
- **The answers** come back in `marginalia.json`, at the top of the Calibre library, which the app watches anyway:
  `{"answers": [{"ref", "how", "at", "text", "set"?}], "work": {"at", "done", "total"} | null}`. `how` is `done`, `aside` (not done, and why), `open` (put back by undo) or
  `answer`. `ref` is the book's id and the minute it was asked (`refOf`), to the minute because Notion keeps no more. `set` holds `type`, `genres` and `year`, which are kept as if the owner had
  set them: they have no place of their own in Calibre.
- **Believed once seen.** A job done stands under *Done, not checked yet* until the Kobo has been read with the book sent again, or for what Calibre says itself
  (tags, series, year, and author, language or description where the Kobo has none) until the library is read. `settle` then ticks it off.
- **In Notion**: *Needs a look*, *Marked fine*, *To fix*, *Fix note*, *To fix since*, *The skill says*, *Fixed on*. The phone sees the list there, and the skill can read it
  there when no message is pasted. The options of the first three are the checks' `filter` names: the script knows them, so renaming one breaks it.
- **A new title or author is a new file on the Kobo**, and the place and highlights may stay with the old one. The skill asks first for a book that is being read or has notes.

## Reread a passage

`lib/again.ts`, `screens/Again.tsx`: one old passage at a time, the day's first, and all of them before one comes back. That is all it does. It had also shown
this month in other years (Notes filters by date) and pairs of books that share rare words (mostly chance), and the owner found it disjointed (2026-12-30).
It is on trial: if it isn't used, it goes.

## Sorting

`lib/kinds.ts`, in this order: what you set (`mine`) → tags from Calibre and subjects in the file → Open Library's subjects → the author
(`data/authors.ts`). Types and genres are closed lists in `domain.ts`, and are options in Notion: adding one is fine, renaming one is not.
Last of all the description is asked (`kindFromBlurb`): only for a plain statement about the book itself ("a novel", "this collection of short stories"), never for one about
another of its author's, so it leaves most of them alone rather than guess. The period comes from what you set, then the author's life, then Open Library. *Edit details* can give an author's other
books the same form and genres. The screens say *form*; the column in Notion is *Type* and keeps its name.

## How a screen is built

**The places go in an order** (the owner, 2026-12-30): *Today* is how things stand and what's new, *Next* is what comes after it, *Books* is everything
you have, *Notes* is what you wrote in it, *Insights* is what it all says of you over the years.

**Today, the front page** (`screens/Today.tsx`), is two halves with an address each, as *Next* is, and opens on the one you used last. It was called *Reading*, and in one page it was eight phone screens
(the owner, 2026-12-31: "one is about what I'm reading, strictly what I'm reading, and one is about what's new"). A dot on *What's new* says it holds something you haven't seen (`marginalia:news-seen`).
- **Reading now** (`#/today/reading`): the shelf (`lib/row.ts` for the order, `components/Bookshelf.tsx`), one sentence, the search, *Where you are*, *Your reading goal*. Strictly that. *Up next* stood here until 2026-12-31: your pile is on the shelf above, and *Next* has it too, with the volume after one you just finished among its suggestions.
- **What's new** (`#/today/news`): what the last reading of the Kobo brought, *How was it?*, *Recently published*, *New prize winners*, *New in Calibre* (added in the last month and not on the Kobo, `newThere`: news the owner asked for, and still never counted or suggested), *To do*, *The Kobo*.

*Something you marked* went from here: *Reread a passage*, under *Notes*, is the same thing. *Where you are*
(`lib/where.ts`) shows the passage you marked last, by its day because a place can be missing, with the day over it; it was taken for the place in the book until it said so (2026-12-31). A chapter the Kobo doesn't name is worked out from the percentage and said as "around". It
has every book you're in the middle of side by side, one press from the other (the owner switches between them, 2026-12-30), and
follows the shelf while the book in front is one of them. On the shelf they all show their cover: the one opened last is in the centre (`around` in `lib/row.ts`), by the
hour (`lastAt`; *Last read* in Notion carries the hour too), and the shelf goes back to it when a new reading says it's another book. The page says how far along you are and never how many books are left.

The owner, 2026-12-30: "nice and beautiful and simple in its concept but complex in what it can offer to the user, incrementally. You currently
throw everything at the user." So:

- **Each screen leads with one thing** (the book you're in, three suggestions, the numbers that say most) and shows the first few of the rest.
- **Today says that something waits, and the page it leads to says what** (2026-12-31): *To do* is one line for what needs a look and what waits for the skill, since the page has the kinds and the books. They were two sections with the same link. *What's new* shows three under a heading, however long it is.
- **What most people don't need at first is one press away**: `<More words="…">` for a part, `<FirstFew>` for a list (`src/collection/bits.tsx`).
  The words on the button say what is behind it. Nothing is hidden that the app needs you to act on.
- **Several of anything are a list with a shape, never a sentence** (the owner, 2026-12-30: "properly sectioned, itemized … don't just enumerate them or put
  them on a wall of text"). Each kind of thing has its own heading, each book its own row with its cover (`BookRow`), and what there is to say of it stands
  side by side, each fact with its sign (`Facts`). No titles strung together with commas, and no names hidden in a line of grey text.
- **A control stands beside what it changes**, and a list has at most one row of choices. The others are behind *Filters*.
- **Filters are `src/shared/FilterBar.tsx`** on Books, Notes and Next: search, the one choice made most, *Filters*, the order, and what is chosen now
  as a line that can be taken away. What a search found is marked where it was found (`src/shared/Found.tsx`); a match in something that isn't on the
  card is said under it (`foundIn` in `lib/shelf.ts`).
- **A count is only news when it asks for something.** *Need a look* on Books leaves out books that just aren't sorted: those are offered to Open Library.

**What's new** (`lib/recap.ts`, `components/WhatsNew.tsx`) is what happened since the Kobo was last connected: the hours, each book once with where it was
and where it is, what was finished and marked, what came and went. All readings of one day count as one, and the time before is the last reading on an
earlier day, so plugging the Kobo in twice doesn't start over. When the last reading found nothing, the one before it stays, and the page says so.
*History* (`#/history`) has every reading that found something, kept in `Library.past`: up to sixty, on the device and in the backup, not in Notion.
A phone never sees the Kobo, so it works out its own: when Notion says that the Kobo was read again, it compares the books with how they were the last time
(`Library.held`, `toldOfReading` in `store/notion.ts`). Its first sync makes no news.

## How it talks

The owner, 2026-12-30: "less robotic, more human like, friendly, with good information mapping … derive some rules and enforce them".

1. **Talk to the reader, and say who does what.** "You finished 12 books", not "12 books finished". "The app only reads", not "It only reads".
2. **The most useful thing first**, then what explains it. What to do comes before why.
3. **One idea to a sentence, thirty words at most.** Two numbers in a sentence are plenty: more belong in a list or a figure.
4. **Say it as you would aloud**: isn't, can't, you'll. No "please", "successfully", "invalid", "error", no exclamation marks, no semicolons.
5. **A button says what happens** ("Show three others", "Add to your pile"); a heading names what is under it, in words you'd use yourself.
6. **When something goes wrong**: what happened, what is safe, what to do.
7. **One name for each thing**, everywhere: *form*, *genre*, *period*, *your pile*, *books to find*, *Edit details*, *Filters*, *Next*.
   Notion's names (*Type*, *To find*, *Read next*) are data and stay.
8. **Say what isn't known**, and how many it concerns, rather than leaving a hole or a guess.

`words.test.ts` holds 3, 4 and 7 in every text on the screens and in the guide. The rest takes reading it aloud.

## What the real Kobo taught (2026-12-30)

Seen in the owner's own library, which the invented one had not shown:

- `LastTimeStartedReading` is the last time a book was opened, so *Started* was the day it was finished. `beganOn` (`lib/shelf.ts`) drops a day that can't have held the
  hours read. Where the beginning isn't known, `latelyOf` assumes an hour a day.
- Books ticked off as finished in one go have that day as their finish date and no time read. `tickedOff` keeps them out of the months, the years and the comparison
  with last year. They still count as read, and *No date* in Insights holds them.
- Open Library gives 1900 or 1901 to books whose year it doesn't know. It is believed only of an author who wrote then.
- A novel can be filed under *Drama*, *Diaries* or *Psychology*. One such word doesn't outweigh "fiction" (`kindFrom`, `kindOf`).
- A comic's file holds few words, which says nothing of its length (`wordsOf`).
- Calibre writes some authors as "Ito, Junji". `facing` (`lib/names.ts`) turns the name round, or the same person is two authors.

## Insights

`lib/insights.ts` works all of it out of the library itself, so it is right after one reading and on a phone. In this order: *at a glance* (`atAGlance`),
*Books you've finished* (twelve months or a year, a pile a month, a month narrowing the covers), *Your interests*, *Your taste* (what stands out, and a way to the books you loved in *Books*), *Not opened in a while*, *Your pace* (`howYouRead`).
What a reading brought is on Today and in History, not here.
Each is a section of its own: the owner found taste and the earlier books odd behind a button.
**Insights looks back, Next looks ahead, and nothing is on both** (the owner, 2026-12-30). What you've read, loved, highlighted and left lying is
in Insights; what you are in the middle of is on *Today*. What you might read is in Next: suggestions, the pile, authors enjoyed, books to find.
**It is about what you read, never about the shelf** (the owner, 2026-12-30: "I don't care how many are in total and how many I still have to read in this
screen. This is about my progress"). No totals, no unread books, no genres waiting (nor in *Next*: a list of genres never tried was "useless to me", 2026-12-31): that is what *Books* and *Next* are for.
*What you're reading* was "an integral part of it" that day, and went on 2026-12-31 with the owner's yes: *Today* had come to say the same. *Not opened in a while* is what was its own. A genre here is a row of `src/collection/Levels.tsx`, as *Quality* is in Liner Notes, and an author in Next is a twisty (`components/Twisty.tsx`): closed until asked, with the books in it.
The months, the comparison with last year and the years need the Kobo's finish dates. *Lately* is the last 180 days: a book's time is spread evenly
between its first day and its last. The hours left in a book are at the pace of that book, once it has twenty minutes behind it (`paceIn`). The day you'd be done with a book, on *Today*, is for reading only that one, and says so. Nothing is said on too few books, and each threshold is beside its sentence. Finished books without a genre, form or
period are counted aloud (`unknownOf`) with a way to them, because on the owner's Kobo most had no genre and the bars alone would mislead.
*Put down* means given up, or untouched for sixty days before 90%. `lib/choose.ts` uses the same figures for *Good to know*.

## Asking Open Library

`app/openLibrary.ts` (the runs), `lib/openLibrary.ts` (the questions). A run can be cut short anywhere, and nothing answered is asked again:

- Every answer is saved as it comes, in the book itself (`Book.asked`). What is left to ask is worked out from the library (`toAsk`), so there is no list to lose.
- A book it didn't know, or not since when, is asked about again after half a year (`askAgain`), once the others are done.
- A run that isn't finished is remembered on the device (`look:unfinished`) and goes on by itself: when the app is opened again, when the connection is back,
  or five minutes after Open Library stopped answering. *Stop* ends that. The count is of all books, so it doesn't start over either.
- A book that gets no answer goes to a second round, as in Liner Notes. Three in a row, and the site is down. A question it won't take (`Refused`) is passed over.
- No answer, half an answer or an error page is never kept as "doesn't know it". What it really doesn't know has `asked.unknown` (*not known* in Notion). Until 2026-12-31 the two
  were one (*not found*), so each device asks about those once more by itself (`look:rechecked`), and an answered one from another device wins over them.
- `Retry-After` is respected up to a minute, and a question left hanging is dropped after 20 seconds.
- What else authors wrote is kept author by author, and goes on while you're on another screen. One that got no answer is asked again on the next visit, or when you press.

## Next

**Two halves, two questions** (the owner, 2026-12-31: "informative but streamline information smoothly"). It had grown to six phone screens. *On your Kobo* (`#/next/kobo`) is what to read tonight: the three, your pile, first lines.
*To look for* (`#/next/find`) is what to get: books to find, prizes, authors. The switch is `Halves` in `src/collection/bits.tsx`; plain `#/next` opens the half used last (`marginalia:next`), and whatever leads here names the half it means.
A suggestion gives its best reason only, and *Look inside* has them all. Books to find shows three, or all when there are five or fewer. A new section goes in the half whose question it answers, or on a page of its own.

One menu (*I'd like …*) and *Filters*; three books side by side, each with two reasons. It was nine moods with a line under each and three more menus,
which the owner found "complicated in an unnecessary way". Each unread book is weighed against the mood, the time, and what finished, loved and
abandoned books say of authors and genres. Every point has a reason that can be said in words. Later volumes of a series wait for the earlier ones.
A book stays on the pile until you read it: a reading of the Kobo that finds it opened takes it off. One you left for two months can go on it too (`onPile`, `leftAlone`).

**What you thought** (`lib/rate.ts`, `screens/Rate.tsx` at `#/rate`, `components/AskRating.tsx`) is what *Next* learns most from, and the owner had rated none of 59. So Today asks about a book finished in the last 45 days, one tap, and
otherwise offers to go through the rest one at a time. *Not now* is quiet for a month, and a skipped one comes last. Both are kept on the device only.

**First lines** (`lib/openings.ts`, `screens/FirstLines.tsx` at `#/lines`): an unread book by how it begins, one at a time, with no name on it until asked. *Next* has only a link to it, beside the suggestions: three openings stood there for a day and were in the way (the owner, 2026-12-31: "I want it but not here"). An opening is never small print, thanks or somebody else's motto, and here it mustn't name its own title or author either. `openingIn` is used wherever a beginning is shown.

**Prize winners** (`lib/prizes.ts`, `components/Prizes.tsx`): Booker, International Booker (since 2016, when it went to single books), Women's Prize, Pulitzer for Fiction, Hugo and Nebula for best novel. *Next* has all six in one line, since the page's own menu picks one; `#/prizes`
(`screens/Prizes.tsx`) is all their books, sifted by whether you've read them, have them or don't, by decade and by words, with a menu for the prize (`#/prizes/booker`) and the books right after the filters, which count them. The lines for each prize stood between, and a press on one changed the list out of sight on a phone: **what a press changes has to be on the screen.** A book counts only when title and author both agree.
Nothing is kept: it's worked out from the library each time, so a book that comes later, or a new winner, is matched at once. `isWork` also knows it by what stands after a colon (*Wolf Hall: Bring Up the Bodies*), by the volume
it is in (`also` in the list) and, translated, by the work's own title, which Open Library gives (`Asked.title`). A new book that won one says so in *What's new*; a prize counts a little in *Next*, which can be narrowed to them.
A winner you don't have says which other book of its author you do, so one the app failed to recognise is easy to spot.
A book that won two is one line that says both. The Nebula's years are SFWA's own, one before the ceremony (*Dune*, 1965), so its year and the Hugo's differ for one book.
The list (`data/prizes.ts`) is held against the Booker's, International Booker's, Women's Prize's, Hugo's and Nebula's (SFWA) own sites. The Pulitzer's refuses programs, so there Wikipedia and Wikidata have to agree. `node scripts/check-prizes.mjs`
does it, and `.github/workflows/prizes.yml` runs it with `--write` on the 3rd of each month: new winners go in, are tested and go live. A winner that no longer agrees, or a source that can't be read, changes nothing and fails the run.

**Every book named that you don't have has an Add** (the owner, 2026-12-31): `components/AddWant.tsx`, the one button for it, with *See the list* after. It keeps why ("Won the Booker Prize, 2018"), and *Next* says that
again once the book has turned up. Anything new that recommends a book uses it.

**More like this** (`lib/alike.ts`, `components/MoreLike.tsx`), on the page of a book you've read (it was in *Next* too, until 2026-12-31): first what waits on the Kobo, by the uncommon subjects the two share, then genre, then your own collection; and on a press, what Open Library files under
those subjects. The reason is always shown. It is as good as Open Library's subjects are, which varies.

**Collections** are the Kobo's own, read and never written. *Books* can be arranged by them (`byShelf`; a book in two stands in both), a book's page leads to them, *Next* can be narrowed to one, and they count in *More like this* unless one holds a fifth of everything.

The three stay while one is added to the pile; a new choice or *Show three others* changes them. What is on the pile is not suggested: it stands right below, and three books on it were the same three twice.

*Authors you enjoyed* (`lib/authors.ts`, `components/ByAuthors.tsx`, `TheirBooks.tsx`): the authors of what you loved, liked or finished, those with a new book first, with that book under the name. They change places only when a whole round of asking is over, never under your thumb. Each opens to the same three, empty ones too: *You've read*, *On your Kobo, not read*,
*To look for*. The last is Open Library's: asked when you open an author, or for all of those shown once you've had your books looked up there (`settings.askLibrary`). It drops what you have or have only in Calibre, and strays by
another person of a like name. A book's own page has *More by* with the same.

**Staying fresh** (audit of 2026-12-31: what goes stale in a year of use). What is asked by itself has a date and is asked again: new books after 30 days and in a new year, what else an author wrote and what wasn't known after 180.
A phone has its books from Notion, looked up already, so it takes the computer's yes to Open Library for its own unless the switch in Settings was touched there (`askSaid`). *Stop* holds for the day. An app left open draws itself anew
and syncs when you come back to it or the day turns (`src/shared/useComeBack.ts`, Liner Notes too). After two weeks without the Kobo, *Today* says how old it all is. 400 readings are kept (`KEEP`), and an example older than 30 days is made anew.

**What is new by them** (`lib/fresh.ts`; its own section until 2026-12-31, about the same people): what the 20 you enjoyed most, and everyone you finished a book by in the last twelve months (`watched`), brought out since the beginning of last year. One press asks for both (`lookAuthorsUp`), and after that it is asked by itself about once a month once
`settings.askLibrary` is on, and again in a new year. Open Library dates its entries, so a reprint looks new there and one name can be several people. `sortOut` therefore wants the same person whose book you have (by author key), named first, alive,
in the language you read, and no older title like it. Tried on 59 of the owner's authors on 2026-12-31: it lost little and offered nothing wrong that was seen. What runs by itself gives way to what you press.
It runs whichever page is open (`app/keepUp.ts`), and *Today* has it under *Recently published*, away from what the Kobo brought (the owner took "New from authors you enjoyed" for books already there, 2026-12-31): each book for a month from the day this device first heard of it (`lib/justOut.ts`), or until *Hide these*. New prize winners have a section the same way. A section about books you don't have says so in its first line, and where *Add* puts them.
Google Books and iTunes were no use as a source: the one has a quota without a key, the other refuses.

To choose with open eyes, *Look inside*: all the reasons, the opening, what it is about, and what is good to know: the hours at your pace and rate, a
volume you skipped, a length or a genre you tend to put down, readers' rating. Reasons are for a book; *Good to know* may speak against it.

**Books to find** (`lib/wants.ts`) is what you want and don't have. A book gets there by hand, from an idea of Open Library's, or shared from another
app (`share_target` in the manifest, a first guess to put right, always on your own list). It is ticked off when the same work turns up on the Kobo.

## From one page to the next

Each page hands over to the one that goes on from it: *Today* to *Next* (between books, and *Recently published*); *Books*, filtered, to *Next* (*Suggest one of these*); *Insights* to *Next* (*Find another one to read*, by form, genre or period) and to *Rate*;
an award on a book's page to that prize; an added book to the list it went on. A link that names one part of a page leads to that part (`lead` in `src/shared/trail.ts`), wherever the page was left:
*See all* under *Recently published* opens *Authors you enjoyed* with every recent book in sight, and its number is the number there. `seek` and `winners` in `App.tsx` carry the choice along. *Next* drops a remembered choice that nothing on the Kobo fits any more.

## Links to other things

Each opens the other app (INTEGRATION_ROADMAP.md, 3). Silva gets a draft; Loom adds what it is sent as it opens:

- **Silva**: a passage with its source, through the address its share target reads. Silva's own Kobo import doesn't know it has that one, so
  importing the same book there as well makes a second seed.
- **Loom**: *Get the book: …*, through `?add=`.
- **Calibre**: finds the book, once Settings has the library's name (choosing the library fills it in). No name, no link.

## Copying notes

Reading and pasting the notes elsewhere is a main use (the owner, 2026-12-29). `lib/copy.ts` makes one note, or a book's (*Copy all* and *Save as a file* went on 2026-12-30: no use to the owner),
always with what was typed beside the passage, named *My note*, and with its source. It goes on the clipboard formatted and plain (`copyRich`).
The saved file is Markdown.

## The goal

`lib/goal.ts`, `components/ReadingGoal.tsx`, `GoalForm.tsx`. Books a year or hours a week, one at a time, on *Today* and in Settings. It is `Library.goal`, one for every device: Notion has it in the description of
*Books*, after when the Kobo was last read, and the latest word wins (`n: 0` is a goal taken back). Books are those finished this year, with a known day. Hours are what the Kobo's clock
counted between its readings, over about 28 days *up to the last one*: what was read since isn't known, so nothing reminds or warns (the owner asked for a goal; a reminder would nag on old news).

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

Liner Notes is the parent (the owner, 2026-12-30: "look more like liner notes … clearly have the same vein as Radar B, Wanderlist and Marquee"). The
frame, the menu, the sections, the filters, the buttons and the light behind the page are one design, in [`src/collection/`](src/collection/CLAUDE.md),
and are changed there. What makes this one the app for books is in the header of `styles/palette.css`: warm paper by **day** and warm near-black by
**night**; Archivo for what the app says and a serif only for what comes from a book (EB Garamond where large, Literata where small); red for *your hand*
(a mark, a note, a verdict) and nothing else. The light comes from the cover in front, and a red cover lights in rose or amber, so it is never taken for the pencil.
**Books are hinted at and never staged.** The owner asked for character (2026-12-29), got a reading room with a lamp, oak shelves, cloth and
catalogue cards, and said the same day: "you're overdoing it with the graphics, only hint at books, take cue from Liner Notes in UI design and
themes, don't go overboard". The hints there are, and no others: the serif, the fold between the book you are reading and what you marked in it,
its fore-edge as the measure of progress, and spines on a line, as wide as the book is long, creased when read, with a ribbon while it is being read.
Then the shelf on the front page (the owner, 2026-12-30: "that very beautiful crate that we have on liner notes … a great design with books"): every book
in a row, back to you, and the one in front turned to show its cover. No titles on the backs (the owner: "too ambitious"), only plain binder's marks. It is still
colour, a line and light, with no wood and no room around it.
`styles/palette.test.ts` keeps the props out, and `src/collection/collection.test.ts` holds the contrast under any cover. A book without a cover gets a drawn jacket
(`components/jacket.ts`), always the same one.
