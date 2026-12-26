import { OpenInSpotify } from './ListenBar'
import { SpotifyMark } from './SpotifyMark'
import { CoverZoom } from './CoverZoom'
import s from '../styles/editorial.module.css'

/**
 * An album's cover beside its credits, in Listen along (the programme's sleeve
 * sets its own, components/RecordingBlock.tsx). Tapping it shows it at full size
 * (26 December 2026); Spotify's icon at the row's top right (SpotifyCorner) is the
 * one way into Spotify. Nothing is laid over the artwork, which Spotify's
 * guidelines forbid.
 */
export function AlbumCover({ imageUrl, alt }: { imageUrl: string; alt: string }) {
  return (
    <CoverZoom imageUrl={imageUrl} alt={alt} className={s.coverColumn}>
      <img className={s.cover} src={imageUrl} alt="" loading="lazy" width={80} height={80} />
    </CoverZoom>
  )
}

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
