import type { CSSProperties, ReactNode } from 'react'
import { Check, ChevronDown, HelpCircle, Minus, TriangleAlert } from 'lucide-react'
import { FolderButton } from '../../shared/FolderButton'
import type { Trouble } from '../domain'
import type { Check as OneCheck, State } from '../lib/checks'
import { TROUBLE } from '../lib/checks'
import styles from '../styles'

/** The orange sticker: filled where something is wrong, outlined where only you can say. */
export const Sticker = ({ id, children }: { id: Trouble; children?: ReactNode }) => <span className={styles.sticker} data-state={TROUBLE[id].state}>{children ?? TROUBLE[id].filter}</span>

const ICON: Record<State, typeof Check> = { ok: Check, bad: TriangleAlert, look: HelpCircle, unknown: Minus }
const SAID: Record<State, string> = { ok: 'Fine', bad: 'Wrong', look: 'Have a look', unknown: 'Not checked' }

type Row = OneCheck & { fine?: boolean; /** Said under it, when it has just been looked at again. */ after?: string }
/** The checklist: every question with its answer. What needs you has room and comes first; what passed is counted, and opens to one line each. */
export function Checklist({ checks, action }: { checks: Row[]; action?: (c: Row) => ReactNode }) {
  const line = (c: Row) => {
    const state: State = c.fine ? 'ok' : c.state
    const Icon = ICON[state]
    return (
      <li key={c.id} data-state={state}>
        <span className={styles.mark} role="img" aria-label={c.fine ? 'Marked fine' : SAID[state]}><Icon size={14} strokeWidth={2.4} aria-hidden /></span>
        <span className={styles.what}><b>{c.label}</b> <span>{c.detail}{c.fine && '. You said it’s fine.'}</span>{c.after && <span className={styles.after} role="status">{c.after}</span>}</span>
        {action?.(c)}
      </li>
    )
  }
  const passed = checks.filter((c) => c.state === 'ok' && !c.fine)
  const told = [...checks.filter((c) => c.state !== 'ok' && !c.fine), ...checks.filter((c) => c.fine), ...(passed.length > 2 ? [] : passed)]
  return (
    <>
      {told.length > 0 && <ul className={styles.checks}>{told.map(line)}</ul>}
      {passed.length > 2 && (
        <details className={styles.passed}>
          <summary><Check size={14} strokeWidth={2.4} aria-hidden /> <span>{told.length ? `The other ${passed.length} checks passed` : `All ${passed.length} checks passed`}</span> <ChevronDown size={16} aria-hidden /></summary>
          <ul className={styles.checks}>{passed.map(line)}</ul>
        </details>
      )}
    </>
  )
}

export { Panel } from '../../collection/bits'
/** A short title is set wide and a long one narrow, so that each fills its line and no word is broken. */
export function setWide(title: string): CSSProperties {
  const word = Math.max(0, ...title.split(/\s+/).map((w) => w.length))
  const by = (n: number, steps: [number, number][]) => steps.find(([most]) => n <= most)![1]
  return { fontStretch: `${Math.min(by(title.length, [[9, 125], [16, 112], [26, 96], [40, 82], [Infinity, 70]]), by(word, [[7, 125], [9, 108], [12, 88], [Infinity, 68]]))}%` }
}

export { FolderButton }

/** Chrome leaves out files whose names have broken characters. An ordinary folder picker shows them all. */
export function EveryFile({ onFiles, children }: { onFiles: (f: FileList) => void; children?: ReactNode }) {
  return <p className={styles.every}>{children ?? 'Sure a track is on there? Chrome hides files with odd characters in their names.'} <FolderButton className={styles.link} onFiles={onFiles}>Read every file</FolderButton></p>
}

export { copyText } from '../../shared/share'
