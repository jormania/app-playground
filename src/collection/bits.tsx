import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { ArrowLeft, ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Search, type LucideIcon } from 'lucide-react'
import { ConfirmModal } from '../ds'
import type { OpenQuestion } from '../shared/useConfirm'
import { useLook } from './look'

/**
 * One matter, one section: never a box, held together by the air round it and the size of its name. `tone`: `needs` where
 * something waits for you, `main` for the one that is the point of the page.
 */
export function Panel({ title, icon: Icon, count, side, tone, id, children, className }: { title: ReactNode; icon?: LucideIcon; count?: number; side?: ReactNode; tone?: 'needs' | 'main'; id?: string; children?: ReactNode; className?: string }) {
  const styles = useLook()
  const own = useId()
  const label = id ?? own
  return (
    <section className={[styles.panel, className].filter(Boolean).join(' ')} data-tone={tone} aria-labelledby={label}>
      <header>{Icon && <i><Icon size={18} strokeWidth={2} aria-hidden /></i>}<h2 id={label}>{title}</h2>{!!count && <span className={styles.count}>{count}</span>}{side}</header>
      {children}
    </section>
  )
}

/** What most people don't need at first, one press away. It says what it holds. */
export function More({ words, less = 'Show less', children }: { words: string; less?: string; children: ReactNode }) {
  const styles = useLook()
  const [open, setOpen] = useState(false)
  const id = useId()
  return <div className={styles.more}><button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><ChevronDown size={18} aria-hidden /> {open ? less : words}</button>{open && <div id={id}>{children}</div>}</div>
}
/** A list that starts with its first few. Two more than that aren't worth a press, unless `spare` says otherwise: 0 where it is to stay in one row. */
export function FirstFew<T>({ of, first, spare = 2, children, what }: { of: readonly T[]; first: number; spare?: number; children: (some: readonly T[]) => ReactNode; what?: string }) {
  const styles = useLook()
  const [all, setAll] = useState(false)
  const foot = useRef<HTMLParagraphElement>(null)
  // A long list folds up above the button, and would leave you somewhere below it.
  const fewer = () => {
    flushSync(() => setAll(false))
    const at = foot.current?.getBoundingClientRect()
    if (at && (at.top < 80 || at.bottom > innerHeight - 90)) foot.current!.scrollIntoView?.({ block: 'center', behavior: 'instant' })
  }
  const long = of.length > first + spare
  return <>{children(long && !all ? of.slice(0, first) : of)}{long && <p ref={foot} className={styles.few}><button type="button" className={styles.link} aria-expanded={all} onClick={() => (all ? fewer() : setAll(true))}>{all ? 'Show fewer' : `Show all ${of.length}${what ? ` ${what}` : ''}`}</button></p>}</>
}

/**
 * A row of lights: how far something is, or how many there are. `from`: how far it was before, turned down, so what was
 * gained stands out. `then`: how many more come after it, turned down too. `mine`: the first of them are your own hand's, in its colour. `tone` as in Levels.tsx.
 */
export function Leds({ part, from = 0, then = 0, mine = 0, tone }: { part: number; from?: number; then?: number; mine?: number; tone?: 'second' | 'third' | 'needs' }) {
  const lit = (a: number, b: number) => ({ clipPath: `inset(0 ${(100 - Math.min(1, b) * 100).toFixed(1)}% 0 ${(a * 100).toFixed(1)}%)` })
  return <span className={useLook().leds} data-tone={tone}>{from > 0 && <span data-was="" style={lit(0, from)} />}<span style={lit(from, part)} />{then > 0 && <span data-was="" style={lit(part, part + then)} />}{mine > 0 && <span data-mine="" style={lit(0, mine)} />}</span>
}

export function Back({ onClick }: { onClick: () => void }) {
  return <button type="button" className={useLook().back} onClick={onClick}><ArrowLeft size={18} aria-hidden /> Back</button>
}
export interface Beside { at: number; of: number; before?: string; after?: string }
/** What has the arrow keys for itself. */
const KEYS = 'input, textarea, select, [contenteditable="true"], [role="slider"], [role="radiogroup"], [role="grid"]'
/** On the page of one thing: the way back, and its neighbours in the list you came from, which the left and right arrows lead to as well. `what` is "album", "book". */
export function PageHead({ back, beside, step, what }: { back: () => void; beside: Beside | null; step: (id: string) => void; what: string }) {
  const styles = useLook()
  const latest = useRef({ beside, step })
  latest.current = { beside, step }
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.target as Element | null)?.closest?.(KEYS) || document.querySelector('[role="dialog"], [role="alertdialog"]')) return
      const { beside: b, step: to } = latest.current
      const id = e.key === 'ArrowLeft' ? b?.before : e.key === 'ArrowRight' ? b?.after : undefined
      if (id) { e.preventDefault(); to(id) }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
  return (
    <div className={styles.beside}>
      <Back onClick={back} />
      {beside && beside.of > 1 && (
        <nav aria-label={`${what[0].toUpperCase()}${what.slice(1)}s beside this one`}>
          <button type="button" className={styles.icon} aria-label={`The ${what} before`} title={`The ${what} before`} disabled={!beside.before} onClick={() => step(beside.before!)}><ChevronLeft size={22} aria-hidden /></button>
          <span>{beside.at} of {beside.of}</span>
          <button type="button" className={styles.icon} aria-label={`The next ${what}`} title={`The next ${what}`} disabled={!beside.after} onClick={() => step(beside.after!)}><ChevronRight size={22} aria-hidden /></button>
        </nav>
      )}
    </div>
  )
}

/** How a list is shown, as pictures at the end of the line that says what was found. */
export function ShowAs<T extends string>({ ways, value, set }: { ways: readonly { id: T; name: string; icon: LucideIcon }[]; value: T; set: (v: T) => void }) {
  const styles = useLook()
  return <>{ways.map(({ id, name, icon: Icon }) => <button key={id} type="button" className={styles.icon} aria-label={name} title={name} aria-pressed={value === id} onClick={() => set(id)}><Icon size={18} aria-hidden /></button>)}</>
}

/** Two sides of one page, under its name: the one you're on, and the other a press away. */
/** `fresh`: the half that has something you haven't seen, with a dot on it. */
export function Halves<T extends string>({ of, at, turn, label, fresh }: { of: readonly { id: T; name: string }[]; at: T; turn: (id: T) => void; label: string; fresh?: T }) {
  return <div className={useLook().halves} role="group" aria-label={label}>{of.map(({ id, name }) => <button key={id} type="button" aria-pressed={at === id} data-fresh={fresh === id || undefined} aria-label={fresh === id ? `${name}, not seen yet` : undefined} onClick={() => { if (at !== id) turn(id) }}>{name}</button>)}</div>
}

/** The question you come with, on the front page. The answer is the list, searched. */
export function SearchFor({ words, search }: { words: string; search: (q: string) => void }) {
  const styles = useLook()
  const [q, setQ] = useState('')
  return (
    <form className={styles.search} role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) search(q.trim()) }}>
      <Search size={18} aria-hidden />
      <input type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={words} aria-label={words} autoComplete="off" />
      {q.trim() && <button type="submit" aria-label="Search"><ArrowRight size={20} aria-hidden /></button>}
    </form>
  )
}

export const Ask = ({ question: q }: { question: OpenQuestion | null }) => <ConfirmModal isOpen={!!q} title={q?.title ?? ''} message={q?.message ?? ''} confirmText={q?.yes} cancelText={q?.no ?? 'Cancel'} variant={q?.danger ? 'danger' : 'primary'} onConfirm={() => q?.answer(true)} onCancel={() => q?.answer(false)} />
