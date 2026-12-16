import { OpenInSpotify } from './ListenBar'
import { SpotifyMark } from './SpotifyMark'
import s from '../styles/editorial.module.css'

/**
 * An album's cover beside its credits, in Listen along (the programme's sleeve
 * sets its own, components/RecordingBlock.tsx). With a confirmed recording the
 * cover is a way into Spotify (14 December 2026): tapping it opens the work
 * there. Nothing is laid over the artwork, which Spotify's guidelines forbid;
 * Spotify's icon sits apart, at the row's top right (SpotifyCorner).
 */
export function AlbumCover({ imageUrl, alt, open }: {
  imageUrl: string
  alt: string
  /** The confirmed recording's tracks: the cover opens the work in Spotify. Absent (a near match), the cover is a picture only. */
  open?: { trackIds: string[]; durationMs?: number; durationsMs?: number[]; onOpened?: () => void }
}) {
  const img = <img className={s.cover} src={imageUrl} alt={alt} loading="lazy" width={80} height={80} />
  if (!open) return <div className={s.coverColumn}>{img}</div>
  return (
    <OpenInSpotify className={`${s.coverColumn} ${s.coverLink}`} trackIds={open.trackIds} durationMs={open.durationMs} durationsMs={open.durationsMs} onOpened={open.onOpened} label="Open in Spotify">
      {img}
    </OpenInSpotify>
  )
}

/**
 * Spotify's icon at the top right of the cover's row, on the programme's sleeve
 * and in Listen along alike (16 December 2026, the owner's ask): out of the
 * reading line, still beside the artwork and credits it attributes (Developer
 * Policy II.4), at Spotify's 21px minimum. It opens what the cover opens; for a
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
