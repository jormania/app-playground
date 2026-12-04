import { useCallback, useId, useRef, useState } from 'react'
import { Modal } from '../../ds'
import { IconArrowUp, IconArrowDown, IconArrowRight, IconDownload, IconMore, IconQrCode } from './icons'
import { AppMark } from './marks'
import { hueStyle } from '../lib/appHue'
import { canInstallPwaHere, chromeIntentUrl, isAndroid, isIos, pwaLaunchIntentUrl } from '../lib/browserSupport'
import { recordOpened } from '../lib/storage'
import { formatRelativeTime } from '../lib/relativeTime'
import styles from './AppTile.module.css'

// installed: true when the browser has genuinely confirmed this app is
// installed — anything else (false, null, unsupported browser) is treated as
// "unknown", not "not installed". A confirmed real install from a Chromium
// user still reads as false sometimes (Chrome throttles
// getInstalledRelatedApps() to prevent it being used to fingerprint a
// device's installed apps), so a negative result here can't be trusted
// enough to show as an error — see CABINET.md.
//
// editing: while reordering, the stretched link is dropped (a tap should
// move a tile, not launch it) and the corner "details" button is swapped for
// up/down controls.
//
// Any non-`true` install status shows "Install" rather than "Launch" — same
// "never assert a negative" stance as the aria-label always used. On Android,
// beforeinstallprompt can only be captured by the page that owns the
// manifest, so Cabinet can't trigger a real install itself; the best it can
// do is make sure the tap lands in a browser that can install at all. Edge
// for Android (unlike its desktop build) doesn't support installing a PWA,
// so if that's the phone's default browser, route the tap through Chrome
// instead of silently opening a page the visitor can't act on.
//
// kind: "static" apps (the hand-authored legacy HTML ones) have no manifest
// and nothing to install — they just open as a plain page, so none of the
// above applies.
//
// On Android, a react-vite tap goes through pwaLaunchIntentUrl rather than a
// plain relative href — see the comment on that function in
// browserSupport.js for why a same-origin <a> can't hand off to an installed
// WebAPK on its own.
//
// Unconditionally — regardless of `installed` status, per CABINET.md. That
// intent is an OS-level ACTION_VIEW, so Android resolves it against
// everything that claims the URL; if no WebAPK does, S.browser_fallback_url
// just reopens the plain page, i.e. today's behaviour, so there's no real
// downside to trying it even when install detection says false or unknown.
// A prior revision gated this on installed === true instead, reasoning that
// a false negative was rare enough that a guaranteed "Open with" chooser
// (when nothing is actually installed) cost more than it was worth. In
// practice that gate meant a genuinely-installed app whose flag hadn't been
// set yet — e.g. added to the home screen but never opened standalone even
// once, since the flag itself is only set from inside a standalone launch —
// could never get that first standalone launch from the Cabinet at all: the
// tap just reopened a browser tab, every time, with no way to break the
// cycle. Reverted back to unconditional so a real install always gets found.
//
// Everything that isn't "icon + name + tap to launch" — description, last-
// opened stats, the QR code, whether the app is new or installed — lives
// behind the corner "details" button instead of on the tile itself, so a
// screenful of tiles stays a grid of icons rather than a list of cards.
//
// That includes the two corner dots the icon used to carry (new, and
// installed). A full grid of them read as noise rather than signal: fifteen
// tiles each with up to two 10px marks is a lot of pixels spent on facts that
// don't change what a tap does. Both survive where they're actually useful —
// "new" as the New badge in the detail sheet, and installed state in the
// action's own wording, which says Launch for an installed app and Install
// for one that isn't. That wording is also the stretched link's aria-label,
// so screen-reader users still get the install distinction on the grid
// itself; nothing needs an extra sr-only span to spell it out.
// "Touch Grass · Original": the family name and its dot are held together
// with no-break spaces, so a two-line name always wraps as "Touch Grass ·" /
// "Original" — never with a line starting "· ", and never splitting the
// family name differently from one sibling to the next.
function tileTitle(title) {
  const [family, ...rest] = title.split(' · ')
  if (!rest.length) return title
  return `${family.replace(/ /g, '\u00a0')}\u00a0· ${rest.join(' · ')}`
}

export function AppTile({ app, installed, isNew, openStats, editing, onMoveUp, onMoveDown, disableUp, disableDown }) {
  const isStatic = app.kind === 'static'
  const path = `/${app.file}`
  const needsChromeRedirect = !isStatic && !installed && !canInstallPwaHere()
  const href = needsChromeRedirect
    ? chromeIntentUrl(window.location.origin + path)
    : !isStatic && isAndroid()
      ? pwaLaunchIntentUrl(window.location.origin + path)
      : path
  // "Install" is only ever offered where a tap can actually lead to one. On
  // iOS nothing can (see isIos), so an uninstalled app there reads "Open" —
  // which is exactly what the tap does. An app already confirmed installed
  // still says "Launch" on iOS, since that flag comes from the app itself
  // having run standalone, which is real proof it was added to the home
  // screen.
  const canOfferInstall = !isStatic && !isIos()
  const actionLabel = installed ? 'Launch' : canOfferInstall ? 'Install' : 'Open'

  // Detail sheet: rendered lazily — the QR canvas only exists in the DOM once
  // the Modal actually opens (it returns null while closed).
  //
  // Drawn from a *callback ref*, not an effect keyed on `detailOpen`. Modal
  // mounts in two passes: on the commit where `open` flips true its own
  // isMounted is still false, so it returns null and the canvas isn't in the
  // tree yet — an effect keyed on detailOpen fires on exactly that commit,
  // sees a null ref, and never re-runs once the portal lands on the following
  // one. (Modal documents the same two-pass trap for its focus effect.) A
  // callback ref instead fires when the node genuinely attaches, whichever
  // commit that turns out to be.
  //
  // The `qrcode` library is ~23KB gzipped — dead weight on every Cabinet
  // load when the vast majority of taps just launch an app and never open a
  // detail sheet. Dynamically imported here so it's fetched only once a
  // sheet is actually opened, off Cabinet's critical startup path entirely.
  //
  // The QR lives behind a disclosure rather than in the sheet body: it's a
  // desktop-to-phone handoff, secondary to "what is this app and open it", and
  // a 200px white square directly under the action dominated a sheet whose
  // real content is a sentence of description. Collapsed by default, and
  // re-collapsed on close (below) so reopening never lands on it.
  //
  // The panel is conditionally rendered, not just hidden with CSS: that keeps
  // the dynamic import above genuinely lazy. Mounting a hidden canvas would
  // fetch qrcode on every sheet open, which is exactly what the lazy import
  // exists to avoid — now it's fetched only when someone asks for the QR.
  const [detailOpen, setDetailOpen] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const [qrUrl, setQrUrl] = useState(null)
  const qrPanelId = useId()

  // Descriptions run from one sentence to a long paragraph (InFlow's fills a
  // phone sheet on its own), so the sheet opens on the first few lines and
  // the rest is a tap away — the launch button stays near the top. The "More"
  // control only appears when the clamp actually hides something, measured
  // as the paragraph attaches rather than guessed from its length.
  const [descOpen, setDescOpen] = useState(false)
  const [descClamped, setDescClamped] = useState(false)
  const descId = useId()
  const measureDesc = useCallback((node) => {
    if (node) setDescClamped(node.scrollHeight > node.clientHeight + 1)
  }, [])

  function closeDetail() {
    setDetailOpen(false)
    setQrOpen(false)
    setDescOpen(false)
  }
  const drawQr = useCallback((canvas) => {
    if (!canvas) return
    // Ref callbacks must not return a value (React 19 reads a return as a
    // cleanup function), so the promise is deliberately not returned.
    import('../../shared/qrCode').then(({ appQrUrl, renderAppQr }) => {
      setQrUrl(appQrUrl(app.file))
      return renderAppQr(canvas, app.file)
    })
  }, [app.file])

  // Warms the browser's HTTP cache with the target document before the tap
  // even lands, so by the time it registers the page is often already
  // there — the single highest-leverage thing left for perceived launch
  // speed once the bundle itself is small. Fired at most once per tile:
  // hovering (or focusing, for keyboard users) is the earliest signal on
  // desktop, touchstart the earliest on mobile, both well before the actual
  // click/tap event.
  const prefetchedRef = useRef(false)
  function prefetch() {
    if (prefetchedRef.current || editing) return
    prefetchedRef.current = true
    const link = document.createElement('link')
    link.rel = 'prefetch'
    link.href = path
    document.head.appendChild(link)
  }

  const plateStyle = hueStyle(app.iconBg)

  return (
    <article className={editing ? `${styles.tile} ${styles.editing}` : styles.tile}>
      {/* Stretched-link pattern: makes the whole tile tappable (easier on
          mobile than a small button) while staying a real <a> for keyboard/
          screen-reader users. Sits behind everything in z-order; only the
          corner button below is raised above it so opening details doesn't
          also navigate away. Dropped entirely while reordering. */}
      {!editing && (
        <a
          className={styles.stretchedLink}
          href={href}
          onClick={() => recordOpened(app.file)}
          onPointerEnter={prefetch}
          onTouchStart={prefetch}
          onFocus={prefetch}
          aria-label={`${actionLabel} ${app.title}${needsChromeRedirect ? ' (opens in Chrome)' : ''}`}
        />
      )}

      {/* The plate is decoration: the link's aria-label already names the app,
          so the mark (an SVG, or a monogram letter) is hidden from assistive
          tech rather than read out as a stray glyph before every name. */}
      <div className={styles.plate} style={plateStyle} aria-hidden="true">
        <AppMark app={app} className={styles.mark} />
      </div>
      <div className={styles.title} title={app.title}>
        {tileTitle(app.title)}
      </div>

      {editing ? (
        <div className={styles.reorder}>
          {/* "earlier"/"later", not "up"/"down": in a multi-column grid a
              move by one position in the saved order often lands the tile
              sideways or on a different row, not literally above/below —
              "up"/"down" promised a direction the grid couldn't keep. */}
          <button type="button" className={styles.moveButton} aria-label="Move earlier" disabled={disableUp} onClick={onMoveUp}>
            <IconArrowUp />
          </button>
          <button type="button" className={styles.moveButton} aria-label="Move later" disabled={disableDown} onClick={onMoveDown}>
            <IconArrowDown />
          </button>
        </div>
      ) : (
        // Raised above the stretched link (see .moreButton) so tapping it
        // opens the detail sheet instead of also navigating.
        <button
          type="button"
          className={styles.moreButton}
          aria-label={`Details for ${app.title}`}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDetailOpen(true) }}
        >
          <IconMore />
        </button>
      )}

      {/* The Modal's own <h2> stays as the dialog's accessible name but is
          visually hidden (.sheet in AppTile.module.css): the head below
          already shows the name, beside the mark, and the sheet used to print
          it twice. */}
      <Modal open={detailOpen} onClose={closeDetail} title={app.title} className={styles.sheet}>
        <div className={styles.detailHead}>
          <div className={styles.detailPlate} style={plateStyle} aria-hidden="true">
            <AppMark app={app} className={styles.mark} />
          </div>
          <div className={styles.detailMeta}>
            <div className={styles.detailTitleRow}>
              <p className={styles.detailTitle}>{app.title}</p>
              {isNew && <span className={styles.badge}>New</span>}
            </div>
            {app.subtitle && <p className={styles.detailSubtitle}>{app.subtitle}</p>}
          </div>
        </div>

        {app.description && (
          <>
            <p
              id={descId}
              ref={descOpen ? undefined : measureDesc}
              className={descOpen ? styles.description : `${styles.description} ${styles.descriptionClamped}`}
            >
              {app.description}
            </p>
            {(descClamped || descOpen) && (
              <button
                type="button"
                className={styles.descToggle}
                aria-expanded={descOpen}
                aria-controls={descId}
                onClick={() => setDescOpen((open) => !open)}
              >
                {descOpen ? 'Less' : 'More'}
              </button>
            )}
          </>
        )}

        {/* Taps on this Cabinet's own tiles, on this device — not launches
            (a home-screen icon bypasses the Cabinet), so it's worded as such. */}
        {openStats?.last && (
          <p className={styles.lastOpened}>
            Opened from the Cabinet {formatRelativeTime(openStats.last)}
            {openStats.count > 1 ? ` · ${openStats.count} times` : ''}
          </p>
        )}

        {/* Sticky to the bottom of the sheet's scroll area, so the one thing
            to press stays in reach under a long description on a phone. */}
        <div className={styles.detailActionBar}>
          <a
            className={styles.detailAction}
            href={href}
            onClick={() => recordOpened(app.file)}
          >
            {actionLabel} {app.title}
            {canOfferInstall && !installed ? <IconDownload /> : <IconArrowRight />}
          </a>
        </div>

        <button
          type="button"
          className={styles.qrToggle}
          aria-expanded={qrOpen}
          aria-controls={qrPanelId}
          onClick={() => setQrOpen((open) => !open)}
        >
          <IconQrCode className={styles.qrToggleIcon} />
          <span className={styles.qrToggleLabel}>QR code &amp; link</span>
          <IconArrowDown
            className={qrOpen ? styles.qrChevronOpen : styles.qrChevron}
            aria-hidden="true"
          />
        </button>

        {qrOpen && (
          <div id={qrPanelId} className={styles.qrPanel}>
            <div className={styles.qrCanvasWrap}>
              <canvas ref={drawQr} width={200} height={200} />
            </div>
            <p className={styles.qrHint}>Scan to open on your phone</p>
            <p className={styles.qrUrl}>{qrUrl}</p>
          </div>
        )}
      </Modal>
    </article>
  )
}
