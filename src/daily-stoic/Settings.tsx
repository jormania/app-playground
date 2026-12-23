import { NotionPanel, type NotionCheck, type NotionValues } from '../shared/NotionPanel';
import { useState, useReducer } from 'react';
import { Button, ConfirmModal, Field, SegmentedControl, SettingsToggle } from '../ds';
import { JOURNAL_MODE_KEY, useJournalMode } from './lib/useJournalMode';
import { probeConnection, fetchDatabaseProperties, validateSchema, fetchRecentReflections, upgradeDatabaseSchema } from './services/NotionService';
import { ClaudePanel } from '../shared/ClaudePanel';
import { BackupPanel } from '../shared/BackupPanel';
import { usage } from './lib/usage';
import { stoicBackup } from './lib/backup';
import { stoicCopy } from './lib/copy';
import { CopyStatus } from '../shared/NotionCopyPanel';
import { MENTOR_ENABLED_STORAGE } from './lib/mentor';
import { getCycleDay } from './utils/date';
import { hasContent } from './utils/logged';
import { createIdbKv } from '../shared/notify/idbKv';
import { registerPeriodicSync, unregisterPeriodicSync } from '../shared/notify/periodicSync';
import { ReminderPanel } from '../shared/ReminderPanel';
import { useDiagnosticsReveal } from '../shared/notify/useDiagnosticsReveal';
import { useTheme } from './lib/themeContext';
import type { ThemePref } from './lib/theme';
import { triggerHaptic } from '../shared/haptics';
import { SettingsLayout } from '../shared/SettingsLayout';
import { PartHead } from './components/Handbook';
import { Page } from './components/Pages';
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

const backupSource = stoicBackup.source();

export default function Settings({ onClose, onResetCycle }: SettingsProps) {
  const [, forceUpdate] = useReducer(x => x + 1, 0);
  // Lite reaches Settings too: the mentor has nowhere to appear, and there is
  // no morning practice for a morning nudge to point at.
  const isLite = useJournalMode() === 'lite';
  const [token, setToken] = useState(() => localStorage.getItem('daily-stoic:notion-token') || '');
  const [database, setDatabase] = useState(() => localStorage.getItem('daily-stoic:notion-db') || '');
  const [copyPage, setCopyPage] = useState(() => stoicCopy.source.connection().page);
  const { theme, setTheme } = useTheme();
  
  const connected = Boolean(token && database);

  // Reminders State
  const [reminderEnabled, setReminderEnabled] = useState(() => localStorage.getItem('daily-stoic:reminder-enabled') === 'true');
  const [morningTime, setMorningTime] = useState(() => localStorage.getItem('daily-stoic:morning-time') || '07:00');
  const [eveningTime, setEveningTime] = useState(() => localStorage.getItem('daily-stoic:evening-time') || '20:00');
  
  // Profile State
  const [birthDate, setBirthDate] = useState(() => localStorage.getItem('daily-stoic:birthdate') || '');

  // Socratic Mentor (Enhance 1) State
  const [mentorEnabled, setMentorEnabled] = useState(() => localStorage.getItem(MENTOR_ENABLED_STORAGE) === 'true');

  // Diagnostics State
  const [isDiagnosticsVisible, setIsDiagnosticsVisible] = useState(false);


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

  const handleToggleReminder = async (on: boolean) => {
    localStorage.setItem('daily-stoic:reminder-enabled', String(on));
    setReminderEnabled(on);
    void (on ? registerPeriodicSync('daily-stoic-reminders', 43200000) : unregisterPeriodicSync('daily-stoic-reminders'));
    await syncIdb(on);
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

  const testNotion = async ({ token: t, db, copy = '' }: NotionValues): Promise<NotionCheck> => {
    if (copy) {
      try { await stoicCopy.test({ token: t, page: copy }); } catch { return { ok: false, message: 'The Daily Stoic page can’t be opened. In Notion, share it with your integration (••• → Connections), or leave it empty.' }; }
    }
    await probeConnection(t, db);
    try {
      await upgradeDatabaseSchema(t, db);
    } catch (err) {
      console.warn('Failed to upgrade database schema automatically:', err);
    }
    const wrong = validateSchema(await fetchDatabaseProperties(t, db));
    if (wrong.length === 0) return { ok: true, message: 'Connected. Your reflections go to Notion from now on.' };
    return {
      ok: false,
      message: 'Notion was reached, but the database is missing some of what the app needs:',
      details: <ul>{wrong.map((w) => <li key={w}>{w}</li>)}</ul>,
    };
  };

  const handleToggleMentor = (checked: boolean) => {
    localStorage.setItem(MENTOR_ENABLED_STORAGE, checked ? 'true' : 'false');
    setMentorEnabled(checked);
    triggerHaptic('light');
    window.dispatchEvent(new Event('daily-stoic:settings-updated'));
  };

  const handleDisconnect = () => {
    localStorage.removeItem('daily-stoic:notion-token');
    localStorage.removeItem('daily-stoic:notion-db');
    setToken('');
    setDatabase('');
    stoicCopy.refresh();
  };

  const [isResetting, setIsResetting] = useState(false);
  const [askReset, setAskReset] = useState(false);

  const handleResetCycle = async () => {
    setAskReset(false);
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

  // Seven quick taps on the title: the celebration, to try without waiting 28 days for it.
  const triggerDiagnosticsReveal = useDiagnosticsReveal(() => setIsDiagnosticsVisible(true));

  return (
    <Page title="Settings" onClose={onClose} closeTitle="Close Settings" onTitleClick={triggerDiagnosticsReveal}>
      <div>
        <SettingsLayout
          reminders={(
            <section className="hb-part flex flex-col gap-4">
              <PartHead>Reminders</PartHead>
              <ReminderPanel
                untitled
                what={isLite ? 'An evening nudge to sit with today’s reading.' : 'A morning nudge to prepare and an evening one to look back.'}
                items={[{ id: 'nudges', label: isLite ? 'Evening Nudge' : 'Morning & Evening Nudges', on: reminderEnabled, onChange: handleToggleReminder }]}
                sample={{ title: 'Daily Stoic', body: 'Time for this evening’s reflection.' }}
                diagnostics={{ dbName: 'daily-stoic-reminders', keys: ['state', 'lastNudgeSent'] }}
              >
                <div className="flex flex-col gap-4">
                  {!isLite && (
                    <div>
                      <label className="hb-question-label" htmlFor="stoic-morning">Morning Prep Time</label>
                      <input id="stoic-morning" type="time" value={morningTime} onChange={handleMorningTimeChange} className="hb-input" style={{ maxWidth: '10rem' }} />
                    </div>
                  )}
                  <div>
                    <label className="hb-question-label" htmlFor="stoic-evening">{isLite ? 'Reminder Time' : 'Evening Review Time'}</label>
                    <input id="stoic-evening" type="time" value={eveningTime} onChange={handleEveningTimeChange} className="hb-input" style={{ maxWidth: '10rem' }} />
                  </div>
                </div>
              </ReminderPanel>
            </section>
          )}
          notion={(
            <section className="hb-part flex flex-col gap-4">
              <PartHead>Notion</PartHead>
              <NotionPanel
                untitled
                guide="/daily-stoic-guide.html"
                without="Your journal is kept on this device."
                connected={connected}
                saved={{ token, db: database, copy: copyPage }}
                links={[{ key: 'db', label: 'Reflections database', hint: 'Your copy of the Starter Template.' },
                  { key: 'copy', label: 'Daily Stoic page', optional: true, hint: 'Any page shared with the integration. Your commitments, notes and settings are copied to a page called “Backup” inside it.' }]}
                test={testNotion}
                onSave={({ token: newToken, db, copy = '' }) => {
                  localStorage.setItem('daily-stoic:notion-token', newToken);
                  localStorage.setItem('daily-stoic:notion-db', db);
                  setToken(newToken);
                  setDatabase(db);
                  setCopyPage(copy);
                  stoicCopy.source.connect({ token: newToken, page: copy });
                  stoicCopy.refresh();
                  void stoicCopy.sync({ look: true });
                }}
                onDisconnect={handleDisconnect}
              >
                <CopyStatus copy={stoicCopy} />
              </NotionPanel>
            </section>
          )}
          claude={<>
            {!isLite && (
            <section className="hb-part flex flex-col gap-4">
              <PartHead>The Socratic Mentor</PartHead>
              <p className="hb-meta">
                An optional AI guide who reads your practice — the frictions you foresee, the promises you
                keep or break, the passions you admit — and drives it forward: a Stoic challenge each
                morning, a reckoning each night. It is <strong>Socratic</strong> —
                it asks the question you can’t dodge and never merely echoes you.
              </p>
              <p className="hb-meta">No reply is ever saved.</p>
              <ClaudePanel app="daily-stoic" ledger={usage} />
              <SettingsToggle
                label="Enable the mentor"
                hint="Show the mentor’s morning challenge and evening reckoning in the daily journey. The Commitments ledger works with or without this."
                checked={mentorEnabled}
                onChange={(e) => handleToggleMentor(e.target.checked)}
              />
            </section>
            )}
          </>}
          backup={(
            <section className="hb-part flex flex-col gap-4">
              <PartHead>Backup</PartHead>
              <BackupPanel
                untitled
                source={backupSource}
                what="your entries, commitments, notes and settings"
                without="your Notion and Anthropic keys"
              >
                {connected && <p className="hb-meta">Restoring one doesn’t touch your Notion journal.</p>}
              </BackupPanel>
            </section>
          )}
          erase={(
            <section className="hb-part flex flex-col gap-4">
              <PartHead>Starting over</PartHead>
              <p className="hb-meta">
                Cycles already advance automatically every 28 days — nothing is ever deleted by normal
                progress. This button is a separate, manual reset: it wipes your local journal database
                and archives every synced record on your connected Notion workspace (credentials are
                kept), then starts fresh at Cycle 1, Week 1.
              </p>
              <div className="mt-2">
                <Button variant="outline" onClick={() => setAskReset(true)} disabled={isResetting}>
                  {isResetting ? 'Starting Over...' : 'Start Over From Cycle 1'}
                </Button>
              </div>
            </section>
          )}
        >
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
        </SettingsLayout>


        {isDiagnosticsVisible && (
          <div className="hb-part text-xs font-mono text-text-secondary overflow-auto" role="dialog">
            <h4 className="font-medium mb-2">For testing</h4>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="ghost" size="sm" onClick={() => setIsDiagnosticsVisible(false)}>
                Hide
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
      <ConfirmModal
        isOpen={askReset}
        title="Start over from Cycle 1?"
        message={`Every reflection, mood and passion on this device is deleted${connected ? ', and every one in your Notion database is archived' : ''}. This can’t be undone. Your keys are kept.`}
        confirmText="Start over"
        variant="danger"
        onConfirm={() => void handleResetCycle()}
        onCancel={() => setAskReset(false)}
      />
    </Page>
  );
}
