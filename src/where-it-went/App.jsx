import { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from 'react';
import { NotionClient } from './lib/notionClient';
import Dashboard from './components/Dashboard';
import TransactionsList from './components/TransactionsList';
import Settings from './components/Settings';
import InsightsView from './components/InsightsView';
import TransactionForm from './components/TransactionForm';
import SplitTransactionModal from './components/SplitTransactionModal';
import { Button } from '../ds/components/Button';
import { Modal } from '../ds/components/Modal';
import { AlertModal } from '../ds';
import { useSubscriptionsEngine } from './lib/useSubscriptionsEngine';
import { useTripEngine } from './lib/useTripEngine';
import { readJson, writeJson, readSessionJson, writeSessionJson, removeJson, removeSessionJson } from './lib/storage';
import { defaultTheme } from './lib/theme';
import { applyNoraSplit } from './lib/noraSplit';
import Navigation from './components/Navigation';
import UpcomingBanner from './components/UpcomingBanner';
import { SyncBanner } from '../shared/SyncBanner';
import { claudeKey, onClaudeKeyChange } from '../shared/claudeKey';
import SkeletonState from './components/SkeletonState';
import SaveNotice from './components/SaveNotice';
import { getUpcomingBills, billsWithinLeadTime, DEFAULT_LEAD_DAYS } from './lib/upcoming';
import { writeReminderState } from './lib/reminders';
import {
  createOfflineClient, saveSnapshot, readSnapshot, readOutbox, readFailed,
  flushOutbox, isOnline, applyLocally, retryFailed, canSwitchWorkspace, clearWorkspaceCache,
} from './lib/outbox';
import { FeaturesContext } from './FeaturesContext';
import PeriodSheet from './components/PeriodSheet';
import FilterSheet from './components/FilterSheet';
import { DEMO_CATEGORIES, DEMO_ACCOUNTS, DEMO_TRANSACTIONS, DEMO_SUBSCRIPTIONS, DEMO_TRIPS, DEMO_TEMPLATES } from './models/demoData';
import { findDuplicateGroups, withoutDismissed, DUPE_DISMISS_KEY } from './lib/duplicates';
import { Emoji } from './components/Emoji';
import { NOTICE_MS } from '../shared/notice';

const EMPTY_DATA = { categories: [], accounts: [], transactions: [], subscriptions: [], trips: [], templates: [] };

/** "14:02", or "an earlier visit" when the stamp can't be read. */
const clockTime = (at) => {
  const when = new Date(at);
  return Number.isNaN(when.getTime()) ? 'an earlier visit' : when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
};

export default function App() {
  const [uiState] = useState(() => readJson('whereItWent_ui_state', {}));

  const [activeTab, setActiveTab] = useState('dashboard');
  const [previousTab, setPreviousTab] = useState('dashboard');
  const [data, setData] = useState(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  // Set only by "Repeat" on a ledger row
  const [repeatDraft, setRepeatDraft] = useState(null);

  const [splittingTx, setSplittingTx] = useState(null);
  const [splitClearSelectionCb, setSplitClearSelectionCb] = useState(null);

  // What the last save turned into, and the row it opens. Lives up here rather
  // than in the text box because every route into the ledger reports through
  // it — the text box, dictation, and the + Add form — and because a ledger
  // refresh remounts everything under <main>, which would take a notice owned
  // down there with it.
  const [saveNotice, setSaveNotice] = useState(null);
  const [noticeEditTx, setNoticeEditTx] = useState(null);

  // Lifted (not owned by DuplicateReview) so the Transactions nav-tab dot
  // updates the instant a group is dismissed, not just on the next reload.
  const [dismissedDuplicates, setDismissedDuplicates] = useState(() => readJson(DUPE_DISMISS_KEY, []));

  // One-shot target for "View this trip in Insights" — set right before
  // switching tabs, consumed (and cleared) by InsightsView on mount.
  const [jumpToTripFilter, setJumpToTripFilter] = useState(null);
  const handleViewTripInInsights = (tripId) => {
    setJumpToTripFilter(tripId);
    handleTabChange('insights');
  };

  // Same one-shot pattern for the Upcoming banner → Dashboard's agenda card.
  const [scrollToUpcoming, setScrollToUpcoming] = useState(false);

  // Lifted global states for Navigation
  const [period, setPeriod] = useState(uiState.period || 'this_month');
  const [filterType, setFilterType] = useState(uiState.filterType || 'All');
  const [categoryFilter, setCategoryFilter] = useState(uiState.categoryFilter || 'All');
  const [searchQuery, setSearchQuery] = useState('');
  const [unreconciledOnly, setUnreconciledOnly] = useState(uiState.unreconciledOnly === true);

  useEffect(() => {
    writeJson('whereItWent_ui_state', { period, filterType, categoryFilter, unreconciledOnly });
  }, [period, filterType, categoryFilter, unreconciledOnly]);

  // Sheet visibility states
  const [showPeriodSheet, setShowPeriodSheet] = useState(false);
  const [showFilterSheet, setShowFilterSheet] = useState(false);

  const handleTabChange = (newTab) => {
    if (newTab === 'settings' && activeTab !== 'settings') {
      setPreviousTab(activeTab);
    }
    setActiveTab(newTab);
    // Tapping the tab you are on is the way back to its top; another tab simply opens there.
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (newTab === activeTab && !still) window.scrollTo({ top: 0, behavior: 'smooth' });
    else window.scrollTo(0, 0);
  };

  const [config, setConfig] = useState(() => {
    // localStorage is checked first — that's every existing install's config,
    // and stays the default going forward. sessionStorage only ever holds
    // anything if someone opted out of being remembered on this device (see
    // handleConfigSave), so it's the fallback, not the primary source.
    const persisted = readJson('whereItWent_config', null);
    // The Claude key is every app's (src/shared/claudeKey.ts): read with these, never saved with them.
    return { ...(persisted || readSessionJson('whereItWent_config', {})), claudeApiKey: claudeKey('where-it-went') };
  });

  useEffect(() => onClaudeKeyChange(() => setConfig((c) => ({ ...c, claudeApiKey: claudeKey('where-it-went') }))), []);

  // Stable identity: a fresh client on every render re-triggered every effect that
  // depends on it (notably the subscriptions engine).
  const [staleAt, setStaleAt] = useState(null);
  const [pendingCount, setPendingCount] = useState(() => readOutbox().length);
  const [failedCount, setFailedCount] = useState(() => readFailed().length);

  // Demo mode deliberately hands the client no token. `loadData` already serves
  // the fixtures, but the client was still built with the real token, so every
  // *write* went to live Notion carrying a fixture id — which is why merging a
  // demo duplicate failed with "page_id should be a valid uuid, instead was
  // demo_tx_271". Without a token every write method takes its in-memory demo
  // path instead, and live data can't be touched from demo mode at all.
  const baseClient = useMemo(() => new NotionClient(config.demoMode ? '' : config.token, {
    categories: config.categoriesDb,
    accounts: config.accountsDb,
    transactions: config.transactionsDb,
    subscriptions: config.subscriptionsDb,
    trips: config.tripsDb,
    templates: config.templatesDb
  }), [config.demoMode, config.token, config.categoriesDb, config.accountsDb, config.transactionsDb, config.subscriptionsDb, config.tripsDb, config.templatesDb]);

  // Every existing call site keeps using `client` unchanged; the wrapper only
  // intercepts transaction writes and diverts them to the outbox when the
  // network can't take them.
  const client = useMemo(() => createOfflineClient(baseClient), [baseClient]);

  // Likewise: an inline object literal here busted InsightsView's useMemo on every
  // render, re-running the whole analytics engine each time.
  const filterProps = useMemo(
    () => ({ filterType, categoryFilter, searchQuery, unreconciledOnly }),
    [filterType, categoryFilter, searchQuery, unreconciledOnly]
  );

  // Off by default — most people don't need to track internal account-to-account
  // moves. Toggled in Settings → Feature Toggles.
  const allowTransfer = config?.features?.transfers === true;

  // Two ways to end up looking at the fixture: the explicit demo flag, or simply
  // never having connected Notion (the client falls back to samples with no
  // token). Both need saying out loud.
  const hasNotionConfig = !!config.token && !!config.transactionsDb;
  const showingSampleData = !!config.demoMode || !hasNotionConfig;

  // On by default (unlike Transfers): the subscriptions engine has always been
  // able to post a charge without ever having warned it was coming, and this is
  // the fix for that. `!== false` so existing configs, saved before this key
  // existed, opt in without a migration.
  const showUpcoming = config?.features?.upcoming !== false;
  const leadDays = Number(config?.upcomingLeadDays) > 0
    ? Number(config.upcomingLeadDays)
    : DEFAULT_LEAD_DAYS;

  const categoriesById = useMemo(
    () => new Map((data.categories || []).map(c => [c.id, c])),
    [data.categories],
  );

  // Surfaces the review card's count on the Transactions tab itself, so it's
  // discoverable without having to already be on that screen.
  const duplicateCount = useMemo(
    () => withoutDismissed(findDuplicateGroups(data.transactions), dismissedDuplicates).length,
    [data.transactions, dismissedDuplicates],
  );

  const dueSoon = useMemo(() => {
    if (!showUpcoming) return [];
    // Look only as far as the lead time — the 30-day agenda lives on the
    // Dashboard; the banner is strictly about what needs attention now.
    const bills = getUpcomingBills(data.subscriptions, data.transactions, { horizonDays: leadDays });
    return billsWithinLeadTime(bills, leadDays);
  }, [showUpcoming, data.subscriptions, data.transactions, leadDays]);

  // Mirror what the service worker needs into IndexedDB whenever the data or
  // the settings behind it change. The worker can't read localStorage, and it
  // can't import the ES module that does the date maths, so this snapshot is
  // the only channel between them.
  useEffect(() => {
    // Deliberately still writes in demo mode, with `enabled: false`, rather than
    // returning early: bailing out would leave the *previous* snapshot in place,
    // so disconnecting from Notion would keep firing notifications about bills
    // in a workspace you just disconnected from.
    //
    // The feature toggle counts too. Turning Upcoming Bills off also hides the
    // reminder controls, so without this the notifications kept arriving with
    // no visible way to stop them.
    const remindersOn = !config.demoMode
      && showUpcoming
      && readJson('whereItWent_reminders_enabled', false);
    writeReminderState(data, { enabled: remindersOn, leadDays });
  }, [data, leadDays, config.demoMode, showUpcoming]);

  /**
   * Lay any still-queued writes over a dataset.
   *
   * Without this the "optimistic" writes were not optimistic at all: an offline
   * save enqueued the change and then called `loadData`, which failed and fell
   * back to a snapshot that predated it — so the transaction the user had just
   * typed disappeared from the screen entirely until the next successful sync.
   */
  const withPendingWrites = useCallback((dataset) => {
    const queue = readOutbox();
    if (queue.length === 0) return dataset;
    let transactions = dataset.transactions || [];
    for (const item of queue) transactions = applyLocally(transactions, item);
    return { ...dataset, transactions };
  }, []);

  // `loadData` is recreated whenever `client`/`baseClient` change (any config
  // save), and re-fires via the effect below. With no sequencing, a slow load
  // kicked off under the *previous* config could resolve after a newer one and
  // overwrite it with stale data — including mirroring the stale data as the
  // new "last successful load" snapshot. Each call claims the next sequence
  // number; a call whose number no longer matches the latest one when it
  // reaches an await simply stops applying its result.
  const loadSeqRef = useRef(0);

  const loadData = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setLoadError(null);

    if (config.demoMode) {
      setData({
        categories: [...DEMO_CATEGORIES],
        accounts: [...DEMO_ACCOUNTS],
        transactions: [...DEMO_TRANSACTIONS],
        subscriptions: [...DEMO_SUBSCRIPTIONS],
        trips: [...DEMO_TRIPS],
        templates: [...DEMO_TEMPLATES]
      });
      setLoading(false);
      return;
    }

    // Paint the mirrored copy straight away rather than a skeleton, then
    // revalidate behind it.
    const snapshot = readSnapshot();
    if (snapshot) {
      setData(withPendingWrites(snapshot.data));
      setLoading(false);
    }

    try {
      // Anything written while offline goes first, so the refresh below sees a
      // ledger that already includes it.
      if (isOnline() && readOutbox().length > 0) {
        await flushOutbox(baseClient);
        if (seq !== loadSeqRef.current) return;
        setPendingCount(readOutbox().length);
        setFailedCount(readFailed().length);
      }

      const [categories, accounts, transactions, subscriptions, trips, templates] = await Promise.all([
        client.fetchCategories(),
        client.fetchAccounts(),
        client.fetchTransactions(),
        client.fetchSubscriptions(),
        client.fetchTrips(),
        client.fetchTemplates()
      ]);
      if (seq !== loadSeqRef.current) return;
      const fresh = { categories, accounts, transactions, subscriptions, trips, templates };
      // Snapshot the server truth, but *show* it with anything still queued on
      // top — a partially-failed flush leaves items behind that must stay visible.
      saveSnapshot(fresh);
      setData(withPendingWrites(fresh));
      setStaleAt(null);
    } catch (e) {
      if (seq !== loadSeqRef.current) return;
      console.error('Failed to fetch data:', e);
      if (snapshot) {
        // Showing the ledger you downloaded an hour ago beats an error card
        // that pretends the data never existed — as long as it says so.
        setData(withPendingWrites(snapshot.data));
        setStaleAt(snapshot.savedAt);
      } else {
        setLoadError(e.message || 'Failed to load data from Notion.');
      }
    }
    if (seq !== loadSeqRef.current) return;
    setLoading(false);
  }, [client, baseClient, config.demoMode, withPendingWrites]);

  useEffect(() => { loadData(); }, [loadData]);

  // The notice states an outcome and leaves. Anchored on the notice object
  // itself, so a second save while one is still up restarts the clock on the
  // new one rather than inheriting the old one's remaining time.
  useEffect(() => {
    if (!saveNotice) return;
    const timer = setTimeout(() => setSaveNotice(null), saveNotice.action === 'delete' ? NOTICE_MS.undo : NOTICE_MS.plain);
    return () => clearTimeout(timer);
  }, [saveNotice]);

  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-theme', config.theme || defaultTheme());
  }, [config.theme]);

  // Keep the pending counter honest after any write the wrapper diverted.
  useEffect(() => {
    setPendingCount(readOutbox().length);
    setFailedCount(readFailed().length);
  }, [data]);

  // Flush as soon as the network comes back, without waiting for a reload.
  useEffect(() => {
    const onOnline = async () => {
      if (readOutbox().length === 0) return;
      await flushOutbox(baseClient);
      setPendingCount(readOutbox().length);
      setFailedCount(readFailed().length);
      loadData();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [baseClient, loadData]);

  // Re-queuing a failed job alone just moves it back into the outbox — it
  // still needs an actual flush, or it sits there until the next reload or
  // online transition, silently, with no sign anything was "retried."
  const handleRetryFailed = useCallback(async (jobId) => {
    retryFailed(jobId);
    await flushOutbox(baseClient);
    setPendingCount(readOutbox().length);
    setFailedCount(readFailed().length);
    loadData();
  }, [baseClient, loadData]);

  // Auto-post missed subscription charges — never against the demo fixture.
  //
  // Root cause of a real duplicate-posting bug: this used to check only the
  // *explicit* `config.demoMode` flag, not `showingSampleData` (which is also
  // true for a brand-new install that has never connected Notion at all —
  // see `hasNotionConfig` above). A session with no token was showing sample
  // data everywhere else in the UI while this gate still considered the
  // engine "safe" to run against it, because `config.demoMode` was simply
  // `undefined` rather than `true`. Every reload re-mounted the engine fresh
  // (its own `hasRun` guard is per-mount, not global) and posted the same
  // occurrence again each time — not specific to any one subscription's
  // currency or frequency, since the bug was in whether the engine should be
  // running at all, not in what it computed once running.
  //
  // Also never while offline, while showing a stale snapshot, or with writes
  // still queued. The engine decides what to post by checking the ledger for an
  // existing charge; run it against data that predates the queue and that check
  // reads a ledger missing those rows, so it posts every one of them a second
  // time. This is the sharpest edge in the whole offline feature.
  const engineSafe = !showingSampleData && isOnline() && staleAt === null && pendingCount === 0;
  useSubscriptionsEngine({ data, client, onDataChange: loadData, enabled: engineSafe });
  useTripEngine({ data, client, onDataChange: loadData, enabled: engineSafe });

  const handleConfigSave = (newConfig) => {
    // The snapshot mirror and outbox aren't scoped per workspace — refuse to
    // switch while something is still queued for the one being left, or it
    // gets flushed into the new workspace's databases instead. See
    // `canSwitchWorkspace` for why blocking beats trying to keep two
    // workspaces' caches side by side.
    const { ok, changed, reason } = canSwitchWorkspace(config, newConfig);
    if (!ok) return { ok: false, reason };
    if (changed) clearWorkspaceCache();

    // Off by default keeps every existing install's behavior unchanged —
    // this only takes the sessionStorage branch for someone who explicitly
    // opted out of being remembered on this device.
    const remember = newConfig.rememberDevice !== false;
    const { claudeApiKey: _shared, ...own } = newConfig;
    if (remember) {
      writeJson('whereItWent_config', own);
      removeSessionJson('whereItWent_config');
    } else {
      writeSessionJson('whereItWent_config', own);
      removeJson('whereItWent_config');
    }
    setConfig({ ...own, claudeApiKey: claudeKey('where-it-went') });
    // Turning Transfers off shouldn't leave the ledger stuck on a filter that's
    // no longer offered anywhere in the UI — the Filter Sheet only shows the
    // Transfers option while it's either enabled or already the active filter,
    // so clearing it here is what actually makes "off" mean "off" right away.
    if (newConfig?.features?.transfers !== true && filterType === 'Transfer') {
      setFilterType('All');
    }
    return { ok: true };
  };

  const handleThemeChange = (newTheme) => {
    handleConfigSave({ ...config, theme: newTheme });
  };

  /**
   * TransactionForm always calls `onSave(id, txData)` — `id` is null when adding.
   * This handler used to take a single `tx` argument, so it received that null and
   * every "+ Add" ended in a TypeError with the modal still open and nothing saved.
   */
  const handleAddTransaction = async (_id, tx) => {
    try {
      const txs = applyNoraSplit(tx, data?.categories || []);
      const landed = [];
      for (const t of txs) {
        const saved = await client.addTransaction(t);
        landed.push({ id: saved && saved.id ? saved.id : null, tx: t, action: 'create' });
      }
      await loadData();
      setShowAddForm(false);
      setRepeatDraft(null);
      // Typed by hand, but the form still decides things on your behalf — the
      // RON figure behind a foreign amount above all — and the modal closes
      // before you can check any of it.
      if (landed.length > 0) setSaveNotice({ ...landed[0], others: landed.length - 1 });
    } catch (e) {
      console.error('Failed to add transaction:', e);
      setSaveError(e.message || 'Could not save the transaction to Notion.');
      throw e; // let the form clear its saving state and stay open
    }
  };

  /** Every delete lands here, from the form or in bulk, and can be taken back for a few seconds. */
  const handleDeleted = (txs) => {
    if (txs.length > 0) setSaveNotice({ action: 'delete', tx: txs[0], id: txs[0].id, txs, others: txs.length - 1 });
  };
  const handleUndoDelete = async (txs) => {
    setSaveNotice(null);
    let back = 0;
    try {
      for (const tx of txs) {
        // Notion takes about three writes a second.
        if (back > 0) await new Promise(resolve => setTimeout(resolve, 350));
        await client.restoreTransaction(tx);
        back++;
      }
      setSaveNotice({ action: 'restore', tx: txs[0], id: txs[0].id, others: txs.length - 1 });
    } catch (e) {
      console.error('Failed to restore', e);
      const left = txs.length - back;
      setSaveError(`${e.message || 'Notion did not answer.'} ${left === 1 ? 'It is' : `${left} are`} still in Notion’s trash and can be restored there.`);
    }
    if (back > 0) await loadData();
  };

  const closeAddForm = () => {
    setShowAddForm(false);
    setRepeatDraft(null);
  };

  /**
   * Splits one transaction into two: a new row for the carved-out amount, and
   * the original reduced to the remainder.
   *
   * Adds the new row *before* shrinking the original. If the add fails, the
   * original is untouched and nothing is lost — worst case is retrying. The
   * previous order updated the original to the remainder first and added
   * second: a failure on that second write left the original already reduced
   * with no split row ever created, so the carved-out amount simply vanished
   * from the ledger.
   */
  const submitSplitTransaction = async ({ originalTx, splitAmount, remainderAmount, splitOriginalAmount, remainderOriginalAmount, splitCategoryId }) => {
    try {
      const newSplitTx = {
        ...originalTx,
        id: undefined,
        description: `${originalTx.description} (Split)`,
        amount: splitAmount,
        originalAmount: splitOriginalAmount ?? originalTx.originalAmount,
        type: originalTx.type === 'Income' ? 'Expense' : originalTx.type,
        categoryId: splitCategoryId,
      };

      const updatedOriginal = {
        ...originalTx,
        amount: remainderAmount,
        originalAmount: remainderOriginalAmount ?? originalTx.originalAmount
      };

      await client.addTransaction(newSplitTx);
      await client.updateTransaction(originalTx.id, updatedOriginal);

      await loadData();
      setSplittingTx(null);
      if (splitClearSelectionCb) { splitClearSelectionCb(); setSplitClearSelectionCb(null); }
    } catch (e) {
      console.error('Failed to split transaction:', e);
      throw e;
    }
  };

  const handlePrefillTransaction = (tpl) => {
    if (!tpl) return;
    setRepeatDraft({
      type: tpl.type || 'Expense',
      description: tpl.description,
      amount: '',
      categoryId: tpl.categoryId,
      accountId: tpl.accountId,
    });
    setShowAddForm(true);
  };

  /** "Repeat" on a ledger row — reopens Add pre-filled from that transaction.
   * Date is deliberately not carried (TransactionForm always seeds it to
   * today); everything else, including notes and tags, carries over so a
   * recurring purchase doesn't need retyping context every time. */
  const handleRepeatTransaction = (tx) => {
    if (!tx) return;
    setRepeatDraft({
      type: tx.type,
      description: tx.description,
      amount: tx.amount,
      categoryId: tx.categoryId,
      accountId: tx.accountId,
      toAccountId: tx.toAccountId,
      tripId: tx.tripId,
      originalAmount: tx.originalAmount,
      originalCurrency: tx.originalCurrency,
      notes: tx.notes,
      tags: tx.tags,
    });
    setShowAddForm(true);
  };

  const flairClasses = [
    (config?.features?.flairMaster !== false && config?.features?.flairAmbientGlow) ? 'flair-ambient' : '',
    (config?.features?.flairMaster !== false && config?.features?.flairGlass) ? 'flair-glass' : '',
    (config?.features?.flairMaster !== false && config?.features?.flairStagger) ? 'flair-stagger' : '',
    (config?.features?.flairMaster !== false && config?.features?.flairHover) ? 'flair-hover' : '',
    config?.features?.flairModernLayout ? 'layout-modern' : '',
    config?.features?.flairCompactDensity ? 'density-compact' : '',
    (config?.features?.flairMaster !== false && config?.features?.flairTactile !== false) ? 'flair-tactile' : '',
    (config?.features?.flairMaster !== false && config?.features?.flairPulse !== false) ? 'flair-pulse' : '',
    (config?.features?.flairMaster !== false && config?.features?.flairEmpty !== false) ? 'flair-empty' : '',
    (config?.features?.flairMaster !== false && config?.features?.flairBudget !== false) ? 'flair-budget' : '',
    (config?.features?.flairMaster !== false && config?.features?.flairTheme !== false) ? 'flair-theme' : '',
    (config?.features?.flairMaster !== false && config?.features?.flairTab !== false) ? 'flair-tab' : '',
    (config?.features?.mobileSwipe !== false) ? 'swipe-enabled' : ''
  ].filter(Boolean).join(' ');
  // On <html> rather than the div below: dialogs are portalled to <body>, so a
  // class on the app's own div never reaches the forms (index.css, "Depth").
  const flairOn = config?.features?.flairMaster !== false;
  const depth = flairOn && config?.features?.flairDepth !== false;
  const press = depth && config?.features?.flairTactile !== false;
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('wiw-depth', depth);
    root.classList.toggle('wiw-press', press);
    return () => root.classList.remove('wiw-depth', 'wiw-press');
  }, [depth, press]);

  return (
    <FeaturesContext.Provider value={config?.features || {}}>
    <div className={flairClasses} style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Shown whenever the figures on screen are samples — which includes a
          brand-new install that has never been configured, not just the explicit
          demo flag. Previously a first-run user saw a full ledger of invented
          transactions with nothing saying they weren't real. */}
      {showingSampleData && (
        <div style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-ink)', borderBottom: '2px solid var(--color-warning)', padding: 'var(--space-xs) var(--space-md)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-sm)', position: 'relative', zIndex: 100, flexWrap: 'wrap' }}>
          <span style={{ flex: '1 1 180px', fontSize: 'var(--text-sm)', lineHeight: 1.35 }}>
            <b style={{ color: 'var(--color-warning)' }}>Sample data.</b> Nothing here is yours or saved to Notion.
          </span>
          <button
            className="wiw-key"
            style={{ fontFamily: 'inherit', padding: '8px 12px', fontSize: 'var(--text-xs)', background: 'var(--color-bg)', color: 'var(--color-ink)', border: 'none', borderRadius: 'var(--radius-sm)', cursor: 'pointer', fontWeight: 'var(--weight-bold)', flex: 'none' }}
            onClick={() => (hasNotionConfig
              ? handleConfigSave({ ...config, demoMode: false })
              : handleTabChange('settings'))}
          >
            {/* With no Notion connection there is nothing to switch back *to*,
                so offering "Stop Demo" would be a button that does nothing. */}
            {hasNotionConfig ? 'Use my Notion data' : 'Connect Notion'}
          </button>
        </div>
      )}
      <div className="app-layout-container" style={{ display: 'flex', flex: 1, flexDirection: 'column' }}>
        <Navigation
          activeTab={activeTab}
          onTabChange={handleTabChange}
          onAddClick={() => { setRepeatDraft(null); setShowAddForm(true); }}
          period={period}
          onPeriodClick={() => setShowPeriodSheet(true)}
          onFilterClick={() => setShowFilterSheet(true)}
          filtersActive={filterType !== 'All' || categoryFilter !== 'All' || searchQuery.trim() !== '' || unreconciledOnly}
          duplicateCount={duplicateCount}
        />

        <div className="main-content-wrapper" style={{ maxWidth: '800px', width: '100%', margin: '0 auto', padding: '0 var(--space-md) var(--space-md)' }}>

      {/* One banner slot, shared. Offline/pending state outranks the upcoming
          reminder — a queued write is more urgent than something due in 3
          days, and stacking two strips would eat the top of every screen.
          The upcoming reminder itself is scoped to the Transactions screen
          only — it clicks through to the Dashboard's Next 30 Days card for
          the full detail, but the interrupt lives where the ledger is. */}
      {(staleAt !== null || pendingCount > 0 || failedCount > 0) ? (
        <SyncBanner
          offline={staleAt !== null}
          offlineNote={`This is what was here at ${clockTime(staleAt)}.`}
          pending={pendingCount}
          stuckCount={failedCount}
          onReview={() => handleTabChange('settings')}
        />
      ) : activeTab === 'transactions' && (
        <UpcomingBanner
          bills={dueSoon}
          leadDays={leadDays}
          categoriesById={categoriesById}
          onView={() => { setScrollToUpcoming(true); handleTabChange('dashboard'); }}
        />
      )}

      <PeriodSheet
        isOpen={showPeriodSheet}
        onClose={() => setShowPeriodSheet(false)}
        period={period}
        onPeriodChange={setPeriod}
      />

      <FilterSheet
        isOpen={showFilterSheet}
        onClose={() => setShowFilterSheet(false)}
        categories={data.categories}
        filterType={filterType}
        categoryFilter={categoryFilter}
        searchQuery={searchQuery}
        unreconciledOnly={unreconciledOnly}
        allowTransfer={allowTransfer}
        onApply={({ filterType: ft, categoryFilter: cf, searchQuery: sq, unreconciledOnly: uo }) => {
          setFilterType(ft);
          setCategoryFilter(cf);
          setSearchQuery(sq);
          setUnreconciledOnly(uo);
        }}
      />

        <Modal
          open={showAddForm}
          onClose={closeAddForm}
          title={repeatDraft ? 'Repeat Transaction' : 'New Transaction'}
        >
          <TransactionForm
            transactions={data.transactions}
            categories={data.categories}
            accounts={data.accounts}
            trips={data.trips}
            allowTransfer={allowTransfer}
            prefill={repeatDraft}
            onSave={handleAddTransaction}
            onCancel={closeAddForm}
          />
        </Modal>

        <SplitTransactionModal
          isOpen={!!splittingTx}
          onClose={() => setSplittingTx(null)}
          transaction={splittingTx}
          categories={data.categories}
          onSave={submitSplitTransaction}
        />

      {noticeEditTx && (
        <Modal open={true} title="Edit Transaction" onClose={() => setNoticeEditTx(null)}>
          <TransactionForm
            transactions={data.transactions}
            categories={data.categories}
            accounts={data.accounts}
            trips={data.trips}
            allowTransfer={allowTransfer}
            initialTx={noticeEditTx}
            onSave={async (id, txData) => {
              try {
                await client.updateTransaction(id, txData);
                await loadData();
                setNoticeEditTx(null);
              } catch (e) {
                console.error('Failed to update transaction', e);
                setSaveError(e.message || 'Failed to update transaction.');
                throw e;
              }
            }}
            onDelete={async (id) => {
              try {
                await client.deleteTransaction(id);
                await loadData();
                handleDeleted([{ ...noticeEditTx, id }]);
                setNoticeEditTx(null);
              } catch (e) {
                console.error('Failed to delete transaction', e);
                setSaveError(e.message || 'Failed to delete transaction.');
                throw e;
              }
            }}
            onCancel={() => setNoticeEditTx(null)}
          />
        </Modal>
      )}

      <AlertModal
        isOpen={!!saveError}
        title="Could not save"
        message={saveError || ''}
        onClose={() => setSaveError(null)}
      />

      {/* Outside <main> on purpose: the loading gate under it swaps the whole
          tab for a skeleton mid-refresh, and a notice rendered in there would
          be torn down with it a second after appearing. */}
      <SaveNotice
        notice={saveNotice}
        categories={data.categories}
        accounts={data.accounts}
        trips={data.trips}
        onUndo={handleUndoDelete}
        onChange={(id) => {
          const row = (data.transactions || []).find(t => t.id === id);
          setSaveNotice(null);
          // Straight from the ledger when it's already refreshed in; otherwise
          // from what was just written, so Change works even on a slow reload.
          setNoticeEditTx(row || (saveNotice ? { ...saveNotice.tx, id } : null));
        }}
      />

      <main>
        {loading ? (
          <SkeletonState activeTab={activeTab} />
        ) : loadError ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-2xl)', textAlign: 'center', backgroundColor: 'var(--color-surface)', borderRadius: 'var(--radius-lg)', border: '1px solid color-mix(in srgb, var(--color-danger) 30%, transparent)', marginTop: 'var(--space-xl)' }}>
            <div className="empty-state-icon" style={{ fontSize: '48px', marginBottom: 'var(--space-sm)' }}><Emoji of="⚠️" /></div>
            <h3 style={{ margin: '0 0 var(--space-xs) 0', color: 'var(--color-danger)' }}>Could Not Load Data</h3>
            <p style={{ color: 'var(--color-muted)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-lg)', maxWidth: '400px' }}>
              {loadError} — Check your Notion token and database IDs in Settings.
            </p>
            <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
              <Button variant="primary" onClick={loadData}>↻ Retry</Button>
              <Button variant="ghost" onClick={() => handleTabChange('settings')}>Open Settings</Button>
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <Dashboard
                data={data} client={client} onDataChange={loadData} onNavigate={handleTabChange}
                config={config} period={period} filterProps={filterProps}
                onSaved={setSaveNotice}
                onDeleted={handleDeleted}
                onViewTripInInsights={handleViewTripInInsights}
                scrollToUpcoming={scrollToUpcoming}
                onConsumeScrollToUpcoming={() => setScrollToUpcoming(false)}
                onPrefillTransaction={handlePrefillTransaction}
              />
            )}
            {activeTab === 'transactions' && (
              <TransactionsList
                data={data} client={client} onDataChange={loadData} filterProps={filterProps}
                period={period} allowTransfer={allowTransfer} onRepeat={handleRepeatTransaction}
                onSplit={(tx, clearCb) => { setSplittingTx(tx); setSplitClearSelectionCb(() => clearCb || null); }} mobileSwipe={config?.features?.mobileSwipe !== false}
                dismissedDuplicates={dismissedDuplicates} onDismissedDuplicatesChange={setDismissedDuplicates}
                onViewTripInInsights={handleViewTripInInsights}
                onDeleted={handleDeleted}
              />
            )}
            {activeTab === 'insights' && (
              <InsightsView
                data={data} period={period} filterProps={filterProps} config={config}
                initialTripFilter={jumpToTripFilter}
                onConsumeInitialTripFilter={() => setJumpToTripFilter(null)}
              />
            )}
            {activeTab === 'settings' && (
              <Settings
                config={config}
                onSave={handleConfigSave}
                onThemeChange={handleThemeChange}
                onDone={() => handleTabChange(previousTab)}
                data={data}
                client={client}
                onDataChange={loadData}
                onRetryFailed={handleRetryFailed}
              />
            )}
          </>
        )}
      </main>
      </div>
      </div>
    </div>
    </FeaturesContext.Provider>
  );
}
