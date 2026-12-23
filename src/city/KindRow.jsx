import { useEffect, useRef } from 'react'
import { KIND_ICON } from './icons.jsx'
import { showInRow } from './inRow.js'
import { words } from './words.js'

/** What kind of evening: one row of pills under the week, the same kinds in the same order in every
 *  app. `kinds` is `[{ kind, count }]` (kinds.js), `value` the ones chosen. One tap chooses only
 *  that one, and the same tap again brings everything back. */
export function KindRow({ kinds, value = [], onChange, lang }) {
  const t = words(lang)
  const ref = useRef(null)
  const chosen = value.join()
  useEffect(() => { showInRow(ref.current, '[aria-pressed="true"]') }, [chosen])
  const there = kinds.filter((k) => k.count > 0)
  const shown = [...there, ...value.filter((v) => !there.some((k) => k.kind === v)).map((kind) => ({ kind, count: 0 }))]
  if (shown.length < 2 && !value.length) return null
  return (
    <div className="ct-kinds" role="group" aria-label={t('kinds')} ref={ref}>
      <button type="button" className="ct-chip" aria-pressed={!value.length} onClick={() => onChange([])}>{t('allKinds')}</button>
      {shown.map(({ kind, count }) => {
        const Icon = KIND_ICON[kind]
        const on = value.includes(kind)
        return (
          <button key={kind} type="button" className="ct-chip" aria-pressed={on} onClick={() => onChange(on && value.length === 1 ? [] : [kind])}>
            {Icon && <Icon />}{t(kind)}<span className="ct-count" aria-hidden="true">{count}</span>
          </button>
        )
      })}
    </div>
  )
}

/** The places that have something of the chosen kind, under the kinds and quieter than them. Only once a
 *  kind is chosen, and only when there is a choice: a list of every venue is not something to scroll past.
 *  `places` is `[{ name, count }]`, `value` the chosen one; the same tap again lets it go. */
export function PlaceRow({ places, value = null, onChange, lang }) {
  const ref = useRef(null)
  useEffect(() => { showInRow(ref.current, '[aria-pressed="true"]') }, [value])
  return (
    <div className="ct-kinds ct-kinds--under" role="group" aria-label={words(lang)('where')} ref={ref}>
      {places.map(({ name, count }) => (
        <button key={name} type="button" className="ct-chip" aria-pressed={name === value} onClick={() => onChange(name === value ? null : name)}>
          {name}<span className="ct-count" aria-hidden="true">{count}</span>
        </button>
      ))}
    </div>
  )
}
