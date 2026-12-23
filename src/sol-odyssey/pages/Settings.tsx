import { NotionPanel } from '../../shared/NotionPanel'
import { useState } from 'react'
import { Save, Trash2, X } from 'lucide-react'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { Select } from '../components/Select'
import { Switch } from '../components/Switch'
import { Modal } from '../components/Modal'
import { SupportingNote } from '../components/SupportingNote'
import { BuddyEmailButton } from '../components/BuddyEmailButton'
import { buddyWelcomeEmail } from '../lib/buddyMail'
import { clearSettings, isConfigured, isValidEmail } from '../lib/settings'
import { useSettings } from '../lib/settingsContext'
import { useTheme } from '../lib/themeContext'
import { PRESETS, type Preset, type PresetId } from '../lib/theme'
import { PageHead, Part } from '../components/Page'
import { runConnectionTest, type ConnectionTest } from '../lib/notion'
import { usage } from '../lib/usage'
import { ClaudePanel } from '../../shared/ClaudePanel'
import { enableReminders, unregisterPeriodicSync, parseDailyTime, parseWeeklySlot, REMINDERS_DB } from '../lib/reminders'
import { ReminderPanel } from '../../shared/ReminderPanel'

import { SettingsLayout } from '../../shared/SettingsLayout'
const REMINDER_DIAG_KEYS = ['state', 'lastDailySent', 'lastWeeklySent', 'lastStartSent', 'lastHarvestSent']

/** The text fields the connection form owns (booleans are handled by the toggles below, so
 *  saving the form never clobbers them). */
type StringKey =
  | 'userName'
  | 'buddyName'
  | 'buddyEmail'
  | 'dailyTime'
  | 'weeklySlot'

const STRING_KEYS: StringKey[] = [
  'userName',
  'buddyName',
  'buddyEmail',
  'dailyTime',
  'weeklySlot',
]

const WEEKDAYS = [
  { value: 'Sun', label: 'Sunday' },
  { value: 'Mon', label: 'Monday' },
  { value: 'Tue', label: 'Tuesday' },
  { value: 'Wed', label: 'Wednesday' },
  { value: 'Thu', label: 'Thursday' },
  { value: 'Fri', label: 'Friday' },
  { value: 'Sat', label: 'Saturday' },
]

/** Split a stored "Sun 18:00" slot into its day + time parts (tolerant of partials/legacy text). */
function slotParts(value: string): { day: string; time: string } {
  const dayToken = value.match(/[A-Za-z]+/)?.[0]?.slice(0, 3).toLowerCase() ?? ''
  const day = WEEKDAYS.find((d) => d.value.toLowerCase() === dayToken)?.value ?? ''
  const time = value.match(/\d{1,2}:\d{2}/)?.[0] ?? ''
  return { day, time }
}
function composeSlot(day: string, time: string): string {
  return [day, time].filter(Boolean).join(' ')
}

/** What a test found wrong, one line each. */
function ConnectionDetails({ test }: { test: ConnectionTest }) {
  if (test.unreachable.length === 0 && test.issues.length === 0) return null
  return (
    <ul>
      {test.unreachable.map((u) => <li key={u.db}><strong>{u.db}</strong>: {u.message}</li>)}
      {test.issues.map((iss) => (
        <li key={`${iss.db}-${iss.property}`}>
          In <strong>{iss.db}</strong>: add a <span className="font-mono">{iss.expectedType.replace('_', ' ')}</span> property named{' '}
          <span className="font-mono">“{iss.property}”</span>
          {iss.actualType ? ` (now ${iss.actualType.replace('_', ' ')})` : ''}.
        </li>
      ))}
    </ul>
  )
}

export function SettingsPage({ navigate }: { navigate: (to: string) => void }) {
  const { settings, update, reload } = useSettings()
  const { preset, setPreset } = useTheme()
  const [clearing, setClearing] = useState(false)
  const [form, setForm] = useState<Record<StringKey, string>>(() =>
    Object.fromEntries(STRING_KEYS.map((k) => [k, settings[k]])) as Record<StringKey, string>,
  )
  const [saved, setSaved] = useState(false)

  function toggleReminders(on: boolean) {
    update({ remindersEnabled: on })
    void (on ? enableReminders() : unregisterPeriodicSync())
  }

  const set =
    (key: StringKey) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setForm((f) => ({ ...f, [key]: e.target.value }))
      setSaved(false)
    }

  function handleSave() {
    update(form)
    setSaved(true)
  }

  const notion = (
    <Part title="Notion connection"><div className="so-stack">
      <NotionPanel
        untitled
        template="https://app.notion.com/p/Sol-Odyssey-Starter-Template-38fd3e6d60db8194b97ce4a920572617"
        guide="/sol-odyssey-guide.html"
        without="Sol Odyssey keeps your record there, so it needs it to begin."
        connected={isConfigured(settings)}
        saved={{ token: settings.token, dsOdysseys: settings.dsOdysseys, dsCheckins: settings.dsCheckins, dsReflections: settings.dsReflections }}
        links={[
          { key: 'dsOdysseys', label: 'Odysseys database' },
          { key: 'dsCheckins', label: 'Check-ins database' },
          { key: 'dsReflections', label: 'Weekly Reflections database' },
        ]}
        test={async ({ token, dsOdysseys, dsCheckins, dsReflections }) => {
          const r = await runConnectionTest({ token, dsOdysseys, dsCheckins, dsReflections })
          const found = r.odysseys.length
          return {
            ok: r.unreachable.length === 0 && r.issues.length === 0,
            message: r.unreachable.length > 0 ? 'Not every database could be reached.'
              : r.issues.length > 0 ? 'Connected, but your databases are missing some properties. Add these so saving works.'
              : found > 0 ? `Connected. ${found} active ${found === 1 ? 'Odyssey' : 'Odysseys'} found.`
              : 'Connected. No Odyssey is active yet, as expected before you’ve started one.',
            details: <ConnectionDetails test={r} />,
          }
        }}
        onSave={({ token, dsOdysseys, dsCheckins, dsReflections }) => update({ token, dsOdysseys, dsCheckins, dsReflections })}
        onDisconnect={() => update({ token: '' })}
      />
    </div></Part>
  )

  return (
    <div className="so-page">
      <div className="flex items-start justify-between gap-3">
        <PageHead title="Settings" />
        <button type="button" onClick={() => navigate('/')} aria-label="Close settings" className="so-icon -mr-2">
          <X size={20} aria-hidden />
        </button>
      </div>
      <p className="so-say">
        Everything here, tokens and keys included, is stored <strong>only in this browser</strong> —
        never on a server or baked into the app.
      </p>

      <SettingsLayout
        connected={isConfigured(settings)}
        reminders={(
          <Part title="Reminders" aside="optional"><div className="so-stack">
            <ReminderPanel
              untitled
              what="A nudge to log each day, at your Daily check-in time, and to reflect each week, at your Weekly call slot. Everything also shows inside the app."
              items={[
                { id: 'all', label: 'Enable reminders', on: settings.remindersEnabled, onChange: toggleReminders },
                { id: 'daily', label: 'Daily check-in', on: settings.remindersDaily, onChange: (v) => update({ remindersDaily: v }) },
                { id: 'weekly', label: 'Weekly reflection', on: settings.remindersWeekly, onChange: (v) => update({ remindersWeekly: v }) },
                { id: 'start', label: 'A planned Odyssey’s start', on: settings.remindersStart, onChange: (v) => update({ remindersStart: v }) },
                { id: 'harvest', label: 'Reaching the summit (harvest)', on: settings.remindersHarvest, onChange: (v) => update({ remindersHarvest: v }) },
              ]}
              sample={{ title: 'Sol Odyssey', body: 'A moment for today’s check-in.' }}
              diagnostics={{ dbName: REMINDERS_DB, keys: REMINDER_DIAG_KEYS }}
            />
            {settings.remindersEnabled && parseDailyTime(form.dailyTime) == null && (
              <p className="so-alert">
                Set a <strong>Daily check-in time</strong> above for the daily reminder to fire.
              </p>
            )}
            {settings.remindersEnabled && form.weeklySlot.trim() && !parseWeeklySlot(form.weeklySlot) && (
              <p className="so-alert">
                Pick <strong>both a day and a time</strong> for the weekly call slot so the weekly reminder
                can fire.
              </p>
            )}
            <SupportingNote note="reminders" />
          </div></Part>
        )}
        notion={notion}
        claude={(
          <Part title="AI companion" aside="optional"><div className="so-stack">
            <p className="so-note">
              A gentle reflective witness for the in-between — it mirrors back what you write on a
              check-in or weekly reflection. It’s optional and never replaces your human buddy, who
              stays the heart of the process. It needs a Claude key and the switch below; your text goes
              straight to Anthropic under your key — never to a server of ours.
            </p>
            <ClaudePanel app="sol-odyssey" ledger={usage} />
            <Switch
              label="Enable the AI companion"
              description="When on, a “Reflect with your companion” appears wherever you’ve written something to reflect on — your daily check-in (once today is logged), your weekly reflection, and your safety line. It mirrors back your own words."
              checked={settings.companionEnabled}
              onCheckedChange={(v) => update({ companionEnabled: v })}
            />

            <SupportingNote note="aiCompanion" />
          </div></Part>
        )}
        erase={(
          <Part title="This device"><div className="so-stack">
            <p className="so-note">
              Everything above is stored only in this browser. Clearing it removes your Notion token and
              buddy from this device. Your Notion records are untouched, and so is the Anthropic key, which every app here uses.
            </p>
            <div>
              <Button variant="secondary" onClick={() => setClearing(true)}>
                <Trash2 size={18} aria-hidden />
                Clear data on this device
              </Button>
            </div>
          </div></Part>
        )}
      >
        <Part title="You & your buddy"><div className="so-stack">
          <p className="so-note">
            The emails you draft are signed from <strong>you</strong> and sent to one{' '}
            <strong>buddy</strong> — the person who knows what you’re attempting and checks in.
            Recorded here only; Sol Odyssey doesn’t message anyone.
          </p>

          <div className="so-stack">
            <p className="so-label">You</p>
            <Field
              label="Your name"
              hint="Shown in the subject of the emails you draft, so your buddy sees who they’re from."
              value={form.userName}
              onChange={set('userName')}
            />
          </div>

          <div className="so-stack">
            <p className="so-label">
              Your buddy
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Buddy name" value={form.buddyName} onChange={set('buddyName')} />
              <div className="so-stack-tight">
                <Field
                  label="Buddy email"
                  type="email"
                  autoComplete="off"
                  value={form.buddyEmail}
                  onChange={set('buddyEmail')}
                />
                {form.buddyEmail.trim() && !isValidEmail(form.buddyEmail) && (
                  <p className="so-alert">
                    That email looks off — check it so you can actually reach your buddy.
                  </p>
                )}
              </div>
              <Field
                label="Daily check-in time"
                type="time"
                value={form.dailyTime}
                onChange={set('dailyTime')}
              />
              <div />
              <Select
                label="Weekly call — day"
                placeholder="—"
                options={WEEKDAYS}
                value={slotParts(form.weeklySlot).day}
                onChange={(e) => {
                  setForm((f) => ({ ...f, weeklySlot: composeSlot(e.target.value, slotParts(f.weeklySlot).time) }))
                  setSaved(false)
                }}
              />
              <Field
                label="Weekly call — time"
                type="time"
                value={slotParts(form.weeklySlot).time}
                onChange={(e) => {
                  setForm((f) => ({ ...f, weeklySlot: composeSlot(slotParts(f.weeklySlot).day, e.target.value) }))
                  setSaved(false)
                }}
              />
            </div>
          </div>

          <Select
            label="Compose emails with"
            hint="Which email opens when you draft a note. On phones, your device’s default mail app is always used. Either way the note is copied to your clipboard, so you can paste it into any email."
            value={settings.mailProvider}
            options={[
              { value: 'default', label: 'Default mail app' },
              { value: 'gmail', label: 'Gmail' },
              { value: 'outlook', label: 'Outlook (web)' },
            ]}
            onChange={(e) => update({ mailProvider: e.target.value })}
          />

          <div className="so-stack-tight">
            <h4 className="font-display text-lg" style={{ fontWeight: 500 }}>Welcome package</h4>
            <p className="so-note">
              Send this once when you ask someone to be your buddy. It explains the whole Odyssey — what
              it is, what they’ll receive, what’s asked of them, and how to read your notes — so the
              daily and weekly emails can stay short. It copies the note to your clipboard and opens your
              email; paste to drop it in.
            </p>
            <div className="pt-1">
              <BuddyEmailButton
                email={buddyWelcomeEmail(form.buddyName, form.userName)}
                to={form.buddyEmail}
                inSettings
                label="Copy the welcome package & open email"
              />
            </div>
          </div>
          <div className="so-row">
            <Button onClick={handleSave}>
              <Save size={18} aria-hidden />
              Save to this device
            </Button>
            {saved && <span className="so-note" role="status">Saved.</span>}
          </div>
        </div></Part>

        <Part title="Appearance"><div className="so-stack">
          <p className="so-note">
            Pick a palette — four light, four dark. The sun or
            moon in the header cycles through them in order, and the field guide follows light or dark.
          </p>
          <ThemePicker preset={preset} setPreset={setPreset} />
        </div></Part>

        <Part title="New Odysseys"><div className="so-stack">
          <Select
            label="Default start day"
            hint="What a new Charter's Day 1 defaults to (you can always change it in the wizard)."
            value={settings.defaultStart}
            options={[
              { value: 'today', label: 'Today' },
              { value: 'mon', label: 'Next Monday' },
              { value: 'tue', label: 'Next Tuesday' },
              { value: 'wed', label: 'Next Wednesday' },
              { value: 'thu', label: 'Next Thursday' },
              { value: 'fri', label: 'Next Friday' },
              { value: 'sat', label: 'Next Saturday' },
              { value: 'sun', label: 'Next Sunday' },
            ]}
            onChange={(e) => update({ defaultStart: e.target.value })}
          />
        </div></Part>

        <Part title="Guidance"><div className="so-stack">
          <p className="so-note">
            New here? Keep these on for gentle background notes along the way. Switch them off once
            the method is second nature.
          </p>
          <Switch
            label="Show gentle background notes"
            description="The “why this?” notes beside the practical fields, and the line for the day on Today."
            checked={settings.showGuidance}
            onCheckedChange={(v) => update({ showGuidance: v })}
          />
          <Switch
            label="Show the landing page"
            description="The short intro screen shown at home before an Odyssey is under way."
            checked={settings.showLanding}
            onCheckedChange={(v) => update({ showLanding: v })}
          />
        </div></Part>

        <Part title="State check-in" aside="optional"><div className="so-stack">
          <p className="so-note">
            A private, thirty-second moment on Today to name what's here before you log — nothing
            about it is saved anywhere, in the app or in Notion.
          </p>
          <Switch
            label="Show the state check-in on Today"
            description="A short, on-device-only ritual above the daily check-in. Off by default."
            checked={settings.stateCheckinEnabled}
            onCheckedChange={(v) => update({ stateCheckinEnabled: v })}
          />
          <SupportingNote note="stateCheckin" />
        </div></Part>
      </SettingsLayout>

      <Modal open={clearing} onClose={() => setClearing(false)} title="Clear data on this device?">
        <p className="so-note">
          This removes your Notion token and your buddy from <strong>this browser</strong>.
          Your Notion records aren’t touched — re-enter your details anytime to reconnect.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setClearing(false)}>
            Keep it
          </Button>
          <Button
            onClick={() => {
              clearSettings()
              reload()
              setClearing(false)
              navigate('/')
            }}
          >
            <Trash2 size={18} aria-hidden />
            Clear
          </Button>
        </div>
      </Modal>
    </div>
  )
}

/** The palette picker — four light + four dark presets, each a live swatch. The swatch dots are the
 *  one place raw hex is legitimate (a colour preview OF the palette, sourced centrally from PRESETS),
 *  the same way a colour picker must show its colours. */
function ThemePicker({ preset, setPreset }: { preset: PresetId; setPreset: (id: PresetId) => void }) {
  return (
    <div className="so-stack">
      {(['light', 'dark'] as const).map((mode) => (
        <div key={mode} className="so-stack-tight">
          <p className="so-label">{mode === 'light' ? 'By day' : 'By night'}</p>
          <div className="so-palettes">
            {PRESETS.filter((p) => p.mode === mode).map((p) => (
              <button key={p.id} type="button" onClick={() => setPreset(p.id)} aria-pressed={p.id === preset} className="so-palette">
                <Swatch colours={p.swatch} />
                {p.name}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** A palette in miniature: its sky and star over its page, ink and accent. */
function Swatch({ colours: [canvas, accent, text, sky, star] }: { colours: Preset['swatch'] }) {
  return (
    <svg viewBox="0 0 120 74" aria-hidden>
      <rect width="120" height="74" fill={canvas} />
      <rect width="120" height="38" fill={sky} />
      <polyline points="16,26 38,14 60,22 82,10 104,18" fill="none" stroke={star} strokeOpacity="0.6" />
      {[[16, 26], [38, 14], [60, 22], [82, 10], [104, 18]].map(([x, y]) => (
        <path key={x} transform={`translate(${x} ${y})`} d="M0 -5 .9 -.9 5 0 .9 .9 0 5 -.9 .9 -5 0 -.9 -.9Z" fill={star} />
      ))}
      <rect x="12" y="48" width="58" height="4" fill={text} />
      <rect x="12" y="58" width="36" height="4" fill={accent} />
    </svg>
  )
}
