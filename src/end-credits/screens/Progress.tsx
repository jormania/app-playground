import { useMemo, type ReactNode } from 'react'
import { dayWords, list, plural } from '../../shared/words'
import { useDiary } from '../app/state'
import { FirstFew, Halves } from '../components/bits'
import { Poster } from '../components/Poster'
import { Strip } from '../components/Seasons'
import { keyWords, epWords } from '../lib/names'
import { latestFirst, QUIET_DAYS, standing, type Item } from '../lib/view'
import styles from '../styles'

export const SIDES = [{ id: 'watching', name: 'Going on' }, { id: 'left', name: 'Left open' }, { id: 'dropped', name: 'Dropped' }, { id: 'missing', name: 'Missing' }, { id: 'done', name: 'Finished' }] as const
export type Side = (typeof SIDES)[number]['id']
export const asSide = (x: unknown): Side | null => SIDES.find((s) => s.id === x)?.id ?? null

const capital = (s: string) => s && s[0].toUpperCase() + s.slice(1)
/** One title with how far you are in it, and what you can say of it beside. */
function Row({ i, open, children }: { i: Item; open: (id: string) => void; children?: ReactNode }) {
  const { today } = useDiary()
  const left = i.t.left
  return (
    <li className={styles.row}>
      <button type="button" className={styles.rowMain} onClick={() => open(i.t.id)} data-title={i.t.id}>
        <Poster title={i.t} />
        <span>
          <b>{i.t.title}</b>
          <span>{standing(i)}{i.at && i.state !== 'seen' ? `, last ${epWords(i.at.season!, i.at.episode!)}` : ''}</span>
          <small>{i.last ? capital(dayWords(i.last, today)) : left ? `Stopped ${dayWords(left.at.slice(0, 10), today)}` : ''}{left && i.t.kind === 'series' && i.last && left.season !== undefined ? `. Stopped ${left.percent}% into ${epWords(left.season, left.episode!)}` : ''}</small>
          {i.seasons.length > 0 && <Strip item={i} />}
        </span>
      </button>
      {children && <div className={styles.rowActs}>{children}</div>}
    </li>
  )
}
const WORDS: Record<Side, [some: string, none: string]> = {
  watching: [`Series you watched in the last ${QUIET_DAYS} days, or said you’re still watching.`, 'No series on the go.'],
  left: [`Begun and not gone on with: series after ${QUIET_DAYS} quiet days, films you stopped part way. Trakt only remembers the last six months of those.`, 'Nothing left open.'],
  dropped: ['What you said you’re done with.', 'You haven’t dropped anything. You can say so under Left open.'],
  missing: ['You watched what comes before and after these, but not these, as far as the diary knows. Say which it was, and they’re settled on every device.', 'No gaps. Every series is there from the first episode you watched to the last.'],
  done: ['You came to the end of these, by Trakt’s count of the episodes.', 'No series finished yet.'],
}
/** How far you are in everything, and what became of what you didn't finish. */
export function Progress({ side, turn, open }: { side: Side; turn: (s: Side) => void; open: (id: string) => void }) {
  const { items, say, mark, toast } = useDiary()
  const of = useMemo(() => ({
    watching: items.filter((i) => i.t.kind === 'series' && i.state === 'watching'), left: items.filter((i) => i.state === 'left'), dropped: items.filter((i) => i.state === 'dropped'),
    missing: items.filter((i) => i.missing.length), done: items.filter((i) => i.t.kind === 'series' && i.state === 'seen'),
  }), [items])
  const shown = [...of[side]].sort((a, b) => latestFirst(a, b) || (b.t.left?.at ?? '').localeCompare(a.t.left?.at ?? ''))
  const settle = (i: Item, as: 'seen' | 'skipped') => {
    const keys = i.missing.map((c) => c.key)
    mark(i.t.id, keys, as)
    toast({ message: `${i.t.title}: ${keys.length === 1 ? keyWords(keys[0]) : `${keys.length} episodes`} ${as === 'seen' ? 'watched' : 'skipped'}`, actionLabel: 'Undo', onAction: () => mark(i.t.id, keys, null) })
  }
  const drop = (i: Item) => { say(i.t.id, { says: 'dropped' }); toast({ message: `${i.t.title} is dropped`, actionLabel: 'Undo', onAction: () => say(i.t.id, { says: i.t.mine.says }) }) }
  return (
    <>
      <h1 className={styles.title}>Progress</h1>
      <Halves of={SIDES.map((s) => ({ id: s.id, name: of[s.id].length ? `${s.name} ${of[s.id].length}` : s.name }))} at={side} turn={turn} label="Which" />
      <p className={styles.quiet}>{WORDS[side][shown.length ? 0 : 1]}</p>
      <FirstFew key={side} of={shown} first={20}>{(some) => <ul className={styles.rows}>{some.map((i) => (
        <Row key={i.t.id} i={i} open={open}>
          {side === 'missing' && <><p className={styles.warn}>{list(i.missing.slice(0, 8).map((c) => epWords(c.season, c.episode)))}{i.missing.length > 8 ? ` and ${i.missing.length - 8} more` : ''}</p>
            <button type="button" className={styles.small} onClick={() => settle(i, 'seen')}>I watched {i.missing.length === 1 ? 'it' : 'them'}</button><button type="button" className={styles.small} onClick={() => settle(i, 'skipped')}>I skipped {i.missing.length === 1 ? 'it' : 'them'}</button></>}
          {side === 'left' && <><button type="button" className={styles.small} onClick={() => drop(i)}>I’ve dropped it</button>{i.t.kind === 'series' && <button type="button" className={styles.small} onClick={() => say(i.t.id, { says: 'watching' })}>Still watching</button>}</>}
          {side === 'dropped' && <button type="button" className={styles.small} onClick={() => say(i.t.id, { says: undefined })}>Not dropped after all</button>}
        </Row>
      ))}</ul>}</FirstFew>
      {side === 'missing' && shown.length > 0 && <p className={styles.quiet} data-over="">{plural(of.missing.reduce((n, i) => n + i.missing.length, 0), 'episode')} in all. To say it for one at a time, open the series.</p>}
    </>
  )
}
