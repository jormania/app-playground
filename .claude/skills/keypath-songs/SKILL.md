---
name: keypath-songs
description: >-
  Trigger when the user says there are new music files on Drive for KeyPath, or asks to check KeyPath songs
  ("check my new songs", "I added music to Drive", "will this open in KeyPath?"). Reads the new files from the
  Drive music folders the way KeyPath would and says which are ready to add and which have problems.
---

# KeyPath songs: check what's new on Drive

Gabriel keeps his scores and MIDI files in Google Drive and adds them to KeyPath, the piano
tutor in `src/keypath/`, on the phone. This checks them first, so a bad file or a reader bug is
found here and not at the piano.

**What this can't do: put songs into KeyPath.** They are stored only on the phone. Never say a
song was added; end by telling him what to pick there. A Drive button in the app was turned down
as overkill (2026-12-24): don't build or suggest one.

Needs a Claude Code session in this repo with the Google Drive connector. Without Drive, say so,
or check files he attaches.

## 1. Find the files

The folders are `Music.MSCZ`, `Music.MIDI` and `Music.XML` (that is each folder's whole name).
Search for folders whose title contains `Music.`, take those three (not `Music.FLAC`), then list
their files with `excludeContentSnippets`, 100 to a page, following `nextPageToken`.

Which to check:
- the ones he names; or "all", if he says so;
- otherwise those with a `createdTime` in the last 14 days. Say that is the window used. None: say
  so, give the date of the newest file, and stop.

A copy of a file, such as "Name (2).mscz", needn't be downloaded: mention it in one line.

**Drive is read-only here.** Never rename, move or delete anything in it.

## 2. Download them, outside the repo

The repo is public, and no music file may enter it (`content-boundary.test.js`). Work in the
session's scratchpad: a new, empty folder for the music, another for MuseScore's engine.

Download each with `download_file_content`, several at a time. The result names a `.bin` file it
was saved to; copy it to the music folder under its Drive title, with its extension (the title
matters: a file without one of its own is named after it). If the content comes back as base64
text, decode it to that name instead.

## 3. Run the checker

`npm ci` first if `node_modules` is missing. For `.mscz` or `.mscx` files, install MuseScore's
engine in its own folder, never in this repo (24 MB, and not the app's to carry):

```bash
npm install --prefix <engine folder> webmscore@1.2.1
```

```bash
node scripts/keypath-check-songs.mjs <music folder> --musescore <engine folder>
```

It opens each file with the app's own import code. 33 files take about half a minute. If the
engine won't install, leave `--musescore` out and say the notes weren't compared.

| It says | It means |
|---|---|
| ✓ | Ready to add. |
| won't open: `unsupported`, `not-midi`, `damaged`, `no-notes`, `too-long` | A format KeyPath doesn't read, not music, a broken download, nothing to play, over an hour or 20,000 notes. |
| the same notes as MuseScore plays / writes | The reading is right. |
| every note is in MuseScore's; its playback has *n* more | Usually grace notes, ornaments, rolled chords and chord symbols, left out on purpose. Flagged above a tenth of the notes: look for chord symbols (`<Harmony>`) in the score before calling it a fault. |
| likely misread | A reader bug until shown otherwise. Go to step 4. |
| MIDI: the hands are a guess | Normal for MIDI. Only his ear can confirm it, unless there is a score of the same piece. |
| one hand only | Right for a tune; for a piano piece, a hand was missed. |
| the same music as / nearly the same music as | A duplicate, another arrangement, or the same piece as MIDI and score. Prefer the score. |
| notes past the keyboard, moved to fit | Handled by the app; not a problem. |

It compares only the files it was given: it can't know which songs are already on the phone.

## 4. If KeyPath reads a file wrongly

Find the cause before saying whose fault it is: the file, or a reader (`src/keypath/engine/`:
`mscx.ts`, `musicxml.ts`, `smf.ts`, `parts.ts`). For a reader bug, follow `src/keypath/CLAUDE.md`
and:

1. Fix it, with a test on a few **invented** notes, never an excerpt of his file.
2. If notes or bars of real files change, raise `READER` in `engine/song.ts`, so that songs
   already added are corrected in place when he picks their files again (KEYPATH_TUTOR.md,
   "Songs read by an older reader").
3. Run the checker again on **every** file in the three folders, not just the new ones.
4. Gates and push as in the root `CLAUDE.md`.

If the fix is large or changes how something is meant to work, describe it and ask first.

## 5. Report

Short, in his language, by song title:
- how many are ready;
- each problem: what it is, and what he can do (another version, another format, a MIDI whose
  hands to listen to);
- what wasn't checked, plainly;
- the last step, his: on the phone, KeyPath → **Add a song**, choose the files (several at once).
  Ones already there are skipped. If `READER` was raised, all the old files should be picked
  too: those songs are corrected and keep their stars and learnt parts.
