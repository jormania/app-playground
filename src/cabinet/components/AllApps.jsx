import { useEffect, useReducer, useState } from 'react'
import { SegmentedControl } from '../../ds'
import { ClaudeKeyForm } from '../../shared/ClaudeKeyForm'
import { KeepData } from '../../shared/KeepData'
import { BackupPanel } from '../../shared/BackupPanel'
import { BackupNote } from '../../shared/backup'
import { lastAll, readAll, restoreAll, saveAll } from '../lib/allBackups'
import { setThemes, themesNow } from '../lib/appThemes'
import { useTheme } from '../lib/themeContext'
import { IconArrowLeft } from './icons'
import { Widening } from './Widening'
import { NotionSetup } from './NotionSetup'
import { Glance, Scope, Shared } from './Glance'
import { ONE_LOOK } from '../lib/glance'
import styles from './Spending.module.css'
import own from './AllApps.module.css'

const MODES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'As the phone' },
]
// Each choice over a small picture of it: the page, with three blocks of ice.
const PICTURED = MODES.map(({ value, label }) => ({
  value,
  label: <span className={own.mode}><span className={own.look} data-look={value} aria-hidden="true"><i /><i /><i /></span>{label}</span>,
}))
const list = (names) => new Intl.ListFormat('en-GB').format(names)

function Look({ onDone }) {
  const { setTo } = useTheme()
  const [now, setNow] = useState(themesNow)
  const [said, setSaid] = useState(null)
  // Coming back from an app that was changed on its own.
  useEffect(() => {
    const again = () => { if (document.visibilityState === 'visible') setNow(themesNow()) }
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [])
  async function choose(mode) {
    setSaid(null)
    setTo(mode)
    const failed = await setThemes(mode)
    setNow(themesNow())
    onDone()
    setSaid(failed.length ? `${list(failed)} couldn’t be changed.` : 'Done. Apps already open change when you next open them.')
  }
  const { mode, differ } = now
  return (
    <section className={styles.part} aria-label="Light and dark">
      <h3 className={styles.partTitle}>Light and dark</h3>
      <p className={styles.note}>For all the apps at once. Any of them can still be set differently in its own Settings.</p>
      <div className={`${styles.quiet} ${own.modes}`}>
        <SegmentedControl size="sm" label="Light or dark, in every app" options={PICTURED} value={differ.length ? '' : mode} onChange={(m) => void choose(m)} />
      </div>
      <p className={styles.note} role="status">{said ?? (differ.length ? `Now most follow “${MODES.find((m) => m.value === mode).label}”, and ${list(differ)} ${differ.length === 1 ? 'differs' : 'differ'}.` : '')}</p>
      <p className={styles.note}>KeyPath always follows the phone. {list(ONE_LOOK)} {ONE_LOOK.length === 1 ? 'has' : 'have'} one look.</p>
    </section>
  )
}

const source = {
  last: lastAll,
  save: async () => {
    const { result, failed } = await saveAll()
    if (failed.length && result !== 'cancelled') throw new BackupNote(`Saved without ${list(failed)}, which couldn’t be read. Open it once, then save again.`)
    return result
  },
  read: async (text) => {
    const r = await readAll(text)
    return r.ok ? { ok: true, value: { found: r.found, chosen: r.found.filter((f) => f.ok).map((f) => f.part.id) }, from: r.from } : r
  },
  restore: async ({ found, chosen }) => {
    try {
      const { done, failed } = await restoreAll(found.filter((f) => chosen.includes(f.part.id)))
      if (failed.length) return { ok: false, error: `${done.length ? `Restored ${list(done)}. ` : ''}${list(failed)} couldn’t be restored, and ${failed.length === 1 ? 'is as it was' : 'are as they were'}.` }
      return { ok: true, message: `Restored: ${list(done)}. Close those apps if they are open, and open them again.` }
    } catch (e) {
      return { ok: false, error: e.message }
    }
  },
}

/** Which apps to put back: all of them, unless some are left out. */
function Choose({ value: { found, chosen }, onChange }) {
  const flip = (id) => onChange({ found, chosen: chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id] })
  return (
    <div className={own.choose} role="group" aria-label="Apps to restore">
      {found.map(({ part, ok, error, note }) => (
        <label key={part.id}>
          <input type="checkbox" checked={chosen.includes(part.id)} disabled={!ok} onChange={() => flip(part.id)} />
          <span>{part.title}<small>{ok ? `${part.what}${part.adds ? ', added to what is here' : ''}${note ? `. ${note}` : ''}` : error}</small></span>
        </label>
      ))}
    </div>
  )
}

const PLACES = [['apps', 'The apps'], ['shared', 'What they share'], ['notion', 'Notion'], ['backup', 'Backup'], ['claude', 'Claude key'], ['look', 'Light and dark']]
const go = (id) => {
  const el = document.getElementById(`all-${id}`)
  el?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  el?.focus({ preventScroll: true })
}

/**
 * Behind the switches in the header. First what there is, to look up: every app in one table, then what they share.
 * Then what can be set for all of them at once, so it isn't done app by app.
 */
export default function AllApps({ onClose }) {
  useEffect(() => { window.scrollTo(0, 0) }, [])
  // Something was set below: the table above says so.
  const [version, changed] = useReducer((n) => n + 1, 0)
  const place = (id) => ({ id: `all-${id}`, tabIndex: -1 })
  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <button type="button" className={styles.back} aria-label="Back to the Cabinet" onClick={onClose}><IconArrowLeft /></button>
        <h2 className={styles.title}><Widening>All my apps</Widening></h2>
        <p className={styles.dek}>what they keep, what they share, and one place to set it</p>
      </header>
      <nav className={own.places} aria-label="On this page">
        {PLACES.map(([id, label]) => <button key={id} type="button" onClick={() => go(id)}>{label}</button>)}
      </nav>
      <section className={styles.part} aria-label="The apps" {...place('apps')}>
        <h3 className={styles.partTitle}>The apps</h3>
        <Glance version={version} />
      </section>
      <section className={styles.part} aria-label="What they share" {...place('shared')}>
        <h3 className={styles.partTitle}>What they share</h3>
        <Shared />
      </section>
      <h3 className={own.setup}>Set up, once for all</h3>
      <div className={styles.part} {...place('notion')}><NotionSetup onDone={changed} /></div>
      <div className={styles.part} {...place('backup')}>
        <BackupPanel
          source={source}
          what="the data the apps keep on this device"
          intro="One file with everything the apps keep on this device, to put somewhere safe."
          without="your keys and tokens, or what the other apps keep in Notion"
          choose={(value, onChange) => <Choose value={value} onChange={onChange} />}
          canRestore={(value) => value.chosen.length > 0}
        >
          <Scope />
          <p className={styles.note}>Each app keeps its own Backup too. Before a restore, a copy of what it replaces goes to your downloads.</p>
          <KeepData />
        </BackupPanel>
      </div>
      <div className={styles.part} {...place('claude')}><ClaudeKeyForm /></div>
      <div {...place('look')}><Look onDone={changed} /></div>
    </main>
  )
}
