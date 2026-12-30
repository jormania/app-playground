# Marginalia: engineering audit, 30 December 2026

Audited: `src/marginalia/` at `494623f`, with the shared code it stands on. The audit itself committed and
deployed nothing. The owner then asked for the fixes to go to `main`, and this report went with them. "As it was" below means `494623f`.

One limit first. The reviewer is the same assistant that wrote the app, so this is not an independent opinion. To make up for it, faults had
to be shown by a failing test or a measurement before being called confirmed, and a random simulation was used to find what the author
wouldn't think of. It did find things, including gaps in the first round of fixes.

## 1. Summary

**As it was, Marginalia was not safe as a long-term record.** Reading one Kobo on one computer worked. The trouble began with the ordinary
events of years of use: a book sent again from Calibre, a second computer, a phone, a Notion page that is cleaned up. Then it could wipe a
finished date, count hours twice, drop notes, or split a book in two. It said nothing when it did.

In 40 random histories of such use, the code as it was failed 39. It passed all 10,398 tests at the time.

**With the fixes, I would trust it with the record, on two conditions:** the check in section 12 is done with the real Kobo, and
a backup file is saved now and then. All 40 histories pass, now with Notion emptied at random as well. Of 400 longer ones, 395 pass; the
other 5 show one known fault that loses nothing (R1).

**Nothing here has been tried on a real Kobo or a real Calibre library.** The format the app expects is partly from memory, and the test
database is built on the same expectations, so the tests can't prove it.

| | Found | Fixed | Left |
|---|---|---|---|
| Critical | 2 | 2 | 0 |
| High | 9 | 9 | 0 |
| Medium | 17 | 17 | 0 |
| Low, and risks | 14 | 0 | 14, in section 11 |

## 2. Architecture

Sound, and not in need of a rewrite. Reading, merging, sorting and advice are plain functions without a screen or a network, which is why they
could be tested this way. Plumbing shared with Liner Notes is in `src/shared/`.

- **One library, one record.** Everything is one IndexedDB value (`library`), written in one transaction. A crash leaves the old one or the new one,
  never half. The price is that each change rewrites it all: 0.6 MB for 100 books, 5.9 MB for 1,000. Acceptable at your size.
- **The weak place was `absorb`** (`store/notion.ts`), which joins what is here with what is in Notion. It took "the row isn't there" as proof
  of deletion, and "this device read last" as proof that it knew everything. Most of the serious faults come from those two assumptions.
- **Identity** hung on the file's path, then on title and author. Calibre's own id was known and not used.

## 3. Findings

"Test" names the file that holds the regression test: `audit` is `lib/audit.test.ts`, `app` is `App.audit.test.tsx`, `years` is `store/years.test.ts`.

### Critical: verified and fixed

**D1. A new computer wiped the past in Notion.** `absorb`. A computer that reads the Kobo before its first sync, after Calibre has sent a finished
book again, held "unread, 0%, no time". It read last, so its word won: finished date, status and 30,000 seconds were overwritten everywhere.
*Now* what was finished stays finished and hours never go down when two sides meet (`keepPast`). Test: audit, years.

**D2. Emptying Notion deleted the only copy.** `absorb`, `restored`. With the databases emptied, trashed or made anew, every book and note that
had left the Kobo was deleted on the device as well, and wanted books too: 3 books, 2 notes, 1 want became 2, 0, 0. Restoring a backup
didn't help, because the next sync deleted them again. *Now* a cleared database says nothing about any one book; all is kept and sent back.
Test: audit, app, years. Deleting a single row still deletes a book that has left the Kobo, which is the documented rule.

### High: verified and fixed

| # | What happened | Where | Test |
|---|---|---|---|
| D3 | Hours were counted twice on a second or erased computer: 7,235 s became 14,495 s | `mergeReading` | audit, years |
| D4 | A title corrected in Calibre and sent again, which *What needs a look* tells you to do, became a new book. Verdict, notes and history stayed on a ghost. Calibre's id is now used first | `mergeReading` | audit |
| D5 | A star or a later thought from the phone was lost on both devices when the computer had the same note waiting to be sent | `absorb`, `Note.edited` | audit, years |
| D6 | A device that was behind wrote old progress over newer | `absorb` | audit |
| D7 | One book got two records when a computer read the Kobo before it met Notion | `adopted` | audit, years |
| D8 | Finished, begun again, then sent again: became unread | `mergeReading` | audit, years |
| D9 | Sequels were taken for the book before them: *Foundation and Empire* for *Foundation*, volume 12 for volume 1. A wanted book was ticked off without being there | `sameWork` | audit, openLibrary |
| D10 | When Notion's index was behind on more than 20 rows, all of them were made twice (33 became 58) | `pull` | audit |
| D11 | When the device was full the app said so, and also "3 books and 2 notes read" | `change`, `takeIn` | app |

### Medium: verified and fixed

| # | What happened | Test |
|---|---|---|
| M1 | If the Kobo's list of marks couldn't be read, every note was marked as gone, without a word | audit |
| M2 | A Kobo that came up empty was believed when the library had five books or fewer | audit |
| M3 | Two files without an author and with one title were merged, verdict and all | audit |
| M4 | Of two books with one name, one long gone could be picked over the recent one | audit |
| M5 | Two Notion rows of one book never came together, and what was typed in the second was ignored | audit |
| M6 | Notes went on pointing at a book's deleted row in Notion | app, audit |
| M7 | A finished book that you read again dropped out of the year and the totals | audit |
| M8 | Days were taken in UTC where the Kobo names a zone: 00:30 on 1 January counted in the old year | audit |
| M9 | A book at 100% that isn't finished showed as finished on the phone | audit |
| M10 | *What next* could suggest a second copy of a book you had finished | audit |
| M11 | A wrong ISBN of the same author was believed over the title | openLibrary |
| M12 | An EPUB whose list spells file names with other capitals or accents lost its words and chapters | audit |
| M13 | The backup left out the choices in Settings | app |
| M14 | Odd values in a backup were taken in unchecked | app |
| M15 | A star was lost when another device refilled an emptied Notion first | years |
| M16 | At 320 px the guide and Settings were off the screen on every page | measured in a browser, no test |
| M17 | Opening a book or going back put the keyboard at the top of the whole page | `App.test.tsx` |

Three small ones went along: *To find* says "you had" of a book no longer on the Kobo, the restore question says that verdicts will be
replaced, and erasing stops a sync that is under way. The last has no test.

### Checked, and in order

- **Nothing writes to the Kobo or to Calibre.** The only access asked for is `mode: 'read'`, and no call that writes, creates or removes a file exists
  in the app or in the shared code for drives, folders and Kobo that it uses. SQLite runs on a copy in memory.
- A database cut off at 30, 60 or 95% is refused. With any single page zeroed it is refused or nothing is lost.
- The write-ahead log is put back first, and frames that were never committed or are damaged are left out (`wal.test.ts`).
- Reading the same Kobo again changes nothing and makes no news.
- A sync that breaks off goes on where it was, and makes nothing twice.
- A library that can't be opened says so, and isn't shown as an empty one.
- Books only in Calibre are in no count, filter, suggestion or Notion row. Nothing in the app refers to the PocketBook or its library.

## 4. Evidence

- **Probes.** Each data fault above was first a test of the right behaviour that failed. They are now `lib/audit.test.ts` (25) and
  `App.audit.test.tsx`.
- **`store/years.test.ts`.** Eight books, two computers, a phone, and a Notion that breaks off or is emptied; 90 random events a history. It checks that each
  book and note is there once, that what was finished, said or starred is on every device, and that no hour is counted twice (five minutes are allowed for Notion's whole minutes).
- **Open Library, live.** 22 well-known titles with the old and the new rule. 20 answers are the same. *Foundation* went from 1945 to 1951, which is right.
  *The Metamorphosis* went from 1935 to 1946; it came out in 1915, so both are wrong. My first version of D9 lost three titles and was corrected.

## 5. Data and sync: the twelve cases

| Case | Result |
|---|---|
| Two devices, one library | Holds, but for R1 |
| Both change one book | The one that syncs last wins, for the whole verdict and note |
| Facts on one, verdict on the other | Both kept |
| Edits typed in Notion | Taken, but for a device that has its own edit of the same thing to send |
| A row deleted | Made again, or the book goes if it has left the Kobo |
| New databases, another page | Everything is sent, nothing lost |
| Broken off halfway, and tried again | Resumes, no doubles |
| Columns and options | A missing column is added. A renamed option isn't recognised, as the guide says |
| Books, notes, wants apart | A failure in one row is named, and the rest goes on |
| Covers | Sent once and again when changed, by the existing tests |

Real Notion was not used. All of this ran against the repository's imitation of it.

## 6. Security and privacy

No serious fault found.

- The Notion token is in `localStorage`, readable by every app on the same address. All your apps do this, so a flaw in one exposes the token. Give the
  integration only the pages it needs.
- Notion goes through the site's own server function. Books are never uploaded. Open Library gets title, author, ISBN, or an author and a language.
- Text from books, Notion and Open Library is shown as text, never as HTML. Links typed for wanted books must be `http` or `https`.
- **Silva** gets a draft. **Loom adds the task as it opens**, which `MARGINALIA.md` denied; the button does say *Put it in Loom*. The document is
  corrected. **Calibre** is only opened at the book.

## 7. Use and accessibility

Ten screens, both themes, at 320, 390, 820 and 1280 px, with the example library: after the fixes, nothing overflows, no contrast is too low, no text is under 12 px,
no target under 24 px, no button lacks a name. Dialogs take the focus, keep it, close on Escape and give it back. The look was not changed.

Not done: a screen reader, a real phone, Firefox or Safari.

## 8. Speed

Production build, processor slowed four times, ten notes a book:

| Books | Open the app | Books | Notes | Insights | What next | Needs a look | Search | Memory |
|---|---|---|---|---|---|---|---|---|
| 100 | 0.7 s | 0.3 s | 0.3 s | 0.2 s | 0.1 s | 0.4 s | 0.05 s | 15 MB |
| 300 | 0.8 s | 0.7 s | 0.4 s | 0.2 s | 0.2 s | 1.2 s | 0.2 s | 28 MB |
| 500 | 1.0 s | 1.2 s | 0.7 s | 0.4 s | 0.3 s | 1.8 s | 0.2 s | 57 MB |
| 1,000 | 1.2 s | 2.4 s | 0.9 s | 0.5 s | 0.6 s | 4.6 s | 0.4 s | 77 MB |

*Needs a look* was measured with far more troubles than a real library has. Reading the database takes 0.07 s for 300 books and 0.3 s for 1,000,
unslowed. Nothing was optimised, because nothing at your size calls for it.

**The first sync is the slow part:** 3,307 requests for 300 books and 3,000 notes, about 18 minutes at Notion's limit of three a second. It can be
broken off and goes on later. The guide says "several minutes", which holds for a few hundred notes.

## 9. What the tests don't cover

- **A real `KoboReader.sqlite`.** The largest gap by far. `lib/fixtures/koboDb.ts` is invented.
- A real `metadata.db`, and one that Calibre is writing at that moment.
- The browser's own folder window, its permission on a later visit, and a cable pulled out during a reading.
- Two tabs writing at once in a real browser, and a disk that is really full (both are imitated).
- The header at 320 px, and stopping a sync by erasing.

## 10. What was changed

21 files changed and 4 added, all of Marginalia's own but for its guide and this report. No shared code, no other app, no new dependency. The
documents now say how a missing row in Notion is understood and what a backup carries.

Existing tests: in `App.test.tsx` every press now waits for its button, and one test for its page, because two of them failed now and then. The invented
Kobo database can now have an empty list of marks as well as none at all. No existing check was loosened.

## 11. What remains

### Verified, not fixed

| # | | Why |
|---|---|---|
| R1 | If a second computer syncs for the very first time after Notion was emptied and before the first computer refilled it, a book can appear twice, once as no longer on the Kobo. 5 of 400 histories | Very rare, loses nothing. *Forget this book* removes the extra one, **but its notes with it**: look first which of the two has them |
| R2 | **Hours can be too few.** When a book is sent again and read past its old count before the next reading, the app can't tell. In one run of 500 harsh histories with two computers the total came to 94% in the middle case and 79% at worst (measured before one more improvement) | The Kobo gives nothing to go by. Too few was chosen over twice |
| R3 | Finishing a book a second time replaces the first date | Needs a list of dates: your decision |
| R4 | Restoring an old backup puts its verdicts over newer ones, in Notion too | As designed; the question now says so |
| R5 | The history of readings is the last 60, on the device and in the backup, not in Notion | As designed |
| R6 | The backup leaves out the light or dark choice | Trivial |
| R7 | The moods in *What next* don't answer to the arrow keys, though they are announced as such a group. Tab works | Low |
| R8 | The browser may clear the data of a site it wasn't asked to keep. That is asked once for all apps, in the Cabinet under *All my apps* | Shared design. **Worth pressing if you don't use Notion** |
| R9 | EPUBs over 4 GB aren't opened, and there is no limit on how far a hostile file unpacks | Not a real case for your own books |
| R10 | The first years Open Library gives are sometimes wrong | *Set it right* overrides them |

### Suspected, not reproduced

- S1. Another book put under exactly the same file name would inherit the first one's history.
- S2. If Calibre ever leaves its latest changes in a `-wal` file, they are missed until it writes them back. A plain journal is waited for.
- S3. Lengths of Japanese and Chinese books are an estimate, and so are the hours.
- S4. Reading a book twice may skew your pace.

### Requires the real devices

Everything in section 12.

## 12. By hand, with the real Kobo and Calibre

None of this has been done. Before the first reading, copy `.kobo/KoboReader.sqlite` somewhere safe. The app only reads, but the copy would also
make a real test possible.

**First reading**
- [ ] The number of books is the Kobo's own, without previews or articles.
- [ ] Five books: percentage, chapter and status are those on its screen.
- [ ] Three finished books: the dates are right, and old ones don't all fall on one day.
- [ ] *Time read* is believable for a book you know. It is taken for seconds.
- [ ] A highlight, a typed note and a coloured one are there, in the right chapter.
- [ ] Covers come up, for a PDF too. Manga is sorted as manga.

**Again**
- [ ] Read it a second time at once: no news.
- [ ] Read ten pages, finish a chapter, add a note, connect: that and nothing else is news.
- [ ] Finish or mark something shortly after midnight: the day is right.
- [ ] Pull the cable during a reading: the library is as it was.
- [ ] Connect on another day: it reads by itself, and the browser doesn't ask again.

**Sent again**: take a finished book with a note, and save a backup first.
- [ ] Send it again from Calibre: still finished, with its date, hours, verdict and note.
- [ ] Correct its title in Calibre and send it: still the same book.
- [ ] Take it off and read: marked as no longer there. Put it back: the same book.

**Calibre**
- [ ] The library opens while Calibre is running, and a changed tag arrives by itself.
- [ ] *In Calibre, not on the Kobo* names nothing that is on the Kobo.
- [ ] *Find it in Calibre* opens the right book.

**Notion and the phone**
- [ ] A verdict from the phone reaches the computer, and a star too.
- [ ] After the first sync the number of rows is the number of books and notes.
- [ ] Restore a backup in another browser without Notion: verdicts, notes and choices are there.

## Priorities

- **P0**: D1, D2, fixed here. A device that still has the old version open keeps those faults until it is reloaded.
- **P1**: D3 to D11, fixed here. The first reading of the real Kobo, section 12, to be done by you.
- **P2**: M1 to M17, fixed here. R2, R8, S1, S2 open.
- **P3**: R1, R3 to R7, R9, R10, S3, S4. A test on a copy of your real Kobo database would be worth more than all of them.

## Results on the changed tree

| | |
|---|---|
| Full test suite (`npm test`, in three parts) | 10,483 passed, 0 failed, 828 files |
| Marginalia's own tests | 229 passed, 0 failed |
| `npm run typecheck` | no errors |
| `npx eslint src/marginalia` | no errors, no warnings |
| `npm run build` | succeeds, with Vite's usual note on large chunks |

Before the changes: 10,398 passed, and the other three clean.
