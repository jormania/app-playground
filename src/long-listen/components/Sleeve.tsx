import type { ReactNode } from 'react'
import { CoverZoom } from './CoverZoom'
import s from '../styles/editorial.module.css'

/**
 * The recording's sleeve, one for the programme and Listen along (27 December 2026, the owner's ask: the two had
 * drifted, saying different things in a different order with Spotify's icon in different places). The cover, and
 * beside it, in this order: a small-capitals line with Spotify's icon at its right end, who plays, then the album
 * year and label (27 December 2026: the album's title went, the cover beside it already says it). The line is "The recording" on the programme, whose heading already names the composer,
 * and the composer in Listen along. The cover opens at full size; the icon opens the work in Spotify.
 */
export function Sleeve({ imageUrl, albumName, label, corner, credits, facts, albumWork }: {
  imageUrl?: string
  albumName: string
  label: ReactNode
  corner: ReactNode
  credits: ReactNode
  /** Its year and label (albumFacts). */
  facts?: string
  /** The work is the whole album (the side and back rooms): its year stays beside the cover while it plays. */
  albumWork?: boolean
}) {
  const img = imageUrl ? <img className={`${s.cover} ${s.sleeveCover}`} src={imageUrl} alt="" loading="lazy" width={104} height={104} /> : null
  return (
    <div className={albumWork ? `${s.sleeve} ${s.sleeveWhole}` : s.sleeve}>
      {img && imageUrl && <CoverZoom imageUrl={imageUrl} alt={`The album: ${albumName}`}>{img}</CoverZoom>}
      <div className={s.sleeveText}>
        <p className={`${s.label} ${s.labelRow} ${s.sleeveLabel}`}>{label}{corner}</p>
        {credits}
        {facts && <p className={s.sleeveAlbum}>{facts}</p>}
      </div>
    </div>
  )
}
