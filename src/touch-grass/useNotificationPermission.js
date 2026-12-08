import { useCallback, useEffect, useState } from 'react'

function read() {
  if (typeof Notification === 'undefined') return 'unsupported'
  return Notification.permission // 'default' | 'granted' | 'denied'
}

// The browser's notification permission, kept current: re-read on focus and,
// where the Permissions API reports changes, live. `request()` must be called
// from a real tap — browsers ignore (or quietly block) a prompt without one.
export function useNotificationPermission() {
  const [perm, setPerm] = useState(read)

  useEffect(() => {
    const refresh = () => setPerm(read())
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    let status = null
    try {
      navigator.permissions?.query({ name: 'notifications' })
        .then((s) => { status = s; s.onchange = refresh })
        .catch(() => {})
    } catch (_) {}
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
      if (status) status.onchange = null
    }
  }, [])

  const request = useCallback(async () => {
    if (typeof Notification === 'undefined') return 'unsupported'
    try { await Notification.requestPermission() } catch (_) {}
    const p = read()
    setPerm(p)
    return p
  }, [])

  return [perm, request]
}
