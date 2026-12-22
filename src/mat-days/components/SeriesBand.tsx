import type { SeriesDef } from '../domain/types'
import type { Pace } from '../lib/series'
import { cx } from '../../ds/lib/cx'
import { BreathLine } from './BreathLine'
import { YoursTag } from './ui'
import s from '../screens/screens.module.css'

const fmt = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/**
 * Where a series run stands: its breath line, drawn as far as you've practised, the
 * days done, when it started and the pace. The same band heads the series page
 * and Today's "Your next practice"; on Today it also names the series, which the
 * series page already has as its title, and shows the Today message: never a
 * count of misses, only "Practised today" or an invitation. The series page keeps
 * the honest calendar count.
 */
export function SeriesBand({ def, done, skipped, started, pace, name = false }: {
  def: SeriesDef
  done: Map<number, string>
  /** Days skipped by choice: settled, so the pace counts them, but left faint on the line. */
  skipped: Map<number, string>
  started?: string
  pace?: Pace | null
  name?: boolean
}) {
  const unit = def.unit.toLowerCase()
  const count = done.size >= def.length ? 'Every practice done' : `${done.size} of ${def.length} ${unit}s done`
  return (
    <div className={s.journeyTop}>
      {name && <span className={cx(s.journeyName, s.titleTag)}>{def.name}{def.kind === 'custom' && <YoursTag kind="series" />}</span>}
      <BreathLine def={def} done={done} skipped={skipped} />
      <div className={s.journeyLine}>
        <span className={s.journeyKicker}>{count}</span>
        {pace && done.size + skipped.size < def.length && <span className={s.pacePill}>{name ? pace.today : pace.label}</span>}
      </div>
      {started && <span className={s.journeyStarted}>Started {fmt(started)}{skipped.size ? ` · ${skipped.size} skipped` : ''}</span>}
    </div>
  )
}
