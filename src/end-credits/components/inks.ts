import { hash } from '../../shared/notionFiles'

/**
 * Posters for titles that have no picture: a few plain shapes in fourteen sets of inks, always the same for the same
 * title. They are objects, so they look the same by day and by night.
 */
export interface Inks { paper: string; ink: string; spot: string }
const INKS: Inks[] = [
  { paper: '#14324a', ink: '#f2ead8', spot: '#e2633b' }, { paper: '#c8442f', ink: '#fbf1e3', spot: '#1c2230' }, { paper: '#1f4d45', ink: '#eef3e2', spot: '#e8a13c' }, { paper: '#e9e2d3', ink: '#1d2433', spot: '#c23a2b' },
  { paper: '#3a2450', ink: '#f4e9f2', spot: '#ef8a9b' }, { paper: '#20242b', ink: '#f1f1ec', spot: '#5fb7c4' }, { paper: '#7d1f35', ink: '#fbe9dd', spot: '#e9b28c' }, { paper: '#9fb9bd', ink: '#15252e', spot: '#8d2f2a' },
  { paper: '#4a5a2c', ink: '#f4f1de', spot: '#d8c8a0' }, { paper: '#e7b9ab', ink: '#3a1a24', spot: '#27536b' }, { paper: '#0f5a6b', ink: '#eaf4f1', spot: '#f3a37c' }, { paper: '#c9ced4', ink: '#182338', spot: '#3c5fa8' },
  { paper: '#5b3a26', ink: '#f6e9d6', spot: '#7fb5a4' }, { paper: '#2c3f8f', ink: '#eff0fa', spot: '#f08a5d' },
]
const seed = (s: string) => parseInt(hash(s), 36)
export const inksOf = (title: string): Inks => INKS[seed(title) % INKS.length]
/** A number from 0 to n-1 that is always the same for the same words. */
export const pick = (s: string, n: number) => seed(`${s}·`) % n
