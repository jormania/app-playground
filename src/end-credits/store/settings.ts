import { parseNotionId } from '../../shared/notionId'
import { readJson, writeJson } from '../../shared/storage'

/** The connections, on this device only: the token goes nowhere but this site's own relay to Notion, the key nowhere but to Stremio. */
export const SETTINGS_KEY = 'end-credits:settings'
/** Read by end-credits-react.html before first paint. */
export const THEME_KEY = 'end-credits:theme'
/** Which of the two diaries is on screen: the invented one, or yours. */
export const SHOWING_KEY = 'end-credits:showing'
/** Kept apart from the settings, so that nothing which copies those takes it along: it opens the whole Stremio account. */
export const STREMIO_KEY = 'end-credits:stremio'

export interface Settings { notionToken: string; /** The page the two databases are on. */ notionPage: string; /** Ask Stremio's open catalogue for genres, countries, people and days of broadcast. */ lookUp: boolean; /** What you dropped is left out of every list. */ hideDropped: boolean; /** A notification on the day an episode comes out. */ remind: boolean }
export function loadSettings(): Settings {
  const s = readJson<Partial<Settings>>(SETTINGS_KEY, {})
  return { notionToken: typeof s.notionToken === 'string' ? s.notionToken : '', notionPage: typeof s.notionPage === 'string' ? parseNotionId(s.notionPage) || '' : '', lookUp: s.lookUp !== false, hideDropped: s.hideDropped === true, remind: s.remind === true }
}
/** Written over whatever is there, so a field another version (or the Cabinet) keeps stays. */
export const saveSettings = (s: Settings) => writeJson(SETTINGS_KEY, { ...readJson(SETTINGS_KEY, {}), ...s })
export const connected = (s: Settings) => Boolean(s.notionToken && s.notionPage)
/** `own`: this app signed in for it, so it may sign it out again. A pasted one belongs to another window, which would be signed out with it. */
export interface StremioKey { key: string; own: boolean }
export const loadKey = (): StremioKey => { const k = readJson<Partial<StremioKey> | null>(STREMIO_KEY, null); return { key: typeof k?.key === 'string' ? k.key : '', own: k?.own === true } }
export const saveKey = (k: StremioKey) => { if (k.key) writeJson(STREMIO_KEY, k); else try { localStorage.removeItem(STREMIO_KEY) } catch { /* nothing was kept */ } }
