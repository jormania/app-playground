import { useEffect, useRef } from 'react'

/** The weekday of a `YYYY-MM-DD` key, short, in the page's language. */
function weekday(key, locale) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(locale, { weekday: 'short' }).replace(/\.$/, '')
}
const calm = () => { try { return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false } catch { return false } }

/**
 * The days ahead, a week at a time, today first: how full each one is, where in the list you are
 * (`active`, the outlined day, which moves as you scroll: useDays.js), and the way there. It turns
 * to the week the active day is in, and a sideways swipe looks further ahead.
 *
 * `days`: `[{ date, count, kept, parts, title, plan }]`, in whole weeks. Under each day is a bar as long as the
 * day is full, measured against the fullest day of its own week. `parts` (`[{ kind, n }]`) splits the
 * bar into what an app tells apart, each with its kind as a class. `plan` rings the day in Wanderlist's
 * colour: you have something on. An empty day is shown, since a quiet Tuesday is an answer, but there
 * is nowhere to go from it. `kept`, what is folded away there, draws no bar but can be gone to.
 */
/** Below this many, a day never looks full: one play in a week of nothing is not a busy day. */
const FULL = 4
/** The bar's length in per cent: never so short that it can't be seen. */
export const fullness = (count, most) => (count > 0 ? Math.max(18, Math.round((count / Math.max(most, FULL)) * 100)) : 0)

export function WeekStrip({ days, label, locale = 'en-GB', active = null, onPick }) {
  const ref = useRef(null)
  const at = days?.findIndex((d) => d.date === active) ?? -1
  const page = at < 0 ? 0 : Math.floor(at / 7)
  const first = useRef(true)
  useEffect(() => {
    const el = ref.current
    if (!el?.scrollTo || at < 0) return
    el.scrollTo({ left: page * el.clientWidth, behavior: first.current || calm() ? 'instant' : 'smooth' })
    first.current = false
  }, [page, at < 0]) // eslint-disable-line react-hooks/exhaustive-deps -- only when the week changes

  if (!days?.length) return null
  const weeks = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7))
  return (
    <nav className="week-strip" aria-label={label} ref={ref}>
      {weeks.map((week, w) => (
        <div key={week[0].date} className="week-strip__week">
          {w === page && at >= 0 && <span className="week-strip__here" style={{ translate: `${(at % 7) * 100}% 0` }} aria-hidden="true" />}
          {week.map(({ date, count, kept, parts, title, plan }, i) => (
            <button
              key={date}
              type="button"
              className={`week-strip__day${w === 0 && i === 0 ? ' week-strip__day--today' : ''}${plan ? ` week-strip__day--${plan}` : ''}`}
              disabled={count === 0 && !plan && !kept}
              aria-current={date === active ? 'date' : undefined}
              onClick={() => onPick(date)}
              title={title}
              aria-label={`${weekday(date, locale)} ${Number(date.slice(8, 10))}${title ? `, ${title}` : ''}`}
            >
              <span className="week-strip__dow">{weekday(date, locale)}</span>
              <span className="week-strip__num">{Number(date.slice(8, 10))}</span>
              <span className="week-strip__bar" aria-hidden="true">
                {count > 0 && <span style={{ width: `${fullness(count, Math.max(...week.map((d) => d.count)))}%` }}>
                  {(parts ?? [{ n: count }]).filter((p) => p.n > 0).map((p, n) => <i key={n} className={p.kind} style={{ flexGrow: p.n }} />)}
                </span>}
              </span>
            </button>
          ))}
        </div>
      ))}
    </nav>
  )
}
