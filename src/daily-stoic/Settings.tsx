import { useState, useReducer } from 'react';
import { Button, Field, SegmentedControl, SettingsToggle } from '../ds';
import { JOURNAL_MODE_KEY, useJournalMode } from './lib/useJournalMode';
import { probeConnection, fetchDatabaseProperties, validateSchema, fetchRecentReflections, upgradeDatabaseSchema } from './services/NotionService';
import { useBackup } from '../shared/useBackup';
import { stoicBackup } from './lib/backup';
import { verifyAnthropicKey, MENTOR_KEY_STORAGE, MENTOR_ENABLED_STORAGE } from './lib/mentor';
import { getCycleDay } from './utils/date';
import { hasContent } from './utils/logged';
import { createIdbKv } from '../shared/notify/idbKv';
import { registerPeriodicSync, unregisterPeriodicSync } from '../shared/notify/periodicSync';
import { requestPermission, capabilities } from '../shared/notify/permission';
import { gatherDiagnostics, NotifyDiagnostics } from '../shared/notify/diagnostics';
import { useDiagnosticsReveal } from '../shared/notify/useDiagnosticsReveal';
import { useTheme } from './lib/themeContext';
import type { ThemePref } from './lib/theme';
import { triggerHaptic } from '../shared/haptics';
import { PartHead } from './components/Handbook';
import { Notice, Page } from './components/Pages';
import { showToast } from './components/Toast';

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

interface SettingsProps {
  onClose: () => void;
  onResetCycle: () => Promise<void>;
}

export default function Settings({ onClose, onResetCycle }: SettingsProps) {
  const [, forceUpdate] = useReducer(x => x + 1, 0);
  const backup = useBackup(stoicBackup);
  // Lite reaches Settings too: the mentor has nowhere to appear, and there is
  // no morning practice for a morning nudge to point at.
  const isLite = useJournalMode() === 'lite';
  const [token, setToken] = useState(() => localStorage.getItem('daily-stoic:notion-token') || '');
  const [database, setDatabase] = useState(() => localStorage.getItem('daily-stoic:notion-db') || '');
  const { theme, setTheme } = useTheme();
  
  const [status, setStatus] = useState<'idle' | 'testing' | 'connected' | 'error'>((() => {
    const hasToken = !!localStorage.getItem('daily-stoic:notion-token');
    const hasDb = !!localStorage.getItem('daily-stoic:notion-db');
    return (hasToken && hasDb) ? 'connected' : 'idle';
  })());

  const [errors, setErrors] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState('');

  // Reminders State
  const [reminderEnabled, setReminderEnabled] = useState(() => localStorage.getItem('daily-stoic:reminder-enabled') === 'true');
  const [morningTime, setMorningTime] = useState(() => localStorage.getItem('daily-stoic:morning-time') || '07:00');
  const [eveningTime, setEveningTime] = useState(() => localStorage.getItem('daily-stoic:evening-time') || '20:00');
  
  // Profile State
  const [birthDate, setBirthDate] = useState(() => localStorage.getItem('daily-stoic:birthdate') || '');

  // Socratic Mentor (Enhance 1) State
  const [mentorKey, setMentorKey] = useState(() => localStorage.getItem(MENTOR_KEY_STORAGE) || '');
  const [mentorEnabled, setMentorEnabled] = useState(() => localStorage.getItem(MENTOR_ENABLED_STORAGE) === 'true');
  const [mentorStatus, setMentorStatus] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [mentorMsg, setMentorMsg] = useState('');

  // Diagnostics State
  const [isDiagnosticsVisible, setIsDiagnosticsVisible] = useState(false);
  const [diagnostics, setDiagnostics] = useState<NotifyDiagnostics | null>(null);

  const caps = capabilities();

  // `liteVal` is passed explicitly by the Lite toggle: at the moment of that
  // click the hook still reports the old mode (it updates on the event this
  // very handler dispatches), so reading `isLite` here would write a stale
  // morningEnabled to the worker's state.
  const syncIdb = async (enabledVal: boolean, liteVal: boolean = isLite) => {
    const cycleStartDate = localStorage.getItem('daily-stoic:cycle-start-date') || '';
    const today = getCycleDay(cycleStartDate);
    let todayLogged = false;

    if (token.trim() && database.trim()) {
      try {
        const records = await fetchRecentReflections(token, database);
        todayLogged = records.some((r) => r.quoteId === today && hasContent(r));
      } catch {
        /* ignore */
      }
    } else {
      const val = localStorage.getItem(`daily-stoic:reflection-${today}`);
      todayLogged = !!val && val.trim() !== '';
    }

    const kv = createIdbKv('daily-stoic-reminders');
    await kv.set('state', {
      enabled: enabledVal,
      // Lite has no morning step, so the morning nudge would point at nothing.
      // The service worker treats a missing flag as true, keeping every
      // already-installed worker's behaviour unchanged.
      morningEnabled: !liteVal,
      // Picks the evening nudge's wording in the worker — see daily-stoic-sw.js.
      lite: liteVal,
      morningTime: morningTime,
      eveningTime: eveningTime,
      todayLogged,
    });
  };

  const handleToggleReminder = async (checked: boolean) => {
    if (checked) {
      const perm = await requestPermission();
      if (perm !== 'granted') {
        showToast('Notification permissions are required to enable reminders. Please grant permission in your browser.', 'warning');
        return;
      }
      localStorage.setItem('daily-stoic:reminder-enabled', 'true');
      setReminderEnabled(true);
      void registerPeriodicSync('daily-stoic-reminders', 43200000);
      await syncIdb(true);
    } else {
      localStorage.setItem('daily-stoic:reminder-enabled', 'false');
      setReminderEnabled(false);
      void unregisterPeriodicSync('daily-stoic-reminders');
      await syncIdb(false);
    }
  };

  const handleMorningTimeChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = e.target.value;
    localStorage.setItem('daily-stoic:morning-time', newTime);
    setMorningTime(newTime);
    await syncIdb(reminderEnabled);
  };

  const handleEveningTimeChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = e.target.value;
    localStorage.setItem('daily-stoic:evening-time', newTime);
    setEveningTime(newTime);
    await syncIdb(reminderEnabled);
  };

  const handleTestConnection = async () => {
    if (!token.trim()) {
      setStatus('error');
      setErrors(['Please enter a Notion Integration Token.']);
      return;
    }
    if (!database.trim()) {
      setStatus('error');
      setErrors(['Please enter a Notion Database Link or ID.']);
      return;
    }

    setStatus('testing');
    setErrors([]);
    setSuccessMsg('');

    try {
      await probeConnection(token, database);
      try {
        await upgradeDatabaseSchema(token, database);
      } catch (err) {
        console.warn('Failed to upgrade database schema automatically:', err);
      }
      const props = await fetchDatabaseProperties(token, database);
      const schemaErrors = validateSchema(props);

      if (schemaErrors.length > 0) {
        setStatus('error');
        setErrors([
          'Connected to Notion, but the database schema does not match the playbook requirements:',
          ...schemaErrors,
        ]);
        return;
      }

      localStorage.setItem('daily-stoic:notion-token', token.trim());
      localStorage.setItem('daily-stoic:notion-db', database.trim());
      
      setStatus('connected');
      setSuccessMsg('Successfully connected and verified! Your reflections will now sync to Notion.');
    } catch (err: any) {
      setStatus('error');
      setErrors([err.message || 'Failed to connect to Notion.']);
    }
  };

  const handleMentorKeyChange = (value: string) => {
    setMentorKey(value);
    localStorage.setItem(MENTOR_KEY_STORAGE, value.trim());
    setMentorStatus('idle');
    setMentorMsg('');
    // Let the journal's useMentorEnabled re-read immediately.
    window.dispatchEvent(new Event('daily-stoic:settings-updated'));
  };

  const handleToggleMentor = (checked: boolean) => {
    localStorage.setItem(MENTOR_ENABLED_STORAGE, checked ? 'true' : 'false');
    setMentorEnabled(checked);
    triggerHaptic('light');
    window.dispatchEvent(new Event('daily-stoic:settings-updated'));
  };

  const handleTestMentorKey = async () => {
    if (!mentorKey.trim()) {
      setMentorStatus('error');
      setMentorMsg('Add your Anthropic key first.');
      return;
    }
    setMentorStatus('testing');
    setMentorMsg('');
    try {
      await verifyAnthropicKey(mentorKey);
      setMentorStatus('ok');
      setMentorMsg('Key verified — the mentor is ready.');
    } catch (err: any) {
      setMentorStatus('error');
      setMentorMsg(err?.message || 'Could not verify the key.');
    }
  };

  const handleDisconnect = () => {
    localStorage.removeItem('daily-stoic:notion-token');
    localStorage.removeItem('daily-stoic:notion-db');
    setToken('');
    setDatabase('');
    setStatus('idle');
    setErrors([]);
    setSuccessMsg('');
  };

  const [isResetting, setIsResetting] = useState(false);

  const handleResetCycle = async () => {
    const confirmMsg =
      "Warning: This will permanently delete all local reflections, mood logs, and passions data, " +
      "and archive (delete) all reflections on your connected Notion database. " +
      "This action is destructive and cannot be undone.\n\n" +
      "This is separate from normal cycle progress — cycles already advance automatically every " +
      "28 days without deleting anything. Only use this to wipe everything and start over from " +
      "Cycle 1.\n\n" +
      "Notion credentials will be kept.\n\n" +
      "Are you sure you want to proceed?";

    if (!window.confirm(confirmMsg)) return;

    setIsResetting(true);
    triggerHaptic('heavy');

    try {
      await onResetCycle();
      showToast("Everything cleared. Cycle 1, Week 1 begins today.", "success");
      onClose();
    } catch (err: any) {
      showToast("Error starting over: " + (err.message || err), "error");
    } finally {
      setIsResetting(false);
    }
  };

  const triggerDiagnosticsReveal = useDiagnosticsReveal(async () => {
    const data = await gatherDiagnostics({
      dbName: 'daily-stoic-reminders',
      keys: ['state', 'lastNudgeSent'],
    });
    setDiagnostics(data);
    setIsDiagnosticsVisible(true);
  });

  return (
    <Page title="Settings" onClose={onClose} closeTitle="Close Settings" onTitleClick={triggerDiagnosticsReveal}>
      <div>
        <section className="hb-part flex flex-col gap-4">
          <PartHead>Your years</PartHead>
          <Field
            label="Birth Date"
            type="date"
            value={birthDate}
            onChange={(e) => {
              localStorage.setItem('daily-stoic:birthdate', e.target.value);
              setBirthDate(e.target.value);
            }}
            hint="Required to calculate the Memento Mori life progress grid."
          />
        </section>

        <section className="hb-part flex flex-col gap-4">
          <PartHead>Notion</PartHead>
          <p className="hb-meta">
            Configure your Bring-Your-Own-Key Notion connection. Your credentials are saved locally.
          </p>

          <Field
            label="Notion Integration Token"
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="secret_..."
            hint="Create an integration in your Notion workspace integrations page."
          />

          <Field
            label="Notion Database Link or ID"
            type="text"
            value={database}
            onChange={(e) => setDatabase(e.target.value)}
            placeholder="https://www.notion.so/workspace/My-Database-..."
            hint="Paste the URL of your duplicated Starter Template database."
          />

          {/* ds Buttons are white-space: nowrap, so this row has to wrap or the
              second button runs off the right edge on a phone. */}
          <div className="flex flex-wrap items-center gap-3 mt-2">
            <Button onClick={handleTestConnection} disabled={status === 'testing'}>
              {status === 'testing' ? 'Testing...' : 'Test & Save Connection'}
            </Button>

            {status === 'connected' && (
              <Button variant="ghost" onClick={handleDisconnect}>
                Disconnect
              </Button>
            )}
          </div>

          {status === 'error' && (
            <Notice>
                {errors.map((err, idx) => (
                  <p key={idx}>{err}</p>
                ))}
              </Notice>
          )}

          {status === 'connected' && successMsg && (
            <Notice tone="good"><p>{successMsg}</p></Notice>
          )}

          {status === 'connected' && !successMsg && (
            <Notice tone="good"><p>Connected. Reflections are syncing to Notion.</p></Notice>
          )}
        </section>

        {!isLite && (
        <section className="hb-part flex flex-col gap-4">
          <PartHead>The Socratic Mentor</PartHead>
          <p className="hb-meta">
            An optional AI guide who reads your practice — the frictions you foresee, the promises you
            keep or break, the passions you admit — and drives it forward: a Stoic challenge each
            morning, a reckoning each night. It is <strong>Socratic</strong> —
            it asks the question you can’t dodge and never merely echoes you.
          </p>
          <p className="hb-meta">
            Bring your own Anthropic API key. It’s stored only on this device and calls Anthropic
            directly from your browser — nothing passes through our servers, and no reply is ever saved.
          </p>

          <Field
            label="Anthropic API Key"
            type="password"
            value={mentorKey}
            onChange={(e) => handleMentorKeyChange(e.target.value)}
            placeholder="sk-ant-..."
            hint="Create a key at console.anthropic.com. Used only to wake the mentor."
          />

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" onClick={handleTestMentorKey} disabled={mentorStatus === 'testing'}>
              {mentorStatus === 'testing' ? 'Testing...' : 'Test Key'}
            </Button>
          </div>

          {mentorStatus === 'error' && (
            <Notice><p>{mentorMsg}</p></Notice>
          )}
          {mentorStatus === 'ok' && (
            <Notice tone="good"><p>{mentorMsg}</p></Notice>
          )}

          <SettingsToggle
            label="Enable the mentor"
            hint="Show the mentor’s morning challenge and evening reckoning in the daily journey. The Commitments ledger works with or without this."
            checked={mentorEnabled}
            onChange={(e) => handleToggleMentor(e.target.checked)}
          />
        </section>
        )}

        <section className="hb-part flex flex-col gap-4">
          <PartHead>Appearance</PartHead>
          <SegmentedControl
            options={THEME_OPTIONS}
            value={theme}
            onChange={(value) => {
              setTheme(value as ThemePref);
              triggerHaptic('light');
            }}
          />
          <p className="hb-meta">
            <strong>System</strong> follows your device, and keeps
            following it when it changes.
          </p>
        </section>

        <section className="hb-part flex flex-col gap-4">
          <PartHead>The practice</PartHead>
          <SettingsToggle
            label="Lite Practice"
            hint="One page instead of the four-step journey: the reading, the exercise, Memento Mori, a reflection and a mood. Nothing is deleted. Switch back any time and every entry is where you left it."
            checked={localStorage.getItem(JOURNAL_MODE_KEY) === 'lite'}
            onChange={(e) => {
              const checked = e.target.checked;
              localStorage.setItem(JOURNAL_MODE_KEY, checked ? 'lite' : 'full');
              window.dispatchEvent(new Event('daily-stoic:settings-updated'));
              // The morning nudge follows the mode — re-sync the worker's copy.
              if (reminderEnabled) void syncIdb(true, checked);
              triggerHaptic('light');
              forceUpdate();
            }}
          />
          <SettingsToggle
            label="Show Gentle Concept Guides"
            hint="Short notes on each idea, folded under the forms."
            checked={localStorage.getItem('daily-stoic:show-guides') !== 'false'}
            onChange={(e) => {
              const checked = e.target.checked;
              localStorage.setItem('daily-stoic:show-guides', checked.toString());
              window.dispatchEvent(new Event('daily-stoic:settings-updated'));
              triggerHaptic('light');
              forceUpdate();
            }}
          />
        </section>

        <section className="hb-part flex flex-col gap-4">
          <PartHead>Habit Reminders</PartHead>
          <SettingsToggle
            label={isLite ? 'Evening Nudge' : 'Morning & Evening Nudges'}
            hint={
              !caps.periodicSync
                ? 'Local reminders are only supported when the PWA is installed on Chrome/Edge.'
                : 'Receive local notifications to reflect on today\'s principle.'
            }
            checked={reminderEnabled}
            onChange={(e) => handleToggleReminder(e.target.checked)}
          />

          {reminderEnabled && (
            <div className="flex flex-col gap-4">
              {!isLite && (
                <div>
                  <label className="hb-question-label">Morning Prep Time</label>
                  <input
                    type="time"
                    value={morningTime}
                    onChange={handleMorningTimeChange}
                    className="hb-input" style={{ maxWidth: '10rem' }}
                  />
                </div>
              )}
              <div>
                <label className="hb-question-label">
                  {isLite ? 'Reminder Time' : 'Evening Review Time'}
                </label>
                <input
                  type="time"
                  value={eveningTime}
                  onChange={handleEveningTimeChange}
                  className="hb-input" style={{ maxWidth: '10rem' }}
                />
              </div>
            </div>
          )}
        </section>

        <section className="hb-part flex flex-col gap-4">
          <PartHead>Backup</PartHead>
          {backup.pendingFrom ? (
            <>
              <p className="hb-meta" role="status">
                Replace the journal and settings on this device with the backup from {backup.pendingFrom}?
                {status === 'connected' && ' Your Notion journal is not touched.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={backup.confirm}>Replace</Button>
                <Button variant="ghost" onClick={backup.cancel}>Cancel</Button>
              </div>
            </>
          ) : (
            <>
              <p className="hb-meta">
                One file with everything this device keeps: entries, commitments, notes and settings. Your
                Notion and Anthropic keys are never in it.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => void backup.save()}>Save a backup</Button>
                <Button variant="ghost" onClick={backup.choose}>Restore one</Button>
              </div>
            </>
          )}
          <input {...backup.input} />
          {backup.note && <p className="hb-meta" role="status">{backup.note}</p>}
        </section>

        <section className="hb-part flex flex-col gap-4">
          <PartHead>Starting over</PartHead>
          <p className="hb-meta">
            Cycles already advance automatically every 28 days — nothing is ever deleted by normal
            progress. This button is a separate, manual reset: it wipes your local journal database
            and archives every synced record on your connected Notion workspace (credentials are
            kept), then starts fresh at Cycle 1, Week 1.
          </p>
          <div className="mt-2">
            <Button variant="outline" onClick={handleResetCycle} disabled={isResetting}>
              {isResetting ? 'Starting Over...' : 'Start Over From Cycle 1'}
            </Button>
          </div>
        </section>

        {isDiagnosticsVisible && diagnostics && (
          <div className="hb-part text-xs font-mono text-text-secondary overflow-auto" role="dialog">
            <h4 className="font-medium mb-2">Notification Diagnostics</h4>
            <pre className="whitespace-pre-wrap">
              {JSON.stringify(diagnostics, null, 2)}
            </pre>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="ghost" size="sm" onClick={() => setIsDiagnosticsVisible(false)}>
                Hide Diagnostics
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  localStorage.setItem('daily-stoic:simulate-celebration', 'true');
                  showToast('Celebration simulation activated! Go back to the reflections dashboard to see it.', 'info');
                  onClose();
                }}
              >
                Simulate Cycle Completion
              </Button>
            </div>
          </div>
        )}
      </div>
    </Page>
  );
}
