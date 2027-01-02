// @vitest-environment node
// The reminder half of End Credits' service worker, run as the browser runs it: what it says, when, and how often.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

const SOURCE = readFileSync(resolve(__dirname, '../public/end-credits-sw.js'), 'utf8')
function boot(state, windows = []) {
  const on = {}
  const kept = { state }
  const said = []
  const opened = []
  const self = {
    addEventListener: (type, fn) => { on[type] = fn }, sharedSwCore: () => {},
    sharedNotifyIdb: { get: async (_db, _s, k) => kept[k], set: async (_db, _s, k, v) => { kept[k] = v } },
    registration: { showNotification: async (title, o) => { said.push([title, o.body, o.data.at]) } },
    clients: { matchAll: async () => windows, openWindow: async (url) => { opened.push(url) } },
  }
  const run = async (type, e = {}) => { let done; on[type]({ ...e, waitUntil: (p) => { done = p } }); await done }
  // The clock is the only thing that isn't the browser's own.
  const at = (now) => { const Clock = class extends Date { constructor(...a) { super(...(a.length ? a : [now])) } }; new Function('self', 'importScripts', 'Date', SOURCE)(self, () => {}, Clock); return run('periodicsync', { tag: 'end-credits-upcoming' }) }
  return { at, said, kept, opened, run }
}
const ep = (day, n, title = 'Harbour Lights') => ({ id: `${title} 2x${n}`, day, title, ep: `S2 E${n}`, at: `#/title/${n}` })

it('says it once, on the day, and not in the night', async () => {
  const w = boot({ on: true, soon: [ep('2026-04-08', 1), ep('2026-04-15', 2)] })
  await w.at('2026-04-07T20:00:00')
  await w.at('2026-04-08T03:00:00')
  expect(w.said).toEqual([])
  await w.at('2026-04-08T09:30:00')
  await w.at('2026-04-08T21:00:00')
  expect(w.said).toEqual([['Harbour Lights S2 E1', 'Out today', '#/title/1']])
})
it('says what it slept through up to two days later, across the end of a month and the change of the clocks', async () => {
  const late = boot({ on: true, soon: [ep('2026-03-28', 1)] })
  await late.at('2026-03-30T10:00:00')
  expect(late.said).toEqual([['Harbour Lights S2 E1', 'Out since Saturday', '#/title/1']])
  const gone = boot({ on: true, soon: [ep('2026-03-28', 1)] })
  await gone.at('2026-03-31T10:00:00')
  expect(gone.said).toEqual([])
})
it('puts several in one notification', async () => {
  const w = boot({ on: true, soon: [ep('2026-04-07', 1, 'A Cold Coast'), ep('2026-04-08', 4)] })
  await w.at('2026-04-08T12:00:00')
  expect(w.said).toEqual([['New episodes', 'A Cold Coast S2 E1, yesterday\nHarbour Lights S2 E4, today', '#/now']])
})
it('is silent when switched off, or when nothing was ever written down', async () => {
  for (const state of [undefined, { on: false, soon: [ep('2026-04-08', 1)] }]) { const w = boot(state); await w.at('2026-04-08T12:00:00'); expect(w.said).toEqual([]) }
})
it('opens the series when tapped, or brings the open app to the front', async () => {
  const tap = { notification: { close: () => {}, data: { at: '#/title/1' } } }
  const shut = boot({ on: true, soon: [] })
  await shut.at('2026-04-08T12:00:00')
  await shut.run('notificationclick', tap)
  expect(shut.opened).toEqual(['/end-credits-react.html#/title/1'])
  let focused = 0
  const there = boot({ on: true, soon: [] }, [{ url: 'https://x/end-credits-react.html#/diary', focus: async () => { focused += 1 } }])
  await there.at('2026-04-08T12:00:00')
  await there.run('notificationclick', tap)
  expect([focused, there.opened.length]).toEqual([1, 0])
})
