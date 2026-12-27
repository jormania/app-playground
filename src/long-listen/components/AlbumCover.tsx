import { OpenInSpotify } from './ListenBar'
import { SpotifyMark } from './SpotifyMark'
import s from '../styles/editorial.module.css'

/**
 * Spotify's icon at the top right of the cover's row, on the programme's sleeve
 * and in Listen along alike (16 December 2026, the owner's ask): out of the
 * reading line, still beside the artwork and credits it attributes (Developer
 * Policy II.4), at Spotify's 21px minimum. It opens the work in Spotify; for a
 * near match not yet confirmed, the album.
 */
export function SpotifyCorner({ albumId, open }: {
  albumId?: string
  open?: { trackIds: string[]; durationMs?: number; durationsMs?: number[]; onOpened?: () => void }
}) {
  if (!open) return <SpotifyMark albumId={albumId} className={s.spotifyCorner} />
  return (
    <OpenInSpotify className={`${s.spotifyCorner} ${s.spotifyMarkLink}`} trackIds={open.trackIds} durationMs={open.durationMs} durationsMs={open.durationsMs} onOpened={open.onOpened} label="Open in Spotify">
      <span className={s.spotifyMark} aria-hidden="true" />
    </OpenInSpotify>
  )
}
