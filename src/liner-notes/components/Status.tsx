import { Disc3 } from 'lucide-react'
import { COVERS, useNotes } from '../app/state'
import { canRemember } from '../lib/source'
import { plural } from '../lib/words'
import { FolderButton } from './bits'
import styles from '../styles/ui.module.css'

/** A row of lights that fills up as something is done. */
export const Leds = ({ part }: { part: number }) => <span className={styles.leds}><span style={{ clipPath: `inset(0 ${(100 - part * 100).toFixed(1)}% 0 0)` }} /></span>

/** The button that reads the player, and what it shows while it does. */
export function ReadButton({ main = true }: { main?: boolean }) {
  const { reading, stopReading, readPlayer, showing } = useNotes()
  if (reading) {
    return (
      <div className={styles.progress} role="status">
        <Leds part={reading.total ? reading.done / reading.total : 0} />
        <p><span>{reading.total ? `${reading.done.toLocaleString('en-GB')} of ${plural(reading.total, reading.name === COVERS ? 'cover' : 'file')}` : 'Looking at the folders'}</span> <button type="button" className={styles.link} onClick={stopReading}>Stop</button></p>
      </div>
    )
  }
  const plain = showing === 'mine' && !canRemember()
  return <FolderButton className={main ? styles.main : styles.plain} onFiles={(f) => void readPlayer(f)} onPick={plain ? undefined : () => void readPlayer()}><Disc3 size={18} aria-hidden /> Read the player</FolderButton>
}

/** In the top bar, on every screen: is the player plugged in? Said only where the browser can know. The words differ too, for whoever doesn't tell red from green. */
export function Connected() {
  const { there, askThere } = useNotes()
  if (!there) return null
  if (there === 'unsure') return <button type="button" className={styles.there} data-there="unsure" title="Let Chrome look whether the player is connected" onClick={() => void askThere()}>Player?</button>
  const says = there === 'here' ? 'The player is connected' : 'The player isn’t connected'
  return <span className={styles.there} data-there={there} role="status" title={says}><span aria-hidden="true">{there === 'here' ? 'Player' : 'No player'}</span><span className={styles.unseen}>{says}</span></span>
}
