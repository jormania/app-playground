import { useState } from 'react'
import type { ProposedRecording, Recording } from '../domain/types'
import { openUrl, searchUrl } from '../spotify/client'
import { confirmMatch, isConfirmed, playedBy, rejectMatch, verifyOne, beforeReject, undoReject, type RejectUndo } from '../spotify/verify'
import { useServices } from '../app/services'
import { messageOf } from './common'
import { ListenBar } from './ListenBar'
import { SpotifyCorner } from './AlbumCover'
import { Sleeve } from './Sleeve'
import { Headphones } from 'lucide-react'
import { playbackLine, usePlayback } from '../app/playback'
import { Credits, insteadLine, performerLine } from '../components/Credits'
import { displaySurname } from '../domain/identity'
import { primeMinutes } from '../domain/programmeStyle'
import { Traits } from './Traits'
import s from '../styles/editorial.module.css'
import { ConfirmModal } from '../../ds'
import { albumFacts, shortPhonographic } from './Credits'

/** What to search Spotify for, by hand: the surname as written ("Strauss", not "II"), the work, and who leads it. */
export function spotifyQuery(p: ProposedRecording): string {
  return [displaySurname(p.composer), p.work, p.conductor ?? p.soloists[0]?.name ?? p.orchestra ?? ''].join(' ').trim()
}

/**
 * One recommended recording: who plays it (as Spotify credits it once confirmed, else as proposed), what
 * it is like, and what Spotify confirms. The two layers are kept visibly
 * apart. The credit line and character are the curator's; the album, release
 * year and ℗ line appear only once Spotify has matched those exact performers,
 * and a recording Spotify can't find gets a search, never a link to someone
 * else's performance of the same work. A near miss — the conductor right, the
 * orchestra not credited — is put to the listener as a question, and is not
 * linked, played or counted until they answer it. That Spotify isn't
 * connected is said once by the page, not under every recording.
 */
export function RecordingBlock({
  proposed, recording, character, onOpened, onFindAlternative, notFound, standInBelow = false, label = 'Recommended recording', head, durationAbove = false, listenAlong,
}: {
  proposed: ProposedRecording
  recording?: Recording
  character?: string
  onOpened?: (how: 'opened' | 'play-started') => void
  /** Offered when Spotify lacks this recording: ask the curator for one it has. */
  onFindAlternative?: () => void
  /** What the not-found line says, and its button: a stand-in's own words (21 December 2026). */
  notFound?: { note: string; ask: string }
  /** A recording Spotify does have is shown just below in its place. */
  standInBelow?: boolean
  /** Its heading; null where the page already heads it ("The recording"). */
  label?: string | null
  /** The section's own heading (the programme's "The recording"), drawn here so Spotify's icon can sit at its right end. */
  head?: string
  /** The work's heading already prints its length (the programme's item): not said twice. */
  durationAbove?: boolean
  /** The programme's Listen along: beside Play on its row, its note sharing a line with "Not this recording?". */
  listenAlong?: { href: string; playable: boolean }
}) {
  const { spotify, repo, bump, say, room } = useServices()
  const [busy, setBusy] = useState(false)
  const query = spotifyQuery(proposed)
  const sp = isConfirmed(recording) ? recording.spotify : undefined
  const near = recording?.verification === 'unconfirmed' ? recording.spotify : undefined
  const shown = sp ?? near
  const by = playedBy(proposed, recording)
  const year = shown?.releaseDate?.slice(0, 4)
  const playback = usePlayback(sp?.trackUris, sp?.trackIds, sp?.trackDurationsMs)

  async function check() {
    if (!recording) return
    setUndo(null)
    setBusy(true)
    try {
      // Shares a look already running for it (the programme's background pass, a second tap) — never a second one racing it.
      const out = await verifyOne(repo, spotify, recording.id, proposed)
      bump()
      if (out.recording.verification === 'not-found') say('Spotify doesn’t seem to have this exact recording.')
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setBusy(false)
    }
  }

  async function yesThis() {
    if (!recording) return
    // A later answer stands: the undo would put back what came before it.
    setUndo(null)
    setBusy(true)
    try {
      await confirmMatch(repo, recording.id)
      bump()
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setBusy(false)
    }
  }

  // "Not this one" undoes a match, forgets its Spotify listening and looks again: asked first, and undoable after.
  const [asking, setAsking] = useState(false)
  const [undo, setUndo] = useState<{ was: RejectUndo; album: string } | null>(null)

  async function notThis() {
    if (!recording) return
    setAsking(false)
    setBusy(true)
    let was: RejectUndo | undefined
    try {
      was = await beforeReject(repo, recording.id)
      const r = await rejectMatch(repo, spotify, recording.id, proposed)
      say(r.verification === 'not-found' ? 'Set aside. Spotify has nothing else that matches, so it’s marked as not found.'
        : r.verification === 'unchecked' ? 'Set aside. Connect Spotify and it will look for another recording.'
        : 'Set aside. Spotify was asked for another recording.')
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      // Offered whatever the look for another did: a look that failed (offline, signed out) has still set this one aside.
      if (was) setUndo({ was, album: was.recording.spotify?.albumName ?? 'that album' })
      bump()
      setBusy(false)
    }
  }

  async function takeBack() {
    if (!undo) return
    setBusy(true)
    try {
      await undoReject(repo, undo.was)
      setUndo(null)
      bump()
      say('Put back as it was.', 'success')
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setBusy(false)
    }
  }

  // Spotify doesn't carry the curator's recording, and a stand-in plays below: one quiet line says whose
  // it was, and everything else — the playing, a search, the stand-in's tags and the way to play — is the stand-in's.
  if (recording?.verification === 'not-found' && standInBelow) {
    return (
      <div className={`${s.recording} ${s.recordingAside}`}>
        <p className={`${s.note} ${s.flush}`}>
          The curator’s choice, {performerLine(proposed) || 'unnamed performers'}, isn’t on Spotify.
        </p>
      </div>
    )
  }

  // Who plays what plays: Spotify's credits once a recording is confirmed, the curator's before.
  const credits = <Credits r={by.credit} className={s.credit} empty="Performers not named" programme composer={proposed.composer} />
  const opens = sp ? { trackIds: sp.trackIds, durationMs: sp.durationMs, durationsMs: sp.trackDurationsMs, onOpened: () => onOpened?.('opened') } : undefined
  // The sleeve (15 December 2026, the owner's choice Q): a 104px cover with the text fitted to it, so the album's
  // title loses the composer it repeats ("Brahms: Symphony No. 3" under Brahms's work) and the ℗ line its legal form.
  const facts = shown ? albumFacts(durationAbove ? undefined : primeMinutes(shown.durationMs), year, shortPhonographic(shown.phonographic)?.replace(/^℗ /, '')) : ''
  // Said once (26 December 2026): an album that only repeats the work's title (Harmonielehre on Harmonielehre, Felt
  // (Special Edition) on Felt) isn't named again under it; one that says more (From Sleep, a coupling) still is.
  const albumTitle = shown ? albumTitleBeside(shown.albumName, proposed.work, proposed.composer) : ''
  const corner = shown && (head || label) ? <SpotifyCorner albumId={shown.albumId} open={opens} /> : null
  // The doubt about this recording: on Listen along's note line where there is one, else under the sleeve.
  const doubt = !undo && sp && !sp.confirmedByListener
    ? <button className={`${s.textButton} ${s.quietButton}`} onClick={() => setAsking(true)} disabled={busy}>{busy ? 'Looking again…' : 'Not this recording?'}</button>
    : null
  const along = listenAlong && (
    <a className={`${s.listenAlong} ${s.listenAlongInline}`} href={listenAlong.href}>
      <Headphones size={16} strokeWidth={1.8} aria-hidden="true" />Listen along<span aria-hidden="true">→</span>
    </a>
  )

  return (
    <div className={s.recording}>
      {/* Spotify's icon at the right end of the heading line (16 December 2026, the owner's ask: top right, out of
          the way; it replaced a bar with Spotify's full logo and "Open Spotify" under the sleeve). It opens what
          the cover opens; for a near match, the album. */}
      {/* Beside the cover (components/Sleeve.tsx) when there is one, the same as Listen along; above the names when not. */}
      {!shown && (head
        ? <p className={s.workPartHead}>{head}{corner}</p>
        : label && <div className={`${s.label} ${s.labelRow}`}>{label}{corner}</div>)}
      {/* Names beside the sleeve, as a programme sets them (15 December 2026, the owner's choice): the cover, and
          under the names the album's line with "open in" Spotify, are one way into Spotify; the names keep their
          own links to the performers' pages. Nothing over the artwork (Spotify's guidelines). */}
      {shown
        ? <Sleeve imageUrl={shown.imageUrl} albumName={shown.albumName} label={head ?? label} corner={corner} credits={credits} albumTitle={albumTitle} facts={facts} />
        : credits}
      {/* Asked as every doubt in the app is asked (a path taken over this week's, a concert removed). */}
      <ConfirmModal
        isOpen={asking}
        title="Set this recording aside?"
        message="Spotify is asked for another of the same performers; if it finds one, that takes this one’s place, and what Spotify heard of this one is forgotten. You can undo it straight after."
        confirmText="Set it aside"
        cancelText="Keep this one"
        onConfirm={() => void notThis()}
        onCancel={() => setAsking(false)}
      />
      {/* Right under who plays it: the doubt is about this recording, before anything plays it. */}
      {undo ? (
        <p className={s.note} role="status">
          Set aside the recording on <em>{undo.album}</em>.{' '}
          <button className={`${s.textButton} ${s.inlineButton}`} onClick={() => void takeBack()} disabled={busy}>Undo</button>
        </p>
      ) : doubt && !along ? (
        // Even a strong match can be the same performers in another decade.
        <p className={`${s.note} ${s.flush}`}>{doubt}</p>
      ) : null}
      <Traits label={room === 'back' ? 'The sound' : 'The playing'} words={character ?? recording?.character} plain />

      {sp ? (
        <ListenBar
          trackIds={sp.trackIds}
          durationsMs={sp.trackDurationsMs}
          durationMs={sp.durationMs}
          playback={playback}
          onStarted={() => onOpened?.('play-started')}
          onOpened={() => onOpened?.('opened')}
          openAlt={false}
          after={along}
          twin={Boolean(along)}
          status={along ? 'none' : 'row'}
        />
      ) : near || recording?.verification === 'not-found' ? null : (
        // Not found: no search by hand either. Spotify was searched more thoroughly than a person would,
        // so the way forward is a recording it does have ("Ask for one that's on Spotify", below).
        <div className={s.actions}>
          {spotify.connected && recording ? (
            <button className={s.outlineButton} onClick={check} disabled={busy}>{busy ? 'Looking on Spotify…' : 'Find this recording on Spotify'}</button>
          ) : (
            // Without Spotify connected, a quiet link: Listen along below is the way in, and it shouldn't sit second to a search.
            <a className={s.searchLink} href={searchUrl(query)} target="_blank" rel="noopener noreferrer">Look for it on Spotify ↗</a>
          )}
        </div>
      )}

      {along && !sp && <div className={s.listenBar}>{along}</div>}
      {listenAlong && (() => {
        // Under the pills only where the music plays, and "Not this recording?" (15 December 2026: the note on
        // what Listen along does went; the button says it).
        const line = sp ? playbackLine(playback) : ''
        if (!line && !doubt) return null
        return (
          <p className={s.alongNote} role="status" aria-live="polite">
            {line && <><span className={playback.at?.playing ? s.playingDot : s.pausedDot} aria-hidden="true" />{line}</>}
            {line && doubt && ' · '}
            {doubt}
          </p>
        )
      })()}

      {near && (
        <p className={s.note}>
          Spotify has something close, credited to {near.artistNames.join(', ') || 'other performers'}. Is it the recording the curator meant?
          Same conductor can mean a different decade and a different reading, so it isn’t linked or played until you say.{' '}
          <a href={openUrl('album', near.albumId)} target="_blank" rel="noopener noreferrer">Look at it in Spotify</a> first, if you like.
        </p>
      )}
      {near && (
        // Two answers, set apart: one tap on the wrong one links (or drops) a recording.
        <div className={`${s.actions} ${s.mtSm}`}>
          <button className={`${s.outlineButton} ${s.smallButton}`} onClick={yesThis} disabled={busy}>Yes, this is it</button>
          <button className={s.textButton} onClick={() => void notThis()} disabled={busy}>{busy ? 'Looking again…' : 'Not this one'}</button>
        </div>
      )}
      {sp?.confidence === 'probable' && sp.confirmedByListener && (
        <p className={s.note}>
          You confirmed this one. {insteadLine(by.instead) ?? 'Spotify credits it a little differently from the curator.'}{' '}
          <button className={s.textButton} onClick={() => setAsking(true)} disabled={busy}>Not this one after all</button>
        </p>
      )}
      {recording?.verification === 'not-found' && (
        <p className={s.note}>
          {notFound?.note ?? 'Spotify doesn’t appear to carry this exact recording. The curator’s choice stands; it may be elsewhere.'}
          {onFindAlternative && <>{' '}<button className={s.textButton} onClick={onFindAlternative}>{notFound?.ask ?? 'Ask for one that’s on Spotify'}</button></>}
        </p>
      )}
    </div>
  )
}

const bare = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/\s*[([][^)\]]*[)\]]/g, ' ')
  .replace(/\b(special|deluxe|expanded|anniversary|remastered|remaster|edition|version|original motion picture soundtrack|original soundtrack|soundtrack|ost)\b/g, ' ')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * Words a label puts on a sleeve that say nothing of what is on it (27 December 2026, the owner's ask: "Orchestral
 * Music" over Bartók's Romanian Folk Dances). A title made only of these, the composer's names and numbers is left out.
 */
const GENERIC = new Set(('orchestral orchestra symphonic symphonies music musik musique works werke oeuvres opere ' +
  'piano chamber choral vocal instrumental sacred concertos overtures pieces compositions recordings classics classical ' +
  'complete selected famous popular favourite favorite favourites favorites best greatest great hits essential essentials ' +
  'collection anthology portrait masterpieces masterworks highlights gold ultimate legendary album the of a an and for by ' +
  'in from his her vol volume volumes part cd disc set').split(' '))

function generic(title: string, composer: string): boolean {
  const names = new Set(bare(composer).split(' '))
  const words = bare(title).split(' ').filter(Boolean)
  return words.length > 0 && words.every((w) => GENERIC.has(w) || names.has(w) || /^\d+$/.test(w) || /^[ivxlc]+$/.test(w))
}

/** The album's title as the sleeve shows it under a work: without the composer, and nothing when it only repeats the
 *  work or says nothing of what is on it ("Orchestral Music", "Greatest Hits"). */
export function albumTitleBeside(albumName: string, work: string, composer: string): string {
  const title = withoutComposer(albumName, composer)
  const a = bare(title)
  return a && (a === bare(work) || generic(title, composer)) ? '' : title
}

/** "Brahms: Symphony No. 3; Alto Rhapsody" under Brahms's own work → "Symphony No. 3; Alto Rhapsody". */
export function withoutComposer(albumName: string, composer: string): string {
  const surname = displaySurname(composer)
  const m = /^([^:]{1,40}):\s+(.+)$/.exec(albumName)
  if (!m || !surname) return albumName
  const lead = m[1].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const want = surname.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return lead.split(/[\s,&/]+/).includes(want) || lead === want ? m[2] : albumName
}
