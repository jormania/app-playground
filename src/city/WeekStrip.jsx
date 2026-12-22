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
 * `days`: `[{ date, count, marks, title, plan }]`, in whole weeks. `marks` is one class name per
 * mark drawn (up to three), so an app can tell its marks apart; `mark` is the app's own shape;
 * `plan` rings a day you have something planned on, in Wanderlist's colour. An empty day is shown,
 * since a quiet Tuesday is an answer, but there is nowhere to go from it.
 */
export function WeekStrip({ days, mark, label, locale = 'en-GB', active = null, onPick }) {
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
    <nav className={`week-strip week-strip--${mark}`} aria-label={label} ref={ref}>
      {weeks.map((week, w) => (
        <div key={week[0].date} className="week-strip__week">
          {w === page && at >= 0 && <span className="week-strip__here" style={{ translate: `${(at % 7) * 100}% 0` }} aria-hidden="true" />}
          {week.map(({ date, count, marks = [], title, plan, level = marks.length }, i) => (
            <button
              key={date}
              type="button"
              className={`week-strip__day week-strip__day--${level}${w === 0 && i === 0 ? ' week-strip__day--today' : ''}${plan ? ' week-strip__day--plan' : ''}`}
              disabled={count === 0 && !plan}
              aria-current={date === active ? 'date' : undefined}
              onClick={() => onPick(date)}
              title={title}
              aria-label={`${weekday(date, locale)} ${Number(date.slice(8, 10))}${title ? `, ${title}` : ''}`}
            >
              <span className="week-strip__dow">{weekday(date, locale)}</span>
              <span className="week-strip__num">{Number(date.slice(8, 10))}</span>
              <span className="week-strip__dots" aria-hidden="true">
                {marks.slice(0, 3).map((m, n) => <i key={n} className={m || undefined} />)}
              </span>
            </button>
          ))}
        </div>
      ))}
    </nav>
  )
}
