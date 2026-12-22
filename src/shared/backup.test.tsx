// @vitest-environment happy-dom
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createBackup } from './backup'
import { useBackup } from './useBackup'

const backup = createBackup({
  app: 'demo',
  title: 'Demo',
  includes: (key) => key.startsWith('demo:') && key !== 'demo:key',
  check: (v) => v['demo:n'] === undefined || typeof v['demo:n'] === 'number',
})
const fill = () => {
  localStorage.setItem('demo:n', '7')
  localStorage.setItem('demo:plain', 'not json')
  localStorage.setItem('demo:key', '"sk-ant-secret"')
  localStorage.setItem('other', 'x')
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('createBackup', () => {
  it('writes the app’s own data and never a key it leaves out', () => {
    fill()
    const text = JSON.stringify(backup.build())
    expect(JSON.parse(text).data).toEqual({ 'demo:n': '7', 'demo:plain': 'not json' })
    expect(text).not.toContain('sk-ant')
  })

  it('puts it back exactly, clears what the backup didn’t have, and leaves the rest alone', () => {
    fill()
    const r = backup.parse(JSON.stringify(backup.build()))
    localStorage.setItem('demo:n', '99')
    localStorage.setItem('demo:later', '1')
    if (!r.ok) throw new Error(r.error)
    expect(backup.restore(r.file)).toBe(true)
    expect(localStorage.getItem('demo:n')).toBe('7')
    expect(localStorage.getItem('demo:plain')).toBe('not json')
    expect(localStorage.getItem('demo:later')).toBeNull()
    expect(localStorage.getItem('demo:key')).toBe('"sk-ant-secret"')
    expect(localStorage.getItem('other')).toBe('x')
  })

  it('refuses another app’s file, a newer one, a damaged one, and keys slipped in', () => {
    const file = { app: 'demo', version: 1, exportedAt: '2026-12-22T10:00:00Z', data: { 'demo:n': '7' } }
    const parse = (over: object) => backup.parse(JSON.stringify({ ...file, ...over }))
    expect(backup.parse('nonsense').ok).toBe(false)
    expect(parse({ app: 'other' }).ok).toBe(false)
    expect(parse({ version: 2 }).ok).toBe(false)
    expect(parse({ data: {} }).ok).toBe(false)
    expect(parse({ data: { 'demo:n': '"seven"' } }).ok).toBe(false)
    const r = parse({ data: { 'demo:n': '7', 'demo:key': '"theirs"', other: 'y' } })
    expect(r.ok && r.file.data).toEqual({ 'demo:n': '7' })
  })

  it('goes back to what was there when a backup doesn’t fit', () => {
    fill()
    const real = localStorage
    // A store that is full for one value: everything else goes through.
    const full = new Proxy(real, {
      get: (t, k) => {
        if (k === 'setItem') return (key: string, value: string) => {
          if (value === 'too big') throw new DOMException('full', 'QuotaExceededError')
          t.setItem(key, value)
        }
        const v = Reflect.get(t, k)
        return typeof v === 'function' ? v.bind(t) : v
      },
    })
    vi.stubGlobal('localStorage', full)
    expect(backup.restore({ app: 'demo', version: 1, exportedAt: '', data: { 'demo:a': '1', 'demo:n': 'too big' } })).toBe(false)
    vi.unstubAllGlobals()
    expect(localStorage.getItem('demo:n')).toBe('7')
    expect(localStorage.getItem('demo:a')).toBeNull()
  })
})

describe('useBackup', () => {
  function Screen({ reload }: { reload: () => void }) {
    const b = useBackup(backup, { reload })
    return (
      <>
        <input {...b.input} />
        {b.note && <p role="status">{b.note}</p>}
        {b.pendingFrom && <button onClick={b.confirm}>Replace with {b.pendingFrom}</button>}
      </>
    )
  }

  it('replaces nothing until told to, then reloads', async () => {
    const reload = vi.fn()
    localStorage.setItem('demo:n', '1')
    render(<Screen reload={reload} />)
    const input = screen.getByLabelText('Backup file')
    const give = (text: string) => fireEvent.change(input, { target: { files: [new File([text], 'b.json')] } })
    give('{}')
    expect((await screen.findByRole('status')).textContent).toMatch(/isn’t a Demo backup/)
    give(JSON.stringify({ app: 'demo', version: 1, exportedAt: '2026-12-22T10:00:00Z', data: { 'demo:n': '7' } }))
    const yes = await screen.findByRole('button', { name: 'Replace with 22 December 2026' })
    expect(localStorage.getItem('demo:n')).toBe('1')
    fireEvent.click(yes)
    expect(localStorage.getItem('demo:n')).toBe('7')
    expect(reload).toHaveBeenCalledOnce()
  })
})
