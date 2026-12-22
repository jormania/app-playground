import { useEffect, useState } from 'react'

function toTop() {
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo?.({ top: 0, behavior: still ? 'auto' : 'smooth' })
}

/** Minimal hash router: `#/`, `#/charter`, `#/settings`. (Full react-router arrives in M3 when
 *  Today/Tracker/Weekly each need a route.) */
export function useHashRoute() {
  const read = () => window.location.hash.replace(/^#/, '') || '/'
  const [route, setRoute] = useState(read)

  useEffect(() => {
    const onChange = () => setRoute(read())
    window.addEventListener('hashchange', onChange)
    // The reminders service worker can't set an open tab's location.hash directly (no window
    // access from a worker), so a notification tap posts the target route instead.
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'sol-odyssey:navigate' && typeof e.data.hash === 'string') {
        window.location.hash = e.data.hash
      }
    }
    navigator.serviceWorker?.addEventListener('message', onMessage)
    return () => {
      window.removeEventListener('hashchange', onChange)
      navigator.serviceWorker?.removeEventListener('message', onMessage)
    }
  }, [])

  /** Tapping the tab you are already on goes back to its top. */
  const navigate = (to: string) => {
    if (read() !== to) window.location.hash = to
    else toTop()
  }
  return { route, navigate }
}
