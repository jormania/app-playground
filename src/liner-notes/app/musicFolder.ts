import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeyValueStore } from '../../shared/kvStore'
import { ANSWERS, parseAnswers, type FromSkill } from '../lib/answers'
import { alreadyFiled, readArrivals, type Arrival } from '../lib/arrivals'
import type { HeardBefore } from '../lib/scan'
import { allowed, canRemember, noteIn, peek } from '../lib/source'
import { lookAt, OTHER_MUSIC, PACKED, stampAll, stampOf, type Stamped, type Standing } from '../lib/watch'

export const MUSIC = 'handle:music'
/** What each release's folder was at the last look, so that what came while the app was closed is seen to be new. */
const STANDING = 'music:standing'
const HEARD = 'music:heard'
/** Between two looks. Behind another window the browser makes it a minute by itself. A large folder is given rest in proportion. */
const EVERY = 4000
const REST = 15

export interface Folder {
  /** `none`: not chosen yet. `unsure`: the browser would have to ask first. */
  state: 'none' | 'unsure' | 'away' | 'here'
  /** Music files that are still being copied in. */
  arriving: number
  /** Archives nobody has unpacked, and music that is neither MP3 nor FLAC. */
  packed: string[]
  other: string[]
}
export interface Taken { arrivals: Arrival[]; unreadable: string[]; /** What the files of a release were: same stamp, same files. */ stamps: Map<string, string> }

/** The stamp of a release, from the files it is made of. */
export const stampsOf = (arrivals: Arrival[], files: Stamped[]): Map<string, string> => {
  const by = new Map(files.map((x) => [x.file.path, x]))
  return new Map(arrivals.map((a) => [a.id, stampOf(a.files.flatMap((f) => by.get(f.path) ?? []))]))
}

const NOT_YET: Folder = { state: 'none', arriving: 0, packed: [], other: [] }

/**
 * Watches the music folder while the app is open. What has finished arriving is read and handed to `take`; the
 * file in which the skill answers goes to `hear`. `now` looks at once and takes everything as it is, asked by a person.
 */
export function useMusicFolder(store: KeyValueStore, on: boolean, take: (t: Taken) => void, hear: (f: FromSkill) => void): { folder: Folder | null; now: () => Promise<Folder['state']>; ask: () => Promise<void> } {
  const [folder, setFolder] = useState<Folder | null>(null)
  const calls = useRef({ take, hear })
  calls.current = { take, hear }
  const busy = useRef<Promise<Folder['state']> | null>(null)
  const standing = useRef<Map<string, Standing> | null | undefined>(undefined)
  const taken = useRef('')
  const heardAt = useRef('')

  const look = useCallback(async (asked: boolean): Promise<Folder['state']> => {
    const say = (f: Folder) => { setFolder((was) => (JSON.stringify(was) === JSON.stringify(f) ? was : f)); return f.state }
    const h = await store.get<FileSystemDirectoryHandle>(MUSIC).catch(() => undefined)
    if (!h) { standing.current = undefined; taken.current = ''; return say(NOT_YET) }
    const files = await peek(h, alreadyFiled)
    if (typeof files === 'string') return say({ ...NOT_YET, state: files })
    if (standing.current === undefined) {
      const kept = await store.get<[string, string][]>(STANDING).catch(() => undefined)
      standing.current = kept ? new Map(kept.map(([k, sig]) => [k, { sig, since: 0 }])) : null
    }
    const all = await stampAll(files)
    const seen = lookAt(all, asked ? null : standing.current, Date.now())
    const moved = !standing.current || JSON.stringify([...standing.current].map(([k, s]) => [k, s.sig])) !== JSON.stringify([...seen.standing].map(([k, s]) => [k, s.sig]))
    standing.current = seen.standing
    const names = files.map((f) => f.path)
    const state = say({ state: 'here', arriving: seen.arriving, packed: names.filter((p) => PACKED.test(p)), other: names.filter((p) => OTHER_MUSIC.test(p)) })
    const fresh = asked || seen.sig !== taken.current
    if (fresh) {
      const { arrivals, unreadable, heard } = await readArrivals(seen.settled.map((x) => x.file), {}, (await store.get<HeardBefore>(HEARD)) ?? {})
      taken.current = seen.sig
      await store.set(HEARD, heard).catch(() => {})
      calls.current.take({ arrivals, unreadable, stamps: stampsOf(arrivals, seen.settled) })
    }
    // Only what has settled is remembered: a copy cut short by closing the app goes on being new.
    if (moved || fresh) await store.set(STANDING, [...seen.standing].filter(([, s]) => s.since === 0 || Date.now() - s.since > EVERY * 2).map(([k, s]) => [k, s.sig])).catch(() => {})
    const note = await noteIn(h, ANSWERS)
    if (note && `${note.mtime} ${note.text.length}` !== heardAt.current) {
      const f = parseAnswers(note.text, Date.now())
      // Unread while it is being written: the next look has it.
      if (f) { heardAt.current = f.work ? '' : `${note.mtime} ${note.text.length}`; calls.current.hear(f) }
    }
    return state
  }, [store])
  /** One look at a time. Asked by a person, it waits for the one that is going on. */
  const run = useCallback(async (asked: boolean): Promise<Folder['state']> => {
    if (busy.current) { const r = await busy.current.catch(() => 'away' as const); if (!asked) return r }
    const p = look(asked)
    busy.current = p
    try { return await p } finally { if (busy.current === p) busy.current = null }
  }, [look])
  const ask = useCallback(async () => { const h = await store.get<FileSystemDirectoryHandle>(MUSIC); if (h) await allowed(h); await run(false) }, [run, store])

  useEffect(() => {
    if (!on || !canRemember()) { setFolder(null); standing.current = undefined; taken.current = ''; heardAt.current = ''; return undefined }
    let here = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const round = async () => {
      clearTimeout(timer)
      const t = Date.now()
      await run(false).catch(() => {})
      clearTimeout(timer)
      if (here) timer = setTimeout(() => void round(), Math.max(EVERY, (Date.now() - t) * REST))
    }
    const back = () => { if (document.visibilityState === 'visible') void round() }
    void round()
    document.addEventListener('visibilitychange', back)
    window.addEventListener('focus', back)
    return () => { here = false; clearTimeout(timer); document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back) }
  }, [on, run])
  return { folder, now: useCallback(() => run(true), [run]), ask }
}
