import type { ReactNode } from 'react'
import { dayWords } from '../shared/words'
import { Back, FirstFew, Panel } from './bits'
import { useLook } from './look'

const dayOf = (at: string) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const timeOf = (at: string) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
/** What each reading of the device found different, newest first: a page of its own in Liner Notes and Marginalia, reached from where the device is read. */
export function History<T extends { at: string }>({ back, lead, past, today, one }: { back: () => void; lead: string; past: readonly T[]; today: string; one: (r: T) => ReactNode }) {
  const styles = useLook()
  // Read twice on one day: the hour tells which is which.
  const twice = (r: T) => past.some((x) => x !== r && dayOf(x.at) === dayOf(r.at))
  return (
    <>
      <Back onClick={back} />
      <h1 className={styles.title}>History</h1>
      <p className={styles.lead}>{lead}</p>
      {past.length ? (
        <FirstFew of={past} first={12}>{(some) => (
          <div className={styles.timeline}>
            {some.map((r) => <Panel key={r.at} className={styles.past} title={<time dateTime={dayOf(r.at)}>{dayWords(dayOf(r.at), today).replace(/^./, (c) => c.toUpperCase())}{twice(r) && `, ${timeOf(r.at)}`}</time>}>{one(r)}</Panel>)}
          </div>
        )}</FirstFew>
      ) : <p className={styles.empty}>Nothing yet. The next time something changes, it shows up here.</p>}
    </>
  )
}
