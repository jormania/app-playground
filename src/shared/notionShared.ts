import { useSyncExternalStore } from 'react'
import { readJson, removeJson, writeJson } from './storage'

/**
 * The Notion token kept in the Cabinet for all the apps (the owner's choice, 2026-12-23).
 *
 * No app reads its connection from here. Each keeps its own token and databases where it always
 * did, and the Cabinet writes them there (src/cabinet/lib/notionSetup.js). An app is on the shared
 * connection when its token is this one, and on its own as soon as someone changes it in that app's
 * Settings, so an override needs nothing remembered and a disconnected app stays disconnected.
 *
 * Never in a backup, a URL or a log, and sent only to Notion, through /api/notion.
 */
export const NOTION_TOKEN = 'notion:token'
export const NOTION_SETUP_PAGE = '/cabinet.html#all'
const CHANGED = 'notion-shared-changed'

export function sharedNotionToken(): string {
  const token = readJson<unknown>(NOTION_TOKEN, '')
  return typeof token === 'string' ? token : ''
}

/** Keep it, or forget it with an empty one. False if the browser wouldn't store it. */
export function saveSharedNotionToken(token: string): boolean {
  const clean = token.trim()
  const ok = clean ? writeJson(NOTION_TOKEN, clean) : (removeJson(NOTION_TOKEN), true)
  window.dispatchEvent(new Event(CHANGED))
  return ok
}

function onChange(listener: () => void): () => void {
  const elsewhere = (e: StorageEvent) => { if (e.key === null || e.key === NOTION_TOKEN) listener() }
  window.addEventListener(CHANGED, listener)
  window.addEventListener('storage', elsewhere)
  return () => {
    window.removeEventListener(CHANGED, listener)
    window.removeEventListener('storage', elsewhere)
  }
}

export const useSharedNotionToken = (): string => useSyncExternalStore(onChange, sharedNotionToken, () => '')
