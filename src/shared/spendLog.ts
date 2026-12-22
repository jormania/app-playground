import { createStore, entries, setMany, type UseStore } from 'idb-keyval'
import { readJson, writeJson } from './storage'

/**
 * Every request an app here has made to Claude, one record each, so the Cabinet's
 * Spending page can say which app, which job, when and on which model. The monthly
 * ledgers (apiUsage.ts) can only say the month. All apps share one origin and so one
 * database, in IndexedDB rather than localStorage: it grows by a record a request,
 * and localStorage's few megabytes are shared by every app's own data.
 *
 * It holds counts and prices, never what was asked or answered, and never a key.
 * The three static Touch Grass pages write the same record by hand.
 *
 * Keys in the store: a request's own id; `undated:<device>` and `device:<device>` for
 * what a file from another device brought (src/cabinet/lib/spendingData.js).
 */
export const SPEND_DB = 'spend-log'
export const SPEND_STORE = 'requests'

export interface SpendRecord {
  id: string
  /** When, in ms. */
  t: number
  /** The app's file in the registry, without its extension: "law-of-the-day-react". */
  app: string
  /** What it was for, as the app's ledger names it. Null when the app didn't say. */
  job: string | null
  model: string
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  searches: number
  /** At list prices on the day. Null for a model with no price here. */
  dollars: number | null
  device: string
}

const DEVICE_KEY = 'spend:device'

function deviceName(): string {
  const ua = typeof navigator === 'undefined' ? '' : (navigator.userAgent ?? '')
  if (/iPad/.test(ua)) return 'iPad'
  if (/iPhone/.test(ua)) return 'iPhone'
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'Android phone' : 'Android tablet'
  if (/Windows/.test(ua)) return 'Windows computer'
  if (/Mac/.test(ua)) return 'Mac'
  return 'Another computer'
}

const random = () => Math.random().toString(36).slice(2, 10)

/** This browser, by a made-up id: enough to keep two devices' records apart. */
export function thisDevice(): { id: string; name: string } {
  const saved = readJson<{ id?: unknown; name?: unknown } | null>(DEVICE_KEY, null)
  if (saved && typeof saved.id === 'string' && typeof saved.name === 'string') return { id: saved.id, name: saved.name }
  const made = { id: random(), name: deviceName() }
  writeJson(DEVICE_KEY, made)
  return made
}

let store: UseStore | null = null
function open(): UseStore | null {
  if (typeof indexedDB === 'undefined') return null
  return (store ??= createStore(SPEND_DB, SPEND_STORE))
}

/** Add one request. Never throws and never waits: accounting must not break a job. */
export function logRequest(record: Omit<SpendRecord, 'id' | 'device'>): void {
  const device = thisDevice().id
  const id = `${device}-${record.t}-${random()}`
  void putSpend([[id, { ...record, id, device }]]).catch(() => {})
}

/** Everything in the store, by key. Empty where there is no IndexedDB. */
export async function readSpend(): Promise<[string, unknown][]> {
  const db = open()
  return db ? (await entries(db)).map(([k, v]) => [String(k), v]) : []
}

export async function putSpend(pairs: [string, unknown][]): Promise<void> {
  const db = open()
  if (db) await setMany(pairs, db)
}
