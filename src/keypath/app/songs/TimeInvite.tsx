import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../../ds'
import { useApp } from '../context'
import type { LogRecord } from '../log'
import { localDate } from '../progress/summary'
import styles from './timeInvite.module.css'
import { Avatar } from '../Avatar'
import { Emblem } from '../Emblem'

// "Play along with the music?", asked at the start of a song she already plays
// with three stars while she is still in Wait for it (KEYPATH_TUTOR.md, "Asked at
// the start"). The report's own invitation sits under the stars, after the song,
// and she skipped past it every time; this one is asked before she plays, once,
// in words a nine-year-old reads in a breath, with a picture of the difference.
// Three answers: yes, which puts this song alone in time (her setting for every
// other song still waits); Wait for it is perfect (asked again in a week, or two
// after she went back to Wait for it herself); and don't ask again (kept per
// player with the first-look cards).

/** Where an answer to this card is logged: a `suggestion` record with this step. */
export const INVITE_STEP = 'songStart'
/** After "Wait for it is perfect", a week before asking again. */
export const INVITE_AGAIN_DAYS = 7
/** After she tried in time and went back to Wait for it herself (on a song or in Settings), two weeks. */
export const INVITE_AFTER_BACK_DAYS = 14

/** Asked once a visit at most, whatever the song: a second song straight after isn't asked again. */
const askedThisVisit = new Set<string>()
export const markAsked = (profileId: string) => askedThisVisit.add(profileId)
export const askedAlready = (profileId: string) => askedThisVisit.has(profileId)
/** For tests: a fresh visit. */
export const forgetAsked = () => askedThisVisit.clear()

/**
 * Whether to ask on this song: three stars on it from a finished run, and no answer
 * to this card in the last week. The rest (Wait for it, falling notes, the whole
 * song, not turned off) the screen knows.
 */
export function inviteDue(records: readonly LogRecord[], songId: string, now: Date = new Date()): boolean {
  let three = false
  let lastAnswer: string | null = null
  let lastBack: string | null = null
  for (const r of records) {
    if (r.type === 'song_finished' && r.songId === songId && r.stars >= 3) three = true
    if (r.type === 'suggestion' && r.step === INVITE_STEP && (lastAnswer === null || r.at > lastAnswer)) lastAnswer = r.at
    if (r.type === 'setting_changed' && r.key === 'onWrong' && r.to === 'wait' && r.from !== 'wait' && (lastBack === null || r.at > lastBack)) lastBack = r.at
  }
  if (!three) return false
  const daysAgo = (n: number) => localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 12).toISOString())
  if (lastAnswer !== null && localDate(lastAnswer) > daysAgo(INVITE_AGAIN_DAYS)) return false
  if (lastBack !== null && localDate(lastBack) > daysAgo(INVITE_AFTER_BACK_DAYS)) return false
  return true
}

export type InviteAnswer = 'yes' | 'notNow' | 'never'

/** The card: a title, the two ways side by side as pictures, and three answers. */
export function TimeInvite({ open, onAnswer }: { open: boolean; onAnswer: (a: InviteAnswer) => void }) {
  const { t } = useApp()
  const yes = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (open) yes.current?.focus({ preventScroll: true })
  }, [open])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onAnswer('notNow')
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onAnswer])
  // The page behind is out of reach while it asks: no focus, no taps, not read out.
  useEffect(() => {
    if (!open) return
    const behind = [...document.body.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !el.hasAttribute('data-invite') && !el.inert)
    for (const el of behind) el.inert = true
    return () => {
      for (const el of behind) el.inert = false
    }
  }, [open])
  if (!open) return null
  return createPortal(
    <div className={styles.backdrop} data-invite>
      <section className={styles.card} role="dialog" aria-modal="true" aria-labelledby="invite-title" aria-describedby="invite-ways">
        <Emblem name="notes" className={styles.icon} />
        <h2 id="invite-title" className={styles.title}>
          {t('inviteTitle')}
        </h2>
        <p className={styles.lead}>{t('inviteLead')}</p>
        <div id="invite-ways" className={styles.ways}>
          <figure className={styles.way} data-way="wait">
            <Lane />
            <figcaption>
              <strong><Avatar inline of="🐢" />{t('inviteWaitName')}</strong>
              <span>{t('inviteWaitLine')}</span>
            </figcaption>
          </figure>
          <figure className={styles.way} data-way="time">
            <Lane />
            <figcaption>
              <strong><Emblem inline name="train" />{t('inviteTimeName')}</strong>
              <span>{t('inviteTimeLine')}</span>
            </figcaption>
          </figure>
        </div>
        <p className={styles.small}>{t('inviteBack')}</p>
        <div className={styles.actions}>
          <Button ref={yes} onClick={() => onAnswer('yes')}>
            {t('inviteYes')}
            <Emblem inline="after" name="party" />
          </Button>
          <Button variant="outline" onClick={() => onAnswer('notNow')}>
            {t('inviteNotNow')}
          </Button>
          <Button variant="ghost" onClick={() => onAnswer('never')}>
            {t('introNever')}
          </Button>
        </div>
      </section>
    </div>,
    document.body,
  )
}

/** A little lane of falling notes over a line: in Wait for it they stop at the line, in time they carry on. Drawn, not read out. */
function Lane() {
  return (
    <span className={styles.lane} aria-hidden>
      <span className={styles.note} />
      <span className={styles.note} />
      <span className={styles.note} />
      <span className={styles.line} />
    </span>
  )
}
