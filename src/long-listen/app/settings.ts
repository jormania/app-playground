import { claudeKey } from '../../shared/claudeKey'
import { readJson, writeJson } from '../../shared/storage'
import { DEFAULT_TIME_ZONE, canonicalTimeZone } from '../domain/week'

/**
 * Per-device settings, in localStorage. Nothing here is part of the journey
 * (that lives in IndexedDB). Two of them are the listener's own credentials —
 * the Anthropic key and the Notion token — kept on this device the way every
 * app in the playground keeps them, and sent only to Anthropic and through the shared Notion relay.
 * The Spotify Client ID is public by design; Spotify's own sign-in never
 * passes a password through this app.
 */
export type ThemeChoice = 'system' | 'light' | 'dark'
/** The app's look (25 December 2026): the stage (the redesign) or the classic programme. Both rooms, every page. */
export type Look = 'stage' | 'classic'

export interface Settings {
  /** The Anthropic key every app here shares (src/shared/claudeKey.ts): read with these, never saved with them. */
  anthropicKey: string
  /** The listener's Notion integration token, used through the shared /api/notion relay. */
  notionToken: string
  /** The Notion page holding the notebook's databases (a link or an id). */
  notionPage: string
  /** Reading comfort. */
  textSize: 'standard' | 'large'
  timeZone: string
  spotifyClientId: string
  theme: ThemeChoice
  look: Look
  /** Listen along shows only the music: the movement, the controls, what to listen for (26 December 2026; a setting, no longer a button). */
  justTheMusic: boolean
  /** Play goes through one playlist, "The Long Listen", that Spotify can be told to leave out of recommendations (spotify/standing.ts). */
  standingPlaylist: boolean
  /** Skipped works vanish everywhere in the app — programme, running order, Journal, Library, playlist — until shown again. */
  hideSkipped: boolean
  /** Development only: answer from canned demo programmes instead of Claude. */
  demo: boolean
}

export const SETTINGS_KEY = 'long-listen:settings'
export const THEME_KEY = 'long-listen:theme'

const ENV_CLIENT_ID = (import.meta.env?.VITE_LONG_LISTEN_SPOTIFY_CLIENT_ID as string | undefined) ?? ''

export function loadSettings(): Settings {
  const raw = readJson<Partial<Settings>>(SETTINGS_KEY, {})
  const theme = readJson<unknown>(THEME_KEY, 'system')
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  return {
    anthropicKey: claudeKey('long-listen'),
    notionToken: str(raw.notionToken),
    notionPage: str(raw.notionPage),
    textSize: raw.textSize === 'large' ? 'large' : 'standard',
    // Canonical, so a zone saved untrimmed before ("Europe/London ") can't blank every page that reads a date.
    timeZone: (typeof raw.timeZone === 'string' && canonicalTimeZone(raw.timeZone)) || DEFAULT_TIME_ZONE,
    spotifyClientId: typeof raw.spotifyClientId === 'string' && raw.spotifyClientId ? raw.spotifyClientId : ENV_CLIENT_ID,
    theme: theme === 'light' || theme === 'dark' ? theme : 'system',
    look: raw.look === 'classic' ? 'classic' : 'stage',
    justTheMusic: raw.justTheMusic === true,
    hideSkipped: raw.hideSkipped !== false,
    standingPlaylist: raw.standingPlaylist !== false,
    demo: Boolean(import.meta.env?.DEV) && raw.demo === true,
  }
}

export function saveSettings(s: Settings): void {
  const { theme, anthropicKey: _shared, ...rest } = s
  writeJson(SETTINGS_KEY, rest)
  writeJson(THEME_KEY, theme)
}
