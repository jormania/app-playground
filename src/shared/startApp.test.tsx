// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act } from '@testing-library/react'
import type { ReactNode } from 'react'
import { startApp } from './startApp'

const register = vi.fn()
const loom = { app: 'Loom', page: '/loom-react.html', worker: '/loom-sw.js' }
const root = () => document.getElementById('root')!
const start = (...args: Parameters<typeof startApp>) => act(async () => { startApp(...args) })
const load = () => act(async () => { window.dispatchEvent(new Event('load')) })

// Listeners added to window outlive a test, so each test's are taken off again.
let added: Array<[string, EventListenerOrEventListenerObject]>
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  document.body.innerHTML = '<div id="root"></div>'
  register.mockReset().mockResolvedValue({})
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register } })
  added = []
  const add = window.addEventListener.bind(window)
  vi.spyOn(window, 'addEventListener').mockImplementation(((type: string, fn: EventListenerOrEventListenerObject, o?: AddEventListenerOptions) => {
    added.push([type, fn])
    add(type, fn, o)
  }) as typeof window.addEventListener)
})
afterEach(() => {
  for (const [type, fn] of added) window.removeEventListener(type, fn)
  Reflect.deleteProperty(navigator, 'serviceWorker')
  vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); localStorage.clear()
})

describe('startApp', () => {
  it('draws the app, and nothing registers under vite dev', async () => {
    vi.stubEnv('PROD', false)
    await start(loom, <p>threads</p>)
    await load()
    expect(root().textContent).toContain('threads')
    expect(register).not.toHaveBeenCalled()
  })

  it('in production, registers the worker on its own page only, then calls onWorker', async () => {
    vi.stubEnv('PROD', true)
    const onWorker = vi.fn()
    await start({ ...loom, onWorker }, <p>threads</p>)
    expect(register).not.toHaveBeenCalled()
    await load()
    expect(register).toHaveBeenCalledExactlyOnceWith('/loom-sw.js', { scope: '/loom-react.html' })
    expect(onWorker).toHaveBeenCalledOnce()
  })

  it('leaves only the legacy Touch Grass worker unscoped', async () => {
    vi.stubEnv('PROD', true)
    await start({ app: 'Touch Grass', page: '/touch-grass-react.html', worker: '/sw.js' }, <p>grass</p>)
    await load()
    expect(register).toHaveBeenCalledExactlyOnceWith('/sw.js', undefined)
  })

  it('carries on when the browser refuses the worker', async () => {
    vi.stubEnv('PROD', true)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    register.mockRejectedValue(new Error('no'))
    const onWorker = vi.fn()
    await start({ ...loom, onWorker }, <p>threads</p>)
    await load()
    expect(onWorker).not.toHaveBeenCalled()
    expect(root().textContent).toContain('threads')
  })

  it('notes the install under the page’s file name, as the Cabinet reads it', async () => {
    await start(loom, <p>threads</p>)
    await act(async () => { window.dispatchEvent(new Event('appinstalled')) })
    expect(localStorage.getItem('installed:loom-react.html')).toBe('1')
  })

  it('shows the crash screen when the app fails, or the app’s own one', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = (): never => { throw new Error('no') }
    await start(loom, <Broken />)
    expect(root().textContent).toContain('Loom stopped working')

    document.body.innerHTML = '<div id="root"></div>'
    const Own = ({ children }: { children: ReactNode }) => <section data-own>{children}</section>
    await start({ ...loom, boundary: Own }, <p>words</p>)
    expect(document.querySelector('[data-own]')?.textContent).toBe('words')
  })

  it('waits for what the first drawing needs, and draws anyway if that fails', async () => {
    let fail = (_: Error) => {}
    await start({ ...loom, ready: new Promise((_, no) => { fail = no }) }, <p>threads</p>)
    expect(root().textContent).toBe('')
    await act(async () => { fail(new Error('offline')) })
    expect(root().textContent).toContain('threads')
  })
})
