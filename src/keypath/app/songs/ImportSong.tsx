import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { Button } from '../../../ds'
import { useApp } from '../context'
import { useOnce } from '../useOnce'
import { navigate } from '../router'
import { TopBar } from '../screens/TopBar'
import { SongFacts } from './SongFacts'
import { SongChoicesForm } from './SongChoicesForm'
import { readSongFile, rechoose, repeats, songToAdd, type FileState, type QueueItem, type ReadySong } from './importQueue'
import type { Song } from '../../engine'
import { marksOf, SongLibrary } from './library'
import styles from './songs.module.css'

const PROBLEM_TEXT = { 'not-midi': 'importNotMidi', unsupported: 'importUnsupported', 'no-notes': 'importNoNotes', 'too-long': 'importTooLong', damaged: 'importDamaged' } as const

/**
 * "Add a song": pick one file or several, and save them to this phone. One file opens its choices
 * at once (which part is which hand, how hard). Several queue up and are read one after another;
 * each comes in with the choices suggested for it, to open and change, and all are added together.
 */
export function ImportSong() {
  const { t, store, log, profile, notify } = useApp()
  const library = useMemo(() => new SongLibrary(store), [store])
  const fileInput = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<QueueItem[]>([])
  /** The song of several whose choices are open. */
  const [open, setOpen] = useState<number | null>(null)
  /** The songs already here, to tell the files that are among them. */
  const [added, setAdded] = useState<readonly Song[]>([])
  const known = useMemo(() => new Set(added.flatMap(marksOf)), [added])
  const nextKey = useRef(0)
  /** The reading under way: files picked meanwhile wait their turn behind it. */
  const reading = useRef<Promise<void>>(Promise.resolve())
  /** The song each file corrects, by the file's key: two files never correct the same one. */
  const corrected = useRef(new Map<number, string>())
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])

  const set = (key: number, state: FileState) => setItems((all) => all.map((i) => (i.key === key ? { key, fileName: i.fileName, ...state } : i)))

  const pick = (files: File[]) => {
    if (files.length === 0) return
    const picked = files.map((file) => ({ file, key: nextKey.current++ }))
    // The files that couldn't be read have been said; what's picked now may be the same ones, downloaded again.
    setItems((all) => [...all.filter((i) => i.state !== 'problem'), ...picked.map(({ file, key }): QueueItem => ({ key, fileName: file.name, state: 'waiting' }))])
    for (const { file, key } of picked) {
      reading.current = reading.current.then(async () => {
        if (!here.current) return
        set(key, { state: 'reading' })
        // Reading a long score holds the screen: let it draw where the queue has got to first.
        await new Promise((r) => setTimeout(r))
        const already = await library.added()
        setAdded(already)
        const state = await readSongFile(file, already, new Set(corrected.current.values()))
        if (state.state === 'ready' && state.corrects) corrected.current.set(key, state.corrects.id)
        set(key, state)
      })
    }
  }

  const several = items.length > 1
  const lone = several ? undefined : items[0]
  const left = items.filter((i) => i.state === 'waiting' || i.state === 'reading').length
  // Of several, the ones already here are passed over, so a whole folder can be picked again for its new files.
  // One picked by itself can still be added a second time, on purpose.
  const already = repeats(items, known)
  const songs = items.flatMap((i) => (i.state === 'ready' && !(several && already.has(i.key)) ? (songToAdd(i) ?? []) : []))

  const fixes = songs.filter((s) => added.some((a) => a.id === s.id)).length
  const fresh = songs.length - fixes
  const addLabel = fixes === 0 ? t('importAddAll', { count: fresh }) : fresh === 0 ? t('importFixAll', { count: fixes }) : t('importAddAndFix', { add: fresh, fix: fixes })
  /** For a file that corrects a song already here: what it will do, and the way out of it. */
  const correcting = (i: ReadySong & { key: number }) =>
    i.corrects && (
      <div className={styles.split}>
        <p className={styles.hint}>{t('importFixHint', { title: i.corrects.title })}</p>
        <label className={styles.splitToggle}>
          <input type="checkbox" checked={i.apart} onChange={(e) => set(i.key, { ...i, apart: e.target.checked })} />
          <span>{t('importApart')}</span>
        </label>
      </div>
    )

  const once = useOnce()
  const save = once(async () => {
    if (left > 0 || songs.length === 0) return
    await library.add(...songs)
    if (profile) for (let n = 0; n < fresh; n++) await log.add(profile.id, { type: 'song_added' })
    if (songs.length === 1) {
      navigate({ name: 'play', songId: songs[0].id }, { replace: true })
      notify(t('noticeSongAdded', { name: songs[0].title }))
    } else {
      navigate({ name: 'door', door: 'songs' }, { replace: true })
      notify(t('noticeSongsAdded', { count: songs.length }))
    }
  })

  const leaveOut = (key: number) => {
    corrected.current.delete(key)
    setItems((all) => all.filter((i) => i.key !== key))
  }

  const row = (i: QueueItem) => {
    const song = i.state === 'ready' ? songToAdd(i) : null
    const name = i.state === 'ready' ? i.choices.title.trim() || i.choices.draft.title : i.fileName
    return (
      <li key={i.key} className={styles.songRow}>
        {i.state === 'ready' && !already.has(i.key) ? (
          <button type="button" className={styles.songItem} aria-expanded={open === i.key} onClick={() => setOpen(open === i.key ? null : i.key)}>
            <span className={styles.songText}>
              <span className={styles.songTitle}>{name}</span>
              {song && <SongFacts song={song} />}
              {i.corrects && !i.apart && <span className={styles.queueFix}>{t('importFixes')}</span>}
            </span>
            <ChevronDown className={styles.queueOpen} size={18} aria-hidden />
          </button>
        ) : (
          <div className={styles.queueFile}>
            <span className={styles.songTitle}>{name}</span>
            {i.state === 'problem' ? (
              <p className={styles.problem}>{t(PROBLEM_TEXT[i.problem])}</p>
            ) : (
              <p className={styles.hint}>{t(i.state === 'ready' ? 'importAlready' : i.state === 'reading' ? 'importReading' : 'importWaiting')}</p>
            )}
          </div>
        )}
        <button type="button" className={styles.songMoreButton} aria-label={t('importLeaveOut', { title: name })} onClick={() => leaveOut(i.key)}>
          <X size={18} aria-hidden />
        </button>
        {i.state === 'ready' && !already.has(i.key) && open === i.key && (
          <div className={styles.songMore}>
            {correcting(i)}
            <SongChoicesForm song={i} onChange={(c) => set(i.key, rechoose(i, c))} />
          </div>
        )}
      </li>
    )
  }

  return (
    <main className={styles.screen}>
      <TopBar title={t('addSong')} />
      <section className={styles.panel}>
        <p className={styles.hint}>{t('addSongHint')}</p>
        <div>
          <Button variant={songs.length > 0 ? 'outline' : undefined} onClick={() => fileInput.current?.click()}>
            {t(songs.length > 0 ? 'chooseMoreFiles' : 'chooseFiles')}
          </Button>
        </div>
        <input
          ref={fileInput}
          type="file"
          multiple
          // No accept filter: Android doesn't know .mxl, and would grey out MuseScore's download. The file is read to tell.
          hidden
          onChange={(e) => {
            // Copied out first: clearing the input empties its own list.
            pick(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        {lone?.state === 'problem' && (
          <p className={styles.problem} role="alert">
            {t(PROBLEM_TEXT[lone.problem])}
          </p>
        )}
        {(lone?.state === 'waiting' || lone?.state === 'reading') && (
          <p className={styles.hint} role="status">
            {t('importReading')}
          </p>
        )}
      </section>
      {lone?.state === 'ready' && (
        <section className={styles.panel}>
          {already.has(lone.key) && <p className={styles.hint}>{t('importAlreadyOne')}</p>}
          {correcting(lone)}
          <SongChoicesForm song={lone} onChange={(c) => set(lone.key, rechoose(lone, c))} />
          <div>
            <Button onClick={save} disabled={songs.length === 0}>
              {t(fixes > 0 ? 'importFixOne' : 'addToSongs')}
            </Button>
          </div>
        </section>
      )}
      {several && (
        <section className={styles.panel}>
          <div className={styles.row}>
            <div role="status">
              <h2 className={styles.h2}>{left > 0 ? t('importProgress', { n: items.length - left + 1, total: items.length }) : songs.length > 0 ? t('importReady', { count: songs.length }) : t('importNothing')}</h2>
            </div>
            {songs.length > 0 && <p className={styles.hint}>{t('importReadyHint')}</p>}
          </div>
          <ul className={styles.songList}>{items.map(row)}</ul>
          <div>
            <Button onClick={save} disabled={left > 0 || songs.length === 0}>
              {left > 0 || songs.length === 0 ? t('addToSongs') : addLabel}
            </Button>
          </div>
        </section>
      )}
    </main>
  )
}
