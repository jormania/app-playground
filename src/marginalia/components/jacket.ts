import { hash } from '../../shared/notionFiles'

/**
 * Jackets for books that have no picture: a cloth, an ink and one of seven plain bindings, as a small press would
 * set them. The author gives the binding and the title its cloth, so a row by one name looks like an edition.
 * They are objects, so they look the same by day and by night.
 */
export interface Cloth { cloth: string; ink: string; label: string }
const CLOTHS: Cloth[] = [
  { cloth: '#1f3a5f', ink: '#f0ead8', label: '#d9b45b' }, { cloth: '#7a1f2b', ink: '#f6e9dc', label: '#e8c27a' }, { cloth: '#23513f', ink: '#eef0dd', label: '#d6b25e' }, { cloth: '#d9a227', ink: '#231a0c', label: '#7a1f2b' },
  { cloth: '#e4dfd2', ink: '#1c2230', label: '#a63a2b' }, { cloth: '#3b2a4f', ink: '#f0e6ee', label: '#c9a6d8' }, { cloth: '#b8452e', ink: '#fbf0e2', label: '#1f2a3c' }, { cloth: '#2b2f36', ink: '#ecebe6', label: '#b9c4cc' },
  { cloth: '#6f8f9b', ink: '#10202a', label: '#f3efe2' }, { cloth: '#c9cfd6', ink: '#1a2740', label: '#35568a' }, { cloth: '#54632f', ink: '#f3f1de', label: '#dccf8c' }, { cloth: '#0f5b66', ink: '#e9f3f0', label: '#f0b48a' },
  { cloth: '#e9c9c2', ink: '#4a1a24', label: '#7a1f2b' }, { cloth: '#5a3c28', ink: '#f4e7d3', label: '#d8a85c' },
]
const seedOf = (s: string) => parseInt(hash(s), 36)
export const clothOf = (author: string, title: string): Cloth => CLOTHS[seedOf(`${title}|${author}`) % CLOTHS.length]
export const BINDINGS = ['plate', 'bands', 'frame', 'initial', 'rules', 'sun', 'field'] as const
export const bindingOf = (author: string, title: string) => BINDINGS[seedOf(author || title) % BINDINGS.length]
/** A number from 0 to n-1 that is always the same for the same words. */
export const pick = (s: string, n: number) => seedOf(s) % n
