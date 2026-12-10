import { openUrl } from '../spotify/client'
import s from '../styles/editorial.module.css'

/**
 * Spotify's icon, where the app shows what came from Spotify: an album's name,
 * its cover, its credits (10 December 2026). Spotify's Developer Policy (II.4)
 * and its Design & Branding Guidelines ask that Spotify's metadata and cover
 * art be attributed with its mark and link back to Spotify. The files are
 * Spotify's own, unaltered (public/long-listen-spotify-icon-*.svg, from its
 * design page): white on the dark shades, black on paper (palette.css,
 * `--spotify-mark`), never smaller than 21px.
 */
export function SpotifyMark({ albumId, className }: { albumId?: string; className?: string }) {
  const mark = <span className={s.spotifyMark} role="img" aria-label="Spotify" />
  return albumId
    ? <a className={`${s.spotifyMarkLink} ${className ?? ''}`} href={openUrl('album', albumId)} target="_blank" rel="noopener noreferrer" title="Open the album in Spotify">{mark}</a>
    : <span className={className}>{mark}</span>
}
