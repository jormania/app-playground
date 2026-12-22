import { useState } from 'react';
import { ReminderPanel } from '../../shared/ReminderPanel';
import { readJson, writeJson } from '../lib/storage';
import {
  enableReminders, unregisterPeriodicSync,
  writeReminderState, REMINDERS_DB, REMINDERS_STORE, STATE_KEY, SENT_KEY,
} from '../lib/reminders';

const ENABLED_KEY = 'whereItWent_reminders_enabled';

/**
 * The opt-in for background reminders about upcoming recurring transactions (a subscription
 * charge, or income you collect, like rent). The switch and its words are the shared panel's.
 */
export default function ReminderSettings({ data, leadDays }) {
  const [enabled, setEnabled] = useState(() => readJson(ENABLED_KEY, false));

  const toggle = async (on) => {
    setEnabled(on);
    writeJson(ENABLED_KEY, on);
    // Not waited for: with no worker registered (vite dev) it never settles.
    void (on ? enableReminders() : unregisterPeriodicSync());
    // Re-mirror immediately. App's snapshot effect keys off the *data*, which this toggle
    // doesn't touch — without this the worker would keep reading the old setting until the
    // next reload.
    await writeReminderState(data, { enabled: on, leadDays });
  };

  return (
    <div style={{ marginBottom: 'var(--space-xl)' }}>
      <ReminderPanel
        what="A notification before a recurring transaction, a charge or income you collect, with the lead time above."
        items={[{ id: 'upcoming', label: 'Notify me about upcoming transactions', on: enabled, onChange: toggle }]}
        sample={{ title: 'WhereItWent', body: 'This is how an upcoming transaction will look.' }}
        diagnostics={{ dbName: REMINDERS_DB, storeName: REMINDERS_STORE, keys: [STATE_KEY, SENT_KEY] }}
      />
    </div>
  );
}
