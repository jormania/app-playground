import { Disc3 } from 'lucide-react'
import { Connected as Sign, DriveButton } from '../../shared/DriveStatus'
import { COVERS, useNotes } from '../app/state'
import { canRemember } from '../lib/source'
import { plural } from '../lib/words'
import styles from '../styles/ui.module.css'

/** A row of lights that fills up as something is done. */
export const Leds = ({ part }: { part: number }) => <span className={styles.leds}><span style={{ clipPath: `inset(0 ${(100 - part * 100).toFixed(1)}% 0 0)` }} /></span>

/** The button that reads the player, and what it shows while it does. */
export function ReadButton({ main = true }: { main?: boolean }) {
  const { reading, stopReading, readPlayer, showing } = useNotes()
  return (
    <DriveButton part={reading && (reading.total ? reading.done / reading.total : 0)} meter={(part) => <Leds part={part} />} stop={stopReading} styles={styles}
      says={reading?.total ? `${reading.done.toLocaleString('en-GB')} of ${plural(reading.total, reading.name === COVERS ? 'cover' : 'file')}` : 'Looking at the folders'}
      className={main ? styles.main : styles.plain} onFiles={(f) => void readPlayer(f)} onPick={showing === 'mine' && !canRemember() ? undefined : () => void readPlayer()}>
      <Disc3 size={18} aria-hidden /> Read the player
    </DriveButton>
  )
}

/** In the top bar, on every screen: is the player plugged in? */
export function Connected() {
  const { there, askThere } = useNotes()
  return <Sign there={there} ask={() => void askThere()} name="Player" styles={styles} />
}
