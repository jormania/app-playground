/** The weekday of a `YYYY-MM-DD` key, short, in the page's language. */
function weekday(key, locale) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(locale, { weekday: 'short' }).replace(/\.$/, '')
}

/**
 * The next seven days, today first: how full each one is, and the way there.
 *
 * `days`: `[{ date, count, marks, title }]`. `marks` is one class name per mark drawn (up to
 * three), so an app can tell its marks apart; `mark` is the app's own shape. An empty day is shown,
 * since a quiet Tuesday is an answer, but there is nowhere to go from it.
 */
export function WeekStrip({ days, mark, label, locale = 'en-GB', onPick }) {
  if (!days?.length) return null
  return (
    <nav className={`week-strip week-strip--${mark}`} aria-label={label}>
      {days.map(({ date, count, marks = [], title, level = marks.length }, i) => (
        <button
          key={date}
          type="button"
          className={`week-strip__day week-strip__day--${level}${i === 0 ? ' week-strip__day--today' : ''}`}
          disabled={count === 0}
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
    </nav>
  )
}
