import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronDown, HardDrive, Languages, Music, Piano, Sparkles, UserRound, type LucideIcon } from 'lucide-react'
import { Button, Field, SegmentedControl, SettingsToggle } from '../../../ds'
import { SelectField } from '../../../ds/components/SelectField'
import { BackupError, exportBackup, lastBackup, restoreBackup } from '../backup'
import { useApp } from '../context'
import { AVATARS, PIN_LENGTH, type Language, type NoteNames, type ProfileSettings } from '../profiles'
import { navigate } from '../router'
import { persistenceState, type Persistence } from '../store'
import type { OnWrong, ReportDepth, Timing } from '../../engine'
import { TopBar } from './TopBar'
import { RELEASE } from '../release'
import { readAiKey, saveAiKey, testAiKey, type KeyCheck } from '../ai'
import { disableReminder, enableReminder, readReminder, REMINDER_HOURS, reminderCapability, saveReminder, sendTestReminder, syncReminder } from '../reminder'
import type { StringKey } from '../i18n'
import { loadOutputLevel, saveOutputLevel, withLevel } from '../../probe/outputLevel'
import { setKeyboardLevel } from '../../probe/audioContext'
import styles from '../app.module.css'

const KEY_CHECK: Record<KeyCheck, StringKey> = {
  ok: 'coachTestOk',
  'bad-key': 'coachTestBadKey',
  'no-credit': 'coachTestNoCredit',
  limited: 'coachTestLimited',
  busy: 'coachTestBusy',
  offline: 'coachTestOffline',
  error: 'coachTestError',
}

// What a group is set to, in the words its own controls use.
const NOTE_NAMES: Record<NoteNames, StringKey> = { auto: 'noteNamesAuto', letters: 'noteNamesLetters', solfege: 'noteNamesSolfege', both: 'noteNamesBoth' }
const ON_WRONG: Record<OnWrong, StringKey> = { wait: 'onWrongWait', show: 'onWrongShow', keepGoing: 'onWrongKeepGoing' }
const TIMING: Record<Timing, StringKey> = { relaxed: 'timingRelaxed', normal: 'timingNormal', strict: 'timingStrict' }

/** A saved key, shown only by its ends: sk-ant-…a1B2. */
const keyHint = (key: string) => `${key.slice(0, 7)}…${key.slice(-4)}`

/** Which groups are open, kept while KeyPath is: Diagnostics or Progress and back finds Settings as it was. */
const opened = new Set<StringKey>()

/** A group of settings, folded to its heading and what it is set to now. */
function Section({ title, icon: Icon, now, start, children }: { title: StringKey; icon: LucideIcon; now?: string; start?: boolean; children: React.ReactNode }) {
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

/** `at`: open at a section, such as Backup from Home's nudge. */
export function SettingsScreen({ at }: { at?: 'backup' } = {}) {
  const { profile, profiles, settings, t, updateSetting, choose, removeProfile, store, reload, log, notify } = useApp()
  const [persisted, setPersisted] = useState<Persistence>('unknown')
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
  const [message, setMessage] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  /** A backup file picked, waiting for "Replace everything". */
  const [pendingRestore, setPendingRestore] = useState<File | null>(null)
  const [editing, setEditing] = useState<{ name: string; avatar: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  /** The phone's Anthropic key: what's saved, what's being typed, and the last test's answer. */
  const [savedKey, setSavedKey] = useState(readAiKey)
  const [keyDraft, setKeyDraft] = useState('')
  const [keyCheck, setKeyCheck] = useState<KeyCheck | 'testing' | null>(null)
  /** Remove asks once more: a key taken off is a grown-up's trip to the Anthropic console to put back. */
  const [keySure, setKeySure] = useState(false)
  /** A PIN being typed for this player, and what saving or removing one said. */
  const [pinDraft, setPinDraft] = useState('')
  const [pinNote, setPinNote] = useState<'pinSaved' | 'pinRemoved' | null>(null)
  /** The phone's daily reminder: on or off and when; and what the last tap on it found. */
  const [reminder, setReminder] = useState(readReminder)
  const [reminderNote, setReminderNote] = useState<'blocked' | 'unsupported' | 'sent' | 'cannot' | null>(null)

  useEffect(() => {
    void persistenceState().then(setPersisted)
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

  const saveBackup = async () => {
    const backup = await exportBackup(store)
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `keypath-backup-${backup.exportedAt.slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setMessage(t('backupDone'))
    setLast(backup.exportedAt)
  }

  const restore = async (file: File) => {
    setPendingRestore(null)
    try {
      const count = await restoreBackup(store, await file.text())
      await reload()
      setMessage(t('restoreDone', { count }))
    } catch (err) {
      if (!(err instanceof BackupError)) throw err
      setMessage(t(err.reason === 'damaged' ? 'restoreDamaged' : err.reason === 'write-failed' ? 'restoreWriteFailed' : err.reason === 'newer' ? 'restoreNewer' : 'restoreFailed'))
    }
  }

  const saveKey = () => {
    saveAiKey(keyDraft)
    setSavedKey(readAiKey())
    setKeyDraft('')
    setKeyCheck(null)
  }
  const removeKey = () => {
    if (!keySure) return setKeySure(true)
    setKeySure(false)
    saveAiKey('')
    setSavedKey('')
    setKeyCheck(null)
  }
  const testKey = async () => {
    setKeyCheck('testing')
    setKeyCheck(await testAiKey(keyDraft.trim() || savedKey))
  }

  const changeReminder = async (next: typeof reminder) => {
    setReminder(next)
    saveReminder(next)
    await syncReminder(profiles, log)
  }
  const toggleReminder = async (on: boolean) => {
    if (!on) {
      setReminderNote(null)
      await changeReminder({ ...reminder, enabled: false })
      return void disableReminder()
    }
    if (reminderCapability() === 'unsupported') return setReminderNote('unsupported')
    const permission = await enableReminder()
    if (permission !== 'granted') return setReminderNote('blocked')
    setReminderNote(null)
    await changeReminder({ ...reminder, enabled: true })
  }
  const testReminder = async () => setReminderNote((await sendTestReminder(settings.language)) ? 'sent' : 'cannot')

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

      {/* Who's playing: name and avatar, another player, or this one gone. */}
      <Section title="settingsPlayer" icon={UserRound} now={`${profile.avatar} ${profile.name}`} start>
        {editing ? (
          <form
            className={styles.row}
            onSubmit={(e) => {
              e.preventDefault()
              void savePlayer()
            }}
          >
            <Field label={t('name')} value={editing.name} maxLength={40} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            <fieldset className={styles.fieldset}>
              <legend className={styles.label}>{t('pickFace')}</legend>
              <div className={styles.avatarGrid} role="radiogroup">
                {AVATARS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    role="radio"
                    aria-checked={editing.avatar === a}
                    className={`${styles.avatarChoice} ${editing.avatar === a ? styles.avatarChosen : ''}`}
                    onClick={() => setEditing({ ...editing, avatar: a })}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </fieldset>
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

      {/* The coach's note: on or off for this player; the key is the phone's. */}
      <Section title="settingsCoach" icon={Sparkles} now={savedKey ? `${t('coachToggle')}: ${t(settings.coach ? 'pSettingOn' : 'pSettingOff')}` : t('coachKeyNone')}>
        <SettingsToggle label={t('coachToggle')} hint={t('coachToggleHint')} checked={settings.coach} onChange={(e) => void updateSetting('coach', e.target.checked)} />
        <form
          className={styles.row}
          onSubmit={(e) => {
            e.preventDefault()
            saveKey()
          }}
        >
          <Field
            label={t('coachKey')}
            hint={t('coachKeyHint')}
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-ant-…"
            value={keyDraft}
            onChange={(e) => {
              setKeyDraft(e.target.value)
              setKeyCheck(null)
            }}
          />
          {savedKey && <p className={styles.muted}>{t('coachKeySaved', { hint: keyHint(savedKey) })}</p>}
          <div className={styles.actions}>
            <Button type="submit" size="sm" disabled={!keyDraft.trim()}>
              {t('coachKeySave')}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={!keyDraft.trim() && !savedKey} onClick={() => void testKey()}>
              {keyCheck === 'testing' ? t('coachTesting') : t('coachKeyTest')}
            </Button>
            {savedKey && (
              <Button type="button" size="sm" variant={keySure ? 'danger' : 'ghost'} onClick={removeKey}>
                {keySure ? t('coachKeyRemoveSure') : t('coachKeyRemove')}
              </Button>
            )}
          </div>
          {keyCheck && keyCheck !== 'testing' && (
            <p className={keyCheck === 'ok' ? styles.message : styles.problem} role="status">
              {t(KEY_CHECK[keyCheck])}
            </p>
          )}
        </form>
      </Section>

      {/* A nudge at a set time, if nobody has practised yet: the phone's, not one player's. */}
      <Section title="settingsReminder" icon={Bell} now={reminder.enabled ? `${Math.round(reminder.minutes / 60)}:00` : t('soundOff')}>
        <SettingsToggle label={t('reminderToggle')} hint={t('reminderHint')} checked={reminder.enabled} onChange={(e) => void toggleReminder(e.target.checked)} />
        {reminder.enabled && (
          <>
            <SelectField label={t('reminderTime')} value={String(Math.round(reminder.minutes / 60))} onChange={(e) => void changeReminder({ ...reminder, minutes: Number(e.target.value) * 60 })}>
              {REMINDER_HOURS.map((h) => (
                <option key={h} value={h}>
                  {`${h}:00`}
                </option>
              ))}
            </SelectField>
            <div className={styles.actions}>
              <Button type="button" size="sm" variant="outline" onClick={() => void testReminder()}>
                {t('reminderTest')}
              </Button>
            </div>
          </>
        )}
        {reminderNote && (
          <p className={reminderNote === 'sent' ? styles.message : styles.problem} role="status">
            {t(reminderNote === 'blocked' ? 'reminderBlocked' : reminderNote === 'unsupported' ? 'reminderUnsupported' : reminderNote === 'sent' ? 'reminderSent' : 'reminderCannot')}
          </p>
        )}
      </Section>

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
        <Row label={t('backup')} hint={t('backupHint')} id="settings-backup">
          <div className={styles.actions}>
            <Button onClick={saveBackup}>{t('backupSave')}</Button>
            <Button variant="outline" onClick={() => fileInput.current?.click()}>
              {t('backupRestore')}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                setPendingRestore(e.target.files?.[0] ?? null)
                setMessage(null)
                e.target.value = ''
              }}
            />
          </div>
          {pendingRestore && (
            <div className={styles.confirm} role="alertdialog" aria-label={t('restoreConfirm')}>
              <p className={styles.confirmText}>{t('restoreConfirm')}</p>
              <div className={styles.actions}>
                <Button variant="danger" onClick={() => void restore(pendingRestore)}>
                  {t('restoreConfirmYes')}
                </Button>
                <Button variant="ghost" onClick={() => setPendingRestore(null)}>
                  {t('cancel')}
                </Button>
              </div>
            </div>
          )}
        </Row>
        {message && (
          <p className={styles.message} role="status">
            {message}
          </p>
        )}
        <Row label={t('storage')}>
          <span className={styles.muted}>
            {persisted === 'persisted' ? t('storagePersisted') : persisted === 'best-effort' ? t('storageBestEffort') : t('storageUnknown')}
          </span>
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
      <p className={styles.hint}>{t('release', { n: RELEASE })}</p>
    </main>
  )
}
