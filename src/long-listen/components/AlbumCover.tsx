import { ExternalLink } from 'lucide-react'
import { OpenInSpotify } from './ListenBar'
import { SpotifyMark } from './SpotifyMark'
import s from '../styles/editorial.module.css'

/**
 * An album's cover beside its credits, on the programme's recording card and in
 * Listen along alike. With a confirmed recording the cover is the way into
 * Spotify (14 December 2026, the owner's choice): tapping it opens the work
 * there, watched as "open in Spotify" was, which the player then no longer
 * repeats. The hint is small and visual, under the cover: Spotify's icon (the
 * attribution its Developer Policy II.4 asks for) and an arrow out. Nothing is
 * laid over the artwork itself, which Spotify's guidelines forbid.
 */
export function AlbumCover({ imageUrl, alt, albumId, open }: {
  imageUrl: string
  alt: string
  albumId?: string
  /** The confirmed recording's tracks: the cover opens the work in Spotify. Absent (a near match), only the icon links, to the album. */
  open?: { trackIds: string[]; durationMs?: number; durationsMs?: number[]; onOpened?: () => void }
}) {
  const img = <img className={s.cover} src={imageUrl} alt={alt} loading="lazy" width={80} height={80} />
  if (!open) {
    return (
      <div className={s.coverColumn}>
        {img}
        <SpotifyMark albumId={albumId} />
      </div>
    )
  }
  return (
    <OpenInSpotify className={`${s.coverColumn} ${s.coverLink}`} trackIds={open.trackIds} durationMs={open.durationMs} durationsMs={open.durationsMs} onOpened={open.onOpened} label="Open in Spotify">
      {img}
      <span className={s.coverHint} aria-hidden="true">
        <SpotifyMark />
        <ExternalLink size={13} strokeWidth={1.8} />
      </span>
    </OpenInSpotify>
  )
}
