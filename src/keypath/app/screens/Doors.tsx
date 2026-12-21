import { useApp } from '../context'
import type { StringKey } from '../i18n'
import type { Door } from '../log'
import styles from './doors.module.css'
import { Emblem, type EmblemName } from '../Emblem'

export const DOORS: { door: Door; icon: EmblemName; title: StringKey; blurb: StringKey }[] = [
  { door: 'songs', icon: 'note', title: 'doorSongs', blurb: 'doorSongsBlurb' },
  { door: 'journey', icon: 'map', title: 'doorJourney', blurb: 'doorJourneyBlurb' },
  { door: 'challenges', icon: 'bolt', title: 'doorChallenges', blurb: 'doorChallengesBlurb' },
  { door: 'studio', icon: 'palette', title: 'doorStudio', blurb: 'doorStudioBlurb' },
]

/**
 * The four doors as four white keys, C to F: a black key between C and D and
 * between D and E, none between E and F, as on the piano. The black keys are
 * drawing only; a tap on one goes through to the key under it.
 */
export function Doors({ onOpen }: { onOpen: (door: Door) => void }) {
  const { t } = useApp()
  return (
    <nav className={styles.doors} aria-label={t('whereToday')}>
      {DOORS.map((d) => (
        <button key={d.door} type="button" className={styles.door} data-door={d.door} onClick={() => onOpen(d.door)}>
          <Emblem name={d.icon} className={styles.icon} />
          <span className={styles.title}>{t(d.title)}</span>
          <span className={styles.blurb}>{t(d.blurb)}</span>
        </button>
      ))}
      <span className={styles.black} style={{ '--at': 1 } as React.CSSProperties} aria-hidden />
      <span className={styles.black} style={{ '--at': 2 } as React.CSSProperties} aria-hidden />
    </nav>
  )
}
