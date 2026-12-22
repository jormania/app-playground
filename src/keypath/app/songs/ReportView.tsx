import { useEffect, useState } from 'react'
import { Button } from '../../../ds'
import { Headphones, Play, Repeat, Send, Star } from 'lucide-react'
import type { Highlight, OnWrong, Report, Timing } from '../../engine'
import { celebrate } from '../celebrate/celebrate'
import { useCountUp } from '../celebrate/useCountUp'
import { useApp } from '../context'
import type { StringKey } from '../i18n'
import styles from './songs.module.css'
import type { FactsInput } from './coach'
import { CoachNote } from './CoachNote'
import { MAX_KEPT } from '../studio/takes'
import type { TodayItem } from '../screens/today'
import { TodayNext } from '../screens/TodayNext'
import { Avatar } from '../Avatar'
import { Emblem } from '../Emblem'

/**
 * The next step up, said as what changes rather than by the setting's name:
 * "Try “Show it”" told a player still on "Wait for it" nothing.
 */
const SUGGEST_TEXT: Partial<Record<OnWrong | Timing, StringKey>> = { show: 'suggestShow', keepGoing: 'suggestKeepGoing', normal: 'suggestNormal', strict: 'suggestStrict' }

interface Props {
  report: Report
  songId: string
  onPlayAgain: () => void
  onAnotherSong: () => void
  /** Studio with this song's tune: play it over a Style, or invent an ending. */
  onMakeItYours: () => void
  /** Loop one bar (0-based) until it's clean. */
  onPractiseBar?: (bar: number) => void
  /** A bar as printed, for a song from a score; counted from 1 otherwise. */
  barLabel?: (bar: number) => string
  /** Her own try, played back: shown when she pressed any keys. */
  hear?: { playing: boolean; onToggle: () => void } | null
  /** The song to try after this one, when there is one. */
  next?: { title: string; onOpen: () => void } | null
  /** What the coach is told, once it's ready; its fold shows only with a key and the report on, and asks when opened. */
  coach?: FactsInput | null
  /** Two players at one keyboard: each one's stars, for their own hand. */
  together?: { name: string; avatar: string; hand: 'right' | 'left'; stars: number }[] | null
  /** This song as a Today item, to offer the next of Today's four. */
  today?: TodayItem
  /** Her try, to keep in the Studio (named once kept, or the Studio full) and to send as a sound file. */
  keepSend?: { kept: { name: string } | 'full' | null; sending: boolean; note: string | null; onKeep: () => void; onSend: () => void } | null
  /** Playing in time taken up for this song alone (from Wait for it), rather than her setting for every song. */
  onInTime?: () => void
}

/**
 * The end of a song: stars, what went well (always first), at most what the
 * report setting allows to work on, and a harder setting offered, never applied.
 * Bars are counted from 1 here; the engine counts from 0.
 */
export function ReportView({ report, songId, onPlayAgain, onAnotherSong, onMakeItYours, onPractiseBar, hear, next, coach, together, today, keepSend, onInTime, barLabel = (b) => String(b + 1) }: Props) {
  const { t, profile, log, updateSetting, settings } = useApp()
  const [answered, setAnswered] = useState(false)
  const notes = report.highlights.find((h) => h.kind === 'notes')
  const hitShown = useCountUp(notes?.kind === 'notes' ? notes.hit : 0)

  // Finishing a song is always worth a cheer; three stars get the big one.
  useEffect(() => {
    if (report.stars > 0) celebrate(report.stars === 3 ? 'threeStars' : 'finished')
  }, [report.stars])

  const line = (h: Highlight): string => {
    switch (h.kind) {
      case 'finished':
        return t('hlFinished')
      case 'notes':
        return t('hlNotes', { hit: hitShown, total: h.total })
      case 'streak':
        return t('hlStreak', { count: h.count })
      case 'onTime':
        return t('hlOnTime', { count: h.count })
      case 'cleanBars':
        return t('hlCleanBars', { bars: h.bars.map(barLabel).join(', ') })
    }
  }

  const s = report.suggestion
  const answer = async (accepted: boolean) => {
    if (!s) return
    setAnswered(true)
    if (profile) await log.add(profile.id, { type: 'suggestion', setting: s.setting, to: s.to, accepted, songId })
    if (!accepted) return
    // Wait for it → in time is taken song by song: a song she is still learning keeps waiting.
    if (s.setting === 'onWrong' && s.to === 'show' && onInTime) return onInTime()
    if (s.setting === 'onWrong') await updateSetting('onWrong', s.to)
    else await updateSetting('timing', s.to)
  }

  return (
    <section className={`${styles.panel} ${styles.report}`} aria-labelledby="report-title">
      <div className={styles.reportHead}>
        <h2 className={styles.h2} id="report-title">
          {t('howItWent')}
        </h2>
        <p className={styles.stars} aria-label={`${report.stars} / 3`}>
          {[0, 1, 2].map((i) => (
            <span key={i} data-lit={i < report.stars || undefined} style={{ '--i': i } as React.CSSProperties}>
              ★
            </span>
          ))}
        </p>
        <div className={`${styles.actions} ${styles.reportActions}`}>
          <Button onClick={onPlayAgain}>{t('playAgain')}</Button>
          {hear && (
            <Button variant="outline" onClick={hear.onToggle}>
              <Headphones className={styles.btnIcon} size={18} aria-hidden />
              {hear.playing ? t('hearStop') : t('hearTry')}
            </Button>
          )}
          {keepSend && !keepSend.kept && (
            <Button variant="outline" onClick={keepSend.onKeep}>
              <Star className={styles.btnIcon} size={18} aria-hidden />
              {t('keepTry')}
            </Button>
          )}
          {keepSend && (
            <Button variant="outline" onClick={keepSend.onSend} disabled={keepSend.sending}>
              <Send className={styles.btnIcon} size={18} aria-hidden />
              {keepSend.sending ? t('audioMaking') : t('sendTry')}
            </Button>
          )}
          <Button variant="outline" onClick={onAnotherSong}>
            {t('anotherSong')}
          </Button>
          {report.stars > 0 && (
            <Button variant="outline" onClick={onMakeItYours}>
              <Emblem inline name="palette" />{t('makeItYours')}
            </Button>
          )}
        </div>
      </div>
      <div className={styles.reportBody}>
        {keepSend && (keepSend.kept || keepSend.note) && (
          <p className={styles.hint} role="status">
            {keepSend.kept === 'full' ? t('studioFull', { max: MAX_KEPT }) : keepSend.kept ? t('keptTry', { name: keepSend.kept.name }) : null}
            {keepSend.kept && keepSend.note ? ' ' : null}
            {keepSend.note}
          </p>
        )}
        <ul className={styles.highlights}>
          {report.highlights.map((h, i) => (
            <li key={h.kind} style={{ '--i': i } as React.CSSProperties}>
              {line(h)}
            </li>
          ))}
        </ul>
        {together && (
          <ul className={styles.highlights} aria-label={t('together')}>
            {together.map((p) => (
              <li key={p.hand}>
                <Avatar inline of={p.avatar} />{t('togetherResult', { name: p.name, hand: t(p.hand === 'right' ? 'handRight' : 'handLeft').toLowerCase(), stars: '★'.repeat(p.stars) + '☆'.repeat(3 - p.stars) })}
              </li>
            ))}
          </ul>
        )}
        {coach && settings.coach && settings.report !== 'off' && <CoachNote input={coach} />}
        {report.toWorkOn.map((b) => (
          <div key={b.bar} className={styles.workOn}>
            <p className={styles.hint}>{t('workOnBar', { bar: barLabel(b.bar) })}</p>
            {onPractiseBar && (
              <Button size="sm" variant="outline" onClick={() => onPractiseBar(b.bar)}>
                <Repeat className={styles.btnIcon} size={16} aria-hidden />
                {t('practiseBar', { bar: barLabel(b.bar) })}
              </Button>
            )}
          </div>
        ))}
        {next && report.stars > 0 && (
          <div className={styles.workOn}>
            <p className={styles.hint}>{t('tryNext')}</p>
            <Button size="sm" variant="outline" onClick={next.onOpen}>
              <Play className={styles.btnIcon} size={16} fill="currentColor" aria-hidden />
              {next.title}
            </Button>
          </div>
        )}
        {today && <TodayNext current={today} />}
        {s && SUGGEST_TEXT[s.to] && !answered && (
          <div className={styles.suggestion}>
            <p>
              {t(SUGGEST_TEXT[s.to]!)}
            </p>
            <div className={styles.actions}>
              <Button size="sm" onClick={() => void answer(true)}>
                {t('yesTry')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void answer(false)}>
                {t('notNow')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
