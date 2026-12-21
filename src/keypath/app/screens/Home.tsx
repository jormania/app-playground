import { useEffect, useState } from 'react'
import { backupDue, lastBackup } from '../backup'
import { useKeyboard } from '../connect/keyboard'
import { KeyboardStatus } from '../connect/KeyboardStatus'
import { rememberedKeyboard, rememberKeyboard } from '../connect/remember'
import connectStyles from '../connect/connect.module.css'
import { useApp } from '../context'
import type { Door } from '../log'
import { navigate } from '../router'
import { BookOpen, Settings } from 'lucide-react'
import { DOORS, Doors } from './Doors'
import { useIntro } from './IntroCard'
import { Button } from '../../../ds'
import { StickerShelf } from './StickerShelf'
import { TodayCard } from './TodayCard'
import { HomeDayChain } from '../progress/DayChain'
import styles from '../app.module.css'
import { Avatar } from '../Avatar'
import { Emblem } from '../Emblem'

/** KeyPath's user's guide: a shared doc (Claude Docs), opened in a new tab. Only people it is shared with can open it. */
export const GUIDE_URL = 'https://claude.ai/code/artifact/2cf64f1e-a27f-4a69-b305-4eeb0ec8c5dd'

/** Four equal doors, no order, no gate (KEYPATH_TUTOR.md §3). */
export function Home() {
  const { profile, t, log, store } = useApp()
  /** The backup nudge: a week since the last backup, or a week of playing with none. */
  const [nudge, setNudge] = useState<'backupDue' | 'backupNever' | null>(null)

  useEffect(() => {
    void Promise.all([backupDue(store), lastBackup(store)]).then(([due, last]) => setNudge(due ? (last ? 'backupDue' : 'backupNever') : null))
  }, [store])

  // Until this phone has reached a keyboard once, the way to connect it is a card, not a footnote.
  const keyboard = useKeyboard()
  const [knownKeyboard, setKnownKeyboard] = useState<boolean | null>(null)
  useEffect(() => {
    void rememberedKeyboard(store).then((k) => setKnownKeyboard(!!k))
  }, [store])
  useEffect(() => {
    if (keyboard.connected && keyboard.name) void rememberKeyboard(store, keyboard.name).then(() => setKnownKeyboard(true))
  }, [keyboard.connected, keyboard.name, store])

  if (!profile) return null
  const open = (door: Door) => {
    void log.add(profile.id, { type: 'door_opened', door })
    navigate({ name: 'door', door })
  }

  return (
    <main className={`${styles.screen} ${styles.homeScreen}`}>
      <header className={styles.homeHeader}>
        <Avatar of={profile.avatar} className={styles.avatarSmall} />
        <div className={styles.homeHello}>
          <h1 className={styles.hero}>{t('hello', { name: profile.name })}</h1>
          <p className={styles.sub}>{t('whereToday')}</p>
        </div>
        <a className={styles.homeTool} href={GUIDE_URL} target="_blank" rel="noopener noreferrer" aria-label={t('userGuide')}>
          <BookOpen size={22} aria-hidden />
          <span aria-hidden>{t('guideShort')}</span>
        </a>
        <button type="button" className={styles.homeTool} onClick={() => navigate({ name: 'settings' })}>
          <Settings size={22} aria-hidden />
          <span>{t('settings')}</span>
        </button>
      </header>
      {!keyboard.checking && knownKeyboard === false && !keyboard.connected ? (
        <button type="button" className={connectStyles.card} onClick={() => navigate({ name: 'connect' })}>
          <span className={connectStyles.cardTitle}><Emblem inline name="piano" />{t('connectCardTitle')}</span>
          <span className={connectStyles.cardBody}>{t('connectCardBody')}</span>
        </button>
      ) : (
        <KeyboardStatus status={keyboard} />
      )}
      <Doors onOpen={open} />
      <FirstVisit />
      {nudge && (
        <button type="button" className={styles.nudge} onClick={() => navigate({ name: 'settings', at: 'backup' })}>
          {t(nudge)}
        </button>
      )}
      <TodayCard />
      <HomeDayChain />
      <StickerShelf />
    </main>
  )
}

/** What each door holds, in a line each, until she says she has it: the keys themselves only have room for a name. */
function FirstVisit() {
  const { t } = useApp()
  const { open, never } = useIntro('home')
  if (!open) return null
  return (
    <aside className={styles.firstVisit} aria-labelledby="first-visit">
      <h2 id="first-visit" className={styles.todayTitle}>
        {t('firstVisitTitle')}
      </h2>
      <dl className={styles.firstVisitList}>
        {DOORS.map((d) => (
          <div key={d.door}>
            <dt>{t(d.title)}</dt>
            <dd>{t(d.blurb)}</dd>
          </div>
        ))}
      </dl>
      <div>
        <Button size="sm" onClick={never}>
          {t('firstVisitOk')}
        </Button>
      </div>
    </aside>
  )
}
