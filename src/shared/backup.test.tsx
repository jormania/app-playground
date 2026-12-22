// @vitest-environment happy-dom
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createBackup } from './backup'
import { BackupPanel } from './BackupPanel'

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

describe('BackupPanel', () => {
  const give = (text: string) => fireEvent.change(screen.getByLabelText('Restore a backup', { selector: 'input' }), { target: { files: [new File([text], 'b.json')] } })
  const file = JSON.stringify({ app: 'demo', version: 1, exportedAt: '2026-12-22T10:00:00Z', data: { 'demo:n': '7' } })

  it('replaces nothing until told to, then reloads', async () => {
    const reload = vi.fn()
    localStorage.setItem('demo:n', '1')
    render(<BackupPanel source={backup.source(reload)} what="your numbers" without="your API key" />)
    expect(screen.getByText('Kept only on this device: your numbers. A backup is one file to put somewhere safe. Not in it: your API key.')).toBeTruthy()
    await screen.findByText('No backup saved yet.')
    give('{}')
    await screen.findByText('That file isn’t a Demo backup.')
    give(file)
    await screen.findByText('Replace what is on this device with the backup from 22 December 2026?')
    expect(localStorage.getItem('demo:n')).toBe('1')
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }))
    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(localStorage.getItem('demo:n')).toBe('7')
  })

  it('leaves everything alone on Cancel', async () => {
    localStorage.setItem('demo:n', '1')
    render(<BackupPanel source={backup.source(vi.fn())} what="your numbers" />)
    give(file)
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(localStorage.getItem('demo:n')).toBe('1')
    expect(screen.getByRole('button', { name: 'Save a backup' })).toBeTruthy()
  })

  it('remembers the day it was saved, outside the backup itself', async () => {
    localStorage.setItem('demo:n', '1')
    localStorage.setItem('backup:last:demo', '"2026-12-20T10:00:00Z"')
    render(<BackupPanel source={backup.source()} what="your numbers" />)
    await screen.findByText('Last saved on 20 December 2026.')
    expect(JSON.stringify(backup.build())).not.toContain('backup:last')
  })

  it('asks to add, for an app that only adds, and speaks Romanian', async () => {
    const source = { ...backup.source(), adds: true, restore: () => ({ ok: true as const, message: 'Gata.' }) }
    render(<BackupPanel source={source} what="notele" language="ro" />)
    fireEvent.change(screen.getByLabelText('Restaurează o copie', { selector: 'input' }), { target: { files: [new File([file], 'b.json')] } })
    fireEvent.click(await screen.findByRole('button', { name: 'Adaugă' }))
    await screen.findByText('Gata.')
  })
})
