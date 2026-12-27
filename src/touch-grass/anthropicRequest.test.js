import { afterEach, describe, expect, it, vi } from 'vitest'
import { generateDiscovery } from './engine.js'
import { fetchThreshold } from './DeparturePanel.jsx'

// Both Touch Grass call sites go through the shared requestAnthropic; this pins
// what leaves the browser: URL, method, the four headers, and the abort signal.
const HEADERS = {
  'x-api-key': 'sk-test',
  'anthropic-version': '2023-06-01',
  'anthropic-dangerous-direct-browser-access': 'true',
  'content-type': 'application/json',
}

function stubFetch(text) {
  const fn = vi.fn(async () => ({
    ok: true,
    json: async () => ({ content: [{ type: 'text', text }] }),
  }))
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => vi.unstubAllGlobals())

describe('Touch Grass Anthropic requests', () => {
  it('generateDiscovery posts to the messages endpoint with the four headers', async () => {
    const fn = stubFetch('{"name": "The Hollow Moth", "description": "A moth folds itself into a door."}')
    const out = await generateDiscovery('common', 20, 'sk-test', {})
    expect(out.isStatic).toBe(false)
    const [url, init] = fn.mock.calls[0]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual(HEADERS)
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(JSON.parse(init.body).messages).toHaveLength(1)
  })

  it('fetchThreshold posts to the messages endpoint with the four headers', async () => {
    const fn = stubFetch('{"invite": "Slip Away", "tagline": "The screen can wait."}')
    await fetchThreshold('sk-test', {}, 'plain')
    const [url, init] = fn.mock.calls[0]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual(HEADERS)
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(JSON.parse(init.body).messages).toHaveLength(1)
  })
})
