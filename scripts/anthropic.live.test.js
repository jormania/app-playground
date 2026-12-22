// The live API check: every app's real Claude request, sent once to the real API.
//
// Every other test here fakes fetch, so none of them can see the one failure a
// model upgrade actually brings — a request shape the new model rejects with a
// 400 (Sonnet 5.5 refusing `thinking: disabled` was the last one). This file
// calls each app's own request function, lets its body go out unchanged apart
// from a cap on max_tokens, and fails on any response the API refuses.
//
// Not part of `npm test`: it needs a key and costs a little (about $0.05-0.10 a
// run, with the caps below).
// Run it with `ANTHROPIC_API_KEY=… npm run test:live`; CI runs it from
// .github/workflows/ai-models.yml. See AI_MODELS.md.
//
// The inputs are minimal on purpose. What is under test is whether the API
// accepts the request, not whether the reply is any good, so an app handing
// back null or its fallback afterwards is fine — only the status counts.

import { writeFileSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../src/shared/photo.ts', async (orig) => ({
  ...(await orig()),
  // No canvas in Node; the fixture is already a small JPEG.
  resizePhoto: async (blob) => blob,
}))

const KEY = process.env.ANTHROPIC_API_KEY ?? ''
const ENDPOINT = 'https://api.anthropic.com/v1/messages'
/** Only acceptance is checked, so answers are cut short: a thinking model that
 *  runs out mid-thought still returns 200. Output is most of a run's cost. */
const MAX_TOKENS_CAP = 256

// 8×8-ish JPEG, flat green — enough for the vision calls to be well-formed.
const JPEG_B64 =
  '/9j/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwC4CeO//9k='
const jpeg = () => new Blob([Buffer.from(JPEG_B64, 'base64')], { type: 'image/jpeg' })

const realFetch = globalThis.fetch
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * What this run cost, one record a request in the shape of src/shared/spendLog.ts, written
 * to SPEND_OUT when it is set. The workflow adds it to the `spend-log` branch, where the
 * Cabinet's Spending page reads it. Counts and prices only: no key, no prompt, no answer.
 */
const spent = []
let running = null
async function count(model, res) {
  try {
    const { usage: u = {} } = await res.clone().json()
    const { costOf } = await import('../src/shared/apiUsage.ts')
    const tokens = {
      input: u.input_tokens ?? 0, output: u.output_tokens ?? 0,
      cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0,
      searches: u.server_tool_use?.web_search_requests ?? 0,
    }
    const t = Date.now()
    spent.push({ id: `github-${process.env.GITHUB_RUN_ID ?? 'local'}-${t}-${spent.length}`, t, app: 'github-checks', job: running, model, ...tokens, dollars: costOf(model, { requests: 1, ...tokens }), device: 'github' })
  } catch {
    // The check is what matters; an uncounted request is not a failed one.
  }
}

/** What went out and what came back, per case. */
let sent = []

/**
 * Stands in for fetch: sends the app's own body to the real API (whatever
 * endpoint or proxy the app named), with max_tokens capped and the test key.
 * Retries a 429 or 5xx twice, since those say nothing about the request.
 */
async function tap(url, init = {}) {
  const body = JSON.parse(init.body)
  body.max_tokens = Math.min(body.max_tokens ?? MAX_TOKENS_CAP, MAX_TOKENS_CAP)
  // One search proves a web-search request is accepted; each one is $0.01 plus
  // the results read back in as input.
  for (const t of body.tools ?? []) if (String(t.type).startsWith('web_search')) t.max_uses = 1
  const headers = new Headers(init.headers)
  headers.set('x-api-key', KEY)
  let res
  for (let i = 0; i < 3; i++) {
    res = await realFetch(ENDPOINT, { method: 'POST', headers, body: JSON.stringify(body) })
    if (res.status !== 429 && res.status < 500) break
    await sleep(2000 * 2 ** i)
  }
  if (res.ok) await count(body.model, res)
  const detail = res.ok ? '' : (await res.clone().text()).slice(0, 400)
  sent.push({ url: String(url), model: body.model, status: res.status, detail })
  return res
}

/** Run one app call with `tap` as the global fetch too, for apps that don't take one. */
async function through(fn) {
  sent = []
  globalThis.fetch = tap
  try {
    await fn(tap)
  } catch {
    // An app throwing after a refusal is expected; the statuses below say why.
  } finally {
    globalThis.fetch = realFetch
  }
  return sent
}

function expectAccepted(calls) {
  expect(calls.length, 'the app made no request at all').toBeGreaterThan(0)
  for (const c of calls) {
    expect(c.status, `${c.model} via ${c.url} → ${c.status} ${c.detail}`).toBeLessThan(400)
  }
}

beforeAll(() => {
  if (!KEY) throw new Error('Set ANTHROPIC_API_KEY to run the live API check (see AI_MODELS.md).')
})
afterEach(() => {
  globalThis.fetch = realFetch
})
afterAll(() => {
  if (process.env.SPEND_OUT) writeFileSync(process.env.SPEND_OUT, JSON.stringify(spent))
})

// Each case: an app's request, built by the app's own code.
const CASES = {
  'Daily Stoic — mentor reply': async (f) => {
    const { requestMentor } = await import('../src/daily-stoic/lib/mentor.ts')
    await requestMentor(KEY, { system: 'You are a Stoic mentor. One sentence.', user: 'I skipped my walk.' }, f)
  },
  'Daily Stoic — key test': async (f) => {
    const { verifyAnthropicKey } = await import('../src/daily-stoic/lib/mentor.ts')
    await verifyAnthropicKey(KEY, f)
  },
  'Lexi5 — AI Curation on Haiku': async (f) => {
    const { curationRequest } = await import('../src/lexi5/lib/curate.js')
    const { MODEL_HAIKU } = await import('../src/shared/models.js')
    await f('/api/anthropic-proxy/v1/messages', {
      method: 'POST',
      headers: { 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify(curationRequest({ model: MODEL_HAIKU, wordCount: 10, theme: 'weather' })),
    })
  },
  'Lexi5 — AI Curation on Sonnet': async (f) => {
    const { curationRequest } = await import('../src/lexi5/lib/curate.js')
    const { MODEL_SONNET } = await import('../src/shared/models.js')
    await f('/api/anthropic-proxy/v1/messages', {
      method: 'POST',
      headers: { 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify(curationRequest({ model: MODEL_SONNET, wordCount: 10, theme: 'weather' })),
    })
  },
  'Law of the Day — scenario generation': async (f) => {
    const { generateFresh } = await import('../src/law-of-the-day/lib/generate.js')
    const { default: laws } = await import('../src/law-of-the-day/data/laws.json')
    await generateFresh(KEY, laws[0], laws, { fetchImpl: f })
  },
  'Law of the Day — key test': async (f) => {
    const { testKey } = await import('../src/law-of-the-day/lib/generate.js')
    await testKey(KEY, { fetchImpl: f })
  },
  // One case per curator job: each has its own json_schema, and a schema the
  // API's structured outputs reject is a 400 only the real API can show. The
  // app sends these from the browser through requestAnthropic, as here.
  ...Object.fromEntries(['themes', 'programme', 'taste', 'continuity', 'explain', 'compare', 'companion', 'tags', 'concert', 'season', 'define', 'prepare', 'portrait', 'sketch'].map((op) => [
    `The Long Listen — ${op}`,
    async (f) => {
      const { anthropicSender, curatorBody } = await import('../src/long-listen/curator/curator.js')
      await anthropicSender(KEY, f)(curatorBody(op, 'Reply with the smallest valid JSON for the schema. Context: {}'))
    },
  ])),
  'The Long Listen — key test': async (f) => {
    const { directCurator } = await import('../src/long-listen/curator/curator.js')
    await directCurator(() => KEY, { fetchImpl: f }).call('ping', {})
  },
  'The Long Listen — resources (web search)': async (f) => {
    const { anthropicSender, resourcesBody } = await import('../src/long-listen/curator/curator.js')
    await anthropicSender(KEY, f)(resourcesBody('Find one programme note for Debussy, La mer.'))
  },
  'KeyPath — key test': async (f) => {
    const { testAiKey } = await import('../src/keypath/app/ai.ts')
    await testAiKey(KEY, f)
  },
  'KeyPath — coach note': async (f) => {
    const { askCoach } = await import('../src/keypath/app/songs/coach.ts')
    const { songOf } = await import('../src/keypath/engine/testing/songs.ts')
    const song = songOf([[60, 0], [62, 500], [64, 1000], [65, 1500]], 'Little Tune')
    const facts = { song: 'Little Tune', hands: 'right', mode: 'running', speedPercent: 75, stars: 2, notesPlayed: 3, notesInSong: 4, missed: 1, wrongKeys: 0, troubleBars: [], swaps: [], earlier: [] }
    await askCoach(KEY, facts, 'en', song, undefined, f)
  },
  'KeyPath — weekly note': async (f) => {
    const { askWeekly } = await import('../src/keypath/app/progress/weekly.ts')
    await askWeekly(KEY, { days: 2, minutes: 30, songs: ['Little Tune'], stars: 5 }, 'en', { fetchImpl: f })
  },
  'KeyPath — Studio answer (Sonnet)': async (f) => {
    const { askAnswer, callOf } = await import('../src/keypath/app/studio/answer.ts')
    const notes = [60, 62, 64, 65, 67].map((pitch, i) => ({ pitch, velocity: 80, startMs: i * 500, durationMs: 400 }))
    await askAnswer(KEY, callOf({ notes, durationMs: 2500, bpm: 120 }), 'en', { fetchImpl: f })
  },
  'Silva — photo OCR': async () => {
    const { ocrPhoto } = await import('../src/silva/lib/ocr.ts')
    await ocrPhoto(KEY, jpeg())
  },
  'Silva — tension check': async () => {
    const { confirmTension } = await import('../src/silva/lib/tension.ts')
    const thing = (id, body) => ({ id, handle: id, body, kind: 'note', source: '', tags: [], created: '2026-09-01' })
    await confirmTension(KEY, thing('a', 'Walk slowly.'), thing('b', 'Always hurry.'))
  },
  'Fit Check — photo tagging': async () => {
    const { suggestTags } = await import('../src/fit-check/lib/tagging.ts')
    await suggestTags(KEY, jpeg())
  },
  'WhereItWent — text entry': async () => {
    const { parseTextWithAI } = await import('../src/where-it-went/lib/aiParser.js')
    const accounts = [{ id: 'acc-1', name: 'Cash', currency: 'RON', active: true }]
    const categories = [{ id: 'cat-1', name: 'Food', type: 'expense', active: true }]
    await parseTextWithAI('pizza 45 lei', accounts, categories, [], KEY)
  },
  'WhereItWent — insights': async () => {
    const { askInsightsAI } = await import('../src/where-it-went/lib/aiParser.js')
    await askInsightsAI('What did I spend most on?', [], [{ id: 'cat-1', name: 'Food', active: true }], KEY)
  },
  'Sol Odyssey — companion': async (f) => {
    const { requestCompanionReflection } = await import('../src/sol-odyssey/lib/companion.ts')
    await requestCompanionReflection(KEY, { system: 'One warm sentence.', user: 'Day 3 done.' }, f)
  },
  'Sol Odyssey — key test': async (f) => {
    const { verifyAnthropicKey } = await import('../src/sol-odyssey/lib/companion.ts')
    await verifyAnthropicKey(KEY, f)
  },
  'Touch Grass — discovery': async () => {
    const { generateDiscovery } = await import('../src/touch-grass/engine.js')
    await generateDiscovery('common', 20, KEY, {})
  },
  'Touch Grass — departure threshold': async () => {
    const { fetchThreshold } = await import('../src/touch-grass/DeparturePanel.jsx')
    await fetchThreshold(KEY, {}, 'almanac')
  },
}

// LIVE_SCOPE=models (the weekly run): one tiny request per model id, which is
// all it takes to see a model retired — two requests instead of every app's.
// The full set runs when a request changes and by hand.
const MODELS_ONLY = process.env.LIVE_SCOPE === 'models'

describe.skipIf(!MODELS_ONLY)('live API: every model id still answers', () => {
  it('each MODEL_* in src/shared/models.js', async () => {
    const models = await import('../src/shared/models.js')
    const ids = Object.entries(models).filter(([k]) => k.startsWith('MODEL_')).map(([, v]) => v)
    expect(ids.length).toBeGreaterThan(0)
    running = 'Models still answer'
    const calls = await through(async (f) => {
      for (const model of ids) {
        await f(ENDPOINT, {
          method: 'POST',
          headers: { 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
          body: JSON.stringify({ model, max_tokens: 16, ...models.noThinking(model), messages: [{ role: 'user', content: 'Reply with: ok' }] }),
        })
      }
    })
    expect(calls).toHaveLength(ids.length)
    expectAccepted(calls)
  }, 90_000)
})

// LIVE_APPS (set by the workflow from scripts/live-check-needed.mjs): only the
// cases of the apps a change touched, named by the prefix before " — ".
// Unset or 'all' runs every case, as a run by hand does.
const APPS = (process.env.LIVE_APPS ?? 'all').trim()
const chosen = (name) => APPS === 'all' || APPS.split(',').some((app) => name.startsWith(`${app.trim()} — `))

describe.skipIf(MODELS_ONLY)('live API: every app request is accepted', () => {
  for (const [name, run] of Object.entries(CASES).filter(([name]) => chosen(name))) {
    it(name, async () => {
      running = name.split(' — ')[0]
      expectAccepted(await through(run))
    }, 90_000)
  }
})
