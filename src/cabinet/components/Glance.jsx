import { Fragment, useEffect, useReducer, useState } from 'react'
import { APPS } from '../../apps-registry'
import { ChoiceChips } from '../../ds'
import { onClaudeKeyChange } from '../../shared/claudeKey'
import { NOTHING, glance, sharedNow } from '../lib/glance'
import { inBackup } from '../lib/whereKept'
import { IcePlate } from './IcePlate'
import styles from './Spending.module.css'
import own from './AllApps.module.css'

const APP = new Map(APPS.map((a) => [a.file, a]))
const list = (names) => new Intl.ListFormat('en-GB').format(names)
const COLUMNS = [['notion', 'Notion'], ['backup', 'Backup'], ['claude', 'Claude'], ['theme', 'Theme'], ['reminders', 'Remind']]
const FULL = { notion: 'Notion', backup: 'In the backup', claude: 'Claude', theme: 'Light and dark', reminders: 'Reminders' }
const FILTERS = [['all', 'All', () => true], ['notion', 'In Notion', (r) => r.notion?.on], ['here', 'Only here', (r) => r.onlyHere], ['claude', 'Claude', (r) => r.claude]]

const kindOf = (column, value) => (!value.on ? 'off' : column === 'notion' ? value.kind : 'tick')
const LEGEND = [['data', 'data in Notion'], ['copy', 'full copy in Notion'], ['off', 'not in use here']]

/** A dot for Notion (its shape says how), a tick for the rest. Words for a screen reader. */
function Cell({ column, value }) {
  if (!value) return <><span aria-hidden="true" className={own.no}>–</span><span className={own.words}>no</span></>
  const word = column === 'notion' ? (!value.on ? 'not connected here' : value.kind === 'copy' ? 'a full copy' : 'its data') : value.on ? 'yes' : 'not in use'
  const kind = kindOf(column, value)
  return <>{kind === 'tick' ? <span aria-hidden="true" className={own.tick}>✓</span> : <i aria-hidden="true" className={own.dot} data-kind={kind} />}<span className={own.words}>{word}</span></>
}

/** Every app in one table: what it keeps, where, and what it takes part in. A row opens to say it in words. */
export function Glance({ version }) {
  const [, again] = useReducer((n) => n + 1, 0)
  // An app changed in another tab, or a key added below.
  useEffect(() => {
    const seen = () => { if (document.visibilityState === 'visible') again() }
    document.addEventListener('visibilitychange', seen)
    const off = onClaudeKeyChange(again)
    return () => { document.removeEventListener('visibilitychange', seen); off() }
  }, [])
  const [open, setOpen] = useState(null)
  const [filter, setFilter] = useState('all')
  const rows = glance()
  const test = FILTERS.find(([id]) => id === filter)[2]
  const shown = rows.filter(test)
  // Only the marks on screen are explained: with every app connected there is no hollow one.
  const marks = new Set(shown.flatMap((r) => COLUMNS.filter(([id]) => r[id]).map(([id]) => kindOf(id, r[id]))))
  return (
    <div data-version={version} className={own.glance}>
      <ChoiceChips
        mode="one"
        label="Show"
        value={filter}
        onChange={setFilter}
        options={FILTERS.map(([id, label, t]) => ({ value: id, label: `${label} ${rows.filter(t).length}` }))}
      />
      <table className={own.apps}>
        <caption className={own.words}>What each app keeps and shares</caption>
        <thead><tr><th scope="col">App</th>{COLUMNS.map(([id, label]) => <th key={id} scope="col">{label}</th>)}</tr></thead>
        <tbody>
          {shown.map((r) => (
            <Fragment key={r.id}>
              <tr data-open={open === r.id || undefined}>
                <th scope="row"><button type="button" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}><IcePlate app={APP.get(r.file)} size={28} /><span>{r.title}</span></button></th>
                {COLUMNS.map(([id]) => <td key={id}><Cell column={id} value={r[id]} /></td>)}
              </tr>
              {open === r.id && (
                <tr className={own.more}>
                  <td colSpan={COLUMNS.length + 1}>
                    {r.onlyHere && <p><strong className={own.strong}>What it keeps on this device is nowhere else.</strong> Clearing this browser’s data loses it, unless you have a backup.</p>}
                    <dl>
                      {COLUMNS.filter(([id]) => r[id]).map(([id]) => <div key={id}><dt>{FULL[id]}</dt><dd>{r[id].text}</dd></div>)}
                    </dl>
                    <a className={styles.link} href={`/${r.file}`}>Open {r.title}</a>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      <p className={own.legend}>
        {LEGEND.filter(([kind]) => marks.has(kind)).map(([kind, label]) => <span key={kind}><i aria-hidden="true" className={own.dot} data-kind={kind} /> {label}</span>)}
      </p>
      <p className={styles.note}>Tap an app for the details. Nothing to keep or set: {list(NOTHING)}.</p>
    </div>
  )
}

/** The same, the other way round: each shared thing, and the apps on it. */
export function Shared() {
  return <dl className={own.shared}>{sharedNow().map((s) => <div key={s.what}><dt>{s.what}</dt><dd>{s.who}</dd></div>)}</dl>
}

/** In the Backup section, by its buttons: whose data the file holds. */
export function Scope() {
  const parts = inBackup().filter((p) => p.id !== 'long-listen-side' && p.id !== 'long-listen-back').map((p) => (p.id === 'long-listen' ? `${p.title} (all three rooms)` : p.title))
  return <p><strong className={own.strong}>In the backup:</strong> {list(parts)}. An app you haven’t used here is left out.</p>
}
