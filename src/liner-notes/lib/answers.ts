import { HOWS, type Library, type Said, type Todo } from '../domain'
import { list, plural } from './words'

/**
 * What the skill's script says back. It writes one small file at the top of the music folder, where the app
 * looks anyway: no Notion, no copying, and no words of Claude's to pay for. LINER_NOTES.md, "For the skill",
 * has its form; the script writes it as it goes along, so that it can be followed while it works.
 */
export const ANSWERS = 'liner-notes.json'

/** `open`: put back by undo, so it is to be done again. `answer`: to a question. */
type How = Said['how'] | 'open' | 'answer'
export interface Answer { ref: string; how: How; at: string; text: string }
export interface Work { /** When it last said something. */ at: string; done: number; total: number }
export interface FromSkill { answers: Answer[]; /** A run that is going on. */ work: Work | null }

/** A run that has been silent this long was cut short, whatever it says. */
const SILENT = 10 * 60_000

const isDate = (x: unknown): x is string => typeof x === 'string' && !Number.isNaN(Date.parse(x))
/** Null when it can't be read, as in the moment it is being written. */
export function parseAnswers(text: string, now: number): FromSkill | null {
  let f: { answers?: unknown; work?: unknown } | null
  try { f = JSON.parse(text) } catch { return null }
  if (!f || !Array.isArray(f.answers)) return null
  const answers = f.answers.flatMap((x): Answer[] => (x && typeof x.ref === 'string' && x.ref && isDate(x.at) && ([...HOWS, 'open', 'answer'] as unknown[]).includes(x.how) ? [{ ref: x.ref, how: x.how, at: iso(x.at), text: String(x.text ?? '').trim().slice(0, 1500) }] : []))
  const w = f.work as Partial<Work> | null | undefined
  const work = w && isDate(w.at) && now - Date.parse(w.at) < SILENT && Number.isFinite(w.done) && Number.isFinite(w.total) ? { at: iso(w.at), done: Number(w.done), total: Number(w.total) } : null
  return { answers, work }
}
const bare = (id: string) => id.replace(/-/g, '')
const iso = (d: string) => new Date(d).toISOString()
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

/* ── in Notion, one line a person can read and the app reads back ─────────── */
const HOW: Record<Said['how'], string> = { aside: 'Not done', files: 'Other files needed', done: 'Done' }
export const saidLine = (s: Said | undefined): string => (s ? `${HOW[s.how]} (${s.at.slice(0, 10)} ${s.at.slice(11, 19)}Z): ${s.text}` : '')
export function saidFrom(line: string): Said | undefined {
  const s = line.trim()
  if (!s) return undefined
  const m = /^(Not done|Other files needed|Done) \((\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)Z\): ?([\s\S]*)$/.exec(s)
  // Written there by hand: it is something to know before the job goes on.
  return m ? { how: HOWS.find((h) => HOW[h] === m[1])!, at: `${m[2]}T${m[3]}.000Z`, text: m[4] } : { how: 'aside', at: '1970-01-01T00:00:00.000Z', text: s }
}
