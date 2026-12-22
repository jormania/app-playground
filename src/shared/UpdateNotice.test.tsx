// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UpdateNotice } from './UpdateNotice'
import { AppLinks } from './AppLinks'
import { useBusy } from './busy'

function Busy({ on }: { on: boolean }) { useBusy(on); return null }
const page = (src: string) => new Response(`<script type="module" crossorigin src="${src}"></script>`)

let entry: HTMLScriptElement
beforeEach(() => {
  // Added inert: jsdom must not try to load it.
  document.head.insertAdjacentHTML('beforeend', '<script type="module" src="/assets/app-old.js"></script>')
  entry = document.head.querySelector('script[src="/assets/app-old.js"]')!
})
afterEach(() => { cleanup(); entry.remove(); vi.unstubAllGlobals(); document.documentElement.lang = '' })

const show = async (ui: React.ReactNode) => { const r = render(ui); await act(async () => { await new Promise((done) => setTimeout(done, 0)) }); return r }

describe('UpdateNotice', () => {
  it('says nothing while the page on the site is this one, or can’t be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => page('/assets/app-old.js')))
    await show(<UpdateNotice enabled />)
    expect(screen.queryByRole('status')).toBeNull()
    cleanup()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    await show(<UpdateNotice enabled />)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('offers a reload once a newer build is there, and can be put away', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => page('/assets/app-new.js')))
    await show(<UpdateNotice enabled />)
    expect(screen.getByRole('status').textContent).toContain('A newer version is ready.')
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button')[1])
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('waits while something is running', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => page('/assets/app-new.js')))
    const { rerender } = await show(<><Busy on /><UpdateNotice enabled /></>)
    expect(screen.queryByRole('status')).toBeNull()
    rerender(<><Busy on={false} /><UpdateNotice enabled /></>)
    expect(screen.getByRole('status')).toBeTruthy()
  })

  it('speaks the page’s language', async () => {
    document.documentElement.lang = 'ro'
    vi.stubGlobal('fetch', vi.fn(async () => page('/assets/app-new.js')))
    await show(<UpdateNotice enabled />)
    expect(screen.getByRole('status').textContent).toContain('versiune mai nouă')
  })
})

describe('AppLinks', () => {
  it('leads to the guide and back to the Cabinet, in the app’s language', () => {
    render(<AppLinks guide="/x-guide.html" language="ro" />)
    expect(screen.getByRole('link', { name: 'Ghid' }).getAttribute('target')).toBe('_blank')
    expect(screen.getByRole('link', { name: 'Toate aplicațiile' }).getAttribute('href')).toBe('/cabinet.html')
  })
  it('stays in the app for a guide inside it, and leaves out one that isn’t there', () => {
    render(<AppLinks guide="#/manual" />)
    expect(screen.getByRole('link', { name: 'Guide' }).getAttribute('target')).toBeNull()
    cleanup()
    render(<AppLinks />)
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })
})
