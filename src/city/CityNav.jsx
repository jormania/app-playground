import { CITY_APPS } from './apps.js'

/** The three names at the top of each app, each with its own mark. Plain links in the same tab:
 *  going from one to the next is one errand, and Back returns. */
export function CityNav({ here, label = 'Your city apps', ...rest }) {
  return (
    <nav className="ct-nav" aria-label={label} {...rest}>
      {CITY_APPS.map((app) => (app.id === here
        ? <span key={app.id} className={`ct-nav__app ct-nav__app--${app.id}`} aria-current="page"><i aria-hidden="true" />{app.name}</span>
        : <a key={app.id} className={`ct-nav__app ct-nav__app--${app.id}`} href={app.href}><i aria-hidden="true" />{app.name}</a>))}
    </nav>
  )
}
