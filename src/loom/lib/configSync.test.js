// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { snapshot, applySnapshot, remoteIsNewer, pullConfig, pushConfig, pushIfCurrent, onConfigChanged, setConfigPage, getConfigPage } from './configSync.js'
import { addRhythm, loadRhythms } from './rhythm.js'
import { addDraft } from './drafts.js'

beforeEach(() => localStorage.clear())

describe('configSync', () => {
  it('a settings write stamps the time and tells listeners', () => {
    const fn = vi.fn()
    const off = onConfigChanged(fn)
    addRhythm('Body', null)
    off()
    expect(fn).toHaveBeenCalled()
    expect(snapshot()).toMatchObject({ app: 'loom', rhythms: [{ skeinName: 'Body', days: null }] })
    expect(snapshot().savedAt).toMatch(/^\d{4}-/)
  })

  it('round-trips rhythms, drafts and skein order', () => {
    addRhythm('Body', [0, 2])
    addDraft({ name: 'Work', items: [{ title: 'x', dayIndex: 0 }] })
    localStorage.setItem('loom_view_prefs', JSON.stringify({ view: 'loom', skeinOrder: ['B', 'A'] }))
    const snap = snapshot()
    localStorage.clear()
    expect(applySnapshot(snap)).toBe(true)
    expect(loadRhythms()).toEqual([{ skeinName: 'Body', days: [0, 2] }])
    expect(JSON.parse(localStorage.getItem('loom_drafts'))[0].name).toBe('Work')
    expect(JSON.parse(localStorage.getItem('loom_view_prefs')).skeinOrder).toEqual(['B', 'A'])
  })

  it('the remote wins only when it is newer', () => {
    expect(remoteIsNewer({ savedAt: '2026-12-09T10:00:00Z' }, { savedAt: '2026-12-09T09:00:00Z' })).toBe(true)
    expect(remoteIsNewer({ savedAt: '2026-12-09T08:00:00Z' }, { savedAt: '2026-12-09T09:00:00Z' })).toBe(false)
    expect(remoteIsNewer({}, { savedAt: null })).toBe(false)
    expect(remoteIsNewer({ savedAt: '2026-12-09T08:00:00Z' }, { savedAt: null })).toBe(true)
  })

  it('pull applies a newer page; push writes JSON to the block', async () => {
    const remote = { app: 'loom', v: 1, savedAt: '2030-01-01T00:00:00Z', rhythms: [{ skeinName: 'Far', days: null }] }
    const client = {
      readConfigBlock: vi.fn(async () => ({ blockId: 'b1', text: JSON.stringify(remote) })),
      writeConfigBlock: vi.fn(async () => 'b1'),
    }
    expect(await pullConfig(client, 'p1')).toMatchObject({ blockId: 'b1', applied: true })
    expect(loadRhythms()).toEqual([{ skeinName: 'Far', days: null }])
    await pushConfig(client, 'p1', 'b1')
    const [page, block, text] = client.writeConfigBlock.mock.calls[0]
    expect([page, block]).toEqual(['p1', 'b1'])
    expect(JSON.parse(text).rhythms).toEqual([{ skeinName: 'Far', days: null }])
  })

  it('ignores a page that holds something else', async () => {
    const client = { readConfigBlock: vi.fn(async () => ({ blockId: 'b', text: 'not json' })) }
    expect(await pullConfig(client, 'p')).toMatchObject({ blockId: 'b', applied: false })
  })

  it('stores the page as a bare id', () => {
    setConfigPage('https://www.notion.so/Loom-settings-0798789cc792422b9cac6206bee0ff1d')
    expect(getConfigPage()).toBe('0798789cc792422b9cac6206bee0ff1d')
  })
})

describe('pushIfCurrent (final review: a stale device must not overwrite)', () => {
  beforeEach(() => { localStorage.clear() })
  it('pushes when the page is as this device last saw it', async () => {
    const write = vi.fn(async () => 'b')
    const client = { readConfigBlock: vi.fn(async () => ({ blockId: 'b', text: JSON.stringify({ app: 'loom', savedAt: '2026-12-01T00:00:00.000Z' }) })), writeConfigBlock: write }
    const r = await pushIfCurrent(client, 'p', '2026-12-01T00:00:00.000Z')
    expect(r.applied).toBe(false)
    expect(write).toHaveBeenCalled()
  })
  it('takes the page instead when another device wrote since', async () => {
    localStorage.setItem('loom_rhythm_skeins', JSON.stringify([{ skeinName: 'Old', days: null }]))
    const remote = { app: 'loom', savedAt: '2026-12-05T00:00:00.000Z', rhythms: [{ skeinName: 'New', days: null }] }
    const write = vi.fn()
    const client = { readConfigBlock: vi.fn(async () => ({ blockId: 'b', text: JSON.stringify(remote) })), writeConfigBlock: write }
    const r = await pushIfCurrent(client, 'p', '2026-12-01T00:00:00.000Z')
    expect(r.applied).toBe(true)
    expect(write).not.toHaveBeenCalled()
    expect(JSON.parse(localStorage.getItem('loom_rhythm_skeins'))[0].skeinName).toBe('New')
  })
})
