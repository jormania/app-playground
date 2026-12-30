import type { Track } from '../domain'
import { clock, type Gap } from '../lib/checks'
import { tierOf } from '../lib/quality'
import { level } from './Groove'
import styles from '../styles/ui.module.css'

/**
 * An album's tracks in order, with what isn't there standing where it would be, in the warning colour and by name
 * once a published list is known. One list for an album on the player and for new music (29 December 2026).
 */
export function TrackList({ tracks, gaps, chosen, pick, flagged, short }: {
  tracks: Track[]
  gaps: Gap[]
  /** The track shown on the record, and how to choose one; without them the titles are plain text. */
  chosen?: string | null
  pick?: (file: string | null) => void
  /** Files a trouble names. */
  flagged?: Set<string>
  /** Very short tracks, with the published length where one is known. */
  short?: Map<string, number | undefined>
}) {
  const discs = new Set([...tracks, ...gaps].map((t) => t.disc)).size > 1
  const rows = !gaps.length ? tracks : [...tracks, ...gaps].sort((x, y) => x.disc - y.disc || (x.no ?? 999) - (y.no ?? 999))
  return (
    <ol className={styles.tracks}>
      {rows.map((t) => ('key' in t ? (
        <li key={`gap ${t.key}`} data-absent>
          <span>{discs && `${t.disc}-`}{t.no}</span>
          <span>{t.title ?? 'Name unknown'}</span>
          <span>{t.secs ? clock(t.secs) : ''}</span>
          <span>missing</span>
        </li>
      ) : (
        <li key={t.file} data-chosen={chosen === t.file || undefined} data-flag={flagged?.has(t.file) || undefined}>
          <span>{discs && `${t.disc}-`}{t.no ?? '–'}</span>
          <span>{pick ? <button type="button" aria-pressed={chosen === t.file} title="Show it on the record" onClick={() => pick(t.file)}>{t.title}</button> : t.title}{t.cutFrom && <em>Cut off, should run {clock(t.cutFrom)}</em>}{short?.has(t.file) && <em>{short.get(t.file) ? `Should run ${clock(short.get(t.file)!)}` : 'Very short'}</em>}</span>
          <span>{clock(t.secs)}</span>
          <span data-low={tierOf(t) === 'low' || undefined}>{t.codec === 'flac' ? `${t.bits}/${Math.round(t.hz / 100) / 10}` : `${t.vbr ? '~' : ''}${t.kbps}`}<i style={{ width: `${level(t.kbps) * 100}%` }} /></span>
        </li>
      )))}
    </ol>
  )
}
