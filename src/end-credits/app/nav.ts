import { trail } from '../../shared/trail'

/** Where you are, and how Back behaves (src/shared/trail.ts). A poster is carried from a list to its page. */
const SCREENS = ['now', 'diary', 'library', 'insights', 'title', 'settings'] as const
/** Pages there were until 2 January 2027, for an address somebody kept: where each of them went. */
const GONE = { progress: 'library', titles: 'library', stremio: 'library', year: 'insights' } as const
export type Screen = (typeof SCREENS)[number]
type Gone = keyof typeof GONE
export const { itemHash: titleHash, recall, keepFor, lead, useRoute, useSettled } = trail<Screen | Gone>({
  key: 'end-credits:visit', screens: [...SCREENS, ...(Object.keys(GONE) as Gone[])], home: 'now', item: 'title', list: 'library', itemAttr: 'data-title', pictureAttr: 'data-poster', picture: 'poster',
})
export const screenOf = (s: Screen | Gone): Screen => GONE[s as Gone] ?? (s as Screen)
