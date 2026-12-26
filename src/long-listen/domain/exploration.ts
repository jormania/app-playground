import type { Level, ListenerPreferences } from './types'
import type { Room } from '../app/room'

/**
 * The words for the listener's exploration settings — one vocabulary for
 * Settings, the Notion notebook and the curator, so a level means the same
 * thing everywhere.
 */
export const TIME: Record<ListenerPreferences['timePerWeek'], { label: string; words: string; works: [number, number] }> = {
  short: { label: '1 h', words: 'about an hour of music a week', works: [3, 4] },
  standard: { label: '2–3 h', words: 'two or three hours a week', works: [5, 7] },
  generous: { label: '4–5 h', words: 'four or five hours a week', works: [8, 10] },
  abundant: { label: '6 h +', words: 'six hours or more a week', works: [11, 14] },
}

/** `glance`: the few words a one-line summary uses (This week's settings line), readable without Settings beside it. */
export const BREADTH: Record<Level, { label: string; words: string; glance: string }> = {
  1: { label: 'One focus', glance: 'one focus', words: 'one focus — a single composer, one family of works or one tight idea, explored closely' },
  2: { label: 'Close', glance: 'a close circle', words: 'a close circle — a composer and their immediate world, one period' },
  3: { label: 'Several', glance: 'several composers', words: 'several composers around the theme, within one or two periods' },
  4: { label: 'Across eras', glance: 'across eras', words: 'the theme followed across periods, with the connections between eras drawn out' },
  5: { label: 'Centuries', glance: 'across centuries', words: 'the theme traced across centuries, early music to today, with unexpected neighbours' },
}

export const FAMILIARITY: Record<Level, { label: string; words: string; glance: string }> = {
  1: { label: 'Cornerstones', glance: 'the cornerstones', words: 'the great, well-known works — to hear again and know more deeply' },
  2: { label: 'Well loved', glance: 'mostly well loved', words: 'mostly well-known music, with a few lesser-known pieces' },
  3: { label: 'A mix', glance: 'known and new', words: 'a balance of the well known and the unfamiliar' },
  4: { label: 'Off the path', glance: 'off the path', words: 'mostly lesser-known music — neglected masterpieces and side roads' },
  5: { label: 'Rare & new', glance: 'rare and new', words: 'rarities, the avant-garde and the experimental — music almost nobody programmes' },
}

/**
 * The back room's words for the same two scales (26 December 2026): bands and scenes, not composers and periods,
 * and its far end is the experimental edge, never rarity, which its brief rules out (curator/prompts.js `BACK_VOICE`).
 */
const BACK_BREADTH: typeof BREADTH = {
  1: { label: 'One focus', glance: 'one focus', words: 'one focus — one band, one record’s world or one tight idea, explored closely' },
  2: { label: 'Close', glance: 'a close circle', words: 'a close circle — a band and those around it, one scene' },
  3: { label: 'Several', glance: 'several bands', words: 'several bands around the theme, within one or two scenes' },
  4: { label: 'Across eras', glance: 'across decades', words: 'the theme followed across decades, with the lines between them drawn out' },
  5: { label: 'Roots to now', glance: 'roots to now', words: 'the theme traced from its roots before punk to records made this year, with unexpected neighbours' },
}
const BACK_FAMILIARITY: typeof FAMILIARITY = {
  1: { label: 'Cornerstones', glance: 'the cornerstones', words: 'the records a sound is built on — to hear again and know more deeply' },
  2: { label: 'Well loved', glance: 'mostly well loved', words: 'mostly records many people know, with a few lesser-known ones' },
  3: { label: 'A mix', glance: 'known and new', words: 'a balance of the well known and the unfamiliar' },
  4: { label: 'Off the path', glance: 'off the path', words: 'mostly lesser-known records — overlooked bands and side roads' },
  5: { label: 'Far edges', glance: 'the far edges', words: 'the experimental edge — still out there and worth the hour, never a collector’s rarity' },
}

/** A room's words for the two scales: the back room's own, the main hall's elsewhere. */
export const breadthIn = (room: Room): typeof BREADTH => (room === 'back' ? BACK_BREADTH : BREADTH)
export const familiarityIn = (room: Room): typeof FAMILIARITY => (room === 'back' ? BACK_FAMILIARITY : FAMILIARITY)

export const LEVELS: Level[] = [1, 2, 3, 4, 5]
