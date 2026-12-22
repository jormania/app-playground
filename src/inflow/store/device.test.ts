// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { memoryStore } from '../../shared/kvStore'
import { buildDevice, restoreDevice } from './device'
import { DeviceRepo } from './repo'
import { loadSettings, saveSettings } from './settings'
import { buildDemo } from '../data/demo'

beforeEach(() => localStorage.clear())

describe('InFlow in the Cabinet’s backup of every app', () => {
  it('has nothing to give without data of your own', async () => {
    expect(await buildDevice(memoryStore())).toBeNull()
  })
  it('goes out and comes back, keeping this phone’s token out of it', async () => {
    const demo = buildDemo('2026-12-22')
    const mine = { ...demo, records: [{ ...demo.records[0], id: 'r-mine', demo: undefined }], costs: [] }
    const from = memoryStore()
    await new DeviceRepo(from).replaceAll(mine)
    saveSettings({ ...loadSettings(), notionToken: 'ntn_secret', mode: 'device' })
    const file = await buildDevice(from)
    expect(file?.data.records).toHaveLength(1)
    expect(JSON.stringify(file)).not.toContain('ntn_secret')
    localStorage.clear()
    saveSettings({ ...loadSettings(), notionToken: 'ntn_here' })
    const to = memoryStore()
    await restoreDevice(file!, to)
    expect((await new DeviceRepo(to).load()).records.map((r) => r.id)).toEqual(['r-mine'])
    expect(loadSettings()).toMatchObject({ notionToken: 'ntn_here', mode: 'device', workspace: 'mine' })
  })
})
