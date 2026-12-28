import { useId, type CSSProperties, type ReactNode } from 'react'
import { Check, ChevronDown, HelpCircle, Minus, TriangleAlert, type LucideIcon } from 'lucide-react'
import { ConfirmModal } from '../../ds'
import type { Trouble } from '../domain'
import type { Check as OneCheck, State } from '../lib/checks'
import { TROUBLE } from '../lib/checks'
import { useNotes } from '../app/state'
import styles from '../styles/ui.module.css'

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

/**
 * One matter, one panel. `tone`: `needs` where something waits for you, `main` for the one that is the point of the page.
 */
export function Panel({ title, icon: Icon, count, side, tone, id, children, className }: { title: ReactNode; icon?: LucideIcon; count?: number; side?: ReactNode; tone?: 'needs' | 'main'; id?: string; children?: ReactNode; className?: string }) {
  const own = useId()
  const label = id ?? own
  return (
    <section className={[styles.panel, className].filter(Boolean).join(' ')} data-tone={tone} aria-labelledby={label}>
      <header>{Icon && <i><Icon size={18} strokeWidth={2} aria-hidden /></i>}<h2 id={label}>{title}</h2>{!!count && <span className={styles.count}>{count}</span>}{side}</header>
      {children}
    </section>
  )
}
/** A short title is set wide and a long one narrow, so that each fills its line and no word is broken. */
export function setWide(title: string): CSSProperties {
  const word = Math.max(0, ...title.split(/\s+/).map((w) => w.length))
  const by = (n: number, steps: [number, number][]) => steps.find(([most]) => n <= most)![1]
  return { fontStretch: `${Math.min(by(title.length, [[9, 125], [16, 112], [26, 96], [40, 82], [Infinity, 70]]), by(word, [[7, 125], [9, 108], [12, 88], [Infinity, 68]]))}%` }
}

/** Files or folders by the browser's plain picker, where it can't be asked for a folder it remembers. */
export function FolderButton({ onFiles, onPick, className, children, disabled }: { onFiles: (f: FileList) => void; onPick?: () => void; className: string; children: ReactNode; disabled?: boolean }) {
  if (onPick) return <button type="button" className={className} disabled={disabled} onClick={onPick}>{children}</button>
  return (
    <label className={className} data-disabled={disabled || undefined}>
      {children}
      <input type="file" className={styles.hidden} disabled={disabled} multiple {...{ webkitdirectory: '' }} onChange={(e) => { const f = e.target.files; if (f?.length) onFiles(f); e.target.value = '' }} />
    </label>
  )
}

/** Chrome leaves out files whose names have broken characters. An ordinary folder picker shows them all. */
export function EveryFile({ onFiles, children }: { onFiles: (f: FileList) => void; children?: ReactNode }) {
  return <p className={styles.every}>{children ?? 'Sure a track is on there? Chrome hides files with odd characters in their names.'} <FolderButton className={styles.link} onFiles={onFiles}>Read every file</FolderButton></p>
}

export function Ask() {
  const { question: q } = useNotes()
  return <ConfirmModal isOpen={!!q} title={q?.title ?? ''} message={q?.message ?? ''} confirmText={q?.yes} cancelText={q?.no ?? 'Cancel'} variant={q?.danger ? 'danger' : 'primary'} onConfirm={() => q?.answer(true)} onCancel={() => q?.answer(false)} />
}
export async function copyText(text: string): Promise<boolean> { try { await navigator.clipboard.writeText(text); return true } catch { return false } }
