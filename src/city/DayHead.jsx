import { entryHref, hrefTo, appOf } from './handoff.js'
import { words } from './words.js'

/**
 * A day's heading, and under it what the other two apps know about that day: what you have planned
 * (from Wanderlist), and how much more there is to look at, each a link that lands on the same day.
 *
 * `listed` holds the Wanderlist ids of what this day's list already has, listed or not: a plan that is
 * there isn't named here as well, unless you are going.
 *
 * `plans`: `[{ id, name, time, going }]`. `counts`: `{ radar: n, marquee: n }`.
 */
export function DayHead({ title, date, plans: all = [], listed, counts = {}, lang, context }) {
  const t = words(lang)
  const plans = listed?.size ? all.filter((p) => p.going || !listed.has(p.id)) : all
  const others = Object.entries(counts).filter(([, n]) => n > 0)
  return (
    <header className="ct-dayhead">
      <h2 className="ct-day">{title}</h2>
      {(plans.length > 0 || others.length > 0) && (
        <p className="ct-dayhead__more">
          {plans.map((p) => {
            const text = `${p.going ? t('going') : t('planned')}: ${p.time ? `${p.time} ` : ''}${p.name}`
            const href = entryHref(p.id) ?? hrefTo('wanderlist', { day: date })
            return <a key={p.id ?? p.name} className={`ct-to ct-to--wanderlist${p.going ? ' ct-to--going' : ''}`} href={href}><i aria-hidden="true" /><span>{text}</span></a>
          })}
          {others.map(([app, n]) => <a key={app} className={`ct-to ct-to--${app}`} href={hrefTo(app, { ...context, day: date })}><i aria-hidden="true" /><span>{t('inApp', { n, app: appOf(app).name })}</span></a>)}
        </p>
      )}
    </header>
  )
}

/** The same search, in the other two: under the search box, or in place of an empty list. */
export function Elsewhere({ counts = {}, context, lang }) {
  const t = words(lang)
  const there = Object.entries(counts).filter(([, n]) => n > 0)
  if (!there.length) return null
  return (
    <p className="ct-elsewhere">
      {t('alsoIn')} {there.map(([app, n]) => <a key={app} className={`ct-to ct-to--${app}`} href={hrefTo(app, context)}><i aria-hidden="true" /><span>{appOf(app).name} {n}</span></a>)}
    </p>
  )
}
