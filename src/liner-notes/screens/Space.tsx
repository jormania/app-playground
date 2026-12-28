import { useMemo } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useNotes } from '../app/state'
import { Sleeve } from '../components/Sleeve'
import type { Album } from '../domain'
import { askedFor, type Filter } from '../lib/find'
import { formatOf } from '../lib/quality'
import { hiRes, largest, room, spares } from '../lib/room'
import { todoAbout } from '../lib/suggest'
import { gb, plural } from '../lib/words'
import { roomOn } from '../store/settings'
import styles from '../styles/ui.module.css'

/** Where the room on the card went, and what could give some back. Nothing here decides: it puts things on the list. */
export function Space({ back, open, browse }: { back: () => void; open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { lib, settings, addTodos } = useNotes()
  const { used, free } = room(lib, settings.cardGb)
  const twice = useMemo(() => spares(lib.albums), [lib.albums])
  const fine = useMemo(() => hiRes(lib.albums), [lib.albums])
  const big = useMemo(() => largest(lib.albums), [lib.albums])
  const row = (a: Album, says: string, why: string) => {
    const asked = askedFor(a, lib.todos).some((t) => t.kind === 'remove' && t.folder === a.folder)
    return (
      <li key={a.id} className={styles.news}>
        <button type="button" className={styles.newsMain} onClick={() => open(a.id)}><Sleeve album={a} /><span><b>{a.title}</b><span>{[a.artist, says].filter(Boolean).join(' · ')}</span></span></button>
        {asked ? <span className={styles.quiet}>On your to-do list</span> : <button type="button" className={styles.small} onClick={() => addTodos([todoAbout(a, 'remove', why)])}>Remove from the player</button>}
      </li>
    )
  }
  return (
    <>
      <button type="button" className={styles.back} onClick={back}><ArrowLeft size={18} aria-hidden /> Back</button>
      <h1 className={styles.title}>Space</h1>
      <p className={styles.lead}>{gb(used)} used, about {gb(free)} free of {gb(roomOn(settings.cardGb))}. A browser can’t ask the card, so this is its size less the files. What you remove here goes on your to-do list first; the skill then moves it to your laptop.</p>
      <div className={styles.fill} role="img" aria-label={`${Math.round((used / roomOn(settings.cardGb)) * 100)}% full`}><span style={{ width: `${Math.min(100, (used / roomOn(settings.cardGb)) * 100)}%` }} /></div>
      {twice.length > 0 && (
        <section className={styles.section}>
          <h2>There twice</h2>
          <p className={styles.quiet}>The better copy stays. Removing the other frees {gb(twice.reduce((s, x) => s + x.goes.bytes, 0))}.</p>
          <ul className={styles.rows}>{twice.map(({ stays, goes }) => row(goes, `${formatOf(goes.tracks)}, ${gb(goes.bytes)}. The other is ${formatOf(stays.tracks)}`, `There twice. The copy in “${stays.folder}” stays`))}</ul>
        </section>
      )}
      {fine.albums.length > 0 && fine.bytes - fine.asCd > 1e8 && (
        <section className={styles.section}>
          <h2>Larger than a CD</h2>
          <p className={styles.quiet}>{plural(fine.albums.length, 'album')} in high-resolution FLAC take {gb(fine.bytes)}. In CD quality they would take about {gb(fine.asCd)}. <button type="button" className={styles.link} onClick={() => browse({ tier: 'lossless', sort: 'large' })}>See the lossless ones by size</button></p>
        </section>
      )}
      {big.length > 0 && (
        <section className={styles.section}>
          <h2>The largest</h2>
          <ul className={styles.rows}>{big.map((a) => row(a, `${formatOf(a.tracks)}, ${gb(a.bytes)}`, ''))}</ul>
          <button type="button" className={styles.link} onClick={() => browse({ sort: 'large' })}>All albums by size</button>
        </section>
      )}
    </>
  )
}
