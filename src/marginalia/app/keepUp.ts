/**
 * What keeps the app fresh by itself, whichever page is open: what your authors bring out, asked of Open Library about once
 * a month. It runs only once looking things up there is on (`settings.askLibrary`), never while something else is being
 * looked up or read, and it gives way to whatever you press.
 */
import { useEffect, useMemo, useState } from 'react'
import { watched, type Theirs } from '../lib/authors'
import { answered } from '../lib/openLibrary'
import { useLibrary } from './state'

/** After how many days what is new by an author is asked again, and what else they wrote. */
const [NEW, REST] = [30, 180]
const gone = (on: string, today: string) => (Date.parse(today) - Date.parse(on)) / 86_400_000
/** A new year moves what counts as new. */
export const oldNews = (on: string | undefined, today: string) => !on || gone(on, today) > NEW || on.slice(0, 4) !== today.slice(0, 4)
export const oldRest = (on: string | undefined, today: string) => !on || gone(on, today) > REST
/** The page gets to settle first. */
const AFTER = 3000

/** Asks by itself, each of them once a day at most. False when there is nothing to do, or it may not. */
export function useQuietly(todo: Theirs[], what: 'all' | 'new', hold = false) {
  const { showing, online, today, author, lookAuthors, settings, freshHad } = useLibrary()
  const [tried, setTried] = useState<ReadonlySet<string>>(new Set())
  const next = todo.filter((a) => !tried.has(`${today} ${a.name}`))
  // What was kept has to be there first, or everything looks as if it had never been asked.
  const go = showing === 'mine' && online && settings.askLibrary && freshHad > 0 && !hold && !author && next.length > 0
  useEffect(() => {
    if (go) void lookAuthors(next, true, what).then((done) => { if (done) setTried((t) => new Set([...t, ...next.map((a) => `${today} ${a.name}`)])) })
  }, [go]) // eslint-disable-line react-hooks/exhaustive-deps
}

export function useKeepUp() {
  const { lib, ready, showing, today, fresh, looking, reading, settings, updateSettings } = useLibrary()
  const [settled, setSettled] = useState(false)
  useEffect(() => { const t = setTimeout(() => setSettled(true), AFTER); return () => clearTimeout(t) }, [])
  const due = useMemo(() => (showing === 'mine' && settings.askLibrary ? watched(lib, today).filter((a) => oldNews(fresh[a.name]?.on, today)) : []), [lib, today, showing, fresh, settings.askLibrary])
  useQuietly(due, 'new', !settled || !!looking || !!reading)
  // A phone never presses "Look up": its books come from Notion, looked up already. That was your yes, so it holds there too, until you say otherwise.
  const said = ready && showing === 'mine' && !settings.askLibrary && !settings.askSaid && !lib.reading && !!lib.elsewhere && lib.books.some((b) => answered(b.asked))
  useEffect(() => { if (said) updateSettings({ askLibrary: true }) }, [said, updateSettings])
}
