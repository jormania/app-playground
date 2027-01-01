import { trail } from '../../shared/trail'

/** Where you are, and how Back behaves (src/shared/trail.ts). A book's cover is carried from a list to its page. */
export const SCREENS = ['today', 'books', 'notes', 'next', 'insights', 'settings', 'book', 'calibre', 'todo', 'again', 'history', 'rate', 'prizes', 'lines'] as const
export type Screen = (typeof SCREENS)[number]
export const { parse, itemHash: bookHash, recall, keepFor, lead, useRoute, useSettled } = trail<Screen>({
  key: 'marginalia:visit', screens: SCREENS, home: 'today', item: 'book', list: 'books', itemAttr: 'data-book', pictureAttr: 'data-cover', picture: 'cover',
})
