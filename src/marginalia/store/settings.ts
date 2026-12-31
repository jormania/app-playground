import { parseNotionId } from '../../shared/notionId'
import { readJson, writeJson } from '../../shared/storage'

/** The connection, on this device only: the token goes nowhere but this site's own relay to Notion. */
export const SETTINGS_KEY = 'marginalia:settings'
/** Read by marginalia-react.html before first paint. */
export const THEME_KEY = 'marginalia:theme'
/** Which of the two libraries is on screen: the example, or yours. */
export const SHOWING_KEY = 'marginalia:showing'

export interface Settings {
  notionToken: string
  /** The page the three databases are on. */
  notionPage: string
  /** Read the Kobo when the app opens, if it is connected and the browser needn't ask. */
  autoRead: boolean
  /** Ask Open Library about new books by itself. Off until you have asked it once yourself. */
  askLibrary: boolean
  /** You switched that on or off yourself, so nothing else does. */
  askSaid: boolean
  /** The name of the library in Calibre, for a link to a book in it. '' gives none. */
  calibre: string
}
export function loadSettings(): Settings {
  const s = readJson<Partial<Settings>>(SETTINGS_KEY, {})
  return {
    notionToken: typeof s.notionToken === 'string' ? s.notionToken : '',
    notionPage: typeof s.notionPage === 'string' ? parseNotionId(s.notionPage) || '' : '',
    autoRead: s.autoRead !== false,
    askLibrary: s.askLibrary === true,
    askSaid: s.askSaid === true,
    calibre: typeof s.calibre === 'string' ? s.calibre : '',
  }
}
/** Written over whatever is there, so a field another version (or the Cabinet) keeps stays. */
export const saveSettings = (s: Settings) => writeJson(SETTINGS_KEY, { ...readJson(SETTINGS_KEY, {}), ...s })
export const connected = (s: Settings) => Boolean(s.notionToken && s.notionPage)
