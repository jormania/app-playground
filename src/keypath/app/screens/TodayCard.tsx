import { useEffect, useState } from 'react'
import { useApp, type KeyPathApp } from '../context'
import type { StringKey } from '../i18n'
import { JourneyRepo } from '../journey/progress'
import { stepById } from '../journey/steps'
import type { Door, EngagementLog } from '../log'
import { localDate } from '../progress/summary'
import { navigate } from '../router'
import { SongLibrary } from '../songs/library'
import { WARMUP_ID } from '../../engine/starterPack'
import { isDone, planToday, todayFor, type TodayItem, type TodayPlan } from './today'
import styles from '../app.module.css'
import { Emblem, type EmblemName } from '../Emblem'

const GAME: Record<'race' | 'echo' | 'chord' | 'ear' | 'read', { icon: EmblemName; title: StringKey }> = {
  race: { icon: 'flag', title: 'raceTitle' },
  echo: { icon: 'drum', title: 'echoTitle' },
  chord: { icon: 'piano', title: 'chordTitle' },
  ear: { icon: 'ear', title: 'earTitle' },
  read: { icon: 'book', title: 'readTitle' },
}
type Translate = KeyPathApp['t']

const KIND: Record<TodayItem['kind'], StringKey> = { warmup: 'todayWarmup', song: 'todaySong', journey: 'todayJourney', game: 'todayGame' }
const DOOR: Record<TodayItem['kind'], Door> = { warmup: 'songs', song: 'songs', journey: 'journey', game: 'challenges' }

export interface TodayLabel {
  icon: EmblemName
  name: string
}

/** What a Today item is called on the card: its picture and name, or null for a song no longer on the phone. */
export function todayLabel(i: TodayItem, t: Translate, titles: ReadonlyMap<string, string>): TodayLabel | null {
  const song = (id: string, icon: EmblemName) => (titles.has(id) ? { icon, name: titles.get(id)! } : null)
  if (i.kind === 'warmup') return song(WARMUP_ID, 'hands')
  if (i.kind === 'song') return song(i.songId, 'note')
  if (i.kind === 'journey') {
    const step = stepById(i.step)
    return step ? { icon: 'map', name: t(step.title) } : null
  }
  return { icon: GAME[i.game].icon, name: t(GAME[i.game].title) }
}

/** Go to a Today item, counted as opening its door. */
export function openToday(i: TodayItem, log: EngagementLog, profileId: string): void {
  void log.add(profileId, { type: 'door_opened', door: DOOR[i.kind] })
  if (i.kind === 'warmup') navigate({ name: 'play', songId: WARMUP_ID })
  else if (i.kind === 'song') navigate({ name: 'play', songId: i.songId })
  else if (i.kind === 'journey') navigate({ name: 'journeyStep', step: i.step })
  else navigate({ name: 'challenge', game: i.game })
}

/** Today's local date, which moves on at midnight even if Home stays open overnight. */
export function useLocalDay(): string {
  const [day, setDay] = useState(() => localDate(new Date().toISOString()))
  useEffect(() => {
    const check = () => setDay(localDate(new Date().toISOString()))
    // A timer to the next midnight, and a look whenever the phone comes back
    // (a sleeping phone may have held the timer past it).
    const now = new Date()
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime()
    const timer = setTimeout(check, midnight + 1000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [day])
  return day
}

/** Home's "Today": a warm-up, a song, a Journey step and a game, each ticked off as she does it. */
export function TodayCard() {
  const { t, store, log, profile, settings } = useApp()
  const [today, setToday] = useState<{ plan: TodayPlan; done: boolean[]; titles: Map<string, string> } | null>(null)
  const date = useLocalDay()

  useEffect(() => {
    if (!profile) return
    let live = true
    void (async () => {
      const [records, journey, songs] = await Promise.all([log.read(profile.id), new JourneyRepo(store).get(profile.id), new SongLibrary(store).list(settings.language)])
      const plan = await todayFor(store, profile.id, () => planToday(records, journey, songs, date), date)
      const done = plan.items.map((i) => isDone(i, records, date))
      // All done: noted once for the day (the Today sticker reads it).
      if (done.length && done.every(Boolean) && !records.some((r) => r.type === 'today_done' && localDate(r.at) === date)) void log.add(profile.id, { type: 'today_done' })
      if (live) setToday({ plan, done, titles: new Map(songs.map((e) => [e.song.id, e.song.title])) })
    })()
    return () => {
      live = false
    }
  }, [profile, log, store, settings.language, date])

  if (!profile || !today) return null
  // A song taken off the phone since the morning simply drops out.
  const shown = today.plan.items.map((item, i) => ({ item, done: today.done[i], label: todayLabel(item, t, today.titles) })).flatMap((x) => (x.label ? [{ ...x, label: x.label }] : []))
  const allDone = shown.every((x) => x.done)
  const open = (i: TodayItem) => openToday(i, log, profile.id)

  return (
    <section className={styles.today} aria-labelledby="today-title" data-all-done={allDone || undefined}>
      <div className={styles.todayHead}>
        <h2 id="today-title" className={styles.todayTitle}>
          <Emblem inline name="sun" />{t('todayTitle')}
        </h2>
        <span className={styles.todayHint}>{allDone ? t('todayAllDone') : t('todayHint')}</span>
      </div>
      <ul className={styles.todayItems}>
        {shown.map(({ item, done, label }) => (
          <li key={item.kind}>
            <button type="button" className={styles.todayItem} data-done={done || undefined} aria-label={`${t(KIND[item.kind])}: ${label.name}${done ? ` · ${t('todayDone')}` : ''}`} onClick={() => open(item)}>
              <span className={styles.todayCheck} aria-hidden>
                {done ? '✓' : ''}
              </span>
              <span className={styles.todayText}>
                <span className={styles.todayKind}>{t(KIND[item.kind])}</span>
                <span className={styles.todayWhat}>{label.name}</span>
              </span>
              <Emblem name={label.icon} className={styles.todayIcon} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
