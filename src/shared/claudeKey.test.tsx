// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { ClaudePanel } from './ClaudePanel'
import { createUsageLedger } from './apiUsage'
import { claudeKey, saveClaudeKey, savedClaudeKey, setClaudeOn, testClaudeKey, useClaudeKey } from './claudeKey'
import { loadSettings, saveSettings } from '../long-listen/app/settings'
import { loadConfig, saveConfig } from '../fit-check/lib/config'
import { loadSilvaConfig, saveSilvaConfig } from '../silva/lib/settingsConfig'
import { loadSettings as loadSol, saveSettings as saveSol } from '../sol-odyssey/lib/settings'

const ledger = createUsageLedger({ app: 'demo', key: 'demo:usage', since: '2026-12-22', categories: [{ label: 'Key tests', ops: ['ping'] }] })
const answer = (status: number, message = '') => vi.fn(async () => new Response(JSON.stringify(status === 200 ? { usage: { input_tokens: 8 } } : { error: { message } }), { status })) as unknown as typeof fetch

beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('one key for every app', () => {
  it.each([
    ['daily-stoic:anthropic-key', 'sk-ant-old'],
    ['tg-react-apikey', 'sk-ant-old'],
    ['tg_api_key', 'sk-ant-old'],
    ['keypath:anthropicKey', '"sk-ant-old"'],
    ['lawofday:anthropicKey', '"sk-ant-old"'],
    ['long-listen:settings', '{"anthropicKey":"sk-ant-old","notionToken":"ntn_1"}'],
    ['fitCheck_config', '{"anthropicKey":"sk-ant-old"}'],
    ['silva_config', '{"anthropicKey":"sk-ant-old"}'],
    ['sol-odyssey:settings', '{"anthropicKey":"sk-ant-old"}'],
    ['whereItWent_config', '{"claudeApiKey":"sk-ant-old"}'],
  ])('takes over the one an app already had, from %s', (place, value) => {
    localStorage.setItem(place, value)
    expect(claudeKey('lexi5')).toBe('sk-ant-old')
    expect(localStorage.getItem('claude:key')).toBe('"sk-ant-old"')
  })

  it('prefers the asking app’s own when two differ', () => {
    localStorage.setItem('daily-stoic:anthropic-key', 'sk-ant-stoic')
    localStorage.setItem('lawofday:anthropicKey', '"sk-ant-law"')
    expect(claudeKey('law-of-the-day')).toBe('sk-ant-law')
  })

  it('removed is removed: no old copy brings it back, and nothing else in a config is touched', () => {
    localStorage.setItem('daily-stoic:anthropic-key', 'sk-ant-old')
    localStorage.setItem('long-listen:settings', '{"anthropicKey":"sk-ant-old","notionToken":"ntn_1"}')
    expect(savedClaudeKey()).toBe('sk-ant-old')
    saveClaudeKey('')
    expect(savedClaudeKey()).toBe('')
    expect(JSON.parse(localStorage.getItem('long-listen:settings')!)).toEqual({ anthropicKey: '', notionToken: 'ntn_1' })
    expect(JSON.stringify({ ...localStorage })).not.toContain('sk-ant')
  })

  it('is read into the apps’ settings and never written back with them', () => {
    saveClaudeKey('sk-ant-shared')
    expect([loadSettings().anthropicKey, loadConfig().anthropicKey, loadSilvaConfig().anthropicKey, loadSol().anthropicKey]).toEqual(Array(4).fill('sk-ant-shared'))
    saveSettings(loadSettings())
    saveConfig(loadConfig())
    saveSilvaConfig(loadSilvaConfig())
    saveSol({ userName: 'G' })
    for (const k of ['long-listen:settings', 'fitCheck_config', 'silva_config', 'sol-odyssey:settings']) expect(localStorage.getItem(k)).not.toContain('sk-ant')
    expect(loadSol()).toMatchObject({ userName: 'G', anthropicKey: 'sk-ant-shared' })
  })

  it('can be off in one app and on in the rest', () => {
    saveClaudeKey('sk-ant-shared')
    setClaudeOn('silva', false)
    expect([claudeKey('silva'), claudeKey('fit-check'), savedClaudeKey('silva')]).toEqual(['', 'sk-ant-shared', 'sk-ant-shared'])
    setClaudeOn('silva', true)
    expect(claudeKey('silva')).toBe('sk-ant-shared')
  })

  it('reaches a screen already open', () => {
    const Shown = () => <p>{useClaudeKey('silva') || 'none'}</p>
    render(<Shown />)
    expect(screen.getByText('none')).toBeTruthy()
    act(() => { saveClaudeKey('sk-ant-new') })
    expect(screen.getByText('sk-ant-new')).toBeTruthy()
  })

  it('is what the static Touch Grass pages read and save too', () => {
    for (const page of ['touch-grass', 'touch-grass-vio', 'touch-grass-nora']) {
      const html = readFileSync(`public/${page}.html`, 'utf8')
      expect(html).toContain("lsGet('claude:key')")
      expect(html).toContain("lsSet('claude:key',JSON.stringify(v))")
    }
  })
})

describe('testClaudeKey', () => {
  it('says what is wrong, and counts what it spent', async () => {
    expect(await testClaudeKey(' k ', ledger, answer(200))).toBe('ok')
    expect(ledger.usageSummary().byCategory).toMatchObject([{ label: 'Key tests', requests: 1 }])
    const got = []
    for (const a of [answer(401), answer(429), answer(529), answer(400, 'Your credit balance is too low'), answer(400, 'other')]) got.push(await testClaudeKey('k', undefined, a))
    expect(got).toEqual(['bad', 'limited', 'busy', 'noCredit', 'error'])
    expect(await testClaudeKey('k', undefined, vi.fn(async () => { throw new TypeError('x') }) as unknown as typeof fetch)).toBe('offline')
    const never = ((_u: string, o: RequestInit) => new Promise((_r, no) => o.signal!.addEventListener('abort', () => no(new DOMException('', 'AbortError'))))) as unknown as typeof fetch
    expect(await testClaudeKey('k', undefined, never, 10)).toBe('offline')
  })
})

describe('ClaudePanel', () => {
  it('saves and tests in one go, then offers to remove it from every app, asking first', async () => {
    vi.stubGlobal('fetch', answer(200))
    render(<ClaudePanel app="silva" ledger={ledger} switchable />)
    fireEvent.change(screen.getByLabelText('Anthropic API key'), { target: { value: ' sk-ant-api03-abcdefgh1234 ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and test' }))
    await screen.findByText('The key works.')
    expect(claudeKey('lexi5')).toBe('sk-ant-api03-abcdefgh1234')
    expect(screen.getByText('sk-ant-…1234')).toBeTruthy()
    fireEvent.click(screen.getByRole('switch', { name: /Use Claude in this app/ }))
    expect(claudeKey('silva')).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(savedClaudeKey()).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(savedClaudeKey()).toBe('')
    expect(screen.getByLabelText('Anthropic API key')).toBeTruthy()
  })
})
