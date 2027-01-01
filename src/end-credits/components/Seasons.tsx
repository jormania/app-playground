import { useState } from 'react'
import { useDiary } from '../app/state'
import { longDay, dayOf, timeOf } from '../lib/days'
import { epWords, keyWords } from '../lib/names'
import type { Cell, Item } from '../lib/view'
import styles from '../styles'

const SAID: Record<Cell['state'], string> = { seen: 'watched', filled: 'watched, filled in', told: 'watched, you said', skipped: 'skipped', before: 'before your diary', missing: 'not in the diary' }
/** Every season as a row of small lights, one an episode. Press one to see when, or to say what became of it. */
export function Seasons({ item: i }: { item: Item }) {
  const { mark, setViewing, dropViewing, asNoted } = useDiary()
  const [at, setAt] = useState<string | null>(null)
  /** The app's reason: nothing of it was noted before this one. */
  const opens = (c: Cell) => !i.viewings.some((v) => v.by !== 'app' && v.season! > 0 && (v.season! - c.season || v.episode! - c.episode) < 0)
  const cell = i.seasons.flatMap((s) => s.cells).find((c) => c.key === at)
  return (
    <div className={styles.seasons}>
      {i.seasons.map((s) => (
        <div key={s.n} className={styles.season}>
          <h3>{s.n === 0 ? 'Specials' : `Season ${s.n}`}{s.n > 0 && s.cells.every((c) => c.state === 'before') && <small>before your diary</small>}</h3>
          <div className={styles.eps}>{s.cells.map((c) => <button key={c.key} type="button" data-state={c.state} data-again={c.viewings.length > 1 || undefined} aria-current={at === c.key || undefined} aria-expanded={at === c.key} aria-label={`${epWords(c.season, c.episode)}, ${SAID[c.state]}`} title={c.viewings[0]?.name} onClick={() => setAt(at === c.key ? null : c.key)}>{c.episode}</button>)}</div>
        </div>
      ))}
      {cell && (
        <div className={styles.cellSays} role="status">
          <p><b>{epWords(cell.season, cell.episode)}{cell.viewings[0]?.name && `, ${cell.viewings[0].name}`}</b></p>
          {cell.viewings.map((v) => (v.by === 'app'
            ? <p key={v.id}>Nobody noted it. {opens(cell) ? 'It came out after your diary began, and you went on with the next ones' : 'You watched what comes before and after'}, so it has the day of the next one, {longDay(dayOf(v.at))} {dayOf(v.at).slice(0, 4)}. <button type="button" className={styles.link} onClick={() => dropViewing(v)}>I skipped it</button></p>
            : <p key={v.id}>{v.about && 'Around '}{longDay(dayOf(v.at))} {dayOf(v.at).slice(0, 4)}{timeOf(v.at) && `, ${timeOf(v.at)}`}{v.where && `, ${v.where}`}. {v.by === 'hand' ? <button type="button" className={styles.link} onClick={() => dropViewing(v)}>Take it out</button> : <button type="button" className={styles.link} onClick={() => setViewing(v.id, { out: true })}>I didn’t watch this</button>}
              {v.was && <> It was noted as {keyWords(v.was)}, which doesn’t fit. <button type="button" className={styles.link} onClick={() => asNoted(v)}>It was {keyWords(v.was)}</button></>}</p>))}
          {!cell.viewings.length && <>
            <p>{cell.state === 'before' ? 'It came out before the first one in your diary, so it counts as watched, without a day.' : cell.state === 'missing' ? 'It isn’t in the diary.' : cell.state === 'told' ? 'You said you watched it. It has no day, so it isn’t in the calendar.' : 'You said you skipped it.'}</p>
            <div className={styles.actions}>{cell.state === 'told' || cell.state === 'skipped' ? <button type="button" className={styles.small} onClick={() => mark(i.t.id, [cell.key], null)}>Take that back</button> : <button type="button" className={styles.small} onClick={() => mark(i.t.id, [cell.key], 'skipped')}>I didn’t watch it</button>}</div>
          </>}
        </div>
      )}
    </div>
  )
}
/** A season or several in little: only to be looked at. */
export const Strip = ({ item: i }: { item: Item }) => <span className={styles.strip} aria-hidden="true">{i.seasons.filter((s) => s.n > 0).map((s) => <span key={s.n}>{s.cells.map((c) => <i key={c.key} data-state={c.state} />)}</span>)}</span>
