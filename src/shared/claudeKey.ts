import { useCallback, useSyncExternalStore } from 'react'
import { requestAnthropic, MODEL_HAIKU, noThinking } from './anthropic'
import type { UsageLedger } from './apiUsage'
import { readJson, removeJson, writeJson } from './storage'

/**
 * One Anthropic key for every app here (the owner's choice, 2026-12-22): kept in the
 * Cabinet, used by all, replaced or removed for all. It lives in localStorage, which the apps
 * already share, so this widens nothing: any page on this site could always read it. Never
 * in a backup, a URL or a log, and sent only to Anthropic.
 *
 * Before this each app kept its own copy (`OLD` below). The first read finds one and adopts
 * it, the asking app's first, so nobody types a key again. The old copies stay until a key
 * is saved or removed here, and then all go, so a removed key can't come back.
 *
 * An app can be given a key of its own in its Settings, for someone else's use of it (the owner's
 * ask, 2026-12-23): kept apart from the shared one, first in that app and unknown to the others.
 *
 * The static Touch Grass pages read the shared place by hand.
 */
export const CLAUDE_KEY = 'claude:key'
/** Where it is added, tested, replaced and removed, and nowhere else. */
export const CLAUDE_KEY_PAGE = '/cabinet.html#all'
const CHANGED = 'claude-key-changed'

export type ClaudeApp =
  | 'daily-stoic' | 'fit-check' | 'keypath' | 'law-of-the-day' | 'lexi5' | 'long-listen'
  | 'silva' | 'sol-odyssey' | 'touch-grass' | 'where-it-went'

interface OldPlace { key: string; field?: string; raw?: boolean }

const OLD: Partial<Record<ClaudeApp | 'touch-grass-static', OldPlace>> = {
  'daily-stoic': { key: 'daily-stoic:anthropic-key', raw: true },
  'fit-check': { key: 'fitCheck_config', field: 'anthropicKey' },
  keypath: { key: 'keypath:anthropicKey' },
  'law-of-the-day': { key: 'lawofday:anthropicKey' },
  'long-listen': { key: 'long-listen:settings', field: 'anthropicKey' },
  silva: { key: 'silva_config', field: 'anthropicKey' },
  'sol-odyssey': { key: 'sol-odyssey:settings', field: 'anthropicKey' },
  'touch-grass': { key: 'tg-react-apikey', raw: true },
  'where-it-went': { key: 'whereItWent_config', field: 'claudeApiKey' },
  'touch-grass-static': { key: 'tg_api_key', raw: true },
}

function readOld({ key, field, raw }: OldPlace): string {
  try {
    const value = raw ? localStorage.getItem(key) : readJson<unknown>(key, null)
    const found = field ? (value as Record<string, unknown> | null)?.[field] : value
    return typeof found === 'string' ? found.trim() : ''
  } catch {
    return ''
  }
}

function clearOld(): void {
  for (const { key, field } of Object.values(OLD)) {
    if (!field) removeJson(key)
    else {
      const config = readJson<Record<string, unknown> | null>(key, null)
      if (config && typeof config === 'object' && config[field]) writeJson(key, { ...config, [field]: '' })
    }
  }
}

const ownPlace = (app: ClaudeApp) => `claude:own:${app}`

/** The key kept for this app alone. Empty when it uses the shared one. */
export function ownClaudeKey(app: ClaudeApp): string {
  const own = readJson<unknown>(ownPlace(app), '')
  return typeof own === 'string' ? own : ''
}

/** Give this app a key of its own, or go back to the shared one with an empty one. False if the browser wouldn't store it. */
export function saveOwnClaudeKey(app: ClaudeApp, key: string): boolean {
  const clean = key.trim()
  const ok = clean ? writeJson(ownPlace(app), clean) : (removeJson(ownPlace(app)), true)
  changed()
  return ok
}

/** The key: the app's own if it has one, else the shared one, whichever app was given it. Empty when there is none. */
export function savedClaudeKey(app?: ClaudeApp): string {
  const mine = app && ownClaudeKey(app)
  if (mine) return mine
  const shared = readJson<unknown>(CLAUDE_KEY, '')
  if (typeof shared === 'string' && shared) return shared
  const own = app && OLD[app]
  const found = (own && readOld(own)) || Object.values(OLD).map(readOld).find(Boolean) || ''
  if (found) writeJson(CLAUDE_KEY, found)
  return found
}

const offKey = (app: ClaudeApp) => `claude:off:${app}`

/** Whether this app may use the key. On unless it was switched off in that app's Settings. */
export const claudeIsOn = (app: ClaudeApp): boolean => readJson<unknown>(offKey(app), false) !== true

/** The key for an app to use now: empty when there is none, or when Claude is off in it. */
export const claudeKey = (app: ClaudeApp): string => (claudeIsOn(app) ? savedClaudeKey(app) : '')

const changed = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGED)) }

/** Save the shared key, or remove it with an empty one. An app's own key is left alone. False if the browser wouldn't store it. */
export function saveClaudeKey(key: string): boolean {
  const clean = key.trim()
  const ok = clean ? writeJson(CLAUDE_KEY, clean) : (removeJson(CLAUDE_KEY), true)
  if (ok) clearOld()
  changed()
  return ok
}

export function setClaudeOn(app: ClaudeApp, on: boolean): void {
  if (on) removeJson(offKey(app))
  else writeJson(offKey(app), true)
  changed()
}

/** Told of a change in this tab, in another tab, or in another app. */
export function onClaudeKeyChange(listener: () => void): () => void {
  const fromElsewhere = (e: StorageEvent) => { if (e.key === null || e.key.startsWith('claude:')) listener() }
  window.addEventListener(CHANGED, listener)
  window.addEventListener('storage', fromElsewhere)
  return () => {
    window.removeEventListener(CHANGED, listener)
    window.removeEventListener('storage', fromElsewhere)
  }
}

/** `claudeKey(app)`, kept current on screen. */
export function useClaudeKey(app: ClaudeApp): string {
  const read = useCallback(() => claudeKey(app), [app])
  return useSyncExternalStore(onClaudeKeyChange, read, () => '')
}

/** A key shown only by its ends: sk-ant-…a1B2. */
export const keyEnds = (key: string): string => (key.length <= 12 ? '•'.repeat(key.length) : `${key.slice(0, 7)}…${key.slice(-4)}`)

export type KeyCheck = 'ok' | 'bad' | 'noCredit' | 'limited' | 'busy' | 'offline' | 'error'
const TEST_TIMEOUT_MS = 20_000

/** One tiny request, on the cheapest model, to say whether the key works. Counted like any other. */
export async function testClaudeKey(key: string, ledger?: UsageLedger, fetchImpl?: typeof fetch, timeoutMs = TEST_TIMEOUT_MS): Promise<KeyCheck> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), timeoutMs)
  try {
    const res = await requestAnthropic(
      key.trim(),
      { model: MODEL_HAIKU, max_tokens: 1, ...noThinking(MODEL_HAIKU), messages: [{ role: 'user', content: 'Hi' }] },
      { fetchImpl, signal: abort.signal },
    )
    if (res.ok) {
      await ledger?.recordReply(MODEL_HAIKU, res, 'ping')
      return 'ok'
    }
    if (res.status === 401 || res.status === 403) return 'bad'
    if (res.status === 429) return 'limited'
    if (res.status >= 500) return 'busy'
    if (res.status === 400) {
      const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null
      if (/credit/i.test(body?.error?.message ?? '')) return 'noCredit'
    }
    return 'error'
  } catch {
    return 'offline'
  } finally {
    clearTimeout(timer)
  }
}
