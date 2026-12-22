import { useEffect, useRef, useState } from 'react'

function toTop() {
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo?.({ top: 0, behavior: still ? 'auto' : 'smooth' })
}

/** Minimal hash router for Daily Stoic's screens (`#/`, `#/settings`, `#/stats`,
 *  `#/digest`, `#/dichotomy`, `#/passions`, `#/amorfati`, `#/memento`,
 *  `#/enchiridion`). A notification tap can also post a target route in via the
 *  service-worker message below. */
export function useHashRoute() {
  const read = () => window.location.hash.replace(/^#/, '') || '/'
  const [route, setRoute] = useState(read)

  // A page opens at its top, not as far down as the day had been scrolled; closing it
  // returns to where you were in the day.
  const dayAt = useRef(0)
  const shown = useRef(route)
  useEffect(() => {
    if (shown.current === route) return
    shown.current = route
    window.scrollTo?.({ top: route === '/' ? dayAt.current : 0 })
  }, [route])

  useEffect(() => {
    const onChange = () => setRoute(read())
    window.addEventListener('hashchange', onChange)
    // The reminders service worker can't set an open tab's location.hash directly (no window
    // access from a worker), so a notification tap posts the target route instead.
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'daily-stoic:navigate' && typeof e.data.hash === 'string') {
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
    if (read() === to) return toTop()
    if (read() === '/') dayAt.current = window.scrollY
    window.location.hash = to
  }
  return { route, navigate }
}
