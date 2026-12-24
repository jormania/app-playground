// Reads music files exactly as KeyPath's "Add a song" would, and says how each
// comes in and what to look at. For the keypath-songs skill
// (.claude/skills/keypath-songs/SKILL.md); music files stay outside this repo.
//
//   node scripts/keypath-check-songs.mjs <folder or files…> [--musescore <folder with webmscore installed>]
//
// With --musescore, MuseScore scores are also compared, note for note, with
// what MuseScore's own engine plays (webmscore, installed outside the repo).
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const self = fileURLToPath(import.meta.url)

/** In a process of its own (the engine can take the process down with it): a score in, its MIDI and MusicXML out. */
async function playInMuseScore(webmscore, score, out) {
  delete globalThis.fetch // or it looks for its own files on the web
  Object.defineProperty(globalThis, 'navigator', { value: {}, writable: true, configurable: true })
  const engine = createRequire(import.meta.url)(webmscore)
  await engine.ready
  const s = await engine.load('mscx', new Uint8Array(readFileSync(score)), [], true)
  writeFileSync(`${out}.mid`, await s.saveMidi(true, true))
  writeFileSync(`${out}.musicxml`, await s.saveXml())
  process.exit(0)
}

/** The notes of `a` that none of the others has, at that pitch and (within a twelfth of a beat) that moment. */
function without(a, ...others) {
  const at = (file, n) => Math.round((n.startTick / file.ticksPerQuarter) * 24)
  const has = new Set(others.flatMap((b) => b.notes.flatMap((n) => [-2, -1, 0, 1, 2].map((d) => `${n.pitch}@${at(b, n) + d}`))))
  return a.notes.filter((n) => !has.has(`${n.pitch}@${at(a, n)}`)).length
}

/** How the reading compares with MuseScore's own: a line to print, and whether it needs looking at. */
function compare(app, text, webmscore, dir) {
  const score = join(dir, 'score.mscx')
  const out = join(dir, 'played')
  for (const ext of ['.mid', '.musicxml']) rmSync(out + ext, { force: true })
  // The engine is MuseScore 4.0: a later file opens as an empty score until its ids and version are changed.
  const later = Number(/<museScore version="([^"]*)"/.exec(text)?.[1]) > 4
  writeFileSync(score, later ? text.replace(/\s*<(eid|linkedTo|LastEID)>[^<]*<\/\1>/g, '').replace(/(<museScore version=")[^"]*/, '$14.00') : text)
  spawnSync(process.execPath, [self, '--play', webmscore, score, out], { timeout: 60_000, stdio: 'ignore' })
  try {
    const ours = app.parseMscx(text)
    const midi = app.parseSmf(new Uint8Array(readFileSync(`${out}.mid`)))
    if (midi.notes.length === 0) return { line: 'MuseScore’s engine played nothing: not compared', look: true }
    const missing = without(midi, ours)
    if (missing + without(ours, midi) === 0) return { line: 'the same notes as MuseScore plays', look: false }
    // Its playback adds grace notes, ornaments and chord symbols, and spreads a rolled chord; its MusicXML has the notes as written.
    const xml = app.parseMusicXml(readFileSync(`${out}.musicxml`, 'utf8'))
    if (without(xml, ours) + without(ours, xml) === 0) return { line: 'the same notes as MuseScore writes', look: false }
    const wrong = without(ours, midi, xml)
    if (wrong) return { line: `${wrong} notes here that MuseScore neither plays nor writes, and ${missing} it plays that aren’t: likely misread`, look: true }
    return { line: `every note is in MuseScore’s; its playback has ${missing} more (grace notes, ornaments, chord symbols, or notes missed)`, look: missing > midi.notes.length * 0.1 }
  } catch (err) {
    return { line: `not compared with MuseScore (${err.message.split('\n')[0]})`, look: true }
  }
}

async function loadApp() {
  const { createServer } = await import('vite')
  const root = resolve(dirname(self), '..')
  const server = await createServer({ root, configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } })
  const load = (path) => server.ssrLoadModule(`/src/keypath/${path}`)
  const [library, queue, same, level, mxl, mscx, smf, xml] = await Promise.all(
    ['app/songs/library.ts', 'app/songs/importQueue.ts', 'app/songs/sameMusic.ts', 'app/songs/level.ts', 'engine/mxl.ts', 'engine/mscx.ts', 'engine/smf.ts', 'engine/musicxml.ts'].map(load),
  )
  return { ...xml, ...smf, ...mscx, ...mxl, ...level, ...same, ...library, ...queue, close: () => server.close() }
}

const LEVELS = { 1: 'Easy', 2: 'Medium', 3: 'Harder' }
const average = (notes) => notes.reduce((sum, n) => sum + n.pitch, 0) / notes.length

/** What a person should look at in a song that opened (`look`), and what is only worth knowing (`know`). */
function doubts(song, draft, built) {
  const written = song.source ?? song.notes
  const right = written.filter((n) => n.hand === 'right')
  const left = written.filter((n) => n.hand === 'left')
  const out = []
  const know = []
  if (!left.length || !right.length) out.push('one hand only')
  else if (average(left) > average(right)) out.push('the left hand is higher than the right: swapped?')
  if (!draft.file.score) out.push(`MIDI: the hands are a guess (${draft.split !== null ? 'one part split by pitch' : `${draft.right?.name || 'unnamed'} / ${draft.left?.name || 'none'}`})`)
  if (draft.parts.length > 2) out.push(`${draft.parts.length} parts, of which two at most are taken: ${draft.parts.map((p) => p.name).join(', ')}`)
  if (built.outside) know.push(`${built.outside} notes past the keyboard, moved to fit`)
  if (song.beatsPerBar < 2) out.push('counts one beat to a bar')
  let end = 0
  for (const n of [...written].sort((a, b) => a.startMs - b.startMs)) {
    if (n.startMs - end > 10_000) {
      out.push(`silent for ${Math.round((n.startMs - end) / 1000)} s from ${Math.round(end / 1000)} s`)
      break
    }
    end = Math.max(end, n.startMs + n.durationMs)
  }
  return { look: out, know }
}

async function main(args) {
  const at = args.indexOf('--musescore')
  const engineDir = at >= 0 ? args.splice(at, 2)[1] : null
  if (args.length === 0 || (at >= 0 && !engineDir)) {
    console.error('usage: node scripts/keypath-check-songs.mjs <folder or files…> [--musescore <folder with webmscore installed>]')
    process.exit(2)
  }
  const webmscore = engineDir && join(resolve(engineDir), 'node_modules/webmscore/webmscore.nodejs.cjs')
  if (webmscore) statSync(webmscore) // says so now if it isn't there
  const files = args.flatMap((a) => (statSync(a).isDirectory() ? readdirSync(a).sort().map((f) => join(a, f)) : [a])).filter((f) => statSync(f).isFile())
  const app = await loadApp()
  const dir = mkdtempSync(join(tmpdir(), 'keypath-check-'))
  const seen = []
  let look = 0
  try {
    for (const path of files) {
      const name = basename(path)
      const bytes = readFileSync(path)
      const read = await app.readSongFile(new File([bytes], name), [])
      if (read.state !== 'ready' || !read.built) {
        look++
        console.log(`✗ ${name}\n    won’t open: ${read.problem ?? 'no part for the right hand'}`)
        continue
      }
      const { choices, built, marks } = read
      const { song } = built
      const { look: lines, know } = doubts(song, choices.draft, built)
      const twin = seen.find((s) => marks.some((m) => s.marks.includes(m)))
      const kin = twin ? null : seen.find((s) => Math.max(app.overlap(s.song, song), app.overlap(song, s.song)) > 0.75)
      if (twin) lines.unshift(`the same music as ${twin.name}: KeyPath skips it`)
      else if (kin) lines.unshift(`nearly the same music as ${kin.name}: another arrangement, or the same one as MIDI and score`)
      seen.push({ name, song, marks })

      let compared = null
      if (webmscore) {
        const text = app.isZip(bytes) ? await app.unzipScore(new Uint8Array(bytes)) : bytes.toString('utf8')
        if (/<museScore[\s>]/.test(text.slice(0, 1000))) compared = compare(app, text, webmscore, dir)
      }
      const flagged = lines.length > 0 || compared?.look
      if (flagged) look++
      const written = song.source ?? song.notes
      const count = (hand) => written.filter((n) => n.hand === hand).length
      const secs = Math.round(song.durationMs / 1000)
      console.log(`${flagged ? '?' : '✓'} ${name}\n    “${song.title}” · ${built.easySuggested ? 'Harder as written, comes in as the easy version' : LEVELS[app.ratedLevel(song)]} · right ${count('right')}, left ${count('left')} notes · ${song.bpm} bpm · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`)
      for (const l of [...lines, ...know, ...(compared ? [compared.line] : [])]) console.log(`    - ${l}`)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
    await app.close()
  }
  console.log(`\n${files.length} files, ${look} to look at`)
}

if (process.argv[2] === '--play') await playInMuseScore(...process.argv.slice(3))
else await main(process.argv.slice(2))
