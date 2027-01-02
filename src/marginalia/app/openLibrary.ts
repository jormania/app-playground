/**
 * Asking Open Library about many things, so that it can be interrupted anywhere: by a closed tab, a lost connection, a
 * book it chokes on, or Stop. Every answer is kept the moment it comes, and what has one is never asked about again.
 *
 * Books: what it didn't know is asked again after half a year (`askAgain`). What is left to ask is worked out from the library itself (`toAsk`), so there is no list to lose. A run that was
 * cut short is remembered on this device and goes on by itself; one you stopped waits for you.
 * Authors (what else they wrote, and what they brought out lately): when one is opened, or by itself once you have asked for
 * your books to be looked up. What runs by itself gives way to what you press.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { KeyValueStore } from '../../shared/kvStore'
import { oneTab } from '../../shared/oneTab'
import { plural } from '../../shared/words'
import type { ToastInput } from '../../ds'
import type { Book, Library } from '../domain'
import type { Theirs } from '../lib/authors'
import { knowingOf } from '../lib/choose'
import { dayOf } from '../lib/merge'
import { likeThis } from '../lib/alike'
import { newBy } from '../lib/fresh'
import { sinceThen } from '../lib/justOut'
import { answered, askAbout, askAgain, askEach, moreBy, Unreachable, type Asking, type Idea } from '../lib/openLibrary'
import type { Settings } from '../store/settings'

/** Set while a run isn't finished. */
const LEFT = 'look:unfinished'
const HAD = 'ideas'
const FRESH = 'fresh'
const ALIKE = 'alike'
/** Set once the books an earlier version took for unknown are put up to be asked again: it asked in a way that missed many. */
const AGAIN = 'look:rechecked:2'
const FIRST = 1500
/** When it didn't answer, it is left alone this long. */
export const LATER = 5 * 60_000

export interface Looking { done: number; total: number; name: string; /** It was asked to wait. */ busy?: boolean; /** Nobody pressed for it. */ quiet?: boolean; /** Only for what is new. */ fresh?: boolean }
/** What Open Library said of an author, and when. */
export interface AskedOf { on: string; of: Idea[] }
/** Books it can be asked about, and those it hasn't been. */
export const askable = (l: Library) => l.books.filter((b) => !b.gone && !!b.author)
export const toAsk = (l: Library) => askable(l).filter((b) => !answered(b.asked))
/** What was kept, whatever an older version of the app kept there. */
const asKept = (x: unknown): Record<string, AskedOf> => Object.fromEntries(Object.entries(x && typeof x === 'object' ? x : {}).filter(([, v]) => v && typeof v === 'object' && Array.isArray((v as AskedOf).of)))
const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Something went wrong.')

interface With {
  store: KeyValueStore; asking?: Asking; online: boolean
  /** Your own library is open, and nothing else is using it. */
  free: boolean
  mine: boolean
  settings: Settings
  libRef: RefObject<Library>; showingRef: RefObject<'demo' | 'mine'>; nowRef: RefObject<() => Date>
  change: (fn: (l: Library) => Library, where?: 'demo' | 'mine') => Promise<boolean>
  toast: (t: ToastInput | string) => void
  updateSettings: (p: Partial<Settings>) => void
}

export function useOpenLibrary({ store, asking, online, free, mine, settings, libRef, showingRef, nowRef, change, toast, updateSettings }: With) {
  const [looking, setLooking] = useState<Looking | null>(null)
  /** 'down' when it didn't answer, 'cut' when the run ended some other way. */
  const [left, setLeft] = useState<'' | 'down' | 'cut'>('')
  const run = useRef<AbortController | null>(null)
  const lookUp = useCallback(async (some: Book[] | 'rest', quiet = false) => {
    if (run.current) return
    const rest = some === 'rest'
    const where = showingRef.current
    const day = dayOf(nowRef.current())
    const never = rest ? toAsk(libRef.current) : []
    // Those never asked about go first. With none left, it is the turn of those it didn't know half a year ago.
    const books = !rest ? some : never.length ? never : askable(libRef.current).filter((b) => askAgain(b.asked, day))
    if (!books.length) { if (rest) { setLeft(''); await store.del(LEFT).catch(() => {}) } return }
    const stop = new AbortController()
    run.current = stop
    let [done, found, full] = [0, 0, false]
    const count = () => (never.length ? { done: askable(libRef.current).length - toAsk(libRef.current).length, total: askable(libRef.current).length } : { done, total: books.length })
    const go = async () => {
      stop.signal.throwIfAborted()
      setLooking({ ...count(), name: books[0].title })
      const skipped = await askEach(books, async (b, how) => {
        const now = showingRef.current === where ? libRef.current.books.find((x) => x.id === b.id) : b
        // Another tab or device has asked meanwhile, or the book is gone.
        if (!now || (rest && answered(now.asked) && !askAgain(now.asked, day))) return false
        const say = (busy: boolean) => setLooking({ ...count(), name: now.title, busy })
        say(false)
        const said = where === 'demo' ? { on: day, key: '/works/demo', ...now.asked } : await askAbout(now, day, { ...how, onBusy: () => say(true) })
        // What it knew before, it hasn't forgotten.
        const asked = said.unknown && now.asked?.key ? { ...now.asked, on: day } : said
        stop.signal.throwIfAborted()
        // Not kept, not done: with the disk full, going on would ask for nothing.
        if (!(await change((l) => ({ ...l, books: l.books.map((x) => (x.id === b.id ? { ...x, asked, unsent: { ...x.unsent, facts: true as const } } : x)) }), where))) { full = true; stop.abort(); return true }
        done += 1
        if (asked.key) found += 1
        return true
      }, { ...asking, signal: stop.signal })
      return skipped.length
    }
    let skipped = 0
    try {
      if (rest && where === 'mine') { await store.set(LEFT, true).catch(() => {}); setLeft('cut') }
      await oneTab('marginalia:open-library', async (signal) => { signal.addEventListener('abort', () => stop.abort()); skipped = await go() })
      if (rest) { setLeft(''); await store.del(LEFT).catch(() => {}) }
      if (!quiet && where === showingRef.current && (done || skipped)) toast(!rest && books.length === 1 ? (found ? 'Found it in Open Library.' : done ? 'Open Library doesn’t know this one. You can add the details yourself.' : 'Open Library couldn’t look this one up. You can add the details yourself.')
        : `Open Library knew ${found} of the ${plural(done, 'book')}.${skipped ? ` ${plural(skipped, 'book')} got no answer. You can try again later.` : ''}`)
    } catch (e) {
      // Tried again on another day: what is asked can't be kept now.
      if (full) setLeft('')
      else if (!stop.signal.aborted) {
        // Whatever it was, it isn't tried again at once.
        if (rest) setLeft('down')
        // How far it got, and that it goes on, is said where the button was.
        if (!quiet && !(rest && e instanceof Unreachable)) toast({ message: message(e), tone: 'danger' })
      }
    } finally { run.current = null; setLooking(null) }
  }, [asking, change, libRef, nowRef, showingRef, store, toast])

  /** Everything not asked about yet. Pressed once, it is wanted for the books that come later as well. */
  const lookUpRest = useCallback(async (quiet = false) => {
    if (!quiet && showingRef.current === 'mine' && toAsk(libRef.current).length > 1) updateSettings({ askLibrary: true })
    await lookUp('rest', quiet)
  }, [libRef, lookUp, showingRef, updateSettings])
  /** By hand: it doesn't go on by itself after this. */
  const stopLooking = useCallback(() => { run.current?.abort(); setLeft(''); void store.del(LEFT).catch(() => {}) }, [store])

  useEffect(() => {
    if (!mine) return
    void (async () => {
      if (!(await store.get(AGAIN))) {
        if (libRef.current.books.some((b) => b.asked?.unknown)) await change((l) => ({ ...l, books: l.books.map((b) => (b.asked?.unknown ? { ...b, asked: { on: b.asked.on } } : b)) }), 'mine')
        if (libRef.current.books.some((b) => b.asked && !answered(b.asked))) await store.set(LEFT, true)
        await store.set(AGAIN, true)
      }
      if ((await store.get(LEFT)) && !run.current) setLeft((l) => l || 'cut')
    })().catch(() => {})
  }, [mine, store, libRef, change])
  // Back online, it needn't wait out the pause.
  useEffect(() => { if (!online) setLeft((l) => l && 'cut') }, [online])
  useEffect(() => {
    if (!mine || !free || !online || !left || looking || !settings.askLibrary) return undefined
    const t = setTimeout(() => void lookUp('rest'), left === 'down' ? LATER : FIRST)
    return () => clearTimeout(t)
  }, [mine, free, online, left, looking, settings.askLibrary, lookUp])

  /* ── what else an author wrote ───────────────────────────────────────── */
  const [ideas, setIdeas] = useState<Record<string, AskedOf>>({})
  const [author, setAuthor] = useState<Looking | null>(null)
  const [fresh, setFresh] = useState<Record<string, AskedOf>>({})
  /** Goes up when what was kept has been fetched. */
  const [freshHad, setFreshHad] = useState(0)
  const authors = useRef<{ stop: AbortController; quiet: boolean; byHand?: true } | null>(null)
  useEffect(() => { if (mine) void Promise.all([store.get(HAD), store.get(FRESH)]).then(([had, lately]) => { setIdeas(asKept(had)); setFresh(asKept(lately)); setFreshHad((n) => n + 1) }).catch(() => {}) }, [store, mine])
  /** The day you last said Stop. */
  const stopped = useRef('')
  /** False when it had to give way, so that whoever asked can ask again. */
  const lookAuthors = useCallback(async (some: Theirs[], quiet = false, what: 'all' | 'new' = 'all'): Promise<boolean> => {
    if (!some.length) return true
    // You said Stop: what runs by itself takes that for today.
    if (!quiet) stopped.current = ''
    else if (stopped.current === dayOf(nowRef.current())) return true
    if (authors.current && (quiet || !authors.current.quiet)) return false
    authors.current?.stop.abort()
    const stop = new AbortController()
    const own: NonNullable<typeof authors.current> = { stop, quiet }
    authors.current = own
    const [on, lang] = [dayOf(nowRef.current()), knowingOf(libRef.current, dayOf(nowRef.current())).language]
    let done = 0
    try {
      const skipped = await askEach(some, async (a, how) => {
        const say = (busy: boolean) => setAuthor({ done, total: some.length, name: a.name, busy, quiet, fresh: what === 'new' })
        say(false)
        const with_ = { ...how, onBusy: () => say(true) }
        if (what === 'all') {
          const of = await moreBy(a.name, a.books.map((b) => ({ title: b.title, key: b.asked?.key })), lang, with_)
          stop.signal.throwIfAborted()
          setIdeas(await store.update<Record<string, AskedOf>>(HAD, (x) => ({ ...asKept(x), [a.name]: { on, of: of.slice(0, 12) } })))
        }
        // Three more questions: for the one you opened, and not for a whole list of them, which the new books ask about themselves.
        if (what === 'all' && some.length > 1) { done += 1; return true }
        const lately = await newBy(a.name, a.books, lang ?? 'en', Number(on.slice(0, 4)), with_)
        stop.signal.throwIfAborted()
        setFresh(await store.update<Record<string, AskedOf>>(FRESH, (x) => ({ ...asKept(x), [a.name]: { on, of: sinceThen(asKept(x)[a.name], lately, on) } })))
        done += 1
        return true
      }, { ...asking, signal: stop.signal })
      if (skipped.length && !quiet) toast(`Open Library had no answer about ${skipped.length === 1 ? skipped[0].name : plural(skipped.length, 'author')}. You can try again later.`)
    } catch (e) { if (!stop.signal.aborted && !quiet) toast({ message: message(e), tone: 'danger' }) } finally { if (authors.current === own) { authors.current = null; setAuthor(null) } }
    return !stop.signal.aborted || !!own.byHand
  }, [asking, libRef, nowRef, store, toast])
  /** One press for both: what else some of them wrote, and then what all of them brought out lately. Stop ends the two. */
  const halted = useRef(false)
  const lookAuthorsUp = useCallback(async (all: Theirs[], lately: Theirs[]) => {
    halted.current = false
    // Asked for once, it is wanted from then on, unless you switched that off.
    if (showingRef.current === 'mine' && !settings.askSaid) updateSettings({ askLibrary: true })
    if (await lookAuthors(all) && !halted.current) await lookAuthors(lately, false, 'new')
  }, [lookAuthors, settings.askSaid, showingRef, updateSettings])
  const stopAuthors = useCallback(() => { halted.current = true; stopped.current = dayOf(nowRef.current()); if (authors.current) { authors.current.byHand = true; authors.current.stop.abort() } }, [nowRef])

  /* ── what is like a book you liked ───────────────────────────────────── */
  const [alike, setAlike] = useState<Record<string, AskedOf>>({})
  const [liking, setLiking] = useState<{ id: string; busy?: boolean } | null>(null)
  const like = useRef<AbortController | null>(null)
  useEffect(() => { if (mine) void store.get(ALIKE).then((x) => setAlike(asKept(x))).catch(() => {}) }, [store, mine])
  const lookAlike = useCallback(async (book: Book) => {
    if (like.current) return
    const stop = new AbortController()
    like.current = stop
    const [on, lang, where] = [dayOf(nowRef.current()), knowingOf(libRef.current, dayOf(nowRef.current())).language, showingRef.current]
    try {
      const skipped = await askEach([book], async (b0, how) => {
        const with_ = { ...how, onBusy: () => setLiking({ id: b0.id, busy: true }) }
        setLiking({ id: b0.id })
        let b = libRef.current.books.find((x) => x.id === b0.id) ?? b0
        // What it is about comes first, where that was never asked.
        if (!answered(b.asked) && b.author) {
          const asked = await askAbout(b, on, with_)
          stop.signal.throwIfAborted()
          b = { ...b, asked }
          await change((l) => ({ ...l, books: l.books.map((x) => (x.id === b0.id ? { ...x, asked, unsent: { ...x.unsent, facts: true as const } } : x)) }), where)
        }
        const of = await likeThis(b, libRef.current, lang, with_)
        stop.signal.throwIfAborted()
        setAlike(await store.update<Record<string, AskedOf>>(ALIKE, (x) => ({ ...asKept(x), [b0.id]: { on, of } })))
        return true
      }, { ...asking, signal: stop.signal })
      if (skipped.length) toast('Open Library didn’t answer. You can try again later.')
    } catch (e) { if (!stop.signal.aborted) toast({ message: message(e), tone: 'danger' }) } finally { like.current = null; setLiking(null) }
  }, [asking, change, libRef, nowRef, showingRef, store, toast])
  const stopAlike = useCallback(() => like.current?.abort(), [])

  /** Another library is opened, or this one is erased: nothing may be written into it any more. */
  const halt = useCallback((erased = false) => { halted.current = true; run.current?.abort(); authors.current?.stop.abort(); like.current?.abort(); if (erased) { setLeft(''); setIdeas({}); setFresh({}); setAlike({}) } }, [])
  useEffect(() => () => halt(), [halt])
  return { looking, left, lookUp, lookUpRest, stopLooking, ideas, fresh, freshHad, author, lookAuthors, lookAuthorsUp, stopAuthors, alike, liking, lookAlike, stopAlike, halt }
}
