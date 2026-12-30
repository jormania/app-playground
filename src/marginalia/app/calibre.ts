import { useCallback, useEffect, useRef, useState } from 'react'
import { parseAnswers, type FromSkill } from '../../collection/checks'
import type { ToastInput } from '../../ds'
import { pickDrive, thereNow, type There } from '../../shared/drive'
import type { KeyValueStore } from '../../shared/kvStore'
import { useFolderWatch, type FolderState } from '../../shared/useFolderWatch'
import { readLibrary, type CalibreBook, type Sent } from '../lib/calibre'
import { ANSWERS } from '../lib/fixes'
import { readCalibre, type FromCalibre } from '../lib/kobo'
import { DRIVE } from './drives'

const FOLDER = 'handle:calibre'
/** Calibre's library as it was last read, and what it has put on the Kobo. On this device only. */
const SHELF = 'calibre:library'
const SENT = 'calibre:sent'
const DATABASE = 'metadata.db'
/** Calibre leaves this beside it for as long as it is writing. An old one is a crash's. */
const JOURNAL = 'metadata.db-journal'
const WRITING = 60_000

export interface Shelf { /** The file it was read from, by its date and size. */ sig: string; name: string; at: string; books: CalibreBook[] }
export interface Calibre {
  /** Null where nothing is watched: the example, a phone, a browser that can't remember a folder. */
  state: FolderState | null
  shelf: Shelf | null
  sent: Sent[]
  /** Choose the library's folder, or, in a browser that can't remember one, its `metadata.db`. */
  choose: (files?: FileList) => Promise<void>
  forget: () => Promise<void>
  /** Let the browser ask whether it may be read. */
  ask: () => Promise<void>
  /** The list Calibre left on the Kobo, as a reading found it. */
  sentIs: (list: FromCalibre[]) => Promise<void>
  /** Everything on this device was erased. */
  reset: () => void
}
const fileIn = async (h: FileSystemDirectoryHandle, name: string): Promise<File | null> => { try { return await (await h.getFileHandle(name)).getFile() } catch { return null } }
const bytes = async (f: File) => new Uint8Array(await f.arrayBuffer())
const sigOf = (f: File) => `${f.lastModified} ${f.size}`

/**
 * Calibre's library, looked at every few seconds while the app is open and read again when it has changed (`take`).
 * With the Kobo connected, the list Calibre keeps there is looked at too: a book just sent isn't "only in Calibre",
 * though the Kobo won't know it until it is unplugged.
 */
export function useCalibre({ store, on, there, example, now, toast, named, take, hear }: {
  store: KeyValueStore; on: boolean; there: There | null; example: CalibreBook[] | null; now: () => Date
  toast: (t: ToastInput | string) => void; named: (folder: string) => void; take: (books: CalibreBook[]) => void
  /** What the skill's script answered, beside the library. */ hear: (f: FromSkill) => void
}): Calibre {
  const [state, setState] = useState<FolderState | null>(null)
  const [shelf, setShelf_] = useState<Shelf | null>(null)
  const [sent, setSent] = useState<Sent[]>([])
  const kept = useRef<Shelf | null>(null)
  const setShelf = useCallback((s: Shelf | null) => { kept.current = s; setShelf_(s) }, [])
  /** Seen changed at the last look, and one that couldn't be read. */
  const seen = useRef('')
  const bad = useRef('')
  const listed = useRef('')
  /** The answers as they were last read, and whether a run was going on then. */
  const heard = useRef({ sig: '', busy: false })
  const calls = useRef({ now, toast, named, take, hear, there })
  calls.current = { now, toast, named, take, hear, there }

  const keep = useCallback(async (s: Shelf) => { await store.set(SHELF, s); setShelf(s); calls.current.take(s.books) }, [store, setShelf])
  const sentIs = useCallback(async (list: FromCalibre[]) => {
    const next = list.map(({ uuid, title, author }): Sent => ({ ...(uuid ? { uuid } : {}), title, author }))
    setSent(next)
    await store.set(SENT, next).catch(() => {})
  }, [store])

  useEffect(() => {
    if (!on) return undefined
    let here = true
    void (async () => {
      const [s, l] = [await store.get<Shelf>(SHELF).catch(() => undefined), await store.get<Sent[]>(SENT).catch(() => undefined)]
      if (here && s && !kept.current) setShelf(s)
      if (here && l) setSent(l)
    })()
    return () => { here = false }
  }, [on, store, setShelf])

  const look = useCallback(async (h: FileSystemDirectoryHandle | undefined, asked: boolean): Promise<FolderState> => {
    const say = (s: FolderState) => { setState(s); return s }
    if (!h) return say('none')
    const is = await thereNow(h, async (d) => { await d.getFileHandle(DATABASE); return true })
    if (is !== 'here') return say(is)
    if (calls.current.there === 'here') {
      const kobo = await store.get<FileSystemDirectoryHandle>(DRIVE).catch(() => undefined)
      const list = kobo && ((await fileIn(kobo, 'metadata.calibre')) ?? (await fileIn(kobo, '.metadata.calibre')))
      if (list && sigOf(list) !== listed.current) { const text = await list.text(); const xs = readCalibre(text); if (xs.length) { listed.current = sigOf(list); await sentIs(xs) } }
    }
    const f = await fileIn(h, DATABASE)
    if (!f) return say('away')
    say('here')
    const said = await fileIn(h, ANSWERS)
    // A run that stops saying anything was cut short, so while one goes on it is looked at each time.
    if (said && (heard.current.busy || sigOf(said) !== heard.current.sig)) {
      const answers = parseAnswers(await said.text().catch(() => ''), Date.now())
      if (answers) { heard.current = { sig: sigOf(said), busy: !!answers.work }; calls.current.hear(answers) }
    }
    const sig = sigOf(f)
    if (!asked && (sig === kept.current?.sig || sig === bad.current)) return 'here'
    // Another tab may have read it already.
    const other = asked ? undefined : await store.get<Shelf>(SHELF).catch(() => undefined)
    if (other?.sig === sig) { setShelf(other); return 'here' }
    if (!asked) {
      // One more look before it is read: Calibre may still be at it.
      if (sig !== seen.current) { seen.current = sig; return 'here' }
      const j = await fileIn(h, JOURNAL)
      if (j && Date.now() - j.lastModified < WRITING) return 'here'
    }
    try { await keep({ sig, name: h.name, at: calls.current.now().toISOString(), books: await readLibrary(await bytes(f)) }); bad.current = '' } catch (e) { bad.current = sig; if (asked) throw e }
    return 'here'
  }, [store, keep, sentIs, setShelf])
  const { now: lookNow, ask } = useFolderWatch(store, FOLDER, on, look, () => { setState(null); seen.current = ''; bad.current = ''; listed.current = ''; heard.current = { sig: '', busy: false } })

  const choose = useCallback(async (files?: FileList) => {
    const no = (e: unknown) => calls.current.toast({ message: e instanceof Error && e.message ? e.message : 'Your Calibre library couldn’t be read.', tone: 'danger' })
    const done = (n: number, name: string) => { if (name) calls.current.named(name); calls.current.toast(`Found ${n.toLocaleString('en-GB')} ${n === 1 ? 'book' : 'books'} in Calibre. The ones on your Kobo now have your own tags and series.`) }
    try {
      if (files) {
        const f = [...files].find((x) => x.name === DATABASE)
        if (!f) { no(new Error('Choose the file called metadata.db, in your Calibre library’s folder.')); return }
        const books = await readLibrary(await bytes(f))
        const folder = f.webkitRelativePath.split('/').at(-2) ?? ''
        await keep({ sig: sigOf(f), name: folder, at: calls.current.now().toISOString(), books })
        done(books.length, folder)
        return
      }
      const h = await pickDrive('marginalia-calibre', 'documents')
      if (!h) return
      if (!(await fileIn(h, DATABASE))) { no(new Error('That folder isn’t a Calibre library. Look for the one with metadata.db in it, usually called Calibre Library.')); return }
      await store.set(FOLDER, h)
      await lookNow()
      done(kept.current?.books.length ?? 0, h.name)
    } catch (e) { no(e) }
  }, [keep, lookNow, store])
  const reset = useCallback(() => { setShelf(null); setSent([]); seen.current = ''; bad.current = ''; listed.current = ''; heard.current = { sig: '', busy: false } }, [setShelf])
  const forget = useCallback(async () => { await store.replace([FOLDER, SHELF], []); setShelf(null); setState('none') }, [store, setShelf])

  const shown = example ? { sig: '', name: 'Calibre Library', at: now().toISOString(), books: example } : null
  const demo = useRef<Shelf | null>(null)
  // The same object from one drawing to the next, or everything worked out from it is worked out again.
  if (demo.current?.books !== shown?.books) demo.current = shown
  return { state, shelf: example ? demo.current : on ? shelf : null, sent: example ? NONE : sent, choose, forget, ask, sentIs, reset }
}
const NONE: Sent[] = []
