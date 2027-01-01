import { trail } from '../../shared/trail'

/** Where you are, and how Back behaves (src/shared/trail.ts). A poster is carried from a list to its page. */
export const SCREENS = ['now', 'diary', 'progress', 'titles', 'year', 'title', 'stremio', 'settings'] as const
export type Screen = (typeof SCREENS)[number]
export const { parse, itemHash: titleHash, recall, keepFor, lead, useRoute, useSettled } = trail<Screen>({
  key: 'end-credits:visit', screens: SCREENS, home: 'now', item: 'title', list: 'titles', itemAttr: 'data-title', pictureAttr: 'data-poster', picture: 'poster',
})
