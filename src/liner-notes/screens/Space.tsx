import { useMemo } from 'react'
import { ArrowLeft, Copy, Gem, Weight } from 'lucide-react'
import { useNotes } from '../app/state'
import { Panel } from '../components/bits'
import { Meter } from '../components/Meter'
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
      <li key={a.id} className={styles.row}>
        <button type="button" className={styles.rowMain} onClick={() => open(a.id)}><Sleeve album={a} /><span><b>{a.title}</b><span>{[a.artist, says].filter(Boolean).join(' · ')}</span></span></button>
        {asked ? <span className={styles.quiet}>On your to-do list</span> : <button type="button" className={styles.small} onClick={() => addTodos([todoAbout(a, 'remove', why)])}>Remove from the player</button>}
      </li>
    )
  }
  return (
    <>
      <button type="button" className={styles.back} onClick={back}><ArrowLeft size={18} aria-hidden /> Back</button>
      <h1 className={styles.title}>Space</h1>
      <div className={styles.gauge}>
        <Meter used={used} size={roomOn(settings.cardGb)} />
        <div>
          <p className={styles.big}>About {gb(free)} free</p>
          <p className={styles.quiet}>{gb(used)} of {gb(roomOn(settings.cardGb))} used. It’s an estimate: the size of the card minus your files. If you remove something here, it goes on your to-do list, and the skill moves it to your laptop.</p>
        </div>
      </div>
      {twice.length > 0 && (
        <Panel title="On there twice" icon={Copy}>
          <p className={styles.quiet}>The better copy stays. Removing the other frees {gb(twice.reduce((s, x) => s + x.goes.bytes, 0))}.</p>
          <ul className={styles.rows}>{twice.map(({ stays, goes }) => row(goes, `${formatOf(goes.tracks)}, ${gb(goes.bytes)}. The other is ${formatOf(stays.tracks)}`, `There twice. The copy in “${stays.folder}” stays`))}</ul>
        </Panel>
      )}
      {fine.albums.length > 0 && fine.bytes - fine.asCd > 1e8 && (
        <Panel title="Bigger than they need to be" icon={Gem}>
          <p className={styles.quiet}>{plural(fine.albums.length, 'album')} in high-resolution FLAC take {gb(fine.bytes)}. In CD quality that would be about {gb(fine.asCd)}. <button type="button" className={styles.link} onClick={() => browse({ tier: 'lossless', sort: 'large' })}>See the lossless ones by size</button></p>
        </Panel>
      )}
      {big.length > 0 && (
        <Panel title="The largest" icon={Weight}>
          <ul className={styles.rows}>{big.map((a) => row(a, `${formatOf(a.tracks)}, ${gb(a.bytes)}`, ''))}</ul>
          <button type="button" className={styles.link} onClick={() => browse({ sort: 'large' })}>All albums by size</button>
        </Panel>
      )}
    </>
  )
}
