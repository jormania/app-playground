import { useRef } from 'react'
import { useSwipeAction } from '../shared/useSwipeAction'
import { CheckIcon, EyeIcon, PlusIcon } from './icons.jsx'

/**
 * The round button at the right edge of every card, in every app and every way of showing it: the
 * one "yes" there is. Keep it (+), kept (✓ in Wanderlist's colour, and the way there), watch for
 * tickets (the eye), attended (✓).
 */
const GLYPH = { keep: PlusIcon, kept: CheckIcon, watch: EyeIcon, done: CheckIcon }
export function Yes({ kind, on = false, href, label, onClick, disabled }) {
  const Icon = GLYPH[kind]
  const cls = `ct-yes ct-yes--${kind}${on ? ' ct-yes--on' : ''}`
  if (href) return <a className={cls} href={href} aria-label={label} title={label}><Icon /></a>
  return <button type="button" className={cls} aria-label={label} title={label} aria-pressed={kind === 'watch' || kind === 'done' ? on : undefined} onClick={onClick} disabled={disabled}><Icon /></button>
}

/**
 * One event, in any of the three apps. Each kind of information has a line, a colour and a weight of
 * its own, always the same one, so a list is read down a column and nothing is said twice:
 *
 *   when               price   the app's accent · the figure at the right edge, in ink
 *   name                       Alegreya, up to two lines; the page has all of it
 *   second                     the same name in another language, quiet, one line
 *   about                      quiet, up to two lines, where the app has something to say
 *   where                      muted
 *   facts                      its state, each in the colour of what it says
 *   extra               (yes)  whatever only one app has: Marquee's nights
 *
 * `compact` is the same on two short lines: `lead` (one or two short strings) in a column, name, then
 * `brief` with the price at the right edge again.
 * A tap anywhere opens it. `right` and `left` are what a swipe does, `{ label, run }`; right is always
 * the yes. `cover` is the picture on the left (Cover.jsx). `current` is the one open beside the list.
 */
export function Card({ id, title, second, when, about, where, facts, extra, price, yes, more, cover, current = false, lead, brief, compact = false, onOpen, swipe = true, right, left, className = '' }) {
  const { dx, revealing, bind } = useSwipeAction({ disabled: !swipe, onSwipeRight: right?.run, onSwipeLeft: left?.run })
  // The click a browser fires after a swipe's pointerup isn't a tap.
  const dragged = useRef(false)
  const open = () => { if (dragged.current) { dragged.current = false; return } onOpen?.() }
  const [first, under] = [].concat(lead ?? [])
  const name = (cls) => <button type="button" className="ct-open" onClick={open}><span className={cls}>{title}</span></button>
  return (
    <article id={id} className={`ct-card${current ? ' ct-card--current' : ''} ${className}`} aria-current={current ? 'true' : undefined}>
      {swipe && (
        <div className={`ct-behind${revealing ? ` ct-behind--${revealing}` : ''}`} aria-hidden="true">
          <span className="ct-behind__right">{right?.label}</span>
          <span className="ct-behind__left">{left?.label}</span>
        </div>
      )}
      <div
        className={compact ? 'ct-card__body ct-line' : 'ct-card__body ct-row'}
        {...(swipe ? {
          // `pan-y` only while the gesture is on: it tells the browser this element handles sideways
          // movement itself, which is what someone turning it off is asking it not to do.
          style: { touchAction: 'pan-y', transform: dx ? `translateX(${dx}px)` : undefined },
          // A drag that starts on a control is a tap on it; the name's button is the card itself.
          onPointerDown: (e) => { dragged.current = false; if (!e.target.closest('a, button:not(.ct-open)')) bind.onPointerDown(e) },
          onPointerMove: bind.onPointerMove,
          onPointerUp: (e) => { if (dx !== 0) dragged.current = true; bind.onPointerUp(e) },
          onPointerCancel: bind.onPointerCancel,
        } : {})}
      >
        {compact ? (
          <>
            <span className="ct-line__when">{first}{under && <small>{under}</small>}</span>
            <div className="ct-line__main">
              <h3>{name('ct-line__name')}</h3>
              <p className="ct-line__facts"><span>{brief}</span>{price && <b className="ct-price">{price}</b>}</p>
            </div>
            {yes}
          </>
        ) : (
          <>
            {cover}
            <div className="ct-row__text">
              {(when || price) && <p className="ct-when"><span>{when}</span>{price && <b className="ct-price">{price}</b>}</p>}
              <h3>{name('ct-name')}</h3>
              {second && <p className="ct-second">{second}</p>}
              {about && <p className="ct-about">{about}</p>}
              <div className="ct-row__foot">
                <div>
                  {where && <p className="ct-where">{where}</p>}
                  {facts && <p className="ct-facts">{facts}</p>}
                  {extra}
                </div>
                {more}
                {yes}
              </div>
            </div>
          </>
        )}
      </div>
    </article>
  )
}
