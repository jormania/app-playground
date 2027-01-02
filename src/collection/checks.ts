/**
 * The check-up Liner Notes and Marginalia give their things, and what is asked of their skill. What is checked is each app's own
 * (`lib/checks.ts` in either); how an answer looks, and how the skill's word comes back, is the same.
 */

/** `bad` is something to fix, `look` something only you can judge, `unknown` not checked yet. */
export type State = 'ok' | 'bad' | 'look' | 'unknown'
export interface Check { id: string; label: string; state: State; detail: string }
/** One thing that can be wrong. `label` is the question and `wrong` the answer when it isn't as it should be; `filter` is its name in Notion too: don't reword it. */
export interface Trouble { label: string; wrong: string; state: 'bad' | 'look'; filter: string; what: string }

/* ── what the skill says back ────────────────────────────────────────────── */
/** `aside`: it couldn't. `files`: it needs other ones. */
export const HOWS = ['aside', 'files', 'done'] as const
export interface Said { how: (typeof HOWS)[number]; /** When, as an ISO time to the second. */ at: string; text: string }
/** `open`: put back by undo, so it is to be done again. `answer`: to a question. */
export type How = Said['how'] | 'open' | 'answer'
export interface Answer { ref: string; how: How; at: string; text: string; /** What the skill found out, for the app to keep. */ set?: Record<string, unknown> }
export interface Work { /** When it last said something. */ at: string; done: number; total: number }
export interface FromSkill { answers: Answer[]; /** A run that is going on. */ work: Work | null }

/** A run that has been silent this long was cut short, whatever it says. */
const SILENT = 10 * 60_000
const isDate = (x: unknown): x is string => typeof x === 'string' && !Number.isNaN(Date.parse(x))
const iso = (d: string) => new Date(d).toISOString()
/**
 * The small file a skill's script writes where the app looks anyway: no Notion, no copying, and no words of Claude's to
 * pay for. Null when it can't be read, as in the moment it is being written.
 */
export function parseAnswers(text: string, now: number): FromSkill | null {
  let f: { answers?: unknown; work?: unknown } | null
  try { f = JSON.parse(text) } catch { return null }
  if (!f || !Array.isArray(f.answers)) return null
  const answers = f.answers.flatMap((x): Answer[] => (x && typeof x.ref === 'string' && x.ref && isDate(x.at) && ([...HOWS, 'open', 'answer'] as unknown[]).includes(x.how)
    ? [{ ref: x.ref, how: x.how, at: iso(x.at), text: String(x.text ?? '').trim().slice(0, 1500), ...(x.set && typeof x.set === 'object' && !Array.isArray(x.set) ? { set: x.set } : {}) }] : []))
  const w = f.work as Partial<Work> | null | undefined
  const work = w && isDate(w.at) && now - Date.parse(w.at) < SILENT && Number.isFinite(w.done) && Number.isFinite(w.total) ? { at: iso(w.at), done: Number(w.done), total: Number(w.total) } : null
  return { answers, work }
}

/* In Notion, one line a person can read and the app reads back. */
const HOW: Record<Said['how'], string> = { aside: 'Not done', files: 'Other files needed', done: 'Done' }
export const saidLine = (s: Said | undefined): string => (s ? `${HOW[s.how]} (${s.at.slice(0, 10)} ${s.at.slice(11, 19)}Z): ${s.text}` : '')
export function saidFrom(line: string): Said | undefined {
  const s = line.trim()
  if (!s) return undefined
  const m = /^(Not done|Other files needed|Done) \((\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)Z\): ?([\s\S]*)$/.exec(s)
  // Written there by hand: it is something to know before the job goes on.
  return m ? { how: HOWS.find((h) => HOW[h] === m[1])!, at: `${m[2]}T${m[3]}.000Z`, text: m[4] } : { how: 'aside', at: '1970-01-01T00:00:00.000Z', text: s }
}
