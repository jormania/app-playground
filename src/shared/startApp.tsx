import { Fragment, StrictMode, type ComponentType, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { CrashScreen } from './CrashScreen'
import { UpdateNotice } from './UpdateNotice'
import { watchInstalled } from './installFlag'

/**
 * How every React app here starts: note the install for the Cabinet, register the app's own
 * service worker, and draw the app inside its crash screen. An entry keeps its CSS imports (their
 * order matters, so they stay where they can be read) and its own providers, and calls this once.
 *
 * It imports nothing from src/ds: the legacy apps start here too.
 */
export interface StartOptions {
  /** The name on the crash screen. */
  app: string
  /** The app's page, "/loom-react.html". It is also the worker's scope: all the apps share one
   *  origin, so a worker may never claim more than its own page. */
  page: string
  worker: string
  /** Once the worker is registered: re-arm periodic sync for someone who had opted in to reminders. */
  onWorker?: () => void
  /** Keep the crash screen dark whatever the phone is set to. */
  dark?: boolean
  /** An app's own crash screen in place of the shared one (Lexi5, Daily Stoic). */
  boundary?: ComponentType<{ children: ReactNode }>
  /** The first drawing waits for this; one that fails is drawn anyway. */
  ready?: Promise<unknown>
}

/** Touch Grass's worker predates the rule and holds the root for its static pages; no other may. */
const ROOT_WORKER = '/sw.js'

/** Production only: under `vite dev` a cache-first worker would serve the first copy of every
 *  unhashed file for ever. The app works without one, so a refusal is only noted. */
export function registerWorker({ page, worker, onWorker }: Pick<StartOptions, 'page' | 'worker' | 'onWorker'>): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(worker, worker === ROOT_WORKER ? undefined : { scope: page })
      .then(() => onWorker?.())
      .catch((err: unknown) => console.warn(`${worker} was not registered:`, err))
  })
}

export function startApp(options: StartOptions, children: ReactNode): void {
  const { app, page, dark, boundary: Boundary, ready } = options
  watchInstalled(page.slice(1))
  registerWorker(options)

  const root = createRoot(document.getElementById('root')!)
  const draw = () => root.render(
    <StrictMode>
      {Boundary
        ? <Fragment><Boundary>{children}</Boundary><UpdateNotice /></Fragment>
        : <CrashScreen app={app} dark={dark}>{children}</CrashScreen>}
    </StrictMode>,
  )
  if (ready) ready.then(draw, draw)
  else draw()
}
