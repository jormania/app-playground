import { trail } from '../../shared/trail'

/** Where you are, and how Back behaves (src/shared/trail.ts). An album's sleeve is carried from a list to its page. */
export const SCREENS = ['player', 'albums', 'todo', 'settings', 'album', 'new', 'history', 'space'] as const
export type Screen = (typeof SCREENS)[number]
export interface Route { screen: Screen; id: string }
export const { parse, itemHash: albumHash, recall, keepFor, useRoute, useSettled } = trail<Screen>({
  key: 'liner-notes:visit', screens: SCREENS, home: 'player', item: 'album', list: 'albums', itemAttr: 'data-album', pictureAttr: 'data-sleeve', picture: 'sleeve',
})
