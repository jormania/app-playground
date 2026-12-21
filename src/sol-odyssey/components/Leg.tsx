import { LEGS, legFor } from '../content/voyage'
import { WeekFigure } from './WeekFigure'

/** One week and its job, beside its figure. */
export function Leg({ week }: { week: number }) {
  const leg = legFor(week)
  return (
    <div className="so-leg">
      <WeekFigure week={leg.week} />
      <div>
        <p className="so-label" style={{ margin: 0 }}>Week {leg.week}</p>
        <h4>
          {leg.name}. {leg.job}.
        </h4>
        <p>{leg.line}</p>
      </div>
    </div>
  )
}

/** All six, with the one you're in marked. */
export function Legs({ day }: { day: number }) {
  const now = day >= 1 && day <= 42 ? Math.ceil(day / 7) : 0
  return (
    <ol className="so-legs">
      {LEGS.map((l) => (
        <li key={l.week} data-past={day > l.week * 7 || undefined} aria-current={l.week === now ? 'step' : undefined}>
          <Leg week={l.week} />
        </li>
      ))}
    </ol>
  )
}
