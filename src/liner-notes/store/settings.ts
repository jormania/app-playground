import { parseNotionId } from '../../shared/notionId'
import { readJson, writeJson } from '../../shared/storage'

/** The connection, on this device only: the token goes nowhere but this site's own relay to Notion. */
export const SETTINGS_KEY = 'liner-notes:settings'
/** Read by liner-notes-react.html before first paint. */
export const THEME_KEY = 'liner-notes:theme'
/** Which of the two libraries is on screen: the invented one, or yours. */
export const SHOWING_KEY = 'liner-notes:showing'

export interface Settings {
  notionToken: string
  /** The page the two databases are on. */
  notionPage: string
  /** The player's card, as it is sold: 64. */
  cardGb: number
  /** Read the player when the app opens, if it is connected and the browser needn't ask. */
  autoRead: boolean
  /** Look in the music folder while the app is open, and take up what arrives. */
  watch: boolean
}
export const CARDS = [16, 32, 64, 128, 256, 512] as const
/** A card of 64 GB holds about 62 once formatted, in the billions of bytes it is sold by. */
export const roomOn = (cardGb: number) => cardGb * 0.968 * 1e9

const DEFAULTS: Settings = { notionToken: '', notionPage: '', cardGb: 64, autoRead: true, watch: true }
export function loadSettings(): Settings {
  const s = readJson<Partial<Settings>>(SETTINGS_KEY, {})
  return {
    notionToken: typeof s.notionToken === 'string' ? s.notionToken : '',
    notionPage: typeof s.notionPage === 'string' ? parseNotionId(s.notionPage) || '' : '',
    cardGb: (CARDS as readonly number[]).includes(Number(s.cardGb)) ? Number(s.cardGb) : DEFAULTS.cardGb,
    autoRead: s.autoRead !== false,
    watch: s.watch !== false,
  }
}
/** Written over whatever is there, so a field another version (or the Cabinet) keeps stays. */
export const saveSettings = (s: Settings) => writeJson(SETTINGS_KEY, { ...readJson(SETTINGS_KEY, {}), ...s })
export const connected = (s: Settings) => Boolean(s.notionToken && s.notionPage)
