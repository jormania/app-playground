import { useEffect, useState } from 'react'

/**
 * Has a newer build been deployed since this page loaded? Moving between screens never
 * reloads the page, so a phone tab left open ran old code for hours after fixes had shipped
 * (The Long Listen, 2026-10-09; every app since 2026-12-22). The app's own HTML is fetched
 * fresh and its entry script compared with the one running; that name carries a content
 * hash, so it differs only when this app changed. Production only.
 *
 * "Fresh" has to get past the app's service worker: `no-store` is left alone by the
 * hand-written ones, and the query misses the two that precache their page (Sol Odyssey,
 * Click Deck). `scripts/pwa-scope.test.js` holds every worker to it.
 */
const EVERY_MS = 5 * 60_000

/** The hashed entry script an HTML document loads, or null. */
export function entryScript(html: string): string | null {
  const m = /<script[^>]+type="module"[^>]+src="([^"]+)"/.exec(html) ?? /<script[^>]+src="([^"]+)"[^>]+type="module"/.exec(html)
  return m ? m[1] : null
}

/** Is someone mid-sentence somewhere? A reload would lose it. */
function typing(): boolean {
  return [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('textarea, input[type="text"], input[type="search"], input:not([type])')]
    .some((el) => el.value.trim() !== '')
}

/** Whether the page on the site loads another script than this one. False offline, or when it can't be told. */
export async function newerBuild(running: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetchImpl(`${window.location.pathname}?fresh`, { cache: 'no-store' })
    const latest = res.ok ? entryScript(await res.text()) : null
    return !!latest && latest !== running
  } catch {
    return false
  }
}

/**
 * Checked as the page opens, when it is put away and when it comes back, at most every few
 * minutes. True once a newer build is there. With `hidden`, one found while the page is out
 * of sight is loaded there and then: only for an app that loses nothing by it (The Long
 * Listen: everything is in IndexedDB and the route is in the address).
 */
export function useNewVersion({ hidden = false, enabled = import.meta.env.PROD }: { hidden?: boolean; enabled?: boolean } = {}): boolean {
  const [newer, setNewer] = useState(false)
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return undefined
    const running = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src')
    if (!running) return undefined
    let last = 0
    let found = false
    let here = true
    const act = () => {
      if (hidden && document.visibilityState === 'hidden' && !typing()) window.location.reload()
      else if (here) setNewer(true)
    }
    const check = () => {
      if (found) return act()
      if (Date.now() - last < EVERY_MS) return
      last = Date.now()
      void newerBuild(running).then((yes) => { if (yes) { found = true; act() } })
    }
    check()
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => { here = false; document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check) }
  }, [hidden, enabled])
  return newer
}

/**
 * Reload into the newer build. An app that keeps its page in the worker would be handed the
 * old one again, so the worker is brought up to date first, for a few seconds at most.
 */
export async function reloadFresh(): Promise<void> {
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) {
      const wait = new Promise<void>((done) => setTimeout(done, 4000))
      await Promise.race([reg.update(), wait])
      const next = reg.installing ?? reg.waiting
      if (next && next.state !== 'activated') {
        await Promise.race([new Promise<void>((done) => next.addEventListener('statechange', () => { if (next.state === 'activated' || next.state === 'redundant') done() })), wait])
      }
    }
  } catch { /* reload all the same */ }
  window.location.reload()
}
