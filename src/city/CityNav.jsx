import { CITY_APPS } from './apps.js'
import { handoffHash } from './handoff.js'
import { words } from './words.js'

/**
 * The three names, each with its own mark: at the foot of a phone's screen, where the thumb is, and
 * above the masthead on a wide one. Plain links in the same tab, since going from one to the next is
 * one errand and Back returns. `context` (the day in front of you, the kind you chose) goes along.
 * The name you are on takes you back to the top of its list.
 */
export function CityNav({ here, context, lang, onTop }) {
  const t = words(lang)
  const go = handoffHash(context)
  return (
    <nav className="ct-nav" aria-label={t('nav')}>
      {CITY_APPS.map((app) => {
        const body = <><i aria-hidden="true" />{app.name}</>
        const cls = `ct-nav__app ct-nav__app--${app.id}`
        return app.id === here
          ? <button key={app.id} type="button" className={cls} aria-current="page" title={t('top')} onClick={onTop}>{body}</button>
          : <a key={app.id} className={cls} href={app.href + go}>{body}</a>
      })}
    </nav>
  )
}
