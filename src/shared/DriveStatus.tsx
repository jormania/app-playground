import type { ReactNode } from 'react'
import { FolderButton } from './FolderButton'
import type { There } from './drive'

/** The app gives its own classes: these draw nothing by themselves. */
type Styles = Record<string, string>

/**
 * The button that reads a drive, and in its place, while it reads, how far it is and *Stop*. `onPick` is left out
 * where the browser can't remember a drive (drive.ts): then it is a plain folder picker.
 * Classes: `progress` for the line, `link` for Stop.
 */
export function DriveButton({ part, says, stop, meter, onFiles, onPick, className, styles, children }: {
  /** How much is done, 0 to 1; null when nothing is being read. */ part: number | null
  says: ReactNode; stop: () => void; meter: (part: number) => ReactNode
  onFiles: (f: FileList) => void; onPick?: () => void; className: string; styles: Styles; children: ReactNode
}) {
  if (part === null) return <FolderButton className={className} onFiles={onFiles} onPick={onPick}>{children}</FolderButton>
  return (
    <div className={styles.progress} role="status">
      {meter(part)}
      <p><span>{says}</span> <button type="button" className={styles.link} onClick={stop}>Stop</button></p>
    </div>
  )
}

/**
 * In the top bar: is it connected? Said only where the browser can know (`useDrive`). The words differ too, for whoever
 * doesn't tell red from green. Classes: `there` (with `data-there`) and `unseen`, for screen readers alone.
 */
export function Connected({ there, ask, name, styles }: { there: There | null; ask: () => void; /** "Kobo", "Player". */ name: string; styles: Styles }) {
  if (!there) return null
  const it = `The ${name === 'Kobo' ? name : name.toLowerCase()}`
  if (there === 'unsure') return <button type="button" className={styles.there} data-there="unsure" title={`Let the browser look whether ${it.replace('The', 'the')} is connected`} onClick={ask}>{name}?</button>
  const says = there === 'here' ? `${it} is connected` : `${it} isn’t connected`
  return <span className={styles.there} data-there={there} role="status" title={says}><span aria-hidden="true">{there === 'here' ? name : `No ${name === 'Kobo' ? name : name.toLowerCase()}`}</span><span className={styles.unseen}>{says}</span></span>
}
