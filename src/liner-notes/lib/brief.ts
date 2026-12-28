import type { Kind, Todo } from '../domain'

export const KIND: Record<Kind, { label: string; verb: string; about: string }> = {
  add: { label: 'Add', verb: 'Add', about: 'Music that isn’t on the player yet' },
  replace: { label: 'Better copy', verb: 'Replace', about: 'It is there, in a quality that should be better' },
  fill: { label: 'Missing tracks', verb: 'Complete', about: 'The album is there with holes in it' },
  remove: { label: 'Take off', verb: 'Take off', about: 'It goes to the laptop’s “removed” folder, never deleted' },
  tags: { label: 'Fix tags or cover', verb: 'Fix the tags of', about: 'The player shows it wrong' },
  ask: { label: 'Question', verb: 'Question', about: 'Something to ask the skill' },
}

export const nameOf = (t: Pick<Todo, 'artist' | 'title' | 'detail'>) => [t.artist, t.title].filter(Boolean).join(', ') || t.detail || 'Untitled'

/** What the files should be when they are still to be found: the skill's own standard. */
export function lookFor(t: Pick<Todo, 'kind' | 'was'>): string {
  if (t.kind === 'fill') { const f = /^(.*?), \d+ tracks?/.exec(t.was)?.[1]; return f ? `the same as the rest: ${f}` : 'the same format as the rest' }
  return 'FLAC, or MP3 at 320. 192 will do, 128 and 160 won’t'
}

const line = (t: Todo): string => {
  const out = [`${KIND[t.kind].verb}${t.kind === 'ask' ? ':' : ''} ${nameOf(t)}${t.year ? ` (${t.year})` : ''}`]
  if (t.kind === 'add') out.push(`category: ${t.category || 'ask me'}`)
  if (t.source) out.push(`new files: "${t.source}" in the music folder`)
  else if (t.kind === 'add' || t.kind === 'replace' || t.kind === 'fill') out.push('new files: in the music folder')
  if (t.folder) out.push(`on the player: "${t.folder}"${t.was && t.kind !== 'remove' ? `, now ${t.was.replace(/ \([^)]*\)$/, '')}` : ''}`)
  if (t.detail && nameOf(t) !== t.detail) out.push(`note: ${t.detail}`)
  return out.join('\n   ')
}

/**
 * What to paste to the skill. It carries every decision already made, so the skill has nothing to ask and
 * nothing to scan that was scanned here; and it reports nowhere, because the next reading sees what was done.
 */
export function brief(todos: Todo[], away = false): string {
  const jobs = todos.filter((t) => t.state === 'ready' && !t.dropped)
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
