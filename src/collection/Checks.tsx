import type { ReactNode } from 'react'
import { Check, ChevronDown, ClipboardCopy, HelpCircle, Minus, TriangleAlert } from 'lucide-react'
import { Leds, Panel } from './bits'
import type { Check as OneCheck, State, Work } from './checks'
import { useLook } from './look'

/** A dot and a word: filled where something is wrong, hollow where only you can say. */
export const Sticker = ({ state, children }: { state: 'bad' | 'look'; children: ReactNode }) => <span className={useLook().sticker} data-state={state}>{children}</span>

const ICON: Record<State, typeof Check> = { ok: Check, bad: TriangleAlert, look: HelpCircle, unknown: Minus }
const SAID: Record<State, string> = { ok: 'Fine', bad: 'Wrong', look: 'Have a look', unknown: 'Not checked' }

export type CheckRow = OneCheck & { fine?: boolean; /** Said under it, when it has just been looked at again. */ after?: string }
/** The checklist: every question with its answer. What needs you has room and comes first; what passed is counted, and opens to one line each. */
export function Checklist<T extends CheckRow>({ checks, action }: { checks: T[]; action?: (c: T) => ReactNode }) {
  const styles = useLook()
  const line = (c: T) => {
    const state: State = c.fine ? 'ok' : c.state
    const Icon = ICON[state]
    return (
      <li key={c.id} data-state={state}>
        <span className={styles.mark} role="img" aria-label={c.fine ? 'Marked fine' : SAID[state]}><Icon size={14} strokeWidth={2.4} aria-hidden /></span>
        <span className={styles.what}><b>{c.label}</b> <span>{c.detail}{c.fine && '. You said it’s fine.'}</span>{c.after && <span className={styles.again} role="status">{c.after}</span>}</span>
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

export interface Found { id: string; n: number; state: 'bad' | 'look'; name: string; what: string }
/** On the front page: what was found, counted. Each number leads to the ones it counts. */
export function NeedsALook({ found, go, children }: { found: Found[]; go: (id: string) => void; children?: ReactNode }) {
  const styles = useLook()
  return (
    <Panel title="Needs a look" icon={TriangleAlert} tone="needs" id="look">
      <ul className={styles.counts}>
        {found.map((f) => <li key={f.id}><button type="button" onClick={() => go(f.id)}><strong>{f.n}</strong><Sticker state={f.state}>{f.name}</Sticker><small>{f.what}</small></button></li>)}
      </ul>
      {children}
    </Panel>
  )
}

export interface Station { to: string; label: string; n: number; /** Something only you can settle. */ needs?: boolean; /** Leads nowhere while it is empty. */ last?: boolean }
/** Where the jobs are, from found to done. `to` is the id of the section it leads to. */
export function Stations({ of }: { of: Station[] }) {
  const go = (id: string) => document.getElementById(id)?.closest('section')?.scrollIntoView({ behavior: matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  return (
    <ol className={useLook().path_} aria-label="Where the jobs are">
      {of.map((s) => <li key={s.to} data-needs={(s.needs && !!s.n) || undefined} data-empty={!s.n || undefined}><button type="button" disabled={!s.n && s.last} onClick={() => go(s.to)}><b>{s.n}</b><span>{s.label}</span></button></li>)}
    </ol>
  )
}
/** The skill is at it, as its own file says. */
export function Working({ work, sign }: { work: Work; sign: ReactNode }) {
  return <div className={useLook().notice} role="status">{sign} <span>The skill is working: {work.done} of {work.total} {work.total === 1 ? 'job' : 'jobs'} done.</span><Leds part={work.total ? work.done / work.total : 0} /></div>
}
/** The one button that hands it all over, and what to do then. */
export function HandOver({ copy, children, after }: { copy: () => void; children: ReactNode; after?: ReactNode }) {
  const styles = useLook()
  return (
    <div className={styles.handover}>
      <button type="button" className={styles.main} onClick={copy}><ClipboardCopy size={18} aria-hidden /> Copy for the skill</button>
      <p className={styles.quiet}>{children}</p>
      {after}
    </div>
  )
}
