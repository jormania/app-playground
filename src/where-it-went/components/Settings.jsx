import { GuideLink } from '../../shared/GuideLink';
import { NotionPanel } from '../../shared/NotionPanel';
import { useState, lazy, Suspense } from 'react';
import { ClaudePanel } from '../../shared/ClaudePanel';
import { SettingsLayout } from '../../shared/SettingsLayout';
import { usage } from '../lib/usage';
import { Moon, Sun } from 'lucide-react';
import { Field } from '../../ds/components/Field';
import { Button } from '../../ds/components/Button';
import { SettingsToggle } from '../../ds/components/SettingsToggle';
import { SegmentedControl } from '../../ds/components/SegmentedControl';
import { PromptModal } from '../../ds';
import { NotionClient } from '../lib/notionClient';

const SubscriptionEditorModal = lazy(() => import('./SubscriptionEditorModal'));
const TemplateEditorModal = lazy(() => import('./TemplateEditorModal'));
const TripEditorModal = lazy(() => import('./TripEditorModal'));
const TripExportModal = lazy(() => import('./TripExportModal'));
const LedgerExport = lazy(() => import('./LedgerExport'));
const BudgetSettings = lazy(() => import('./BudgetSettings'));
import { getCategoryColor } from '../lib/colors';
import { formatCurrency } from '../lib/currency';
import { ordinal } from '../lib/period';
import { DEFAULT_LEAD_DAYS } from '../lib/upcoming';
import { readFailed, discardFailed } from '../lib/outbox';
import { defaultTheme } from '../lib/theme';
import { tripDates } from '../lib/period';
import { readJson, writeJson } from '../lib/storage';
import ReminderSettings from './ReminderSettings';
import { Emoji } from './Emoji';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

// Index matches `Date#getDay()` (0 = Sunday) — the same convention
// SubscriptionEditorModal's day-of-week picker stores.
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * A named, persistently-collapsible chunk of Settings.
 *
 * Notion config, feature toggles, upcoming-activity reminders, subscriptions and trips
 * used to be one uninterrupted scroll — fine with a couple of subscriptions
 * and trips, unwieldy with a dozen+ of either. Every section defaults open
 * (nothing changes for anyone who never touches this), but a collapsed choice
 * is remembered per device, so putting a section away is a one-time action,
 * not something you redo on every visit to Settings.
 */
function CollapsibleSection({ id, title, action, children }) {
  const storageKey = `whereItWent_settings_section_${id}`;
  const [open, setOpen] = useState(() => readJson(storageKey, true));

  return (
    <details
      open={open}
      onToggle={e => {
        const next = e.currentTarget.open;
        setOpen(next);
        writeJson(storageKey, next);
      }}
      style={{ marginTop: 'var(--space-xl)', paddingTop: 'var(--space-xl)', borderTop: '1px solid var(--color-border)' }}
    >
      <summary
        className="wiw-settings-summary"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', gap: 'var(--space-sm)' }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
          <span aria-hidden style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', display: 'inline-block', transition: 'transform 0.15s', transform: open ? 'rotate(90deg)' : 'none' }}>▶</span>
          <span style={{ fontSize: 'var(--text-lg)', fontWeight: 'var(--weight-bold)', color: 'var(--color-ink)' }}>{title}</span>
        </span>
        {/* Buttons ("+ Add Subscription" etc.) live in the summary row itself
            but must not toggle the section when clicked. */}
        {action && <span onClick={e => e.stopPropagation()}>{action}</span>}
      </summary>
      <div style={{ marginTop: 'var(--space-md)' }}>{children}</div>
    </details>
  );
}

const EMPTY_CONFIG_FIELDS = {
  token: '', transactionsDb: '', categoriesDb: '', accountsDb: '', subscriptionsDb: '', tripsDb: '', templatesDb: ''
};

// Deliberately NOT src/shared/notionId.ts's parseNotionId, despite doing the same
// job. Three differences, all of which reach storage: this keeps the dashes, does
// not lowercase, and — the load-bearing one — returns the whole trimmed input when
// nothing matches, where the shared parser returns ''.
//
// That last one is a gate, not a formatting detail. App.jsx computes
// `hasNotionConfig = !!config.token && !!config.transactionsDb`, so a paste that
// isn't id-shaped currently saves as-is and the app goes on to let Notion reject
// it; under the shared parser the field would save empty, the app would fall back
// to its unconfigured state, and the text the player typed would vanish from the
// input on the next render. Different failure, not a tidier one.
//
// Recorded as an unreconciled overlap (R-019, the same outcome R-007 reached for
// haptics) rather than reconciled. Settings.notionId.test.jsx pins all three
// differences against the shared parser; change them together or not at all.
export function extractNotionId(input) {
  if (!input) return '';
  const str = input.trim();
  const match = str.match(/([a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}|[a-fA-F0-9]{32})/);
  return match ? match[1] : str;
}

export default function Settings({ config, onSave, onThemeChange, onDone, data, client, onDataChange, onRetryFailed }) {
  const [token, setToken] = useState(config.token || '');
  const [transactionsDb, setTransactionsDb] = useState(config.transactionsDb || '');
  const [categoriesDb, setCategoriesDb] = useState(config.categoriesDb || '');
  const [accountsDb, setAccountsDb] = useState(config.accountsDb || '');
  const [subscriptionsDb, setSubscriptionsDb] = useState(config.subscriptionsDb || '');
  const [tripsDb, setTripsDb] = useState(config.tripsDb || '');
  const [templatesDb, setTemplatesDb] = useState(config.templatesDb || '');
  // Default true so every config saved before this existed keeps behaving
  // exactly as it always has — persisted in localStorage, not sessionStorage.
  const [rememberDevice, setRememberDevice] = useState(config.rememberDevice !== false);
  const [theme, setTheme] = useState(config.theme || defaultTheme());
  // Transfers default OFF — most people don't need to track internal
  // account-to-account moves, so the feature stays invisible until asked for.
  const baseFeatures = config.features || {};
  const [features, setFeatures] = useState({
    budgeting: baseFeatures.budgeting ?? true, 
    cashFlow: baseFeatures.cashFlow ?? true, 
    transfers: baseFeatures.transfers ?? false, 
    upcoming: baseFeatures.upcoming ?? true,
    quickTemplates: baseFeatures.quickTemplates ?? false,
    flairMaster: baseFeatures.flairMaster ?? true,
    flairDepth: baseFeatures.flairDepth ?? true,
    flairTactile: baseFeatures.flairTactile ?? true,
    flairPulse: baseFeatures.flairPulse ?? true,
    flairEmpty: baseFeatures.flairEmpty ?? true,
    flairBudget: baseFeatures.flairBudget ?? true,
    flairTheme: baseFeatures.flairTheme ?? true,
    flairTab: baseFeatures.flairTab ?? true,
    flairAmbientGlow: baseFeatures.flairAmbientGlow ?? false,
    flairGlass: baseFeatures.flairGlass ?? false,
    flairStagger: baseFeatures.flairStagger ?? false,
    flairHover: baseFeatures.flairHover ?? false,
    flairModernLayout: baseFeatures.flairModernLayout ?? false,
    flairCompactDensity: baseFeatures.flairCompactDensity ?? false,
    flairLucideIcons: baseFeatures.flairLucideIcons ?? false,
    mobileSwipe: baseFeatures.mobileSwipe ?? true,
    aiParser: baseFeatures.aiParser ?? false,
    multiCurrency: baseFeatures.multiCurrency ?? false,
    trendLineMode: baseFeatures.trendLineMode ?? 'none'
  });
  const [upcomingLeadDays, setUpcomingLeadDays] = useState(config.upcomingLeadDays ?? DEFAULT_LEAD_DAYS);
  const [status, setStatus] = useState({ type: '', msg: '' });
  const [showScrubPrompt, setShowScrubPrompt] = useState(false);
  const [testing, setTesting] = useState(false);
  const [scrubProgress, setScrubProgress] = useState(null);
  const [editingSub, setEditingSub] = useState(null);
  const [isAddingSub, setIsAddingSub] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [isAddingTemplate, setIsAddingTemplate] = useState(false);
  const [editingTrip, setEditingTrip] = useState(null);
  const [exportingTrip, setExportingTrip] = useState(null);
  const [failedJobs, setFailedJobs] = useState(() => readFailed());
  const [isAddingTrip, setIsAddingTrip] = useState(false);

  const buildConfig = (extra = {}) => ({
    token: token.trim(),
    transactionsDb: extractNotionId(transactionsDb),
    categoriesDb: extractNotionId(categoriesDb),
    accountsDb: extractNotionId(accountsDb),
    subscriptionsDb: extractNotionId(subscriptionsDb),
    tripsDb: extractNotionId(tripsDb),
    templatesDb: extractNotionId(templatesDb),
    rememberDevice,
    theme,
    features,
    upcomingLeadDays: Number(upcomingLeadDays) > 0 ? Number(upcomingLeadDays) : DEFAULT_LEAD_DAYS,
    ...extra
  });

  const handleClear = () => {
    const result = onSave({
      ...EMPTY_CONFIG_FIELDS, theme, features, demoMode: true,
      upcomingLeadDays: Number(upcomingLeadDays) || DEFAULT_LEAD_DAYS,
    });
    if (result && result.ok === false) {
      setStatus({ type: 'error', msg: result.reason });
      return;
    }
    setToken('');
    setTransactionsDb('');
    setCategoriesDb('');
    setAccountsDb('');
    setSubscriptionsDb('');
    setTripsDb('');
    setTemplatesDb('');
    setStatus({ type: 'success', msg: 'Disconnected from Notion. You are now in demo mode, exploring sample data — nothing you change here touches your Notion workspace.' });
  };

  const handleCreateTemplatesDb = async () => {
    try {
      setStatus({ type: 'loading', msg: 'Creating database...' });
      const catDbMeta = await client._request({ path: `databases/${categoriesDb}`, method: 'GET' });
      if (!catDbMeta?.parent?.page_id) {
        throw new Error("Could not find parent page ID from Categories Database.");
      }
      const newDb = await client.createTemplatesDatabase(catDbMeta.parent.page_id, categoriesDb, accountsDb);
      const newId = newDb.id.replace(/-/g, '');
      setTemplatesDb(newId);
      setStatus({ type: 'success', msg: 'Quick Templates database created!' });
      setTimeout(() => setStatus({ type: '', msg: '' }), 3000);
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', msg: err.message || 'Failed to create database.' });
    }
  };

  const testNotion = async (v) => {
    const testClient = new NotionClient(v.token, {
      categories: extractNotionId(v.categoriesDb),
      accounts: extractNotionId(v.accountsDb),
      transactions: extractNotionId(v.transactionsDb),
      subscriptions: extractNotionId(v.subscriptionsDb),
      trips: extractNotionId(v.tripsDb)
    });
    const checks = [testClient.fetchCategories(), testClient.fetchAccounts(), testClient.fetchTransactions()];
    if (v.subscriptionsDb) checks.push(testClient.fetchSubscriptions());
    if (v.tripsDb) checks.push(testClient.fetchTrips());
    await Promise.all(checks);
    return { ok: true, message: 'Connected. Every database answered.' };
  };

  const connectNotion = (v) => {
    const ids = Object.fromEntries(['categoriesDb', 'accountsDb', 'transactionsDb', 'subscriptionsDb', 'tripsDb'].map(k => [k, extractNotionId(v[k])]));
    const result = onSave(buildConfig({ token: v.token, ...ids, demoMode: false }));
    if (result && result.ok === false) return result.reason;
    setToken(v.token);
    setCategoriesDb(ids.categoriesDb);
    setAccountsDb(ids.accountsDb);
    setTransactionsDb(ids.transactionsDb);
    setSubscriptionsDb(ids.subscriptionsDb);
    setTripsDb(ids.tripsDb);
  };

  // Everything but the connection, which has its own button and its own test.
  const handleSave = () => {
    const result = onSave(buildConfig(token ? {} : { demoMode: true }));
    if (result && result.ok === false) setStatus({ type: 'error', msg: result.reason });
    else setStatus({ type: 'success', msg: 'Saved.' });
  };

  const handleScrub = async () => {
    if (!token.trim() || !transactionsDb) {
      const result = onSave(buildConfig({ demoMode: true }));
      if (result && result.ok === false) {
        setStatus({ type: 'error', msg: result.reason });
        return;
      }
      if (onDone) onDone();
      return;
    }
    setShowScrubPrompt(true);
  };

  const executeScrub = async () => {
    setShowScrubPrompt(false);
    setTesting(true);
    setScrubProgress({ done: 0, total: null });
    setStatus({ type: '', msg: 'Scrubbing databases... this may take a moment.' });
    try {
      const liveClient = new NotionClient(token.trim(), {
        categories: extractNotionId(categoriesDb),
        accounts: extractNotionId(accountsDb),
        transactions: extractNotionId(transactionsDb),
        subscriptions: extractNotionId(subscriptionsDb),
        trips: extractNotionId(tripsDb)
      });
      const result = await liveClient.scrubTransactionsAndSubscriptions({
        onProgress: (done, total) => setScrubProgress({ done, total })
      });
      const saveResult = onSave(buildConfig({ demoMode: true }));
      if (saveResult && saveResult.ok === false) {
        setStatus({ type: 'error', msg: saveResult.reason });
        return;
      }
      setStatus({ type: 'success', msg: `Scrub complete — archived ${result.archived} record${result.archived === 1 ? '' : 's'} in Notion (recoverable from its trash). Entered Demo Mode.` });
      setTimeout(() => { if (onDone) onDone(); }, 1500);
    } catch (e) {
      console.error('Scrub failed:', e);
      setStatus({ type: 'error', msg: e.message ? `Scrub failed partway through: ${e.message}. Some records may already be archived.` : 'Failed to scrub databases.' });
    } finally {
      setTesting(false);
      setScrubProgress(null);
    }
  };

  const handleFeatureToggle = (featureKey, value) => {
    setFeatures(f => {
      const newFeatures = { ...f, [featureKey]: value };
      onSave({ ...config, features: newFeatures });
      return newFeatures;
    });
  };

  const handleThemeToggle = (newTheme) => {
    setTheme(newTheme);
    if (onThemeChange) onThemeChange(newTheme);
  };

  const notion = (
    <CollapsibleSection id="connection" title="Notion">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
        <NotionPanel
          untitled
          guide="/where-it-went-guide.html"
          without="You see sample data."
          connected={Boolean(token && transactionsDb) && !config.demoMode}
          saved={{ token, categoriesDb, accountsDb, transactionsDb, subscriptionsDb, tripsDb }}
          links={[
            { key: 'categoriesDb', label: 'Categories database' },
            { key: 'accountsDb', label: 'Accounts database' },
            { key: 'transactionsDb', label: 'Transactions database' },
            { key: 'subscriptionsDb', label: 'Subscriptions database', optional: true },
            { key: 'tripsDb', label: 'Trips database', optional: true },
          ]}
          test={testNotion}
          onSave={connectNotion}
          onDisconnect={handleClear}
          extra={
            <SettingsToggle
              label="Remember me on this device"
              hint="On, the app reopens without reconnecting. Off keeps the token only for this browser tab, for a shared or public computer."
              checked={rememberDevice}
              onChange={e => setRememberDevice(e.target.checked)}
            />
          }
        />
        {features.quickTemplates && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <Field label="Quick Templates Database ID or Link" type="text" value={templatesDb} onChange={e => setTemplatesDb(e.target.value)} />
            {!templatesDb && categoriesDb && accountsDb && (
              <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
                <Button variant="outline" size="sm" onClick={handleCreateTemplatesDb}>
                  Initialize Quick Templates Database
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </CollapsibleSection>
  );

  return (
    <div style={{ maxWidth: '500px', display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 'var(--text-lg)', color: 'var(--color-ink)', }}>Settings</h2>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
          <GuideLink href="/where-it-went-guide.html" className="wiw-key wiw-guide" />
          <button
            className="wiw-key"
            onClick={() => handleThemeToggle(theme === 'dark' ? 'light' : 'dark')}
            style={{
              background: 'none', border: 'none', cursor: 'pointer', padding: '8px',
              color: 'var(--color-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              borderRadius: '50%', backgroundColor: 'var(--color-surface)'
            }}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
      </div>

      {failedJobs.length > 0 && (
        <div style={{ }}>
          <h2 style={{ margin: '0 0 var(--space-xs) 0', fontSize: 'var(--text-lg)', color: 'var(--color-danger)' }}>
            Changes Notion rejected
          </h2>
          <p style={{ color: 'var(--color-muted)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-md)' }}>
            These were saved on your device while offline, but Notion refused them. Retry once
            you have fixed the cause, or discard them.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
            {failedJobs.map(job => (
              <div key={job.id} style={{
                display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexWrap: 'wrap',
                padding: 'var(--space-sm)', backgroundColor: 'var(--color-surface)',
                border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', minWidth: 0
              }}>
                <div style={{ flex: 1, minWidth: '140px' }}>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink)' }}>
                    {job.op === 'add' ? 'Add' : job.op === 'update' ? 'Edit' : job.op === 'restore' ? 'Put back' : 'Delete'}
                    {job.payload?.description ? ` — ${job.payload.description}` : ''}
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-danger)' }}>{job.lastError}</div>
                </div>
                <Button size="sm" variant="secondary" onClick={async () => { await onRetryFailed(job.id); setFailedJobs(readFailed()); }}>
                  Retry
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { discardFailed(job.id); setFailedJobs(readFailed()); }}>
                  Discard
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <SettingsLayout
        connected={Boolean(config.token && config.transactionsDb) && !config.demoMode}
        reminders={data?.subscriptions && features.upcoming !== false && (
          <CollapsibleSection id="reminders" title="Reminders">
            <ReminderSettings data={data} leadDays={Number(upcomingLeadDays) || DEFAULT_LEAD_DAYS} />
          </CollapsibleSection>
        )}
        notion={notion}
        claude={(
          <CollapsibleSection id="ai" title="AI & Automation">
            <p style={{ color: 'var(--color-muted)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-md)' }}>
              Supercharge your transaction logging with Claude AI. Instead of strict keyword rules, you can 
              type natural phrases and the AI will perfectly categorize them, match exact accounts, and 
              infer dates.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
              <SettingsToggle
                label="Enable AI Parser"
                hint="Replaces the local Smart Text Entry parser with a Claude-powered cloud engine."
                checked={features.aiParser === true}
                onChange={e => handleFeatureToggle('aiParser', e.target.checked)}
              />
              <ClaudePanel app="where-it-went" ledger={usage} />
            </div>
          </CollapsibleSection>
        )}
        backup={(
          <CollapsibleSection id="export" title="Data Export">
            <p style={{ color: 'var(--color-muted)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-md)' }}>
              Download your entire transaction history as a CSV or HTML file for backup or analysis in other tools.
            </p>
            <Suspense fallback={<div>Loading export module...</div>}>
              <LedgerExport data={data} />
            </Suspense>
          </CollapsibleSection>
        )}
        erase={(
          <div style={{ marginTop: 'var(--space-xl)', paddingTop: 'var(--space-xl)', borderTop: '1px solid var(--color-border)' }}>
            {status.msg && (
              <div role="status" style={{
                marginBottom: 'var(--space-md)',
                padding: 'var(--space-sm)', borderRadius: 'var(--radius-md)',
                backgroundColor: `color-mix(in srgb, ${status.type === 'error' ? 'var(--color-danger)' : 'var(--color-success)'} 12%, transparent)`,
                color: status.type === 'error' ? 'var(--color-danger)' : 'var(--color-success)',
                border: `1px solid color-mix(in srgb, ${status.type === 'error' ? 'var(--color-danger)' : 'var(--color-success)'} 30%, transparent)`
              }}>
                {status.msg}
                {scrubProgress && scrubProgress.total ? ` (${scrubProgress.done}/${scrubProgress.total})` : ''}
              </div>
            )}

            <div className="settings-action-buttons" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
              <Button variant="primary" onClick={handleSave} disabled={testing}>
                Save settings
              </Button>
              <Button variant="danger" onClick={handleScrub} disabled={testing}>
                Erase Notion data & use samples
              </Button>
            </div>
          </div>
        )}
      >
        <CollapsibleSection id="features" title="Feature Toggles">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
            <SettingsToggle
              label="Budget limits"
              hint="Show spending limits per category on the Dashboard, with progress bars, and the Budget Left KPI card."
              checked={features.budgeting}
              onChange={e => handleFeatureToggle('budgeting', e.target.checked)}
            />
            <SettingsToggle
              label="Cash flow"
              hint="Show the income-vs-expenses chart, and the 90-day projection in Insights."
              checked={features.cashFlow}
              onChange={e => handleFeatureToggle('cashFlow', e.target.checked)}
            />
            <SettingsToggle
              label="Quick Templates"
              hint="1-Tap Quick Entry Shortcuts for highly repetitive daily expenses, pinned to the Dashboard."
              checked={features.quickTemplates === true}
              onChange={e => handleFeatureToggle('quickTemplates', e.target.checked)}
            />
            {features.cashFlow !== false && (
              <div style={{ marginTop: 'calc(-1 * var(--space-sm))' }}>
                <div style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--weight-medium)', color: 'var(--color-ink)', marginBottom: '4px' }}>Cash flow trend line</div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', marginBottom: '8px', maxWidth: '400px', lineHeight: 1.4 }}>Overlay a mathematical trend line on the chart to visualize your spending momentum.</div>
                <SegmentedControl
                  options={[
                    { value: 'none', label: 'Off' },
                    { value: 'smooth', label: 'Curve' },
                    { value: 'moving_average', label: 'Average' },
                    { value: 'linear_regression', label: 'Trajectory' }
                  ]}
                  value={features.trendLineMode || 'none'}
                  onChange={value => handleFeatureToggle('trendLineMode', value)}
                  size="sm"
                />
              </div>
            )}
            <SettingsToggle
              label="Transfers"
              hint="Adds a third transaction type for moving money between your own accounts. Transfers are never counted as income or spending."
              checked={features.transfers === true}
              onChange={e => handleFeatureToggle('transfers', e.target.checked)}
            />
            <SettingsToggle
              label="Upcoming activity"
              hint="Warn you before a recurring transaction happens, on the Dashboard and in a bar at the top."
              checked={features.upcoming !== false}
              onChange={e => handleFeatureToggle('upcoming', e.target.checked)}
            />
            <SettingsToggle
              label="Mobile Swipe Gestures"
              hint="Enable swiping left or right on a transaction to quickly Repeat or Split it."
              checked={features.mobileSwipe !== false}
              onChange={e => handleFeatureToggle('mobileSwipe', e.target.checked)}
            />
            <SettingsToggle
              label="Multi-Currency Totals"
              hint="KPI cards calculate and display foreign currency aggregations instead of unifying entirely to RON."
              checked={features.multiCurrency}
              onChange={e => handleFeatureToggle('multiCurrency', e.target.checked)}
            />
          </div>
        </CollapsibleSection>

        <CollapsibleSection id="visual-flair" title="Visual Flair">
          <div style={{ padding: '0 var(--space-sm) var(--space-md)', display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--color-muted)' }}>
              Add state-of-the-art UI flourishes to the app. (Requires modern browser).
            </div>
          
            <SettingsToggle
              label="Master Toggle: Enable All Visual Flair"
              hint="Switch off to immediately disable all non-essential animations, transitions, and hover effects."
              checked={features.flairMaster}
              onChange={e => {
                const on = e.target.checked;
                const next = {
                  ...features,
                  flairMaster: on,
                  flairDepth: on,
                  flairTactile: on,
                  flairPulse: on,
                  flairEmpty: on,
                  flairBudget: on,
                  flairTheme: on,
                  flairTab: on,
                  flairAmbientGlow: on,
                  flairGlass: on,
                  flairStagger: on,
                  flairHover: on,
                  flairLucideIcons: on
                };
                setFeatures(next);
                onSave({ ...config, features: next });
              }}
            />
            <SettingsToggle
              label="Use Lucide Icons"
              hint="Replace the classical emoji icons with elegant Lucide SVGs across the entire app."
              checked={features.flairLucideIcons === true && features.flairMaster !== false}
              disabled={features.flairMaster === false}
              onChange={e => handleFeatureToggle('flairLucideIcons', e.target.checked)}
            />
            <SettingsToggle
              label="3D Depth"
              hint="Buttons stand up as keys, fields are set into the page, and cards sit on it as slabs."
              checked={features.flairDepth && features.flairMaster !== false}
              disabled={features.flairMaster === false}
              onChange={e => handleFeatureToggle('flairDepth', e.target.checked)}
            />
            <SettingsToggle
              label="Tactile Press States"
              hint="Buttons go down when you press them."
              checked={features.flairTactile && features.flairMaster !== false}
              disabled={features.flairMaster === false}
              onChange={e => handleFeatureToggle('flairTactile', e.target.checked)}
            />
            <SettingsToggle
              label="Add Button Pulse"
              hint="The primary action button continuously pulses when hovered."
              checked={features.flairPulse && features.flairMaster !== false}
              disabled={features.flairMaster === false}
              onChange={e => handleFeatureToggle('flairPulse', e.target.checked)}
            />
            <SettingsToggle
              label="Animated Empty States"
              hint="Empty state icons float gently to keep the page feeling alive."
              checked={features.flairEmpty && features.flairMaster !== false}
              disabled={features.flairMaster === false}
              onChange={e => handleFeatureToggle('flairEmpty', e.target.checked)}
            />
            <SettingsToggle
              label="Budget Bar Growth"
              hint="Budget chart bars smoothly animate from 0 to their target value on load."
              checked={features.flairBudget && features.flairMaster !== false}
              disabled={features.flairMaster === false}
              onChange={e => handleFeatureToggle('flairBudget', e.target.checked)}
            />
            <SettingsToggle
              label="Theme Transitions"
              hint="Colors crossfade elegantly rather than snapping instantly when navigating or switching dark mode."
              checked={features.flairTheme && features.flairMaster !== false}
              disabled={features.flairMaster === false}
              onChange={e => handleFeatureToggle('flairTheme', e.target.checked)}
            />
            <SettingsToggle
              label="Active Tab Glow"
              hint="The selected navigation tab icon pops with an animated scale effect."
              checked={features.flairTab && features.flairMaster !== false}
              disabled={features.flairMaster === false}
              onChange={e => handleFeatureToggle('flairTab', e.target.checked)}
            />
          
            <SettingsToggle
              label="Ambient Mesh Glow"
              hint="Adds a slowly animating, blurred gradient to the background to give the app depth."
              checked={features.flairAmbientGlow === true && features.flairMaster !== false}
              disabled={features.flairMaster === false}
              onChange={e => handleFeatureToggle('flairAmbientGlow', e.target.checked)}
            />
          
            <SettingsToggle
              label="Frosted Glassmorphism"
              hint="Cards and containers become slightly translucent, blurring the background beneath them."
              checked={features.flairGlass === true && features.flairMaster !== false}
              disabled={features.flairMaster === false}
              onChange={e => handleFeatureToggle('flairGlass', e.target.checked)}
            />
          
            <SettingsToggle
              label="Waterfall Entrances"
              hint="Sections cascade onto the screen smoothly rather than appearing instantly."
              checked={features.flairStagger === true && features.flairMaster !== false}
              disabled={features.flairMaster === false}
              onChange={e => handleFeatureToggle('flairStagger', e.target.checked)}
            />

            <SettingsToggle
              label="Reactive Hover Glows"
              hint="KPI cards and rows lift and glow subtly when you hover over them."
              checked={features.flairHover === true && features.flairMaster !== false}
              disabled={features.flairMaster === false}
              onChange={e => handleFeatureToggle('flairHover', e.target.checked)}
            />

            <SettingsToggle
              label="Modern Layout"
              hint="Moves navigation to a left sidebar on desktop and a bottom tab bar on mobile."
              checked={features.flairModernLayout === true}
              onChange={e => handleFeatureToggle('flairModernLayout', e.target.checked)}
            />

            <SettingsToggle
              label="Compact Density"
              hint="Reduces padding and font sizes slightly to fit more data on the screen."
              checked={features.flairCompactDensity === true}
              onChange={e => handleFeatureToggle('flairCompactDensity', e.target.checked)}
            />
          </div>
        </CollapsibleSection>

        {features.budgeting !== false && data?.categories && (
          <CollapsibleSection id="budgets" title="Budget Limits">
            <Suspense fallback={<div style={{ padding: 'var(--space-md)' }}>Loading budget editor...</div>}>
              <BudgetSettings
                categories={data.categories}
                client={client}
                onDataChange={onDataChange}
                config={config}
                onConfigChange={onSave}
              />
            </Suspense>
          </CollapsibleSection>
        )}

        {data?.subscriptions && (
          <CollapsibleSection
            id="subscriptions"
            title="Recurring"
            action={<Button variant="secondary" onClick={() => setIsAddingSub(true)}>+ Add Subscription</Button>}
          >
            <p style={{ color: 'var(--color-muted)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-md)' }}>
              Anything that recurs on a schedule (weekly, monthly, or yearly) — an expense like streaming,
              the gym, or annual insurance, or income like a salary or rent you collect as a landlord.
              WhereItWent adds each one to your ledger automatically on its day, and warns you a few days 
              beforehand so nothing lands unexpectedly.
            </p>

            {features.upcoming !== false && (
              <>
                <div style={{ maxWidth: '220px', marginBottom: 'var(--space-md)' }}>
                  <Field
                    label="Warn me this many days ahead"
                    type="number" min="1" max="31"
                    value={upcomingLeadDays}
                    onChange={e => setUpcomingLeadDays(e.target.value)}
                  />
                </div>
              </>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
              {data.subscriptions.length === 0 ? (
                <div style={{ color: 'var(--color-muted)', fontStyle: 'italic', padding: 'var(--space-md)', backgroundColor: 'var(--color-surface)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                  Nothing recurring yet. Add your rent or a streaming plan and it will be
                  logged for you each month.
                </div>
              ) : (
                [...data.subscriptions].sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(sub => {
                  const catName = data.categories?.find(c => c.id === sub.categoryId)?.name || 'Unknown';
                  const catColor = getCategoryColor(catName);
                  return (
                    <div
                      key={sub.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setEditingSub(sub)}
                      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setEditingSub(sub); } }}
                      className="settings-row"
                      style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        padding: 'var(--space-md)', backgroundColor: 'var(--color-surface)',
                        borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)',
                        borderLeft: `4px solid ${catColor}`, cursor: 'pointer',
                        transition: 'background-color 0.2s'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 'var(--weight-bold)', color: 'var(--color-ink)' }}>{sub.name}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', marginTop: '4px' }}>
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)' }}>
                            {sub.frequency === 'Yearly'
                              ? `Every ${MONTH_NAMES[Math.min(Math.max(Number(sub.monthOfYear) || 1, 1), 12) - 1]} ${ordinal(sub.dayOfMonth)}`
                              : sub.frequency === 'Weekly'
                                ? `Every ${WEEKDAY_NAMES[Math.min(Math.max(Number(sub.dayOfMonth) || 0, 0), 6)]}`
                                : `Every ${ordinal(sub.dayOfMonth)} of the month`}
                          </span>
                          <span style={{
                            fontSize: 'var(--text-xs)', fontWeight: 'var(--weight-bold)', padding: '2px 6px',
                            borderRadius: 'var(--radius-sm)',
                            backgroundColor: sub.active !== false ? 'color-mix(in srgb, var(--color-success) 15%, transparent)' : 'color-mix(in srgb, var(--color-muted) 15%, transparent)',
                            color: sub.active !== false ? 'var(--color-success)' : 'var(--color-muted)',
                            textTransform: 'uppercase', letterSpacing: '0.5px'
                          }}>
                            {sub.active !== false ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 'var(--weight-bold)', color: sub.type === 'Income' ? 'var(--color-success)' : 'var(--color-ink)' }}>
                          {sub.type === 'Income' ? '+' : '-'}{formatCurrency(sub.amount)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </CollapsibleSection>
        )}

        {features.quickTemplates && data?.templates && (
          <CollapsibleSection
            id="quickTemplates"
            title="Quick Templates"
            action={<Button variant="secondary" onClick={() => setIsAddingTemplate(true)}>+ Add Template</Button>}
          >
            <p style={{ color: 'var(--color-muted)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-md)' }}>
              1-Tap Quick Entry Shortcuts for highly repetitive daily expenses. These are pinned to your Dashboard for instant access.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
              {data.templates.length === 0 ? (
                <div style={{ color: 'var(--color-muted)', fontStyle: 'italic', padding: 'var(--space-md)', backgroundColor: 'var(--color-surface)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                  No templates yet. Add your daily coffee or bus ticket for quick access.
                </div>
              ) : (
                [...data.templates].sort((a, b) => (a.description || '').localeCompare(b.description || '')).map(tpl => {
                  const catName = data.categories?.find(c => c.id === tpl.categoryId)?.name || 'Unknown';
                  const catColor = getCategoryColor(catName);
                  return (
                    <div
                      key={tpl.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setEditingTemplate(tpl)}
                      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setEditingTemplate(tpl); } }}
                      className="settings-row"
                      style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        padding: 'var(--space-md)', backgroundColor: 'var(--color-surface)',
                        borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)',
                        borderLeft: `4px solid ${catColor}`, cursor: 'pointer',
                        transition: 'background-color 0.2s'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 'var(--weight-bold)', color: 'var(--color-ink)' }}>{tpl.description}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', marginTop: '4px' }}>
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)' }}>
                            {catName}
                          </span>
                          <span style={{
                            fontSize: 'var(--text-xs)', fontWeight: 'var(--weight-bold)', padding: '2px 6px',
                            borderRadius: 'var(--radius-sm)',
                            backgroundColor: tpl.active !== false ? 'color-mix(in srgb, var(--color-success) 15%, transparent)' : 'color-mix(in srgb, var(--color-muted) 15%, transparent)',
                            color: tpl.active !== false ? 'var(--color-success)' : 'var(--color-muted)',
                            textTransform: 'uppercase', letterSpacing: '0.5px'
                          }}>
                            {tpl.active !== false ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 'var(--weight-bold)', color: tpl.type === 'Income' ? 'var(--color-success)' : 'var(--color-ink)' }}>
                          {tpl.type === 'Income' ? '+' : '-'}{formatCurrency(tpl.amount)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </CollapsibleSection>
        )}

        <Suspense fallback={null}>
          {(isAddingSub || editingSub) && (
            <SubscriptionEditorModal
              isOpen={isAddingSub || !!editingSub}
              onClose={() => { setIsAddingSub(false); setEditingSub(null); }}
              sub={editingSub}
              data={data}
              onSave={async (id, subData) => {
                if (id) await client.updateSubscription(id, subData);
                else await client.addSubscription(subData);
                if (onDataChange) onDataChange();
              }}
              onDelete={async (id) => {
                await client.deleteSubscription(id);
                if (onDataChange) onDataChange();
              }}
            />
          )}
        </Suspense>

        <Suspense fallback={null}>
          {(isAddingTemplate || editingTemplate) && (
            <TemplateEditorModal
              isOpen={true}
              template={editingTemplate}
              categories={data?.categories || []}
              accounts={data?.accounts || []}
              onClose={() => {
                setIsAddingTemplate(false);
                setEditingTemplate(null);
              }}
              onSave={async (tpl) => {
                if (editingTemplate) {
                  await client?.updateTemplate?.(editingTemplate.id, tpl);
                } else {
                  await client?.addTemplate?.(tpl);
                }
                if (onDataChange) onDataChange();
                setIsAddingTemplate(false);
                setEditingTemplate(null);
              }}
              onDelete={async (id) => {
                await client?.deleteTemplate?.(id);
                if (onDataChange) onDataChange();
                setIsAddingTemplate(false);
                setEditingTemplate(null);
              }}
            />
          )}
        </Suspense>

        {data?.trips && (
          <CollapsibleSection
            id="trips"
            title="Trips Management"
            action={<Button variant="secondary" onClick={() => setIsAddingTrip(true)}>+ Add Trip</Button>}
          >
            <p style={{ color: 'var(--color-muted)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-md)' }}>
              Group travel spending under a named trip. Anything you tag to it is totalled
              separately in Insights — flights, hotels and day-to-day costs — and the trip's
              currency becomes the default for those transactions.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
              {data.trips.length === 0 ? (
                <div style={{ color: 'var(--color-muted)', fontStyle: 'italic', padding: 'var(--space-md)', backgroundColor: 'var(--color-surface)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                  No trips yet. Add one before you travel and you can tag spending to it as
                  you go.
                </div>
              ) : (
                data.trips.map(trip => {
                  const statusColor = trip.status === 'Active'
                    ? 'var(--color-success)'
                    : trip.status === 'Completed'
                      ? 'var(--color-muted)'
                      : 'var(--color-accent)';
                  const statusBg = trip.status === 'Active'
                    ? 'color-mix(in srgb, var(--color-success) 15%, transparent)'
                    : trip.status === 'Completed'
                      ? 'color-mix(in srgb, var(--color-muted) 15%, transparent)'
                      : 'color-mix(in srgb, var(--color-accent) 15%, transparent)';

                  return (
                    <div
                      key={trip.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setEditingTrip(trip)}
                      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setEditingTrip(trip); } }}
                      className="settings-row"
                      style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        padding: 'var(--space-md)', backgroundColor: 'var(--color-surface)',
                        borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)',
                        borderLeft: `4px solid ${statusColor}`, cursor: 'pointer',
                        transition: 'background-color 0.2s'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 'var(--weight-bold)', color: 'var(--color-ink)' }}>{trip.name}</div>
                        {trip.destination && (
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', marginTop: '2px' }}>
                            <Emoji of="📍" inline />{trip.destination}
                          </div>
                        )}
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px var(--space-xs)', marginTop: '6px' }}>
                          {trip.startDate && (
                            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)' }}>
                              <Emoji of="📅" inline />{tripDates(trip.startDate, trip.endDate)}
                            </span>
                          )}
                          <span style={{
                            fontSize: 'var(--text-xs)', fontWeight: 'var(--weight-bold)', padding: '2px 6px',
                            borderRadius: 'var(--radius-sm)', backgroundColor: statusBg, color: statusColor,
                            textTransform: 'uppercase', letterSpacing: '0.5px'
                          }}>
                            {trip.status || 'Planned'}
                          </span>
                        </div>
                      </div>
                      <div>
                        <Button 
                          variant="secondary" 
                          style={{ padding: '4px 8px', fontSize: 'var(--text-xs)' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setExportingTrip(trip);
                          }}
                        >
                          Export
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </CollapsibleSection>
        )}
      </SettingsLayout>


      <Suspense fallback={null}>
        {(isAddingTrip || editingTrip) && (
          <TripEditorModal
            isOpen={isAddingTrip || !!editingTrip}
            onClose={() => { setIsAddingTrip(false); setEditingTrip(null); }}
            trip={editingTrip}
            onSave={async (id, tripData) => {
              if (id) await client.updateTrip(id, tripData);
              else await client.addTrip(tripData);
              if (onDataChange) onDataChange();
            }}
            onDelete={async (id) => {
              await client.deleteTrip(id);
              if (onDataChange) onDataChange();
            }}
          />
        )}

        {exportingTrip && (
          <TripExportModal
            trip={exportingTrip}
            data={data}
            onClose={() => setExportingTrip(null)}
          />
        )}
      </Suspense>



      <PromptModal
        isOpen={showScrubPrompt}
        title="Scrub Databases?"
        message="This empties your real Notion workspace: every Transaction, Subscription and Trip is archived, and the app then switches to sample data. Notion keeps archived pages in its trash for 30 days, so they can be restored from there — but WhereItWent itself cannot undo this. Type the word below to confirm."
        expectedValue="delete"
        confirmText="Scrub & Save"
        onConfirm={executeScrub}
        onCancel={() => {
          setShowScrubPrompt(false);
          setStatus({ type: 'error', msg: 'Scrub cancelled.' });
        }}
      />
    </div>
  );
}
