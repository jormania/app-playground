import { useState } from 'react'
import { useDiary } from '../app/state'
import { plural } from '../../shared/words'
import { longDay, dayOf, timeOf } from '../lib/days'
import { epWords, keyWords } from '../lib/names'
import type { Cell, Item } from '../lib/view'
import styles from '../styles'

const SAID: Record<Cell['state'], string> = { seen: 'watched', filled: 'watched, filled in', told: 'watched, date unknown', ticked: 'watched, date unknown', skipped: 'skipped', before: 'watched earlier', missing: 'not in your diary', unseen: 'not watched' }
/** Every season as a row of small lights, one an episode. Press one to see when, or to say what became of it. */
export function Seasons({ item: i }: { item: Item }) {
  const { mark, setViewing, dropViewing, asNoted } = useDiary()
  const [at, setAt] = useState<string | null>(null)
  /** A season you watched nothing of is one line, until you ask for its episodes. */
  const [shown, setShown] = useState<number[]>([])
  /** The app's reason: nothing of it was noted before this one. */
  const opens = (c: Cell) => !i.viewings.some((v) => v.by !== 'app' && v.season! > 0 && (v.season! - c.season || v.episode! - c.episode) < 0)
  const { toast } = useDiary()
  const notYet = (c: Cell) => c.state === 'missing' || c.state === 'unseen'
  const saw = (cells: Cell[], what: string) => {
    const keys = cells.filter(notYet).map((c) => c.key)
    mark(i.t.id, keys, 'seen')
    toast({ message: `${what} marked as watched`, actionLabel: 'Undo', onAction: () => mark(i.t.id, keys, null) })
  }
  const unseen = i.seasons.filter((s) => s.n > 0 && s.cells.every((c) => c.state === 'unseen'))
  const cell = i.seasons.flatMap((s) => s.cells).find((c) => c.key === at)
  return (
    <div className={styles.seasons}>
      {unseen.length > 1 && <p className={styles.quiet}>Seen the earlier seasons too? <button type="button" className={styles.link} onClick={() => saw(unseen.flatMap((s) => s.cells), plural(unseen.length, 'season'))}>Mark all {unseen.length} as watched</button></p>}
      {i.seasons.map((s) => (
        <div key={s.n} className={styles.season} data-shut={(unseen.includes(s) && !shown.includes(s.n)) || undefined}>
          <h3>{s.n === 0 ? 'Specials' : `Season ${s.n}`}{unseen.includes(s) && <small>{plural(s.cells.length, 'episode')}</small>}{s.n > 0 && s.cells.every((c) => c.state === 'before') && <small>watched earlier, no dates</small>}{s.n > 0 && s.cells.some(notYet) && <button type="button" className={styles.link} aria-label={`Mark season ${s.n} as watched`} onClick={() => saw(s.cells, `Season ${s.n}`)}>Mark as watched</button>}{unseen.includes(s) && <button type="button" className={styles.link} aria-expanded={shown.includes(s.n)} aria-label={`Episodes of season ${s.n}`} onClick={() => setShown(shown.includes(s.n) ? shown.filter((n) => n !== s.n) : [...shown, s.n])}>{shown.includes(s.n) ? 'Hide' : 'Show'}</button>}</h3>
          {unseen.includes(s) && !shown.includes(s.n) ? null : <div className={styles.eps}>{s.cells.map((c) => <button key={c.key} type="button" data-state={c.state} data-again={c.viewings.length > 1 || undefined} aria-current={at === c.key || undefined} aria-expanded={at === c.key} aria-label={`${epWords(c.season, c.episode)}, ${SAID[c.state]}`} title={c.viewings[0]?.name} onClick={() => setAt(at === c.key ? null : c.key)}>{c.episode}</button>)}</div>}
        </div>
      ))}
      {cell && (
        <div className={styles.cellSays} role="status">
          <p><b>{epWords(cell.season, cell.episode)}{cell.viewings[0]?.name && `, ${cell.viewings[0].name}`}</b></p>
          {cell.viewings.map((v) => (v.by === 'app'
            ? <p key={v.id}>Filled in, because you watched {opens(cell) ? 'the next ones' : 'the episodes around it'}. It has the date of the next one, {longDay(dayOf(v.at))} {dayOf(v.at).slice(0, 4)}. <button type="button" className={styles.link} onClick={() => dropViewing(v)}>I skipped it</button></p>
            : <p key={v.id}>{v.about && 'Around '}{longDay(dayOf(v.at))} {dayOf(v.at).slice(0, 4)}{timeOf(v.at) && `, ${timeOf(v.at)}`}{v.where && `, ${v.where}`}. {v.by === 'hand' ? <button type="button" className={styles.link} onClick={() => dropViewing(v)}>Remove</button> : <button type="button" className={styles.link} onClick={() => setViewing(v.id, { out: true })}>I didn’t watch this</button>}
              {v.was && <> It was logged as {keyWords(v.was)}, which didn’t fit. <button type="button" className={styles.link} onClick={() => asNoted(v)}>It really was {keyWords(v.was)}</button></>}</p>))}
          {!cell.viewings.length && <>
            <p>{{ before: 'You started later in the season, so this one counts as watched, without a date.', missing: 'Not in your diary.', unseen: 'Not watched.', told: 'You said you watched it. It has no date, so it isn’t in the calendar.', ticked: 'Marked as watched in Stremio, without a date.', skipped: 'You said you skipped it.', seen: '', filled: '' }[cell.state]}</p>
            <div className={styles.actions}>{cell.state === 'told' || cell.state === 'skipped' ? <button type="button" className={styles.small} onClick={() => mark(i.t.id, [cell.key], null)}>Undo</button> : <>{notYet(cell) && <button type="button" className={styles.small} onClick={() => mark(i.t.id, [cell.key], 'seen')}>Mark as watched</button>}{cell.state !== 'unseen' && <button type="button" className={styles.small} onClick={() => mark(i.t.id, [cell.key], 'skipped')}>I didn’t watch it</button>}</>}</div>
          </>}
        </div>
      )}
    </div>
  )
}
/** A season or several in little, without those you watched nothing of: only to be looked at. */
export const Strip = ({ item: i }: { item: Item }) => <span className={styles.strip} aria-hidden="true">{i.seasons.filter((s) => s.n > 0 && s.cells.some((c) => c.state !== 'unseen')).map((s) => <span key={s.n}>{s.cells.map((c) => <i key={c.key} data-state={c.state} />)}</span>)}</span>
