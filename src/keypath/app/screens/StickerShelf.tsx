import { useEffect, useState } from 'react'
import { celebrate } from '../celebrate/celebrate'
import { useApp } from '../context'
import { SongLibrary } from '../songs/library'
import { levelOf } from '../songs/level'
import { markSeen, seenStickers, STICKERS, stickerState, type Sticker } from './stickers'
import styles from '../app.module.css'
import { Emblem } from '../Emblem'

/** Home's stickers: every one there is, the earned ones in colour. A new one is announced once. */
export function StickerShelf() {
  const { t, store, log, profile, settings } = useApp()
  const [earned, setEarned] = useState<Map<string, string> | null>(null)
  const [progress, setProgress] = useState<ReadonlyMap<string, number>>(new Map())
  const [fresh, setFresh] = useState<string[]>([])
  const [chosen, setChosen] = useState<string | null>(null)

  useEffect(() => {
    if (!profile) return
    let live = true
    void (async () => {
      const [records, seen, songs] = await Promise.all([log.read(profile.id), seenStickers(store, profile.id), new SongLibrary(store).list(settings.language)])
      const levels = new Map(songs.map((x) => [x.song.id, levelOf(x.song)]))
      const { earned: e, progress: along } = stickerState(records, (id) => levels.get(id))
      const now = [...e.keys()].filter((id) => !seen.has(id))
      if (!live) return
      setEarned(e)
      setProgress(along)
      setFresh(now)
      if (now.length) {
        celebrate(now.some((id) => STICKERS.find((s) => s.id === id)?.platinum) ? 'journeyDone' : 'newBest')
        void markSeen(store, profile.id, now)
      }
    })()
    return () => {
      live = false
    }
  }, [profile, log, store, settings.language])

  if (!earned) return null
  const day = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(settings.language === 'ro' ? 'ro-RO' : 'en-GB', { day: 'numeric', month: 'short' })
  const of = (id: string) => STICKERS.find((s) => s.id === id)!
  const name = (id: string) => t(of(id).title)
  /** What one not earned yet says: "not yet", or how far along a platinum one is. */
  const toGo = (s: Sticker) => (s.platinum ? t('platinumProgress', { name: t(s.title), count: progress.get(s.id) ?? 0, goal: s.platinum.goal }) : t('stickerNotYet', { name: t(s.title) }))
  const line = chosen ? (earned.has(chosen) ? t('stickerEarnedOn', { name: name(chosen), date: day(earned.get(chosen)!) }) : toGo(of(chosen))) : fresh.length === 1 ? t(of(fresh[0]).platinum ? 'platinumNew' : 'stickerNew', { name: name(fresh[0]) }) : fresh.length > 1 ? t('stickersNew', { count: fresh.length }) : null

  const row = (some: Sticker[]) => (
    <ul className={styles.stickerRow}>
      {some.map((s) => (
        <li key={s.id}>
          <button
            type="button"
            className={styles.sticker}
            data-platinum={s.platinum ? true : undefined}
            data-earned={earned.has(s.id) || undefined}
            data-new={fresh.includes(s.id) || undefined}
            aria-pressed={chosen === s.id}
            aria-label={earned.has(s.id) ? t(s.title) : toGo(s)}
            onClick={() => setChosen((c) => (c === s.id ? null : s.id))}
          >
            <Emblem name={s.icon} />
          </button>
        </li>
      ))}
    </ul>
  )
  const firsts = STICKERS.filter((s) => !s.platinum)
  const far = STICKERS.filter((s) => s.platinum)
  const count = (some: Sticker[]) => t('stickersCount', { earned: some.filter((s) => earned.has(s.id)).length, total: some.length })
  const chosenFar = chosen ? !!of(chosen).platinum : fresh.length === 1 && !!of(fresh[0]).platinum
  // Under the row it is about.
  const said = line && (
    <p className={styles.stickerLine} aria-live="polite">
      {line}
    </p>
  )

  return (
    <section className={styles.stickers} aria-labelledby="stickers-title">
      <div className={styles.todayHead}>
        <h2 id="stickers-title" className={styles.todayTitle}>
          {t('stickersTitle')}
        </h2>
        <span className={styles.todayHint}>{count(firsts)}</span>
      </div>
      {row(firsts)}
      {!chosenFar && said}
      <div className={styles.todayHead}>
        <h3 className={styles.platinumTitle}>{t('platinumTitle')}</h3>
        <span className={styles.todayHint}>{count(far)}</span>
      </div>
      {row(far)}
      {chosenFar ? said : <p className={styles.stickerLine}>{t('platinumHint')}</p>}
    </section>
  )
}
