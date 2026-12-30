import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { foldText } from './text'

const Asked = createContext<readonly string[]>([])
/** The words being looked for, for every `<Found>` inside. One letter is on every line, so it is marked on none. */
export function Finding({ query, children }: { query: string; children: ReactNode }) {
  const words = useMemo(() => [...new Set(foldText(query).split(/\s+/))].filter((w) => w.length > 1), [query])
  return <Asked.Provider value={words}>{children}</Asked.Provider>
}
/** Where the words stand in a text, as `foldText` compares them: [from, to) in the text itself, in order, never overlapping. */
export function placesOf(text: string, words: readonly string[]): [number, number][] {
  if (!words.length || !text) return []
  // Folding can change how long a text is, so each folded letter remembers the one it came from.
  let folded = ''
  const from: number[] = []
  let at = 0
  for (const c of text) {
    const f = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    for (let i = 0; i < f.length; i += 1) from.push(at)
    folded += f
    at += c.length
  }
  from.push(text.length)
  const found: [number, number][] = []
  for (const w of words) for (let i = folded.indexOf(w); i >= 0; i = folded.indexOf(w, i + w.length)) found.push([from[i], from[i + w.length]])
  return found.sort((a, b) => a[0] - b[0] || b[1] - a[1]).reduce<[number, number][]>((out, [a, b]) => {
    const last = out.at(-1)
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else if (b > a) out.push([a, b])
    return out
  }, [])
}
/** A text with the words you looked for marked in it, or just the text. The app styles `mark`. */
export function Found({ children: text }: { children: string }) {
  const words = useContext(Asked)
  const places = useMemo(() => placesOf(text, words), [text, words])
  if (!places.length) return <>{text}</>
  const out: ReactNode[] = []
  let at = 0
  for (const [a, b] of places) { out.push(text.slice(at, a), <mark key={a}>{text.slice(a, b)}</mark>); at = b }
  return <>{out}{text.slice(at)}</>
}
