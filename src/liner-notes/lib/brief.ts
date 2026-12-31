import type { Kind, Todo } from '../domain'
import { isEvery } from './shows'

export const KIND: Record<Kind, { label: string; verb: string; about: string }> = {
  add: { label: 'Add to the player', verb: 'Add', about: 'Music that isn’t on it yet.' },
  replace: { label: 'Replace with a better copy', verb: 'Replace', about: 'New files take its place. The old ones are kept on your laptop.' },
  fill: { label: 'Add the missing tracks', verb: 'Complete', about: 'The album stays, and gets the tracks it’s missing.' },
  remove: { label: 'Remove from the player', verb: 'Remove from the player:', about: 'It moves to a folder on your laptop. Nothing is deleted, so it can come back.' },
  tags: { label: 'Correct names or cover', verb: 'Fix the tags of', about: 'For when the player shows a wrong artist, title, order or picture.' },
  ask: { label: 'Ask a question', verb: 'Question', about: 'The skill answers it. Nothing changes.' },
}

export const nameOf = (t: Pick<Todo, 'artist' | 'title' | 'detail'>) => [t.artist, t.title].filter(Boolean).join(', ') || t.detail || 'Untitled'

/** What a job says the copy was, after "Now" or "Was". The message to the skill keeps its own words. */
export const wasWords = (was: string) => was.replace(/ \([^)]*\)$/, '').replace(/^Mixed: (.*), (\d+ tracks?)$/, '$2 of mixed quality: $1')
/** What the files should be when they are still to be found: the skill's own standard. */
export function lookFor(t: Pick<Todo, 'kind' | 'was'>): string {
  if (t.kind === 'fill') { const f = /^(.*?), \d+ tracks?/.exec(t.was)?.[1]; return f ? `the same as the rest: ${f}` : 'the same format as the rest' }
  return 'FLAC, or MP3 at 320. 192 will do, 128 and 160 won’t'
}

/** The script reads one line at a time, so a note of several becomes one. */
const flat = (s: string) => s.trim().replace(/\s*\n\s*/g, (gap, at: number, all: string) => (/[.,;:!?]/.test(all[at - 1] ?? '') || /\p{Ll}/u.test(all[at + gap.length] ?? '') ? ' ' : '. '))

const line = (x: Todo): string => {
  if (isEvery(x)) return `Fit the covers and track numbers of every album on the player\n   ref: ${x.id}`
  const t = { ...x, detail: flat(x.detail) }
  const out = [`${KIND[t.kind].verb}${t.kind === 'ask' ? ':' : ''} ${nameOf(t)}${t.year ? ` (${t.year})` : ''}`]
  if (t.kind === 'add') {
    // Settled here, so said apart: the name above can't be taken apart again, and the files' own tags may say something else.
    if (!t.folder && t.artist) out.push(`artist: ${t.artist}`)
    if (!t.folder && t.title) out.push(`album: ${t.title}`)
    out.push(`category: ${t.category || 'ask me'}`)
  }
  if (t.kind === 'add' && t.folder && !t.source) out.push('its files: in “Music - removed from player” on the laptop if they came off through you, otherwise ask me')
  else if (t.source) out.push(`new files: "${t.source}" in the music folder`)
  else if (t.kind === 'add' || t.kind === 'replace' || t.kind === 'fill') out.push('new files: in the music folder')
  if (t.folder) out.push(`${t.kind === 'add' ? 'where it was on the player' : 'on the player'}: "${t.folder}"${t.was && t.kind !== 'remove' && t.kind !== 'add' ? `, now ${t.was.replace(/ \([^)]*\)$/, '')}` : ''}`)
  if (t.detail && nameOf(t) !== t.detail) out.push(`note: ${t.detail}`)
  // By this the script's answer finds its way back to the job.
  out.push(`ref: ${t.id}`)
  return out.join('\n   ')
}

/** Ready, and not answered yet: what it couldn't do or says it did isn't asked again as it is. */
export const toHandOver = (t: Todo) => t.state === 'ready' && !t.dropped && !t.said

/**
 * What to paste to the skill. It carries every decision already made, so the skill has nothing to ask and
 * nothing to scan that was scanned here; and it reports nowhere, because the next reading sees what was done.
 * The skill's script reads these lines as they are: a change of wording is a change there too (LINER_NOTES.md, "For the skill").
 */
export function brief(todos: Todo[], away = false): string {
  const jobs = todos.filter(toHandOver)
  return [
    `Use the music-library skill for this. ${away ? 'The player wasn’t connected when I copied this: check, and ask me to connect it if it still isn’t.' : 'The player is connected.'}`,
    'These are my decisions from Liner Notes: artist, title, year and category are settled, so don’t ask again. Ask only if the files don’t match what is written here.',
    '',
    ...jobs.map((t, i) => `${i + 1}. ${line(t)}`),
    '',
    'Before you call a track too short or missing, check it against the published track list and say where you looked.',
    'Copy new music to the player as well as filing it on the laptop. Tell me in one line each what was done and what wasn’t. Don’t update Notion, except to mark “Very short” fine where the published length agrees: Liner Notes reads the player afterwards and ticks off what it finds.',
  ].join('\n')
}
/** For a phone, on the way to finding music: what is still to be found, and in what quality. */
export const shoppingList = (todos: Todo[]): string => todos.filter((t) => t.state === 'looking' && !t.dropped)
  .map((t) => `${nameOf(t)}${t.year ? ` (${t.year})` : ''}: ${t.detail ? `${t.detail}. ` : ''}Look for ${lookFor(t)}.`).join('\n')
