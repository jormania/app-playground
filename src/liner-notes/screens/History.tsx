import { useState } from 'react'
import { History as Shared } from '../../collection/Timeline'
import { useNotes } from '../app/state'
import type { PastReading } from '../domain'
import { gb, plural } from '../lib/words'
import styles from '../styles'

/** What each reading found different: what came, what went, what got better. */
export function History({ back }: { back: () => void }) {
  const { lib, today } = useNotes()
  return <Shared back={back} past={lib.past ?? []} today={today} lead="What changed each time the player was read, newest first. It’s kept on this device and in your backup." one={(r) => <One r={r} />} />
}
const SOME = 12
function One({ r }: { r: PastReading }) {
  const [all, setAll] = useState(false)
  const groups: [string, string[]][] = [['Done', r.done], ['New', r.added], ['Changed', r.changed.map((c) => `${c.name}: ${c.what}`)]]
  const long = groups.some(([, xs]) => xs.length > SOME)
  return (
    <>
      <p className={styles.quiet}>{plural(r.albums, 'album')}, {gb(r.bytes)}{r.first && '. The first time it was read'}</p>
      <dl>{groups.filter(([, xs]) => xs.length).map(([name, xs]) => <div key={name}><dt>{name}{xs.length > 1 && ` (${xs.length})`}</dt><dd><ul>{(all ? xs : xs.slice(0, SOME)).map((x, i) => <li key={i}>{x}</li>)}</ul></dd></div>)}</dl>
      {long && <button type="button" className={styles.link} onClick={() => setAll((x) => !x)}>{all ? 'Show fewer' : 'Show all'}</button>}
    </>
  )
}
