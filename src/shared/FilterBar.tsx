import { useId, useRef, useState, type ReactNode } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import styles from './filterBar.module.css'

/** One question with several answers: a genre, a quality. The empty value is no filter. */
export interface FilterChoice { key: string; label: string; value: string; options: readonly { value: string; label?: string; count?: number }[]; set: (v: string) => void; any?: string; on?: undefined }
/** One that is on or off. */
export interface FilterSwitch { key: string; label: string; on: boolean; set: (on: boolean) => void; value?: undefined }
/** One the app asks in its own way, a picker that searches a long list for instance. It says its answer itself. */
export interface FilterOwn { key: string; label: string; value: string; said: string; set: (v: string) => void; draw: ReactNode; on?: undefined }
export type FilterField = FilterChoice | FilterSwitch | FilterOwn
const isOwn = (f: FilterField): f is FilterOwn => 'draw' in f
const isSwitch = (f: FilterField): f is FilterSwitch => f.on !== undefined
const inUse = (f: FilterField) => (isSwitch(f) ? f.on : !!f.value)
/** A question with one possible answer is no question, unless it is the one already given. */
const worthAsking = (f: FilterField) => inUse(f) || isSwitch(f) || isOwn(f) || f.options.length > 1

/** The filters in use, each a button that takes it away. On its own for an app that has its own search and filters. */
export function Chosen({ fields, className }: { fields: readonly FilterField[]; className: string }) {
  return <>{fields.filter(inUse).map((f) => {
    const said = isSwitch(f) ? f.label : isOwn(f) ? f.said : (f.options.find((o) => o.value === f.value)?.label ?? f.value)
    return <button key={f.key} type="button" className={className} aria-label={isSwitch(f) ? `Remove the filter ${said}` : `Remove the filter ${f.label}: ${said}`} onClick={() => (isSwitch(f) ? f.set(false) : f.set(''))}>{said} <X size={14} aria-hidden /></button>
  })}</>
}

export interface FilterBarProps {
  search?: { value: string; set: (v: string) => void; label: string; placeholder?: string }
  /** The one choice made most often, as a row of words. Its first option is "all of them". */
  quick?: { label: string; value: string; options: readonly { value: string; label: string; count?: number }[]; set: (v: string) => void }
  /** Instead of `quick`, where the answers are too many for a row: one menu before the button. Its first option is "anything". */
  lead?: { label: string; value: string; /** Not what the page is about, only its one filter: as quiet as the order beside it. */ plain?: boolean; options: readonly { value: string; label: string }[]; set: (v: string) => void }
  /** Everything else, behind one button. */
  fields?: readonly FilterField[]
  sort?: { value: string; options: readonly { value: string; label: string }[]; set: (v: string) => void; label?: string }
  /** How the list is shown: the app's own buttons, at the end of the line that says what was found, or of the quick choice where nothing is said. */
  side?: ReactNode
  /** What was found, in words. */
  found?: ReactNode
  /** What can be done with what was found. */
  tools?: ReactNode
  /** Said by an app that keeps its search or its quick choice outside the bar, so *Clear all* still shows. */
  narrowed?: boolean
  /** Takes away the search, the quick choice and every filter. The order stays. Left out where `quick` is all there is: its first answer does that. */
  clear?: () => void
  /** The app's class: it sets the --fb- properties at the head of filterBar.module.css. */
  className?: string
}
/**
 * Search, filters and order above a list, the same way in every app that has a lot of them. On the screen: the search, the one
 * choice made most, and what is chosen now, each with a cross. The rest waits behind *Filters*.
 */
export function FilterBar({ search, quick, lead, fields = [], sort, side, found, tools, narrowed: outside, clear, className }: FilterBarProps) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLInputElement>(null)
  const asked = fields.filter(worthAsking)
  const used = asked.filter(inUse)
  const narrowed = outside || used.length > 0 || !!search?.value || (!!quick && quick.value !== quick.options[0]?.value) || (!!lead && lead.value !== lead.options[0]?.value)
  const row = asked.length > 0 || lead || sort
  const choice = quick && quick.options.length > 1
  const beside = !!choice && !!side && !found && !tools
  return (
    <div className={[styles.bar, className].filter(Boolean).join(' ')}>
      <div className={styles.top}>
        {search && (
          <div className={styles.search}>
            <Search size={18} aria-hidden />
            <input ref={box} type="search" value={search.value} onChange={(e) => search.set(e.target.value)} placeholder={search.placeholder} aria-label={search.label} autoComplete="off" enterKeyHint="search" />
            {search.value && <button type="button" aria-label="Clear the search" onClick={() => { search.set(''); box.current?.focus() }}><X size={18} aria-hidden /></button>}
          </div>
        )}
        {row && (
          <div className={styles.row}>
            {lead && <label className={lead.plain ? styles.sort : styles.lead}><span>{lead.label}</span><select value={lead.value} onChange={(e) => lead.set(e.target.value)}>{lead.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>}
            {asked.length > 0 && <button ref={button} type="button" className={styles.button} aria-expanded={open} aria-controls={`${id}panel`} onClick={() => setOpen(!open)}><SlidersHorizontal size={16} aria-hidden /> Filters{used.length > 0 && <b> {used.length}</b>}</button>}
            {sort && <label className={styles.sort}><span>{sort.label ?? 'Sort by'}</span><select value={sort.value} onChange={(e) => sort.set(e.target.value)}>{sort.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>}
          </div>
        )}
      </div>
      {open && asked.length > 0 && (
        <div className={styles.panel} id={`${id}panel`} role="group" aria-label="Filters" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); button.current?.focus() } }}>
          {asked.map((f) => (isSwitch(f)
            ? <button key={f.key} type="button" className={styles.switch} aria-pressed={f.on} onClick={() => f.set(!f.on)}>{f.label}</button>
            : isOwn(f) ? <div key={f.key} className={styles.own}>{f.draw}</div>
            : <label key={f.key} className={styles.choice} data-on={f.value ? '' : undefined}><span>{f.label}</span><select value={f.value} onChange={(e) => f.set(e.target.value)}><option value="">{f.any ?? 'Any'}</option>{f.options.map((o) => <option key={o.value} value={o.value}>{o.label ?? o.value}{o.count === undefined ? '' : ` (${o.count.toLocaleString('en-GB')})`}</option>)}</select></label>
          ))}
        </div>
      )}
      {choice && (
        <div className={beside ? styles.both : undefined}>
        <div className={styles.quick} role="group" aria-label={quick.label}>
          {quick.options.map((o) => <button key={o.value} type="button" aria-pressed={quick.value === o.value} onClick={() => quick.set(o.value)}>{o.label}{o.count !== undefined && <small> {o.count.toLocaleString('en-GB')}</small>}</button>)}
        </div>
        {beside && <div className={styles.side}>{side}</div>}
        </div>
      )}
      {(found || tools || (side && !beside) || used.length > 0 || (narrowed && clear)) && (
        <div className={styles.found}>
          {found && <p role="status">{found}</p>}
          <Chosen fields={used} className={styles.chip} />
          {narrowed && clear && <button type="button" className={styles.clear} onClick={clear}>Clear all</button>}
          {tools && <div className={styles.tools}>{tools}</div>}
          {side && !beside && <div className={styles.side}>{side}</div>}
        </div>
      )}
    </div>
  )
}
