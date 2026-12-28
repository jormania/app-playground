import type { Album, ListeningEvent, ProposedRecording, Recording } from '../domain/types'
import { displaySurname, newId } from '../domain/identity'
import { listeningState } from '../domain/listening'
import { heardAs, standInsOf } from '../domain/standIns'
import type { Repo } from '../store/repo'
import { MATCHER_VERSION, albumQueries, albumOwnTracks, albumRank, albumSearchQueries, coverOfTranslation, isThemeCompilation, matchAlbum, arrangementFits, asCredited, type CreditedInstead, bestTrack, arrangerOf, catalogueAgrees, selectionOf, setTitle, catalogueContradicts, isCredited, isExcerpt, keyContradicts, matchTrack, movementTitles, namesAnotherWork, numerals, searchQueries, workOverlap, workTracks, type SpotifyTrackLike } from './match'
import { SpotifyAuthError } from './auth'
import { SpotifyUnavailable, type RecentPlay, type SpotifyAlbum, type SpotifyClient } from './client'
import { forgetPlaceBefore } from '../app/place'

/**
 * The factual layer: look for the curator's proposed recording on Spotify and
 * record what Spotify itself says about it. Only what Spotify returns is stored
 * as metadata (album name, release date, ℗ line, credited artists, the tracks);
 * the curator's proposal stays in the programme snapshot, untouched.
 *
 * Three outcomes, and only one of them is a fact the app acts on:
 *   verified    — a strong match, or a near one the listener confirmed. Linked,
 *                 played, put in playlists, counted when Spotify sees it played.
 *   unconfirmed — a near miss (the conductor is right, an orchestra or soloist
 *                 isn't credited). Shown with what differs; nothing else uses it
 *                 until the listener says "yes, this is it" or "not this one".
 *   not-found   — the UI offers a search, never a different interpretation.
 */
export interface VerifyOutcome {
  recording: Recording
  album?: Album
}

/** ℗ 1975 Deutsche Grammophon GmbH, Berlin → "1975 Deutsche Grammophon GmbH, Berlin" */
export function phonographic(a: SpotifyAlbum): string | undefined {
  const p = a.copyrights?.find((c) => c.type === 'P') ?? a.copyrights?.[0]
  return p?.text.replace(/^\s*(?:℗|\(P\)|©|\(C\))\s*/i, '').trim() || undefined
}

/** Is this recording the curator's, as far as Spotify and the listener can tell? Only these are linked, played or counted. */
export function isConfirmed(r: Recording | undefined): r is Recording & { spotify: NonNullable<Recording['spotify']> } {
  return Boolean(r && r.verification === 'verified' && r.spotify)
}

/**
 * Who plays what plays: for a confirmed recording, its performers as Spotify credits them
 * (`asCredited`), with the curator's it doesn't credit in `instead`; otherwise the curator's own.
 */
export function playedBy(p: ProposedRecording, r: Recording | undefined): { credit: ProposedRecording; instead: CreditedInstead[] } {
  return isConfirmed(r) ? asCredited(p, r.spotify.artistNames) : { credit: p, instead: [] }
}

/**
 * Matches the listener confirmed before this matcher are re-read within their album, once. 14: a run that
 * stopped at one movement under Spotify's own title (Concert Românesc as "Romanian Concerto") takes the rest.
 */
const RUN_REREAD_FROM = 16

/**
 * Should the matcher look (again)? Never looked; or decided by an older,
 * weaker matcher. A match the listener settled themselves keeps its album,
 * but its tracks are read again within it by a newer matcher (version 11:
 * the run could hold another work's movements, and they had confirmed the
 * album, not the run).
 */
export function needsLook(r: Recording | undefined): boolean {
  if (!r) return false
  if (r.verification === 'unchecked') return true
  if (r.spotify?.confirmedByListener) return (r.checkedWith ?? 1) < RUN_REREAD_FROM
  return (r.checkedWith ?? 1) < MATCHER_VERSION
}

/** Both matches confirmed, and the same artists credited on both. */
export function samePlayers(before: Recording, after: Recording): boolean {
  const credited = (r: Recording) => [...new Set((r.spotify?.artistNames ?? []).map((n) => n.toLowerCase()))].sort().join('|')
  return before.verification === 'verified' && after.verification === 'verified' && credited(before) !== '' && credited(before) === credited(after)
}

/** Two transfers of one performance differ by a few seconds a track. */
const SAME_TRACK_MS = 5000

/**
 * The same performance on another release: the same players, and tracks of the same lengths — the players alone
 * could be on another work of the same composer's, wrongly matched. What was played on the one was this recording.
 * (23 December 2026: matcher 13 moved a Grieg and a Webern to another album, and their hearings were dropped.)
 */
export function sameRelease(before: Recording, after: Recording): boolean {
  const [short, long] = [before.spotify?.trackDurationsMs ?? [], after.spotify?.trackDurationsMs ?? []].sort((a, b) => a.length - b.length) as [number[], number[]]
  if (!short.length || short.length * 2 < long.length || !samePlayers(before, after)) return false
  const left = [...long]
  const paired = short.filter((ms) => {
    const i = left.findIndex((x) => Math.abs(x - ms) <= SAME_TRACK_MS)
    if (i >= 0) left.splice(i, 1)
    return i >= 0
  }).length
  return paired >= short.length * 0.8
}

/**
 * Listening Spotify reported against a match that has just been withdrawn was
 * never about this recording; it goes with the match. What the listener marked
 * by hand stays.
 */
async function forgetSpotifyListening(repo: Repo, recordingId: string): Promise<void> {
  const stale = (await repo.events.all()).filter((e) => e.recordingId === recordingId && e.source === 'spotify-recent')
  for (const e of stale) await repo.events.delete(e.id)
}

export async function verifyRecording(repo: Repo, spotify: SpotifyClient, recordingId: string, proposed: ProposedRecording, now = new Date().toISOString()): Promise<VerifyOutcome> {
  const recording = await repo.recordings.require(recordingId)
  if (!needsLook(recording)) return { recording, album: recording.albumId ? await repo.albums.get(recording.albumId) : undefined }
  if (recording.spotify?.confirmedByListener) return rereadRun(repo, spotify, recording, proposed, now)

  const rejected = new Set(recording.rejectedAlbumIds ?? [])
  // The side room's whole album as the work is found as an album; everything else as a work in its run.
  const found = proposed.album ? await findAlbum(spotify, proposed, rejected, await usualMinutesOf(repo, recordingId)) : await findWork(spotify, proposed, rejected)

  // The search took a while; the listener may have answered meanwhile. Their
  // word wins: "Yes, this is it" or "Not this one" said during the look is
  // never overwritten by what was decided from the copy read before it.
  const settled = await settledMeanwhile(repo, recording)
  if (settled) return settled

  const { spotify: before, albumId: _albumId, ...bare } = recording
  if (!found || !found.track.album) {
    if (before) await forgetSpotifyListening(repo, recordingId)
    const updated: Recording = { ...bare, verification: 'not-found', checkedAt: now, checkedWith: MATCHER_VERSION }
    await repo.recordings.put(updated)
    return { recording: updated }
  }

  const albumId = found.track.album.id
  const { album, work } = found
  const credited = [...new Set(work.flatMap((t) => t.artists.map((a) => a.name)))]
  const image = [...(album.images ?? [])].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url
  const trackIds = work.map((t) => t.id)
  const sameAsBefore = before?.albumId === albumId && before.trackIds.join() === trackIds.join() && recording.verification === 'verified' && found.level === 'strong'
  const updated: Recording = {
    ...bare,
    verification: found.level === 'strong' ? 'verified' : 'unconfirmed',
    checkedAt: now,
    checkedWith: MATCHER_VERSION,
    albumId,
    spotify: {
      albumId,
      albumName: album.name,
      albumUri: album.uri,
      releaseDate: album.release_date,
      phonographic: phonographic(album),
      imageUrl: image,
      artistNames: credited,
      trackIds,
      trackUris: work.map((t) => t.uri),
      trackNames: movementTitles(work.map((t) => t.name)),
      confidence: found.level,
      matchedAt: now,
      durationMs: work.reduce((n, t) => n + (t.duration_ms ?? 0), 0) || undefined,
      trackDurationsMs: work.every((t) => t.duration_ms) ? work.map((t) => t.duration_ms!) : undefined,
    },
  }
  if (before && !sameAsBefore && !sameRelease(recording, updated)) await forgetSpotifyListening(repo, recordingId)
  const existing = await repo.albums.get(albumId)
  const albumRecord: Album = {
    id: albumId,
    name: album.name,
    releaseDate: album.release_date,
    imageUrl: image,
    artistNames: album.artists.map((a) => a.name),
    phonographic: phonographic(album),
    recordingIds: [...new Set([...(existing?.recordingIds ?? []), recordingId])],
  }
  await repo.albums.put(albumRecord)
  await repo.recordings.put(updated)
  return { recording: updated, album: albumRecord }
}

type Found = { track: SpotifyTrackLike; level: 'strong' | 'probable'; album: SpotifyAlbum; work: SpotifyTrackLike[] }

/** The best album holding the work, its run read from it: the search behind every recording but an album. */
async function findWork(spotify: SpotifyClient, proposed: ProposedRecording, rejected: Set<string>): Promise<Found | null> {
  // Every acceptable track the searches turn up, best first; searches stop once a strong one is in hand.
  const pool: { track: SpotifyTrackLike; level: 'strong' | 'probable'; work: number }[] = []
  const queries = searchQueries(proposed)
  let asked = 0
  const searchMore = async (): Promise<boolean> => {
    if (asked >= queries.length) return false
    for (const t of await spotify.searchTracks(queries[asked++])) {
      if (!t.album || rejected.has(t.album.id) || pool.some((x) => x.track.id === t.id)) continue
      const r = matchTrack(t, proposed)
      if (r.level !== 'none') pool.push({ track: t, level: r.level, work: r.work })
    }
    pool.sort((a, b) => (a.level === b.level ? b.work - a.work : a.level === 'strong' ? -1 : 1))
    return true
  }
  // An album whose run of the work starts past its first movement holds an excerpt (the
  // Adagietto on a compilation): passed over, and the next best is read instead.
  const passedOver = new Set<string>()
  let found: Found | null = null
  for (let reads = 0; reads < 4;) {
    const next = pool.find((x) => !passedOver.has(x.track.album!.id))
    if (!next || next.level !== 'strong') {
      if (await searchMore()) continue
      if (!next) break
    }
    const albumId = next.track.album!.id
    reads++
    const [album, tracks] = await Promise.all([spotify.album(albumId), spotify.albumTracks(albumId)])
    const run = workTracks(tracks, next.track, proposed.work, proposed)
    if (isExcerpt(run, proposed)) { passedOver.add(albumId); continue }
    found = { track: next.track, level: next.level, album, work: run }
    break
  }
  return found
}

/**
 * A whole album as the work (the side room's): searched as an album, read whole, its tracks the movements.
 * Strong when its title agrees and the composer is credited; probable otherwise (a compilation, a
 * re-recording credited to another artist), held for the listener to say.
 */
/**
 * An album as the work is an album, never a single (26 December 2026: one-track releases titled exactly "Once Upon a
 * Time in the West", credited to Morricone, came before the score's own album). Unknown counts as whole.
 */
function wholeAlbum(a: { album_type?: string; total_tracks?: number }): boolean {
  return a.album_type !== 'single' && (a.total_tracks === undefined || a.total_tracks >= 3)
}

/** How long the curator said the work runs, from the programme item this recording belongs to, if it said. */
async function usualMinutesOf(repo: Repo, recordingId: string): Promise<number | undefined> {
  for (const p of await repo.programmes.all()) {
    for (const s of p.sections) for (const i of s.items) if (i.recordingId === recordingId && i.usualMinutes) return i.usualMinutes
  }
  return undefined
}

/** One disc's worth: past it, an album found as the work is a box set or a collection, not the record. */
const ONE_DISC_MINUTES = 80
/** An album billed as a box set or an anthology of records, never the record itself. */
const BOX_SET = /\b(box(ed)?[\s-]?set|anthology|complete (albums|recordings|studio|works)|the albums|collected (albums|recordings)|\d+\s*(cd|lp|disc)s?\b)/i
const minutesOf = (work: { duration_ms?: number }[]) => work.reduce((ms, t) => ms + (t.duration_ms ?? 0), 0) / 60000

async function findAlbum(spotify: SpotifyClient, proposed: ProposedRecording, rejected: Set<string>, usualMinutes?: number): Promise<Found | null> {
  const byAlbum = new Map<string, { track: SpotifyTrackLike; level: 'strong' | 'probable'; whole?: true; tracks?: number }>()
  // The album searched as an album first (December 2026): Once Upon a Time in the West's track results were all
  // compilations of its theme, so the original soundtrack was never among them, and a song from another record stood in.
  if (typeof spotify.searchAlbums === 'function') {
    for (const q of albumSearchQueries(proposed)) {
      for (const a of await spotify.searchAlbums(q).catch(() => [])) {
        if (rejected.has(a.id) || !wholeAlbum(a)) continue
        const probe: SpotifyTrackLike = { id: '', uri: '', name: '', artists: a.artists, album: { id: a.id, name: a.name, release_date: a.release_date, artists: a.artists } }
        const level = matchAlbum(probe, proposed)
        if (level === 'none') continue
        const had = byAlbum.get(a.id)
        if (!had || (had.level === 'probable' && level === 'strong')) byAlbum.set(a.id, { track: probe, level, whole: true, tracks: a.total_tracks })
      }
      // Every query asked, never the first strong one alone: a cover billed with the translation can come before the
      // composer's own album billed in its language, and only the ranking below tells them apart.
    }
  }
  for (const q of [...byAlbum.values()].some((x) => x.level === 'strong') ? [] : [...new Set([...albumSearchQueries(proposed), ...albumQueries(proposed)])]) {
    for (const t of await spotify.searchTracks(q)) {
      if (!t.album || rejected.has(t.album.id) || !wholeAlbum(t.album)) continue
      const level = matchAlbum(t, proposed)
      if (level === 'none') continue
      const had = byAlbum.get(t.album.id)
      if (!had || (had.level === 'probable' && level === 'strong')) byAlbum.set(t.album.id, { track: t, level, tracks: t.album.total_tracks })
    }
    if ([...byAlbum.values()].some((x) => x.level === 'strong')) break
  }
  // The curator's album first (albumRank: the title as written, the composer billed first), then the strongest, then
  // the fullest: a score's own album before a reissue of its theme. A compilation of several films' themes is passed by.
  const rank = (x: { track: SpotifyTrackLike }) => albumRank(proposed, x.track.album!.name, x.track.album!.artists ?? x.track.artists)
  const ranked = [...byAlbum.values()].filter((x) => !coverOfTranslation(proposed, x.track.album!.name, x.track.album!.artists ?? x.track.artists)).sort((a, b) => rank(a) - rank(b) || (a.level === b.level ? (b.tracks ?? 0) - (a.tracks ?? 0) : a.level === 'strong' ? -1 : 1))
  const open = async (best: (typeof ranked)[number]): Promise<Found | null> => {
    const [album, tracks] = await Promise.all([spotify.album(best.track.album!.id), spotify.albumTracks(best.track.album!.id)])
    // Of an edition (a remaster with its outtakes, a deluxe's bonus disc), the album's own tracks alone (26 December 2026).
    const work = albumOwnTracks([...tracks].sort((a, b) => (a.disc_number ?? 1) - (b.disc_number ?? 1) || (a.track_number ?? 0) - (b.track_number ?? 0)), best.track.album!.name, proposed.album ?? '')
    if (!work.length || isThemeCompilation(work.map((t) => t.name))) return null
    // Never a box set (28 December 2026, the owner's word): one billed as one, unless the curator named it so, or one
    // far past a disc and twice the curator's length, whatever it is titled ("NEU!", 39 tracks, three hours). An
    // extended edition's few bonus tracks stay within it ("Nova + 4 (Extended Version)").
    if (BOX_SET.test(best.track.album!.name) && !BOX_SET.test(proposed.album ?? '')) return null
    if (minutesOf(work) > Math.max(ONE_DISC_MINUTES * 1.25, (usualMinutes ?? 0) * 2)) return null
    // Found as an album: its first track stands for it, given the album Spotify's album-tracks list leaves out (26 December
    // 2026: without it, every album found this way read as not found, Under the Skin among them).
    return { track: best.whole ? { ...work[0], album: best.track.album } : best.track, level: best.level, album, work }
  }
  const top = ranked.slice(0, 4)
  for (let i = 0; i < top.length; i++) {
    const found = await open(top[i])
    if (!found) continue
    // Two albums alike in title, maker and strength (28 December 2026): Spotify has NEU!'s 1972 debut, six tracks and
    // 46 minutes, and a 39-track box set, both titled "NEU!"; the fuller won and the box set's 1986 tracks played under
    // a note about Hallogallo. The tie goes to the length nearer the curator's; with no length given, to one disc's
    // worth over a box set.
    // The year the curator gave decides first (28 December 2026, the owner's ask), then the length: Spotify dates a
    // reissue by the reissue, so a year is a tie-break between equals, never a reason to refuse an album.
    const tied = top.slice(i + 1).filter((x) => rank(x) === rank(top[i]) && x.level === top[i].level)
    const minutes = (f: Found) => minutesOf(f.work)
    const wantYear = Number(/\b(1[89]\d\d|20\d\d)\b/.exec(proposed.year ?? '')?.[1]) || 0
    if (!tied.length || (!wantYear && !usualMinutes && minutes(found) <= ONE_DISC_MINUTES)) return found
    const yearOff = (f: Found) => {
      const y = Number(f.album.release_date?.slice(0, 4)) || 0
      return wantYear && y ? Math.abs(y - wantYear) : 0
    }
    const lengthOff = (f: Found) => usualMinutes ? Math.abs(minutes(f) - usualMinutes) : minutes(f) <= ONE_DISC_MINUTES ? 0 : minutes(f)
    let nearest = found
    for (const other of tied) {
      const f = await open(other)
      if (f && (yearOff(f) - yearOff(nearest) || lengthOff(f) - lengthOff(nearest)) < 0) nearest = f
    }
    return nearest
  }
  return null
}

/**
 * A match the listener confirmed, read again within its album: the album stays theirs, the run is
 * the newer matcher's — around the best of the tracks it held, so another work's movements that
 * ran into it fall away. Listening already heard stays. Nothing better found, nothing changes.
 */
async function rereadRun(repo: Repo, spotify: SpotifyClient, recording: Recording, proposed: ProposedRecording, now: string): Promise<VerifyOutcome> {
  const ref = recording.spotify!
  // A whole album as the work has no run to re-read within it: the album the listener confirmed is the work.
  if (proposed.album) {
    const kept: Recording = { ...recording, checkedWith: MATCHER_VERSION }
    await repo.recordings.put(kept)
    return { recording: kept, album: await repo.albums.get(ref.albumId) }
  }
  const tracks = await spotify.albumTracks(ref.albumId)
  const held = new Set(ref.trackIds)
  const inRun = tracks.filter((t) => held.has(t.id) || Boolean(t.linked_from?.id && held.has(t.linked_from.id)))
  // The listener confirmed this run: a track of it is the anchor even when no title names the curator's work
  // (Spotify's "Ligeti: Romanian Concerto: I. Andantino" for "Concert Românesc", 26 December 2026).
  const anchor = bestTrack(inRun, proposed)?.track ?? inRun[0] ?? bestTrack(tracks, proposed)?.track
  const settled = await settledMeanwhile(repo, recording)
  if (settled) return settled
  const album = await repo.albums.get(ref.albumId)
  const run = anchor ? workTracks(tracks, anchor, proposed.work, proposed) : []
  if (!run.length || run.map((t) => t.id).join() === ref.trackIds.join()) {
    const kept: Recording = { ...recording, checkedWith: MATCHER_VERSION }
    await repo.recordings.put(kept)
    return { recording: kept, album }
  }
  const updated: Recording = {
    ...recording,
    checkedAt: now,
    checkedWith: MATCHER_VERSION,
    spotify: {
      ...ref,
      artistNames: [...new Set(run.flatMap((t) => t.artists.map((a) => a.name)))],
      trackIds: run.map((t) => t.id),
      trackUris: run.map((t) => t.uri),
      trackNames: movementTitles(run.map((t) => t.name)),
      durationMs: run.reduce((n, t) => n + (t.duration_ms ?? 0), 0) || undefined,
      trackDurationsMs: run.every((t) => t.duration_ms) ? run.map((t) => t.duration_ms!) : undefined,
    },
  }
  await repo.recordings.put(updated)
  return { recording: updated, album }
}

/**
 * What makes a recording's verification "the same decision": a check that read
 * one of these and finds another on re-reading lost the race to the listener
 * (or to another check) and must not write.
 */
const decision = (r: Recording) => JSON.stringify([r.verification, r.albumId, r.spotify?.albumId, r.spotify?.confirmedByListener, r.rejectedAlbumIds ?? [], r.checkedAt])

/** The recording as it is now, if it changed since `read` — then that is the outcome, and nothing is written. */
async function settledMeanwhile(repo: Repo, read: Recording): Promise<VerifyOutcome | null> {
  const now = await repo.recordings.get(read.id)
  // Gone (a fresh start meanwhile): nothing to write back into.
  if (!now) return { recording: read }
  if (decision(now) === decision(read)) return null
  return { recording: now, album: now.albumId ? await repo.albums.get(now.albumId) : undefined }
}

/** The listener says a near match IS the curator's recording. */
export async function confirmMatch(repo: Repo, recordingId: string, now = new Date().toISOString()): Promise<Recording> {
  const r = await repo.recordings.require(recordingId)
  if (r.verification !== 'unconfirmed' || !r.spotify) return r
  const updated: Recording = { ...r, verification: 'verified', spotify: { ...r.spotify, confirmedByListener: now } }
  await repo.recordings.put(updated)
  return updated
}

/**
 * The listener says a match is NOT the curator's recording. That album is
 * never offered for it again, and Spotify is asked once more — another album
 * may be the right one; if none is, it is not found, and a stand-in follows.
 */
export async function rejectMatch(repo: Repo, spotify: SpotifyClient | null, recordingId: string, proposed: ProposedRecording, now = new Date().toISOString()): Promise<Recording> {
  const r = await repo.recordings.require(recordingId)
  const { spotify: before, albumId, ...bare } = r
  const rejectedAlbumIds = [...new Set([...(r.rejectedAlbumIds ?? []), ...(albumId ? [albumId] : [])])]
  const reset: Recording = { ...bare, rejectedAlbumIds, verification: 'unchecked' }
  // The match goes first, then its listening: a recent-plays sync landing in between reads no
  // confirmed tracks for it, so it can't bring back the sessions just forgotten.
  await repo.recordings.put(reset)
  if (before) await forgetSpotifyListening(repo, recordingId)
  if (!spotify?.connected) return reset
  // Its own look, never one already running: that one read the album just
  // refused, and backs off on finding the refusal (verifyRecording re-reads).
  // Registered page-wide, so a "Check on Spotify" tapped now shares this look.
  return (await track(repo, recordingId, verifyRecording(repo, spotify, recordingId, proposed, now))).recording
}

/** A recording as it stood before "not this one": enough to put it back exactly. */
export interface RejectUndo { recording: Recording; events: ListeningEvent[]; at: string }

/** Taken just before rejectMatch: the recording and the Spotify listening it would forget. */
export async function beforeReject(repo: Repo, recordingId: string, at = new Date().toISOString()): Promise<RejectUndo> {
  const recording = await repo.recordings.require(recordingId)
  const events = (await repo.events.all()).filter((e) => e.recordingId === recordingId && e.source === 'spotify-recent')
  return { recording, events, at }
}

/**
 * "Not this one" taken back: the recording, its match and its Spotify listening, as they were.
 * A stand-in found for its work since (the reject left it "not found") goes too: the curator's
 * recording plays again, and a stand-in beside it would be played and listed twice.
 */
export async function undoReject(repo: Repo, undo: RejectUndo): Promise<void> {
  await repo.recordings.put(undo.recording)
  if (undo.events.length) await repo.events.putMany(undo.events)
  const since = (await repo.comparisons.all()).filter((c) => c.standIn && c.workId === undo.recording.workId && c.createdAt >= undo.at)
  for (const c of since) await repo.comparisons.delete(c.id)
}

/** One recording of a work that Spotify actually has: for the listener to see, never for the curator (Developer Policy III.14). */
export interface SpotifyCandidate {
  album: string
  /** The work as Spotify names it, without the movement: "Cello Concerto No. 1, Op. 29". */
  title?: string
  /** For a link to the album. */
  albumId?: string
  year?: string
  artists: string[]
}

/**
 * Real recordings of this work on Spotify, grouped by album: shown on a
 * concert's page, and asked for one before a stand-in is chosen, to know
 * whether Spotify has the work at all. Until 10 December 2026 the curator
 * chose stand-ins from this list; it no longer sees it, since Spotify's
 * Developer Policy (III.14, from 7 January 2027) forbids putting Spotify
 * Content into an AI model.
 */
export async function spotifyCandidates(spotify: SpotifyClient, p: ProposedRecording, max = 8): Promise<SpotifyCandidate[]> {
  // The surname, as every other Spotify query leads with it (searchQueries): the last
  // word of "Johann Strauss II" is the generation, not the composer.
  const composer = displaySurname(p.composer)
  // A choice from a set is searched as the set ("Satie Gymnopédies"): Spotify titles each piece on its own.
  const asSet = selectionOf(p.work) ? setTitle(p.work) : p.work
  const byTitle = `${composer} ${asSet.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')}`.replace(/\s+/g, ' ').trim()
  // An arrangement is searched with its arranger too: "Satie Gymnopédies Debussy" finds the orchestrations.
  const arranger = arrangerOf(p.work)
  const queries = [...new Set([
    ...(arranger ? [`${byTitle} ${displaySurname(arranger.name)}`] : []),
    byTitle,
    // Spotify's search is literal: "Quattro pezzi" doesn't find "4 pezzi".
    numerals(byTitle),
    // The catalogue number finds the recordings that title the work another way.
    ...(p.catalogue?.trim() ? [`${composer} ${p.catalogue.trim()}`] : []),
    ...searchQueries(p).slice(0, 1),
  ])]
  const byAlbum = new Map<string, SpotifyCandidate>()
  for (const q of queries) {
    for (const t of await spotify.searchTracks(q)) {
      if (!t.album || byAlbum.has(t.album.id)) continue
      // A choice of pieces from a set ("Gymnopédies Nos. 1 and 3") is looked for as the set; verifying takes the pieces.
      const onWork = Math.max(workOverlap(asSet, t.name), namesAnotherWork(p, t) ? 0 : workOverlap(asSet, t.album.name)) >= 0.75 || catalogueAgrees(p, t.name)
      // The arrangement asked for, never another: an orchestration is not the piano original (28 November 2026).
      if (!onWork || !arrangementFits(p, t) || catalogueContradicts(p, t.name) || keyContradicts(p, t.name) || !isCredited(p.composer, t.artists)) continue
      // The performers: not the composer, nor the arranger Spotify credits beside them.
      const artists = t.artists.map((a) => a.name).filter((n) => !isCredited(p.composer, [{ name: n }]) && !(arranger && isCredited(arranger.name, [{ name: n }])))
      const title = t.name.split(':')[0].trim()
      if (artists.length) byAlbum.set(t.album.id, { album: t.album.name, ...(title ? { title } : {}), albumId: t.album.id, year: t.album.release_date?.slice(0, 4), artists })
    }
    if (byAlbum.size >= max) break
  }
  return [...byAlbum.values()].slice(0, max)
}

/**
 * Turn Spotify's recently-played history into listening events for confirmed
 * recordings. What Spotify actually tells us is thin: the last fifty tracks,
 * each with the time it was played, and a track only appears once it has
 * played for about thirty seconds — never how much of it was heard. So:
 *
 * - plays of one recording's tracks less than three hours apart are one
 *   session;
 * - a session that reached most (≥ 60%) of a multi-movement work's tracks is
 *   `heard`; less is `partial` (shown as "Started");
 * - a single-track work is `heard` only when the timing says it played through
 *   (`playedThrough`, below: the gap to the play beside it, against its length,
 *   once the listener's own history shows which end of a play Spotify stamps);
 *   otherwise `partial` — thirty seconds and the whole look alike;
 * - each session is recorded once: a later poll that sees the same session
 *   (even with its first plays scrolled out of the fifty) only upgrades a
 *   partial to heard, never adds a second hearing.
 */
const SESSION_GAP = 3 * 3600_000

/**
 * Which end of a play Spotify's `played_at` marks — its start or its end —
 * read from the listener's own history rather than assumed (Spotify doesn't
 * document it). Plays heard back to back sit one track-length apart: if each
 * gap matches the later track's length, the stamp is the end; the earlier's,
 * the start. Undecided (too few back-to-back plays, or no clear winner): undefined.
 */
export function playedAtMarks(plays: RecentPlay[]): 'start' | 'end' | undefined {
  const sorted = [...plays].sort((a, b) => a.played_at.localeCompare(b.played_at))
  let start = 0
  let end = 0
  for (let i = 1; i < sorted.length; i++) {
    const gap = Date.parse(sorted[i].played_at) - Date.parse(sorted[i - 1].played_at)
    const near = (d?: number) => Boolean(d && Math.abs(gap - d) <= Math.max(5_000, d * 0.02))
    const before = sorted[i - 1].track.duration_ms
    const after = sorted[i].track.duration_ms
    // Two tracks of one length say nothing about which end is stamped.
    if (before && after && Math.abs(before - after) <= 5_000) continue
    if (near(after)) end++
    if (near(before)) start++
  }
  if (end >= 3 && end >= 2 * start) return 'end'
  if (start >= 3 && start >= 2 * end) return 'start'
  return undefined
}

/**
 * The plays (by `played_at` and track) that ran through: the time to the play
 * beside it — the one before, when stamps mark ends; the one after, when they
 * mark starts — is at least nine-tenths of the track and not much more (a long
 * gap may be a pause, or a quiet hour, and proves nothing).
 */
export function playedThrough(plays: RecentPlay[]): Set<string> {
  const marks = playedAtMarks(plays)
  const out = new Set<string>()
  if (!marks) return out
  const sorted = [...plays].sort((a, b) => a.played_at.localeCompare(b.played_at))
  sorted.forEach((p, i) => {
    const d = p.track.duration_ms
    const other = marks === 'end' ? sorted[i - 1] : sorted[i + 1]
    if (!d || !other) return
    const ran = Math.abs(Date.parse(p.played_at) - Date.parse(other.played_at))
    if (ran >= d * 0.9 && ran <= d + 120_000) out.add(`${p.played_at}|${p.track.id}`)
  })
  return out
}

export function playsToEvents(plays: RecentPlay[], recordings: Recording[], known: ListeningEvent[], now: string): ListeningEvent[] {
  // One album's tracks can be confirmed for more than one recording id — the
  // curator naming one performance two ways in two programmes — and a play of
  // them is a play of each, so a track maps to every recording it confirms.
  const byTrack = new Map<string, Recording[]>()
  for (const r of recordings) if (isConfirmed(r)) for (const t of r.spotify.trackIds) byTrack.set(t, [...(byTrack.get(t) ?? []), r])

  // Group plays per recording into sessions: plays of its tracks within three hours of each other.
  const sessions = new Map<string, { recording: Recording; tracks: Set<string>; last: string; first: string; through?: boolean }[]>()
  const through = playedThrough(plays)
  for (const play of [...plays].sort((a, b) => a.played_at.localeCompare(b.played_at))) {
    // A track Spotify relinked for the market plays under another id;
    // `linked_from` keeps the one that was matched, as for what's playing now.
    const asked = play.track.linked_from?.id
    const trackId = byTrack.has(play.track.id) || !asked ? play.track.id : asked
    for (const r of byTrack.get(trackId) ?? []) {
      const list = sessions.get(r.id) ?? []
      const cur = list[list.length - 1]
      const ran = through.has(`${play.played_at}|${play.track.id}`)
      if (cur && Date.parse(play.played_at) - Date.parse(cur.last) < SESSION_GAP) {
        cur.tracks.add(trackId)
        cur.last = play.played_at
        cur.through = cur.through || ran
      } else {
        list.push({ recording: r, tracks: new Set([trackId]), first: play.played_at, last: play.played_at, through: ran })
      }
      sessions.set(r.id, list)
    }
  }

  const recorded = known.filter((e) => e.source === 'spotify-recent' && e.playedAt)
  const out: ListeningEvent[] = []
  for (const list of sessions.values()) {
    for (const s of list) {
      const total = s.recording.spotify?.trackIds.length ?? 1
      // The same session, already recorded? Overlapping, or within a session gap of it.
      const same = recorded.filter((e) => e.recordingId === s.recording.id
        && Date.parse(s.first) - Date.parse(e.playedUntil ?? e.playedAt!) < SESSION_GAP
        && Date.parse(e.playedAt!) - Date.parse(s.last) < SESSION_GAP)
      // Recently-played holds fifty plays: a long work's first movements scroll out before its last
      // are played. The tracks an earlier sync saw of the same session count with today's.
      for (const e of same) for (const t of e.tracksSeen ?? []) s.tracks.add(t)
      // A work in movements: most of them reached. A single track: played through, by the timing.
      const heard = total > 1 ? s.tracks.size / total >= 0.6 : Boolean(s.through)
      if (same.some((e) => e.kind === 'heard')) continue
      if (same.length && !heard) {
        // Still partial, but more of it seen than was kept: the record grows in place, so the
        // tracks this sync saw aren't lost when they too scroll out before the last are played.
        const kept = same[same.length - 1]
        if (s.tracks.size > (kept.tracksSeen?.length ?? 0)) {
          out.push({ ...kept, tracksPlayed: s.tracks.size, tracksSeen: [...s.tracks], playedUntil: [kept.playedUntil ?? '', s.last].sort()[1] })
        }
        continue
      }
      // The same listening already marked heard another way — "I've heard it", or the listening
      // view seeing the last movement end — within the session: one hearing, not two. A heard
      // counted twice told the curator a work was heard again that was heard once.
      if (heard && known.some((e) => e.recordingId === s.recording.id && e.kind === 'heard' && e.source !== 'spotify-recent'
        && Date.parse(e.at) >= Date.parse(s.first) - SESSION_GAP && Date.parse(e.at) <= Date.parse(s.last) + SESSION_GAP)) continue
      const anchor = same[0]
      out.push({
        id: newId('ev'),
        at: now,
        kind: heard ? 'heard' : 'partial',
        recordingId: s.recording.id,
        workId: s.recording.workId,
        source: 'spotify-recent',
        tracksPlayed: s.tracks.size,
        tracksTotal: total,
        tracksSeen: [...s.tracks],
        // An upgrade keeps the session's original start, so it stays one session.
        playedAt: anchor?.playedAt && anchor.playedAt < s.first ? anchor.playedAt : s.first,
        playedUntil: s.last,
      })
    }
  }
  return out
}

/** Per store: the two rooms each read Spotify's recent plays into their own journey, and never share a read. */
const inFlight = new WeakMap<Repo, Promise<number>>()

/** Fetch recent plays and store any new listening they show. Returns how many events were added. One at a time. */
export function syncRecentPlays(repo: Repo, spotify: SpotifyClient, now = new Date().toISOString()): Promise<number> {
  if (!spotify.connected) return Promise.resolve(0)
  const running = inFlight.get(repo)
  if (running) return running
  const read = (async () => {
    try {
      const plays = await spotify.recentlyPlayed()
      const recordings = await repo.recordings.all()
      const fresh = playsToEvents(plays, recordings, await repo.events.all(), now)
      if (fresh.length) await repo.events.putMany(fresh)
      // A work Spotify heard through lets go of a place kept before that hearing ended (app/place.ts).
      for (const e of fresh.filter((x) => x.kind === 'heard')) {
        const ids = recordings.find((r) => r.id === e.recordingId)?.spotify?.trackIds
        if (ids?.length) forgetPlaceBefore(ids, Date.parse(e.playedUntil ?? e.at))
      }
      return fresh.length
    } finally {
      inFlight.delete(repo)
    }
  })()
  inFlight.set(repo, read)
  return read
}

/** "about 38 minutes", "about 1 hour 10 minutes" — rounded, for planning an evening. */
export function aboutDuration(ms?: number): string | undefined {
  if (!ms) return undefined
  const exact = Math.max(1, Math.round(ms / 60000))
  // To five minutes past the hour, before the hours are counted: 1 h 58 is "about 2 hours", never "1 hour 60 minutes".
  const minutes = exact < 60 ? exact : Math.round(exact / 5) * 5
  if (minutes < 60) return `about ${minutes} minute${minutes === 1 ? '' : 's'}`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `about ${h} hour${h === 1 ? '' : 's'}${m ? ` ${m} minutes` : ''}`
}

export interface PlaylistMark {
  id: string
  url: string
  tracks: number
  /** Exactly what was written, so the app can tell when the playlist has fallen behind. Absent on marks saved before this was kept. */
  uris?: string[]
}

/** Every confirmed recording's tracks, in programme order (comparison perspectives after the items). */
async function playlistUris(repo: Repo, programmeId: string, opts: PlaylistOptions = {}): Promise<{ title: string; dek: string; uris: string[] }> {
  const p = await repo.programmes.require(programmeId)
  const events = opts.hideSkipped ? await repo.events.all() : []
  const all = p.sections.flatMap((s) => s.items)
  // Item by item, in programme order: each work's recording, and right after
  // it any stand-in found where Spotify lacks that recording (an unconfirmed
  // one drops out below, so the stand-in takes its place). The programme's
  // own pairs follow the items.
  // Each item's stand-in, by the one rule every reader uses (domain/standIns.ts).
  const standIns = standInsOf(await repo.comparisons.many(all.map((i) => `cmp:${programmeId}:${i.id}`)))
  // "Hide what I skip": a skipped work, and its stand-in, leave the playlist
  // too. Where a stand-in plays, the programme page files the skip under the
  // stand-in's recording, so both ids are read, as the page reads them.
  const items = all.filter((i) => !opts.hideSkipped || listeningState(events, heardAs(i, programmeId, standIns)) !== 'skipped')
  // A pair of a skipped work leaves with it.
  const keptWorks = new Set(items.map((i) => i.workId))
  const pairs = (await repo.comparisons.many(p.comparisonIds)).filter((c) => !opts.hideSkipped || !c.workId || keptWorks.has(c.workId))
  const ids = [...new Set([
    ...items.flatMap((i) => heardAs(i, programmeId, standIns)),
    ...pairs.flatMap((c) => c.perspectives.map((x) => x.recordingId)),
  ])]
  const byId = new Map((await repo.recordings.many(ids)).map((r) => [r.id, r]))
  // Only recordings Spotify confirmed — a near miss waiting for the listener stays out.
  const uris = ids.flatMap((id) => { const r = byId.get(id); return isConfirmed(r) ? r.spotify.trackUris : [] })
  return { title: p.title, dek: p.dek, uris }
}

/**
 * The week's programme as a private Spotify playlist: exactly the tracks that
 * were matched. Saving again replaces the tracks in the same playlist.
 */
export interface PlaylistOptions { hideSkipped?: boolean }

export async function saveProgrammePlaylist(repo: Repo, spotify: SpotifyClient, programmeId: string, weekLabel: string, opts: PlaylistOptions = {}): Promise<PlaylistMark> {
  const { title, dek, uris } = await playlistUris(repo, programmeId, opts)
  if (uris.length === 0) throw new Error('None of this week’s recordings are confirmed on Spotify yet.')
  const mark = await repo.marks.get(`playlist:${programmeId}`)
  const prior = mark?.value as PlaylistMark | undefined
  // A playlist Spotify made is kept the moment it exists, so a failure filling
  // it (offline, throttled) leaves a mark to fill next time rather than making
  // a second, duplicate playlist. Without `uris` the mark reads as behind.
  const onCreated = (created: { id: string; url: string }) => repo.marks.put({ id: `playlist:${programmeId}`, at: new Date().toISOString(), value: { ...created, tracks: 0 } satisfies PlaylistMark })
  const saved = await spotify.writePlaylist(`The Long Listen — ${title}`, `${weekLabel}. ${dek}`, uris, prior?.id, onCreated)
  const value: PlaylistMark = { ...saved, tracks: uris.length, uris }
  await repo.marks.put({ id: `playlist:${programmeId}`, at: new Date().toISOString(), value })
  return value
}

/**
 * Once a playlist has been saved, it follows the programme on its own: when a
 * recording is confirmed later, swapped ("Not this recording?") or given a
 * stand-in, the playlist is rewritten to match. Does nothing when it already
 * matches, when there's no playlist yet, or when nothing is confirmed.
 * Returns whether it wrote.
 */
export async function keepPlaylistCurrent(repo: Repo, spotify: SpotifyClient, programmeId: string, weekLabel: string, opts: PlaylistOptions = {}): Promise<boolean> {
  const mark = (await repo.marks.get(`playlist:${programmeId}`))?.value as PlaylistMark | undefined
  if (!mark) return false
  const { uris } = await playlistUris(repo, programmeId, opts)
  if (uris.length === 0) return false
  if (mark.uris && mark.uris.length === uris.length && mark.uris.every((u, i) => u === uris[i])) return false
  await saveProgrammePlaylist(repo, spotify, programmeId, weekLabel, opts)
  return true
}

/** An error that would meet every other lookup too: the sign-in, the connection, or Spotify's rate limit. */
export function stopsThePass(e: unknown): boolean {
  if (e instanceof SpotifyAuthError) return true
  return e instanceof SpotifyUnavailable && (e.reason === 'signed-out' || e.reason === 'busy' || e.reason === 'offline')
}

/** Recordings being looked up right now, page-wide, with the look itself — so two callers never check the same one twice. */
// Per store: a recording's id is its identity (the same Boulez Mahler 6 in both rooms has one), and a look
// writes into its own room's journey — a look running for the journal must never stand in for the side room's.
const lookingIn = new WeakMap<Repo, Map<string, Promise<VerifyOutcome>>>()
function lookingOf(repo: Repo): Map<string, Promise<VerifyOutcome>> {
  let m = lookingIn.get(repo)
  if (!m) { m = new Map(); lookingIn.set(repo, m) }
  return m
}

/** Remember a look while it runs, so `verifyOne` and `verifyProgramme` share it. */
function track(repo: Repo, recordingId: string, look: Promise<VerifyOutcome>): Promise<VerifyOutcome> {
  const looking = lookingOf(repo)
  looking.set(recordingId, look)
  void look.then(() => {}, () => {}).then(() => { if (looking.get(recordingId) === look) looking.delete(recordingId) })
  return look
}

/**
 * Look one recording up on Spotify — the recording block's "Check on Spotify".
 * Shares a look already running for it (the programme's background pass, a
 * second tap) instead of starting a second one that would race it.
 */
export function verifyOne(repo: Repo, spotify: SpotifyClient, recordingId: string, proposed: ProposedRecording, now = new Date().toISOString()): Promise<VerifyOutcome> {
  return lookingOf(repo).get(recordingId) ?? track(repo, recordingId, verifyRecording(repo, spotify, recordingId, proposed, now))
}

/**
 * Confirm every recording a programme needs on Spotify — three at a time, not
 * one after another, so a new week's programme fills in quickly. Started as
 * soon as a direction is chosen, and again whenever the programme is opened;
 * a recording already confirmed or being looked up is left alone. Stops at the
 * first sign-in, connection or rate-limit problem: what's left waits for the
 * next open. A lookup that fails on its own is skipped, not a reason to stop.
 */
export async function verifyProgramme(
  repo: Repo, spotify: SpotifyClient, programmeId: string, onEach?: () => void, concurrency = 3,
): Promise<number> {
  return (await programmePass(repo, spotify, programmeId, onEach, concurrency)).done
}

/** `verifyProgramme`, saying also whether it stopped on a problem every other lookup would share. */
async function programmePass(
  repo: Repo, spotify: SpotifyClient, programmeId: string, onEach: (() => void) | undefined, concurrency: number,
  gentle?: { pauseMs: number; budget: { left: number } },
): Promise<{ done: number; stopped: boolean }> {
  if (!spotify.connected) return { done: 0, stopped: true }
  const p = await repo.programmes.require(programmeId)
  const items = p.sections.flatMap((s) => s.items)
  // Every perspective is looked up, not only stand-ins: an on-request second
  // perspective is shown with its album too. (So this is not a heardAs reader.)
  const comparisons = await repo.comparisons.many([...p.comparisonIds, ...items.map((i) => `cmp:${programmeId}:${i.id}`)])
  const wanted = [
    ...items.map((i) => ({ rid: i.recordingId, proposed: i.proposed })),
    ...comparisons.flatMap((c) => c.perspectives.map((x) => ({ rid: x.recordingId, proposed: x.proposed }))),
  ]
  const byId = new Map((await repo.recordings.many(wanted.map((w) => w.rid))).map((r) => [r.id, r]))
  const queue = wanted.filter(({ rid }, i) => wanted.findIndex((w) => w.rid === rid) === i && needsLook(byId.get(rid)) && !lookingOf(repo).has(rid))
  let done = 0
  let failed = false
  const worker = async () => {
    for (let job = queue.shift(); job && !failed; job = queue.shift()) {
      if (gentle && gentle.budget.left <= 0) { failed = true; break }
      try {
        if (gentle) gentle.budget.left--
        await verifyOne(repo, spotify, job.rid, job.proposed)
        done++
        onEach?.()
        if (gentle) await new Promise((r) => setTimeout(r, gentle.pauseMs))
      } catch (e) {
        // Signed out, offline or throttled: every other lookup would fail the
        // same way, so the pass stops; the buttons stay, nothing is lost.
        // Anything else — one album Spotify won't return (withdrawn,
        // region-locked) — is that recording's trouble alone: it stays
        // unchecked for the next open, and the rest carry on.
        if (stopsThePass(e)) failed = true
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker))
  return { done, stopped: failed }
}

/**
 * Every programme's recordings looked at again by a matcher that has changed, newest week first, two at a
 * time — not only the programme opened (December 2026: The Four Seasons, fixed in the matcher, would have
 * stayed one concerto in the Library and the Journal until each old week was opened). Quiet; stops at the
 * first sign-in, connection or rate-limit problem, as `verifyProgramme` does, and carries on next time. Once
 * nothing is left to look at under this matcher, it is noted and not run again until the matcher changes.
 */
/**
 * The older weeks' re-check goes gently (28 December 2026): one lookup at a time, a pause between, and at most
 * SWEEP_PER_START a start. Four matcher changes in a day had swept every programme of all three rooms at full
 * speed, beside a new week's own lookups, and Spotify put the app on hold.
 */
export const SWEEP_PER_START = 24
const SWEEP_PAUSE_MS = 1500

export async function verifyEverything(repo: Repo, spotify: SpotifyClient, onEach?: () => void, perStart = SWEEP_PER_START, pauseMs = SWEEP_PAUSE_MS): Promise<number> {
  if (!spotify.connected || spotify.heldUntil) return 0
  const gentle = { pauseMs, budget: { left: perStart } }
  const doneKey = `sweep:${MATCHER_VERSION}`
  if (await repo.marks.get(doneKey)) return 0
  const programmes = (await repo.programmes.all()).sort((a, b) => b.weekKey.localeCompare(a.weekKey) || b.createdAt.localeCompare(a.createdAt))
  let done = 0
  for (const p of programmes) {
    const pass = await programmePass(repo, spotify, p.id, onEach, 1, gentle)
    done += pass.done
    // Signed out, offline or throttled: every later programme would fail the same way, and asking again
    // while throttled only prolongs it. The rest waits for the next start.
    if (pass.stopped) return done
  }
  // Done only when no recording of any programme is left to look at (a pass stopped early leaves some).
  const items = programmes.flatMap((p) => p.sections.flatMap((x) => x.items))
  const comparisons = await repo.comparisons.all()
  const ids = [...items.map((i) => i.recordingId), ...comparisons.flatMap((c) => c.perspectives.map((x) => x.recordingId))]
  const left = (await repo.recordings.many(ids)).some((r) => needsLook(r))
  if (!left) await repo.marks.put({ id: doneKey, at: new Date().toISOString() })
  return done
}
