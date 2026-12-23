import { ReminderPanel } from '../../../shared/ReminderPanel'
import { useEffect, useState } from 'react'
import { Bell, ChevronDown, HardDrive, Languages, Music, Piano, Sparkles, UserRound, type LucideIcon } from 'lucide-react'
import { Button, Field, SegmentedControl, SettingsToggle } from '../../../ds'
import { SelectField } from '../../../ds/components/SelectField'
import { BackupError, lastBackup, readBackupFile, restoreBackup, saveBackup } from '../backup'
import { usage } from '../usage'
import type { BackupSource } from '../../../shared/backup'
import { ClaudePanel } from '../../../shared/ClaudePanel'
import { BackupPanel } from '../../../shared/BackupPanel'
import { useApp } from '../context'
import { PIN_LENGTH, type Language, type NoteNames, type ProfileSettings } from '../profiles'
import { navigate } from '../router'
import type { OnWrong, ReportDepth, Timing } from '../../engine'
import { TopBar } from './TopBar'
import { RELEASE } from '../release'
import { useClaudeKey } from '../../../shared/claudeKey'
import { SettingsLayout } from '../../../shared/SettingsLayout'
import { disableReminder, enableReminder, readReminder, REMINDER_DB, REMINDER_HOURS, REMINDER_TEXT, saveReminder, syncReminder } from '../reminder'
import type { StringKey } from '../i18n'
import { loadOutputLevel, saveOutputLevel, withLevel } from '../../probe/outputLevel'
import { setKeyboardLevel } from '../../probe/audioContext'
import styles from '../app.module.css'
import { Avatar } from '../Avatar'
import { AvatarPicker } from './AvatarPicker'

// What a group is set to, in the words its own controls use.
const NOTE_NAMES: Record<NoteNames, StringKey> = { auto: 'noteNamesAuto', letters: 'noteNamesLetters', solfege: 'noteNamesSolfege', both: 'noteNamesBoth' }
const ON_WRONG: Record<OnWrong, StringKey> = { wait: 'onWrongWait', show: 'onWrongShow', keepGoing: 'onWrongKeepGoing' }
const TIMING: Record<Timing, StringKey> = { relaxed: 'timingRelaxed', normal: 'timingNormal', strict: 'timingStrict' }

/** Which groups are open, kept while KeyPath is: Diagnostics or Progress and back finds Settings as it was. */
const opened = new Set<StringKey>()

/** A group of settings, folded to its heading and what it is set to now. */
function Section({ title, icon: Icon, now, start, children }: { title: StringKey; icon: LucideIcon; now?: React.ReactNode; start?: boolean; children: React.ReactNode }) {
  const { t } = useApp()
  const [initial] = useState(() => start || opened.has(title))
  return (
    <section className={styles.settingsGroup} aria-label={t(title)}>
      <details open={initial} onToggle={(e) => (e.currentTarget.open ? opened.add(title) : opened.delete(title))}>
        <summary className={styles.groupHead}>
          <Icon className={styles.groupIcon} size={22} aria-hidden />
          <span className={styles.groupWords}>
            <h2 className={styles.groupTitle}>{t(title)}</h2>
            {now && <span className={styles.groupNow}>{now}</span>}
          </span>
          <ChevronDown className={styles.groupChevron} size={20} aria-hidden />
        </summary>
        <div className={styles.groupBody}>{children}</div>
      </details>
    </section>
  )
}

function Row({ label, hint, id, children }: { label: string; hint?: string; id?: string; children: React.ReactNode }) {
  return (
    <div className={styles.row} id={id}>
      <span className={styles.label}>{label}</span>
      {children}
      {hint && <p className={styles.hint}>{hint}</p>}
    </div>
  )
}

/** What the shared spend panel counts, in the player's language. */
const SPEND_LABELS: Record<string, StringKey> = { 'The coach’s notes': 'spendCoach', 'Weekly notes': 'spendWeekly', 'Studio answers': 'spendStudio', 'Key tests': 'spendTests' }

/** `at`: open at a section, such as Backup from Home's nudge. */
export function SettingsScreen({ at }: { at?: 'backup' } = {}) {
  const { profile, profiles, settings, t, updateSetting, choose, removeProfile, store, reload, log, notify } = useApp()
  /** KeyPath's own sound through the keyboard's speakers, 0–100: the phone-wide level Diagnostics also sets. */
  const [sound, setSound] = useState(loadOutputLevel)
  const changeSound = (level: number) => {
    const next = withLevel(sound, level)
    setSound(next)
    saveOutputLevel(next)
    setKeyboardLevel(next.level)
  }
  /** When a backup was last saved on this phone; undefined until read. */
  const [last, setLast] = useState<string | null | undefined>(undefined)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editing, setEditing] = useState<{ name: string; avatar: string } | null>(null)
  const savedKey = useClaudeKey('keypath')
  /** A PIN being typed for this player, and what saving or removing one said. */
  const [pinDraft, setPinDraft] = useState('')
  const [pinNote, setPinNote] = useState<'pinSaved' | 'pinRemoved' | null>(null)
  /** The phone's daily reminder: on or off and when; and what the last tap on it found. */
  const [reminder, setReminder] = useState(readReminder)

  useEffect(() => {
  }, [])
  useEffect(() => {
    void lastBackup(store).then(setLast)
  }, [store])
  // From Home's nudge: straight to Backup, not the top of a long page.
  useEffect(() => {
    if (at === 'backup') document.getElementById('settings-backup')?.scrollIntoView({ block: 'start' })
  }, [at])

  if (!profile) return null
  const set = <K extends keyof ProfileSettings>(key: K) => (value: string) => void updateSetting(key, value as ProfileSettings[K])

  const refusal = (err: unknown) => {
    if (!(err instanceof BackupError)) throw err
    return { ok: false as const, error: t(err.reason === 'damaged' ? 'restoreDamaged' : err.reason === 'write-failed' ? 'restoreWriteFailed' : err.reason === 'newer' ? 'restoreNewer' : 'restoreFailed') }
  }
  const backup: BackupSource<string> = {
    last: () => lastBackup(store),
    save: () => saveBackup(store, setLast),
    read: (text) => {
      try {
        return { ok: true, value: text, from: readBackupFile(text).exportedAt }
      } catch (err) {
        return refusal(err)
      }
    },
    restore: async (text) => {
      try {
        const count = await restoreBackup(store, text)
        await reload()
        return { ok: true, message: t('restoreDone', { count }) }
      } catch (err) {
        return refusal(err)
      }
    },
  }

  const changeReminder = async (next: typeof reminder) => {
    setReminder(next)
    saveReminder(next)
    await syncReminder(profiles, log)
  }
  const toggleReminder = async (on: boolean) => {
    // Not waited for: with no worker registered (vite dev) it never settles.
    void (on ? enableReminder() : disableReminder())
    await changeReminder({ ...reminder, enabled: on })
  }

  const savePin = async () => {
    if (!(await profiles.setPin(profile.id, pinDraft))) return
    setPinDraft('')
    setPinNote('pinSaved')
    await reload()
  }
  const removePin = async () => {
    await profiles.setPin(profile.id, null)
    setPinDraft('')
    setPinNote('pinRemoved')
    await reload()
  }

  const savePlayer = async () => {
    if (!editing) return
    await profiles.update(profile.id, editing)
    await reload()
    setEditing(null)
    notify(t('noticePlayerSaved'))
  }

  const backupNow =
    last === undefined ? undefined : last ? t('backupLast', { date: new Date(last).toLocaleDateString(settings.language === 'ro' ? 'ro-RO' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) }) : t('backupNone')

  return (
    <main className={`${styles.screen} ${styles.settingsScreen}`}>
      <TopBar title={t('settingsFor', { name: profile.name })} />

      <SettingsLayout
        reminders={<>
          {/* A nudge at a set time, if nobody has practised yet: the phone's, not one player's. */}
          <Section title="settingsReminder" icon={Bell} now={reminder.enabled ? `${Math.round(reminder.minutes / 60)}:00` : t('soundOff')}>
            <ReminderPanel
              untitled
              language={settings.language}
              what={t('reminderHint')}
              items={[{ id: 'daily', label: t('reminderToggle'), on: reminder.enabled, onChange: toggleReminder }]}
              sample={REMINDER_TEXT[settings.language]}
              diagnostics={{ dbName: REMINDER_DB, keys: ['state', 'lastSent'] }}
            >
              <SelectField label={t('reminderTime')} value={String(Math.round(reminder.minutes / 60))} onChange={(e) => void changeReminder({ ...reminder, minutes: Number(e.target.value) * 60 })}>
                {REMINDER_HOURS.map((h) => (
                  <option key={h} value={h}>
                    {`${h}:00`}
                  </option>
                ))}
              </SelectField>
            </ReminderPanel>
          </Section>
        </>}
        claude={<>
          {/* The coach's note: on or off for this player; the key is the phone's. */}
          <Section title="settingsCoach" icon={Sparkles} now={savedKey ? `${t('coachToggle')}: ${t(settings.coach ? 'pSettingOn' : 'pSettingOff')}` : t('soundOff')}>
            <SettingsToggle label={t('coachToggle')} hint={t('coachToggleHint')} checked={settings.coach} onChange={(e) => void updateSetting('coach', e.target.checked)} />
            <div className={styles.row}>
              <ClaudePanel app="keypath" ledger={usage} language={settings.language} labelOf={(l) => (SPEND_LABELS[l] ? t(SPEND_LABELS[l]) : l)}>
                <p className={styles.hint}>{t('coachKeyHint')}</p>
              </ClaudePanel>
            </div>
          </Section>
        </>}
        backup={<>
          {/* What's on this phone: the family's progress, and keeping it safe. */}
          <Section title="settingsPhone" icon={HardDrive} now={backupNow} start={at === 'backup'}>
            <div className={styles.row}>
              <div>
                <Button variant="outline" onClick={() => navigate({ name: 'progress' })}>
                  {t('progress')}
                </Button>
              </div>
              <p className={styles.hint}>{t('progressHint')}</p>
            </div>
            <div className={styles.row} id="settings-backup">
              <BackupPanel source={backup} what={t('backupWhat')} without={t('backupWithout')} language={settings.language} />
            </div>
          </Section>
        </>}
      >
        {/* Who's playing: name and avatar, another player, or this one gone. */}
        <Section title="settingsPlayer" icon={UserRound} now={<><Avatar inline of={profile.avatar} />{profile.name}</>} start>
          {editing ? (
            <form
              className={styles.row}
              onSubmit={(e) => {
                e.preventDefault()
                void savePlayer()
              }}
            >
              <Field label={t('name')} value={editing.name} maxLength={40} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              <AvatarPicker value={editing.avatar} onChange={(avatar) => setEditing({ ...editing, avatar })} />
              <div className={styles.actions}>
                <Button type="submit" disabled={!editing.name.trim()}>
                  {t('savePlayer')}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                  {t('cancel')}
                </Button>
              </div>
            </form>
          ) : null}
          {!editing && (
            <div className={styles.actions}>
              <Button size="sm" variant="outline" onClick={() => setEditing({ name: profile.name, avatar: profile.avatar })}>
                {t('editPlayer')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  await choose(null)
                  navigate({ name: 'who' }, { replace: true })
                }}
              >
                {t('switchPlayer')}
              </Button>
              {!confirmDelete && (
                <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)}>
                  {t('deletePlayer')}
                </Button>
              )}
            </div>
          )}
          {/* A PIN, so one player isn't opened by another by mistake. */}
          {!editing && (
            <details className={styles.fold}>
              <summary>{`${t('settingsPinTitle')}: ${t(profile.pin ? 'pSettingOn' : 'pSettingOff')}`}</summary>
            <form
              className={styles.row}
              onSubmit={(e) => {
                e.preventDefault()
                void savePin()
              }}
            >
              <Field
                label={profile.pin ? t('pinChange') : t('pinSet')}
                hint={profile.pin ? t('pinIsSet') : t('pinHint')}
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={PIN_LENGTH}
                value={pinDraft}
                onChange={(e) => {
                  setPinDraft(e.target.value.replace(/\D/g, ''))
                  setPinNote(null)
                }}
              />
              <div className={styles.actions}>
                <Button type="submit" size="sm" disabled={pinDraft.length !== PIN_LENGTH}>
                  {t('pinSave')}
                </Button>
                {profile.pin && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => void removePin()}>
                    {t('pinRemove')}
                  </Button>
                )}
              </div>
              {pinNote && (
                <p className={styles.message} role="status">
                  {t(pinNote)}
                </p>
              )}
            </form>
            </details>
          )}
          {confirmDelete && (
            <div className={styles.confirm} role="alertdialog" aria-label={t('deletePlayerConfirm', { name: profile.name })}>
              <p className={styles.confirmText}>{t('deletePlayerConfirm', { name: profile.name })}</p>
              <div className={styles.actions}>
                <Button
                  variant="danger"
                  onClick={async () => {
                    await removeProfile(profile)
                    navigate({ name: 'who' }, { replace: true })
                    notify(t('noticePlayerDeleted', { name: profile.name }))
                  }}
                >
                  {t('deletePlayerYes', { name: profile.name })}
                </Button>
                <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                  {t('cancel')}
                </Button>
              </div>
            </div>
          )}
        </Section>

        {/* What she reads: the language, the notes' names, and what's printed on keys and notes. */}
        <Section title="settingsNames" icon={Languages} now={`${settings.language === 'ro' ? 'Română' : 'English'} · ${t(NOTE_NAMES[settings.noteNames])}`}>
          <Row label={t('language')}>
            <SegmentedControl
              wrap
              value={settings.language}
              onChange={set('language') as (v: string) => void}
              options={[
                { value: 'en' satisfies Language, label: 'English' },
                { value: 'ro' satisfies Language, label: 'Română' },
              ]}
            />
          </Row>
          <Row label={t('noteNames')} hint={t('noteNamesHint')}>
            <SegmentedControl
              wrap
              size="sm"
              value={settings.noteNames}
              onChange={set('noteNames')}
              options={[
                { value: 'auto' satisfies NoteNames, label: t('noteNamesAuto') },
                { value: 'letters' satisfies NoteNames, label: t('noteNamesLetters') },
                { value: 'solfege' satisfies NoteNames, label: t('noteNamesSolfege') },
                { value: 'both' satisfies NoteNames, label: t('noteNamesBoth') },
              ]}
            />
          </Row>
          <SettingsToggle label={t('keyNames')} hint={t('keyNamesHint')} checked={settings.keyNames} onChange={(e) => void updateSetting('keyNames', e.target.checked)} />
          <SettingsToggle label={t('fingerNumbers')} hint={t('fingerNumbersHint')} checked={settings.fingers} onChange={(e) => void updateSetting('fingers', e.target.checked)} />
          <SettingsToggle label={t('scoreToggle')} hint={t('scoreToggleHint')} checked={settings.score} onChange={(e) => void updateSetting('score', e.target.checked)} />
          {settings.fingers && <SettingsToggle label={t('fingerFade')} hint={t('fingerFadeHint')} checked={settings.fingersFade} onChange={(e) => void updateSetting('fingersFade', e.target.checked)} />}
        </Section>

        {/* How a song is judged, and what the end of it shows. */}
        <Section title="settingsPlaying" icon={Music} now={`${t(ON_WRONG[settings.onWrong])} · ${t(TIMING[settings.timing])}`}>
          <Row label={t('onWrong')} hint={t('onWrongHint')}>
            <SegmentedControl
              wrap
              size="sm"
              value={settings.onWrong}
              onChange={set('onWrong')}
              options={[
                { value: 'wait' satisfies OnWrong, label: t('onWrongWait') },
                { value: 'show' satisfies OnWrong, label: t('onWrongShow') },
                { value: 'keepGoing' satisfies OnWrong, label: t('onWrongKeepGoing') },
              ]}
            />
          </Row>
          <Row label={t('timing')} hint={t('timingHint')}>
            <SegmentedControl
              wrap
              size="sm"
              value={settings.timing}
              onChange={set('timing')}
              options={[
                { value: 'relaxed' satisfies Timing, label: t('timingRelaxed') },
                { value: 'normal' satisfies Timing, label: t('timingNormal') },
                { value: 'strict' satisfies Timing, label: t('timingStrict') },
              ]}
            />
          </Row>
          <SettingsToggle
            label={t('wrongAffectsStars')}
            hint={t('wrongAffectsStarsHint')}
            checked={settings.wrongAffectsStars}
            onChange={(e) => void updateSetting('wrongAffectsStars', e.target.checked)}
          />
          <Row label={t('report')} hint={t('reportHint')}>
            <SegmentedControl
              wrap
              size="sm"
              value={settings.report}
              onChange={set('report')}
              options={[
                { value: 'off' satisfies ReportDepth, label: t('reportOff') },
                { value: 'short' satisfies ReportDepth, label: t('reportShort') },
                { value: 'detailed' satisfies ReportDepth, label: t('reportDetailed') },
              ]}
            />
          </Row>
        </Section>

        {/* The Yamaha: its connection and the hardware tests. */}
        <Section title="settingsKeyboard" icon={Piano} now={t('settingsSound', { level: sound.level === 0 ? t('soundOff').toLowerCase() : sound.level })}>
          <Row label={t('soundLevel')} hint={t('soundLevelHint')} id="settings-sound">
            <div className={styles.soundRow}>
              <input type="range" min={0} max={100} step={5} value={sound.level} onChange={(e) => changeSound(Number(e.target.value))} aria-label={t('soundLevel')} className={styles.soundSlider} />
              <span className={styles.muted} aria-hidden>
                {sound.level === 0 ? t('soundOff') : sound.level}
              </span>
            </div>
          </Row>
          <div className={styles.row}>
            <div>
              <Button variant="outline" onClick={() => navigate({ name: 'diagnostics' })}>
                {t('diagnostics')}
              </Button>
            </div>
            <p className={styles.hint}>{t('diagnosticsHint')}</p>
          </div>
        </Section>
      </SettingsLayout>

      <p className={styles.hint}>{t('release', { n: RELEASE })}</p>
    </main>
  )
}
