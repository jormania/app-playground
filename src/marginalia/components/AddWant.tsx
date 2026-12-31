import { Check, Plus } from 'lucide-react'
import { useLibrary } from '../app/state'
import type { Want } from '../domain'
import { wantIt } from '../lib/wants'
import styles from '../styles'

/** To the list itself, wherever you are. */
export function seeList() {
  const to = () => document.getElementById('to-find')?.scrollIntoView?.({ block: 'start' })
  if (location.hash === '#/next/find') return to()
  location.hash = '#/next/find'
  setTimeout(to, 200)
}
/** On every book the app names that you don't have: one press puts it on your books to find, and another takes it off. */
export function AddWant({ w }: { w: Pick<Want, 'title' | 'author'> & Partial<Want> }) {
  const { lib, want, unwant, toast } = useLibrary()
  const on = wantIt(lib, w)
  return (
    <button type="button" className={`${styles.small} ${styles.addWant}`} aria-pressed={!!on} aria-label={on ? `Added: ${w.title} is on your books to find` : `Add ${w.title} to your books to find`} onClick={() => { if (on) return unwant(on); want(w); toast({ message: `${w.title} is on your books to find`, actionLabel: 'See the list', onAction: seeList }) }}>
      {on ? <><Check size={15} aria-hidden /> Added</> : <><Plus size={15} aria-hidden /> Add</>}
    </button>
  )
}
