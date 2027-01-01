import type { ReactNode } from 'react'
import { useLook } from './look'

export type Told = readonly [name: string, says: ReactNode]
/** What is known of a thing, each under its name. What there is nothing to say of isn't there. */
export function Particulars({ of }: { of: readonly (Told | false | null | undefined)[] }) {
  const styles = useLook()
  const there = of.filter((t): t is Told => !!t && !!t[1])
  return there.length ? <dl className={styles.particulars}>{there.map(([name, says]) => <div key={name}><dt>{name}</dt><dd>{says}</dd></div>)}</dl> : null
}
/**
 * The head of the page of an album, a book or a title, in one order in all three: its picture, what it is called, by whom and
 * when, how it stands with you, and the one thing you most likely came to do; then what is known of it, and what else you can do.
 * A record out of its sleeve and a book on its stand fill a phone's width, so the words come under them. A poster doesn't: `beside`.
 */
export function Entry({ picture, name, by, state, act, beside, children }: { picture: ReactNode; /** The heading. */ name: ReactNode; by?: ReactNode; state?: ReactNode; act?: ReactNode; beside?: boolean; children?: ReactNode }) {
  const styles = useLook()
  return (
    <header className={styles.entry} data-beside={beside || undefined}>
      <div className={styles.entryPicture}>{picture}</div>
      <div className={styles.entryWords}>
        {name}
        {by && <div className={styles.entryBy}>{by}</div>}
        {state && <div className={styles.entryState}>{state}</div>}
        {act && <div className={styles.entryAct}>{act}</div>}
      </div>
      {children && <div className={styles.entryRest}>{children}</div>}
    </header>
  )
}
/** How many letters the widest line of a name needs, for the size of it beside a poster: its longest word, or more where there are many. */
export const widest = (name: string) => Math.max(4, ...name.split(/[\s-]+/).map((w) => w.length), Math.round(Math.sqrt(name.length) * 1.7))
