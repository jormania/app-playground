import type { ReactNode } from 'react'
import type { Thing } from '../lib/notion'
import { KIND_GROUPS, kindGroupOf, type KindGroup } from '../lib/library'
import styles from './finding.module.css'

/**
 * The pieces the Forest and Forage share. They are two ways into the same
 * collection — the Forest lists and narrows what you kept and matches your
 * words; Forage finds what you only half remember, by meaning as well as
 * words — so they use one search box, one vocabulary of kinds, one empty
 * state and one results layout, and each offers a way across to the other.
 */

export { styles as findingStyles }

/** The Forest's chosen layout. Forage's results follow it, so a thing looks
 *  the same whichever way you found it. */
export const MODE_KEY = 'silva:forest-mode'

/** One short line under the header saying what this screen is for. */
export function Lede({ children }: { children: ReactNode }) {
  return <p className={styles.lede}>{children}</p>
}

export interface SearchFieldProps {
  value: string
  onChange: (value: string) => void
  label: string
  placeholder: string
  disabled?: boolean
}

export function SearchField({ value, onChange, label, placeholder, disabled }: SearchFieldProps) {
  return (
    <label className={styles.searchWrap}>
      <span className={styles.visuallyHidden}>{label}</span>
      <input
        type="search"
        className={styles.search}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        enterKeyHint="search"
        disabled={disabled}
      />
    </label>
  )
}

/** How many things fall in each kind group, `all` included. */
export function groupCounts(things: Thing[]): Map<KindGroup, number> {
  const counts = new Map<KindGroup, number>([['all', things.length]])
  for (const thing of things) {
    const group = kindGroupOf(thing)
    counts.set(group, (counts.get(group) ?? 0) + 1)
  }
  return counts
}

/** The kind chips: Everything, then only the groups that hold something. */
export function KindChips({ counts, value, onChange }: {
  counts: Map<KindGroup, number>
  value: KindGroup
  onChange: (group: KindGroup) => void
}) {
  const groups = KIND_GROUPS.filter((g) => g.value === 'all' || (counts.get(g.value) ?? 0) > 0 || g.value === value)
  return (
    <div className={styles.chips} role="group" aria-label="Kind">
      {groups.map((g) => (
        <button
          key={g.value}
          type="button"
          className={styles.chip}
          aria-pressed={value === g.value}
          onClick={() => onChange(g.value)}
        >
          {g.label}
          <span className={styles.count}>{counts.get(g.value) ?? 0}</span>
        </button>
      ))}
    </div>
  )
}

export function EmptyState({ title, children, action }: {
  title: string
  children?: ReactNode
  action?: { label: string; onClick: () => void }
}) {
  return (
    <div className={styles.emptyState}>
      <p className={styles.emptyTitle}>{title}</p>
      {children && <p className={styles.emptyText}>{children}</p>}
      {action && (
        <button type="button" className={styles.textLink} onClick={action.onClick}>{action.label}</button>
      )}
    </div>
  )
}
