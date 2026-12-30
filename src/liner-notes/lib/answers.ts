import type { Answer, How } from '../../collection/checks'
import type { Library, Todo } from '../domain'
import { list, plural } from './words'

export { parseAnswers, saidFrom, saidLine, type Answer, type FromSkill, type Work } from '../../collection/checks'

/**
 * What the skill's script says back. It writes one small file at the top of the music folder, where the app
 * looks anyway: no Notion, no copying, and no words of Claude's to pay for. LINER_NOTES.md, "For the skill",
 * has its form; the script writes it as it goes along, so that it can be followed while it works.
 */
export const ANSWERS = 'liner-notes.json'

const bare = (id: string) => id.replace(/-/g, '')
export const answerKey = (x: Answer) => `${x.ref} ${x.how} ${x.at}`

/** Bring the answers not yet heard into the list. `heard` comes back with those that found their job. */
export function takeAnswers(lib: Library, answers: Answer[], heard: string[], day: string): { library: Library; heard: string[]; news: { t: Todo; how: How }[] } {
  const known = new Set(heard)
  const fresh = new Map(answers.filter((x) => !known.has(answerKey(x))).map((x) => [x.ref, x]))
  const news: { t: Todo; how: How }[] = []
  const took: string[] = []
  const todos = lib.todos.map((t): Todo => {
    // A list read from Notion knows a job by its row.
    const x = fresh.get(t.id) ?? (t.notionId ? fresh.get(bare(t.notionId)) ?? fresh.get(t.notionId) : undefined)
    if (!x || t.dropped) return t
    took.push(answerKey(x))
    const say = (n: Todo) => { news.push({ t: n, how: x.how }); return { ...n, unsent: true as const } }
    if (x.how === 'open') return t.state === 'done' && t.result !== BY_HAND ? say({ ...t, state: 'ready', doneOn: null, result: '', said: undefined }) : t.said ? say({ ...t, said: undefined }) : t
    // Ticked off since, by you or by a reading.
    if (t.state === 'done') return t
    // Looked into again with the same outcome: no news.
    if (t.said?.how === x.how && t.said.text === x.text) return t
    if (x.how === 'answer') return say({ ...t, state: 'done', doneOn: day, result: x.text, said: undefined })
    return say({ ...t, state: 'ready', said: { how: x.how, at: x.at, text: x.text } })
  })
  // Only what the file still says needs remembering.
  const still = new Set(answers.map(answerKey))
  return { library: news.length ? { ...lib, todos } : lib, heard: [...heard.filter((k) => still.has(k)), ...took], news }
}
export const BY_HAND = 'Ticked by hand'

/** Said once, when the answers come in. */
export function newsWords(news: { t: Todo; how: How }[]): string {
  const of = (...h: How[]) => news.filter((x) => h.includes(x.how)).map((x) => x.t.title || x.t.artist || 'a question')
  const [done, not, answered, open] = [of('done'), of('aside', 'files'), of('answer'), of('open')]
  return [
    done.length && `The skill did ${done.length < 4 ? list(done) : plural(done.length, 'job')}.`,
    not.length && `It couldn’t do ${not.length < 4 ? list(not) : plural(not.length, 'job')}: the to-do list says why.`,
    answered.length && `${answered.length === 1 ? 'Your question has' : `${answered.length} questions have`} an answer.`,
    open.length && `${open.length < 4 ? list(open) : plural(open.length, 'job')} put back by undo.`,
  ].filter(Boolean).join(' ').replace(/^It couldn’t/, 'The skill couldn’t')
}
