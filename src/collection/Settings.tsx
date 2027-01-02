import type { ReactNode } from 'react'
import { SegmentedControl } from '../ds'
import type { ThemeChoice } from '../shared/lightDark'
import type { OpenQuestion } from '../shared/useConfirm'
import { plural } from '../shared/words'
import type { Showing } from './kept'
import type { SyncState } from './sync'
import { useLook } from './look'

/** What each app's settings begin with: whose collection this is, and light or dark. */
export function Basics({ showing, show, mine, demo, theme, setTheme }: { showing: Showing; show: (s: Showing) => void; /** "My books". */ mine: string; /** What the demo is. */ demo: string; theme: ThemeChoice; setTheme: (t: ThemeChoice) => void }) {
  const styles = useLook()
  return (
    <>
      <section className={styles.panel}>
        <h2>Showing</h2>
        <SegmentedControl label="Showing" value={showing} onChange={(v) => show(v as Showing)} options={[{ value: 'mine', label: mine }, { value: 'demo', label: 'The demo' }]} />
        <p className={styles.quiet}>{demo} It never mixes with yours.</p>
      </section>
      <section className={styles.panel}>
        <h2>Look</h2>
        <SegmentedControl label="Look" value={theme} onChange={(v) => setTheme(v as ThemeChoice)} options={[{ value: 'system', label: 'Like my device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
      </section>
    </>
  )
}
/** The button in the Notion panel. */
export function SyncNow({ sync, showing, syncNow }: { sync: SyncState; showing: Showing; syncNow: () => Promise<void> }) {
  return <button type="button" className={useLook().small} disabled={sync.state === 'busy' || showing === 'demo'} onClick={() => void syncNow()}>{sync.state === 'busy' ? (sync.total ? `Sending ${sync.done} of ${sync.total}` : 'Syncing…') : 'Sync now'}</button>
}
/** How things stand with Notion, once it is connected. */
export function WithNotion({ sync, showing, show, mine, page }: { sync: SyncState; showing: Showing; show: (s: Showing) => void; /** "Show my books". */ mine: string; page: string }) {
  const styles = useLook()
  const no = sync.refused
  return (
    <>
      {showing === 'demo' && <p>The demo never goes to Notion. <button type="button" className={styles.link} onClick={() => show('mine')}>{mine}</button></p>}
      {sync.state === 'failed' && <p className={styles.warn}>{sync.error}</p>}
      {no.length > 0 && <p className={styles.warn}>Notion wouldn’t accept {no.length === 1 ? no[0].name : `${no.length} items, including ${no[0].name}`}{no[0].why ? `: ${no[0].why}` : '.'}</p>}
      <p><a href={`https://www.notion.so/${page}`} target="_blank" rel="noopener noreferrer">Open the page in Notion</a></p>
    </>
  )
}
/** The last thing in settings. The demo is put back without asking; your own is asked about first. */
export function EraseAll({ showing, says, question, unsent = 0, ask, erase, toast }: { showing: Showing; /** What goes and what stays. */ says: ReactNode; /** What comes back, and what doesn't. */ question: string; /** Changes Notion doesn't have yet: those don't come back. */ unsent?: number; ask: (q: Omit<OpenQuestion, 'answer'>) => Promise<boolean>; erase: () => Promise<void>; toast: (words: string) => void }) {
  const styles = useLook()
  const demo = showing === 'demo'
  return (
    <section className={styles.panel}>
      <h2>{demo ? 'Start the demo over' : 'Erase everything on this device'}</h2>
      <p className={styles.quiet}>{demo ? 'Puts the demo back to how it was.' : says}</p>
      <button type="button" className={styles.small} onClick={async () => {
        if (!demo && !(await ask({ title: 'Erase everything on this device?', message: unsent ? `${plural(unsent, 'change')} made here ${unsent === 1 ? 'isn’t' : 'aren’t'} in Notion yet and would be lost. ${question}` : question, yes: 'Erase everything', danger: true }))) return
        await erase()
        toast(demo ? 'The demo is back to how it was' : 'Everything is erased')
      }}>{demo ? 'Reset the demo' : 'Erase everything'}</button>
    </section>
  )
}
