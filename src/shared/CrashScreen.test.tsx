// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CrashScreen } from './CrashScreen'

const Broken = (): never => { throw new Error('no such thread') }

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); window.history.replaceState(null, '', '/') })

describe('CrashScreen', () => {
  it('draws the app untouched while nothing is wrong', () => {
    render(<CrashScreen app="Loom"><p>all well</p></CrashScreen>)
    expect(screen.getByText('all well')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('names the app, and copies the error without the query or hash', async () => {
    window.history.replaceState(null, '', '/loom-react.html?add=private#secret')
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { userAgent: 'S24', clipboard: { writeText } })
    render(<CrashScreen app="Loom"><Broken /></CrashScreen>)
    expect(screen.getByRole('heading', { name: 'Loom stopped working' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Copy details' }))
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy()
    const text = writeText.mock.calls[0][0] as string
    expect(text).toContain('no such thread')
    expect(text).toContain('Page: /loom-react.html\n')
    expect(text).toContain('Broken')
    expect(text).not.toMatch(/private|secret/)
  })

  it('opens the details to select by hand when the browser refuses to copy', async () => {
    vi.stubGlobal('navigator', { userAgent: 'S24', clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
    const { container } = render(<CrashScreen app="Loom"><Broken /></CrashScreen>)
    fireEvent.click(screen.getByRole('button', { name: 'Copy details' }))
    expect(await screen.findByText(/refused to copy/)).toBeTruthy()
    expect(container.querySelector('details')!.open).toBe(true)
  })
})

describe('every app has one', () => {
  const src = resolve(__dirname, '..')
  const entries = readdirSync(src, { withFileTypes: true }).filter((d) => d.isDirectory())
    .flatMap((d) => readdirSync(join(src, d.name)).filter((f) => /^main\.[jt]sx$/.test(f)).map((f) => `${d.name}/${f}`))

  it.each(entries)('%s', (file) => {
    // startApp draws it, or the app's own (Lexi5, Daily Stoic): startApp.test.tsx.
    expect(readFileSync(join(src, file), 'utf8')).toMatch(/^startApp\(\{/m)
  })
})
