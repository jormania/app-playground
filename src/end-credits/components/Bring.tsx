import { FileArchive } from 'lucide-react'
import { FolderButton } from '../../shared/FolderButton'
import { dayWords, plural } from '../../shared/words'
import { useDiary } from '../app/state'
import { Panel } from './bits'
import styles from '../styles'
import { Leds } from '../../collection/bits'

/** The button that takes the ZIP. */
export function ChooseExport({ main, children }: { main?: boolean; children: string }) {
  const { bring, bringing, sync } = useDiary()
  const busy = !!bringing && ['reading', 'asking', 'looking', 'writing'].includes(bringing.step)
  return <FolderButton files className={main ? styles.main : styles.plain} disabled={busy || sync.state === 'busy'} onFiles={(f) => void bring(f[0])}><FileArchive size={18} aria-hidden /> {children}</FolderButton>
}
/** How an export is getting on. It is only called done once Notion has every row. */
export function Bringing() {
  const { uncovered, bringing: b, sync, syncNow, online, unsent, today } = useDiary()
  if (!b) return null
  const x = b.brought
  const what = x && (x.viewings ? `${plural(x.viewings, 'viewing')}: ${[x.films && plural(x.films, 'film'), x.episodes && plural(x.episodes, 'episode')].filter(Boolean).join(' and ')}, ${x.from === x.to ? `from ${dayWords(x.from!, today)}` : `from ${dayWords(x.from!, today)} to ${dayWords(x.to!, today)}`}.` : 'Nothing in it is new.')
  const aside = x && [x.joined && `${x.joined === 1 ? 'One was' : `${x.joined} were`} noted twice within three days and ${x.joined === 1 ? 'counts' : 'count'} once.`, x.filled && `${plural(x.filled, 'episode')} nobody noted ${x.filled === 1 ? 'was' : 'were'} filled in, each on the day of the next one you watched.`, x.righted && `${x.righted === 1 ? 'One was' : `${x.righted} were`} noted under the wrong episode and put right.`, x.undated && `${plural(x.undated, 'viewing')} had no date, so ${x.undated === 1 ? 'it isn’t' : 'they aren’t'} in the diary.`, x.odd && `${plural(x.odd, 'line')} couldn’t be understood.`].filter(Boolean).join(' ')
  const n = sync.total ? `${sync.done} of ${sync.total}` : ''
  return (
    <div className={styles.progress} role="status">
      {b.step === 'reading' && <p>Reading the export…</p>}
      {b.step === 'asking' && <p>Checking what Notion already has…</p>}
      {b.step === 'looking' && <><p>Looking up {b.total ? `${b.done ?? 0} of ${plural(b.total, 'title')}` : 'the titles'}…</p><Leds part={b.total ? (b.done ?? 0) / b.total : 0} /></>}
      {b.step === 'failed' && <p className={styles.warn}>{b.error}</p>}
      {(b.step === 'writing' || b.step === 'waiting' || b.step === 'done') && <>
        <p><strong>{b.step === 'done' ? (x?.viewings ? 'Everything is in Notion.' : 'Notion is up to date.') : b.step === 'writing' ? `Writing to Notion${n && `, ${n}`}…` : `Not finished: ${plural(unsent, 'row')} still to go to Notion.`}</strong></p>
        {b.step === 'writing' && <><Leds part={sync.total ? (sync.done ?? 0) / sync.total : 0} /><p className={styles.quiet}>Notion takes about two rows a second. If you close the app, it goes on from here the next time you open it on this device.</p></>}
        {b.step === 'waiting' && <p className={styles.quiet}>{sync.refused.length ? `Notion wouldn’t accept ${sync.refused[0].name}: ${sync.refused[0].why}` : sync.error ?? 'It goes on by itself as soon as Notion can be reached.'} <button type="button" className={styles.link} disabled={!online || sync.state === 'busy'} onClick={() => void syncNow()}>{sync.state === 'busy' ? 'Sending…' : 'Send the rest'}</button></p>}
        <p className={styles.quiet}>{[what, aside].filter(Boolean).join(' ')}</p>
        {b.step === 'done' && uncovered > 0 && <p className={styles.quiet}>The posters are going to Notion now, {plural(uncovered, 'more', 'more')} to go. That goes on by itself while the app is open.</p>}
      </>}
    </div>
  )
}
/** On the front page: when the diary was last filled from Trakt, and the way to fill it again. */
export function FromTrakt() {
  const { showing, lastExport: last, today, bringing } = useDiary()
  if (showing === 'demo') return null
  return (
    <Panel title="Your Trakt export" icon={FileArchive}>
      {bringing ? <Bringing /> : <p className={styles.quiet}>{last ? `Last added ${dayWords(last.at.slice(0, 10), today)}, with everything up to ${dayWords(last.upTo, today)}. ` : ''}Add a new one whenever you like: only what’s new goes in.</p>}
      <div className={styles.actions}><ChooseExport>Add an export</ChooseExport><a className={styles.go} href="https://trakt.tv/settings/data" target="_blank" rel="noopener noreferrer">Get one from Trakt</a></div>
    </Panel>
  )
}
