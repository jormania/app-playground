// public/silva-sw.js, run against a fake worker global: which requests it
// answers and which it leaves to the network. The /api/ rule is the one that
// matters — v1 cached every link preview under its own query string.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

type Listener = (event: { request: unknown; respondWith: (answer: Promise<unknown>) => void }) => void

function loadWorker() {
  const listeners: Record<string, Listener[]> = {}
  const self = {
    location: { origin: 'https://coneofcold.vercel.app' },
    addEventListener: (type: string, fn: Listener) => { (listeners[type] ??= []).push(fn) },
    skipWaiting: () => {},
    clients: { claim: () => Promise.resolve() },
  }
  const source = readFileSync(resolve(__dirname, '../../../public/silva-sw.js'), 'utf8')
  const cache = { match: () => Promise.resolve(undefined), put: () => Promise.resolve() }
  const caches = { open: () => Promise.resolve(cache), match: () => Promise.resolve(undefined) }
  const offline = () => Promise.reject(new Error('offline'))
  const importScripts = (...files: string[]) => {
    for (const file of files) new Function('self', 'caches', 'fetch', readFileSync(resolve(__dirname, `../../../public${file}`), 'utf8'))(self, caches, offline)
  }
  new Function('self', 'caches', 'fetch', 'importScripts', source)(self, caches, offline, importScripts)
  return listeners
}

function intercepts(url: string, mode = 'cors') {
  const { fetch } = loadWorker()
  let answered = false
  for (const listen of fetch) listen({ request: { url, method: 'GET', mode }, respondWith: (answer) => { answered = true; answer.catch(() => {}) } })
  return answered
}

describe('silva-sw.js', () => {
  it('names a v2 cache under the silva- prefix', () => {
    const source = readFileSync(resolve(__dirname, '../../../public/silva-sw.js'), 'utf8')
    expect(source).toMatch(/var CACHE = 'silva-cache-v2'/)
  })

  it('leaves every /api/ request to the network', () => {
    expect(intercepts('https://coneofcold.vercel.app/api/notion-photo-proxy?mode=link-preview&url=x')).toBe(false)
    expect(intercepts('https://coneofcold.vercel.app/api/notion-photo-proxy?url=y')).toBe(false)
  })

  it('still handles static assets and navigations', () => {
    expect(intercepts('https://coneofcold.vercel.app/assets/silva-abc123.js')).toBe(true)
    expect(intercepts('https://coneofcold.vercel.app/silva-react.html', 'navigate')).toBe(true)
  })

  it('ignores other origins', () => {
    expect(intercepts('https://nesslabs.com/og.jpg')).toBe(false)
  })
})
