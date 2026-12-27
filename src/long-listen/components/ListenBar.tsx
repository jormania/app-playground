import { Pause, Play } from 'lucide-react'
import { useServices } from '../app/services'
import { armWork, assumeStart, playbackLine, startOnOpen, type Playback } from '../app/playback'
import { useState } from 'react'
import { openUrl } from '../spotify/client'
import { standingIsNew, standingPlaylist, standingSeen } from '../spotify/standing'
import { clock } from '../domain/programmeStyle'
import s from '../styles/editorial.module.css'

const icon = { size: 15, fill: 'currentColor', strokeWidth: 0, 'aria-hidden': true } as const

/**
 * Opening a confirmed recording in Spotify itself, wherever it is offered (the
 * player's quieter alternative, a recording in the Library): the first track,
 * and the same watching either way — a single-track work is assumed started
 * from this moment, and the work is armed so it is stopped at its last
 * movement rather than running on into the rest of the album.
 */
export function OpenInSpotify({ trackIds, durationMs, durationsMs, onOpened, className, children, label }: {
  trackIds: string[]
  durationMs?: number
  durationsMs?: number[]
  onOpened?: () => void
  className?: string
  children?: React.ReactNode
  /** The link's name when its content doesn't say it (the album's cover). */
  label?: string
}) {
  const { spotify, settings, repo } = useServices()
  // Through the standing playlist when it's on (spotify/standing.ts), so what's played from Spotify itself stays
  // out of its recommendations too. The link opens at the tap, never after a wait (27 December 2026): a phone's
  // browser blocks a window opened once a request has come back, silently, and the icon did nothing in Listen
  // along. So it goes straight to the playlist this device already has, refilled with the work as Spotify opens
  // (a fill takes a moment; Spotify reads the playlist when it shows it); with none yet, to the work's own track,
  // and the playlist is made for next time.
  const through = spotify.connected && settings?.standingPlaylist === true
  const standing = through ? standingPlaylist() : null
  const own = standing?.url ?? openUrl('track', trackIds[0])
  function click() {
    if (trackIds.length === 1) assumeStart(trackIds, durationMs)
    armWork(trackIds, durationsMs)
    onOpened?.()
    // And the work starts there, in place of whatever was on (27 December 2026): the playlist is filled on the way.
    void startOnOpen(spotify, trackIds, repo)
  }
  return (
    // With nothing inside, Spotify's own icon is the link, as on the programme's sleeve (26 December 2026: no
    // "open in Spotify" words anywhere).
    <a className={className ?? (children ? s.listenAlt : `${s.spotifyMarkLink} ${s.spotifyOpen}`)} href={own} target="_blank" rel="noopener noreferrer" onClick={click}
      aria-label={label ?? (children ? undefined : 'Open in Spotify')} title={label ?? (children ? undefined : 'Open in Spotify')}>
      {children ?? <span className={s.spotifyMark} aria-hidden="true" />}
    </a>
  )
}

/**
 * Where listening starts, wherever a confirmed recording is shown. Play starts
 * exactly this work (every movement, in order) on whichever device Spotify is
 * active on; once it's on, the same button pauses and resumes it where it is,
 * and a line beneath says where it's playing. Opening Spotify is the quieter
 * alternative — the main action without a Spotify connection.
 */
export function ListenBar({ trackIds, durationsMs, durationMs, playback, onStarted, onOpened, className, steps, openAlt = true, after, twin = false, status = 'row', time }: {
  /** The work's tracks, one per movement. */
  trackIds: string[]
  durationsMs?: number[]
  /** The whole work's length: for a single-track work, a tap here is an assumed start (app/playback.ts). */
  durationMs?: number
  playback: Playback
  onStarted?: () => void
  onOpened?: () => void
  className?: string
  /** Previous and next movement either side of Pause (the listening view only): given the control, returns the row. */
  steps?: (control: React.ReactNode) => React.ReactNode
  /** False where the album's cover beside it already opens the work in Spotify (components/AlbumCover.tsx). */
  openAlt?: boolean
  /** Beside the control, on its row: the programme's Listen along (15 December 2026). */
  after?: React.ReactNode
  /** Equal pills across the column (15 December 2026, the owner's choice A): Play and Listen along as two halves, or the steps as three. */
  twin?: boolean
  /** Where "Playing on …" goes: beside the control, on its own line under the row, or nowhere (the caller says it). */
  status?: 'row' | 'below' | 'none'
  /** With `status="below"`: the time, at the right end of the "Playing on" row (26 December 2026, the owner's ask). */
  time?: React.ReactNode
}) {
  const { spotify } = useServices()
  const p = playback
  const movements = trackIds.length
  const line = playbackLine(p)

  // A single-track work started from here is watched from this moment, wherever it then plays.
  const assume = () => { if (movements === 1) assumeStart(trackIds, durationMs) }

  async function play() {
    if (await p.play()) { assume(); onStarted?.() }
  }

  async function resumeLeft() {
    if (p.left && await p.play(p.left.index, p.left.progressMs)) onStarted?.()
  }

  return (
    <>
      <div className={[s.listenBar, twin && s.listenBarTwin, className].filter(Boolean).join(' ')}>
        {spotify.connected ? (
          <>
            {(() => {
              const control = p.at?.playing ? (
                <button className={s.playButton} onClick={() => void p.pause()} disabled={p.busy}><Pause {...icon} />Pause</button>
              ) : p.at ? (
                <button className={s.playButton} onClick={() => void p.resume()} disabled={p.busy} title="Carry on from where it stopped"><Play {...icon} />Resume</button>
              ) : p.left ? (
                // Spotify has let it go (closed, or hours of something else): resumed from where this device saw it last.
                <button className={s.playButton} onClick={() => void resumeLeft()} disabled={p.busy} title="Carry on from where you left it"><Play {...icon} />Resume</button>
              ) : (
                <button className={s.playButton} onClick={() => void play()} disabled={p.busy} title="Every movement of this work, in order, on the device where Spotify is open"><Play {...icon} />Play</button>
              )
              return steps ? steps(control) : control
            })()}
            {after}
            {/* Where it plays, to the right of Pause on the same row (15 December 2026). */}
            {status === 'row' && (
              <span className={s.playbackLine} role="status" aria-live="polite">
                {line && <><span className={p.at?.playing ? s.playingDot : s.pausedDot} aria-hidden="true" />{line}</>}
              </span>
            )}
            {openAlt && !twin && (
              <OpenInSpotify trackIds={trackIds} durationMs={durationMs} durationsMs={durationsMs} onOpened={onOpened} />
            )}
          </>
        ) : (
          <>
            <OpenInSpotify className={s.playButton} trackIds={trackIds} durationMs={durationMs} durationsMs={durationsMs} onOpened={onOpened}>
              <Play {...icon} />{twin ? 'Open Spotify' : 'Listen on Spotify'}
            </OpenInSpotify>
            {after}
          </>
        )}
      </div>
      {/* With twin pills the grid holds two pills, or Play alone across it, or the movement steps across it:
          "or open in Spotify" there took a column and halved Play (16 December 2026, Listen along's "Just the
          music", where no cover opens Spotify). It goes under the row, quietly. */}
      {openAlt && twin && spotify.connected && (
        <p className={s.openAltLine}>
          <OpenInSpotify trackIds={trackIds} durationMs={durationMs} durationsMs={durationsMs} onOpened={onOpened} />
        </p>
      )}
      {status === 'below' && spotify.connected && line && (
        <p className={`${s.playbackLine} ${s.leftLine}`}>
          <span className={s.playbackWhere} role="status" aria-live="polite"><span className={p.at?.playing ? s.playingDot : s.pausedDot} aria-hidden="true" />{line}</span>
          {time && <span className={s.playbackTime}>{time}</span>}
        </p>
      )}
      {!line && p.left && spotify.connected && (
        <p className={`${s.playbackLine} ${s.leftLine}`}>
          <span className={s.pausedDot} aria-hidden="true" />
          Left at {movements > 1 ? `movement ${p.left.index + 1} of ${movements}, ` : ''}{clock(p.left.progressMs)} ·{' '}
          <button type="button" className={`${s.textButton} ${s.inlineButton}`} onClick={() => void play()} disabled={p.busy}>start from the beginning</button>
        </p>
      )}
      {p.cantFollow && <p className={s.note}>Reconnect Spotify in Settings so the app can follow what’s playing.</p>}
      {p.noDevice && <DeviceChoice playback={p} />}
      {spotify.connected && <StandingNudge />}
    </>
  )
}

/** Once, after the standing playlist is first made here: the one step in Spotify that makes it worth having. */
function StandingNudge() {
  const { settings } = useServices()
  const [, seen] = useState(0)
  const made = standingPlaylist()
  if (!settings?.standingPlaylist || !made || !standingIsNew()) return null
  const done = () => { standingSeen(); seen((n) => n + 1) }
  return (
    <p className={`${s.note} ${s.leftLine}`}>
      Made “The Long Listen” in Spotify.{' '}
      <a href={made.url} target="_blank" rel="noopener noreferrer" onClick={done}>Exclude it once from your taste profile ↗</a>{' '}
      <button type="button" className={`${s.textButton} ${s.inlineButton}`} onClick={done}>Done</button>
    </p>
  )
}

/**
 * Nothing is playing anywhere: the devices Spotify can see (a TV or speaker
 * with Spotify open but idle), each one tap from playing there — rather than a
 * walk to the TV to start something first. None seen: how to make one appear.
 */
export function DeviceChoice({ playback: p, compact = false }: { playback: Playback; compact?: boolean }) {
  if (!p.devices.length) {
    return compact
      ? <span className={s.miniNote} role="status">Open Spotify on a device, then try again.</span>
      : <p className={s.note} role="status">Spotify isn’t open on any device yet. Open it on your phone, TV, speaker or computer, then press Play again.</p>
  }
  const choices = p.devices.map((d, i) => (
    <span key={d.id}>
      {i > 0 && ' · '}
      <button type="button" className={`${s.textButton} ${s.inlineButton}`} onClick={() => void p.playOn(d.id)} disabled={p.busy}>{d.name}</button>
    </span>
  ))
  return compact
    ? <span className={s.miniNote} role="status">Play on {choices}</span>
    : <p className={s.note} role="status">Nothing is playing on Spotify just now. Play it on {choices}</p>
}
