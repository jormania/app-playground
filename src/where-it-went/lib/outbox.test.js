/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  saveSnapshot, readSnapshot, clearSnapshot,
  enqueue, readOutbox, writeOutbox, readFailed, writeFailed,
  flushOutbox, applyLocally, isRetryable, isLocalId, newLocalId,
  discardFailed, retryFailed, createOfflineClient,
  workspaceIdentity, canSwitchWorkspace, clearWorkspaceCache,
} from './outbox';
import { NotionClient, NotionError } from './notionClient';

beforeEach(() => {
  localStorage.clear();
});

const tx = (over = {}) => ({
  id: 't1', description: 'Milk', amount: 12, date: '2026-07-15',
  type: 'Expense', categoryId: 'c1', accountId: 'a1', ...over,
});

describe('local ids', () => {
  it('are recognisable and unique', () => {
    const a = newLocalId();
    const b = newLocalId();
    expect(isLocalId(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(isLocalId('abc-real-notion-id')).toBe(false);
    expect(isLocalId(undefined)).toBe(false);
  });
});

describe('snapshot', () => {
  it('round-trips the last good load', () => {
    saveSnapshot({ transactions: [tx()], categories: [] });
    const snap = readSnapshot();
    expect(snap.data.transactions).toHaveLength(1);
    expect(typeof snap.savedAt).toBe('number');
  });

  it('is null before anything has ever loaded', () => {
    expect(readSnapshot()).toBeNull();
  });

  it('can be cleared', () => {
    saveSnapshot({ transactions: [] });
    clearSnapshot();
    expect(readSnapshot()).toBeNull();
  });

  it('survives a corrupted value rather than throwing', () => {
    localStorage.setItem('whereItWent_snapshot', '{not json');
    expect(readSnapshot()).toBeNull();
  });
});

describe('enqueue / readOutbox', () => {
  it('preserves the order writes were made in', () => {
    enqueue('add', tx({ id: 'a' }));
    enqueue('update', { id: 'a', updates: { amount: 5 } });
    enqueue('delete', { id: 'a' });
    expect(readOutbox().map(i => i.op)).toEqual(['add', 'update', 'delete']);
  });
});

describe('applyLocally', () => {
  it('puts an added transaction at the top, marked pending', () => {
    const out = applyLocally([tx({ id: 'old' })], { op: 'add', payload: tx({ id: 'local_tx_1' }) });
    expect(out[0].id).toBe('local_tx_1');
    expect(out[0].pending).toBe(true);
  });

  it('merges an update into the matching row', () => {
    const out = applyLocally([tx({ id: 't1', amount: 12 })], { op: 'update', payload: { id: 't1', updates: { amount: 99 } } });
    expect(out[0].amount).toBe(99);
    expect(out[0].pending).toBe(true);
  });

  it('removes a deleted row', () => {
    const out = applyLocally([tx({ id: 't1' }), tx({ id: 't2' })], { op: 'delete', payload: { id: 't1' } });
    expect(out.map(t => t.id)).toEqual(['t2']);
  });
});

describe('isRetryable', () => {
  it('retries network-level and transient failures', () => {
    expect(isRetryable(new Error('offline'))).toBe(true);
    expect(isRetryable(new NotionError('net', 0))).toBe(true);
    expect(isRetryable(new NotionError('rate limited', 429))).toBe(true);
    expect(isRetryable(new NotionError('server', 503))).toBe(true);
  });

  it('does not retry a request Notion rejected outright', () => {
    expect(isRetryable(new NotionError('bad property', 400))).toBe(false);
    expect(isRetryable(new NotionError('unauthorized', 401))).toBe(false);
  });
});

describe('flushOutbox', () => {
  const makeClient = () => ({
    addTransaction: vi.fn().mockResolvedValue({ id: 'notion-1' }),
    updateTransaction: vi.fn().mockResolvedValue({}),
    deleteTransaction: vi.fn().mockResolvedValue({}),
  });

  it('does nothing on an empty queue', async () => {
    const client = makeClient();
    expect(await flushOutbox(client)).toMatchObject({ sent: 0, remaining: 0 });
    expect(client.addTransaction).not.toHaveBeenCalled();
  });

  it('sends everything in order and empties the queue', async () => {
    const client = makeClient();
    enqueue('add', tx({ id: 'local_tx_1' }));
    enqueue('delete', { id: 't9' });

    const result = await flushOutbox(client);
    expect(result.sent).toBe(2);
    expect(readOutbox()).toEqual([]);
    expect(client.addTransaction).toHaveBeenCalledTimes(1);
    expect(client.deleteTransaction).toHaveBeenCalledTimes(1);
  });

  it('maps a temp id onto the real Notion id for later jobs', async () => {
    const client = makeClient();
    enqueue('add', tx({ id: 'local_tx_1' }));
    enqueue('update', { id: 'local_tx_1', updates: { amount: 20 } });

    const result = await flushOutbox(client);
    expect(result.idMap).toEqual({ 'local_tx_1': 'notion-1' });
    expect(client.updateTransaction).toHaveBeenCalledWith('notion-1', { amount: 20 });
  });

  it('carries a temp-id mapping across two separate flush calls', async () => {
    // The scenario that used to lose data: an `add` succeeds and resolves a
    // local id, then the very next queued item for that same row hits a
    // retryable failure — leaving the mapping needed to resolve it stranded
    // if the next flush (a later reload, or the next `online` event) started
    // from a blank map instead of picking up where this one left off.
    const client = makeClient();
    client.updateTransaction.mockRejectedValueOnce(new NotionError('offline', 0));
    enqueue('add', tx({ id: 'local_tx_1' }));
    enqueue('update', { id: 'local_tx_1', updates: { amount: 20 } });

    const first = await flushOutbox(client);
    expect(first.sent).toBe(1);
    expect(readOutbox()).toHaveLength(1); // the update is still queued

    // A brand new flush call, as if the page had reloaded — no in-memory
    // state survives from the call above, only what's in storage.
    const second = await flushOutbox(client);
    expect(client.updateTransaction).toHaveBeenLastCalledWith('notion-1', { amount: 20 });
    expect(second.sent).toBe(1);
    expect(readOutbox()).toEqual([]);
  });

  it('stops at the first retryable failure instead of skipping ahead', async () => {
    // Reordering writes can resurrect a deleted row or edit something that
    // doesn't exist yet, so everything after a failure has to wait its turn.
    const client = makeClient();
    client.updateTransaction.mockRejectedValueOnce(new NotionError('offline', 0));
    enqueue('add', tx({ id: 'local_tx_1' }));
    enqueue('update', { id: 'local_tx_1', updates: { amount: 20 } });
    enqueue('delete', { id: 'other' });

    const result = await flushOutbox(client);
    expect(result.sent).toBe(1);
    expect(result.remaining).toBe(2);
    expect(client.deleteTransaction).not.toHaveBeenCalled();
    expect(readOutbox().map(i => i.op)).toEqual(['update', 'delete']);
  });

  it('parks a permanently-rejected job and carries on with the rest', async () => {
    const client = makeClient();
    client.addTransaction.mockRejectedValueOnce(new NotionError('bad property', 400));
    enqueue('add', tx({ id: 'local_tx_1' }));
    enqueue('delete', { id: 'other' });

    const result = await flushOutbox(client);
    expect(result.failed).toBe(1);
    expect(result.sent).toBe(1);
    expect(readOutbox()).toEqual([]);
    // Nothing is dropped silently — the real reason is kept for the UI.
    expect(readFailed()[0].lastError).toMatch(/bad property/);
  });

  it('reports progress as it goes', async () => {
    const client = makeClient();
    enqueue('delete', { id: 'a' });
    enqueue('delete', { id: 'b' });
    const onProgress = vi.fn();
    await flushOutbox(client, { onProgress });
    expect(onProgress).toHaveBeenCalledTimes(2);
  });
});

describe('createOfflineClient', () => {
  const setOnline = (value) => {
    Object.defineProperty(navigator, 'onLine', { value, configurable: true });
  };

  beforeEach(() => setOnline(true));

  it('passes methods it does not override straight through to the real client', async () => {
    // Object.create keeps the prototype chain — a spread would have dropped
    // every class method and silently broken all the fetches.
    const real = new NotionClient('', {});
    const wrapped = createOfflineClient(real);
    expect(typeof wrapped.fetchTransactions).toBe('function');
    expect(typeof wrapped.scrubTransactionsAndSubscriptions).toBe('function');
    expect(wrapped.fetchCategories).toBe(real.fetchCategories);
  });

  it('writes straight through when online and the call succeeds', async () => {
    const client = { addTransaction: vi.fn().mockResolvedValue({ id: 'notion-1' }) };
    const wrapped = createOfflineClient(client);
    const result = await wrapped.addTransaction(tx());
    expect(result).toEqual({ id: 'notion-1' });
    expect(readOutbox()).toEqual([]);
  });

  it('queues an add while offline and hands back a local id', async () => {
    setOnline(false);
    const client = { addTransaction: vi.fn() };
    const wrapped = createOfflineClient(client);

    const result = await wrapped.addTransaction(tx());
    expect(client.addTransaction).not.toHaveBeenCalled();
    expect(isLocalId(result.id)).toBe(true);
    expect(readOutbox()).toHaveLength(1);
    expect(readOutbox()[0].payload.id).toBe(result.id);
  });

  it('queues a write that failed for a retryable reason', async () => {
    const client = { updateTransaction: vi.fn().mockRejectedValue(new NotionError('gateway', 502)) };
    const wrapped = createOfflineClient(client);
    await wrapped.updateTransaction('t1', { amount: 5 });
    expect(readOutbox()).toHaveLength(1);
  });

  it('still throws when Notion actively rejects the request', async () => {
    // Queuing a genuinely malformed write would retry it forever and hide the
    // real error from the form.
    const client = { deleteTransaction: vi.fn().mockRejectedValue(new NotionError('not found', 404)) };
    const wrapped = createOfflineClient(client);
    await expect(wrapped.deleteTransaction('t1')).rejects.toThrow('not found');
    expect(readOutbox()).toEqual([]);
  });
});

describe('undo of a delete', () => {
  it('takes a delete that never left back out of the queue', async () => {
    const wrapped = createOfflineClient({ restoreTransaction: vi.fn() });
    enqueue('update', { id: 't2', updates: {} });
    enqueue('delete', { id: 't1' });
    await wrapped.restoreTransaction(tx());
    expect(readOutbox().map(j => j.op)).toEqual(['update']);
  });

  it('asks Notion for the same page back, or queues that when it cannot be reached', async () => {
    const client = { restoreTransaction: vi.fn().mockResolvedValueOnce().mockRejectedValueOnce(new NotionError('gateway', 502)).mockResolvedValue() };
    const wrapped = createOfflineClient(client);
    await wrapped.restoreTransaction(tx());
    expect(client.restoreTransaction).toHaveBeenCalledWith('t1');
    expect(readOutbox()).toEqual([]);
    await wrapped.restoreTransaction(tx());
    const [job] = readOutbox();
    expect(job.op).toBe('restore');
    expect(applyLocally([], job)[0]).toMatchObject({ id: 't1', description: 'Milk', pending: true });
    expect(applyLocally([tx()], job)).toHaveLength(1);
    expect(await flushOutbox(client)).toMatchObject({ sent: 1, remaining: 0 });
  });
});

describe('failed jobs', () => {
  it('can be discarded', () => {
    writeFailed([{ id: 'j1' }, { id: 'j2' }]);
    discardFailed('j1');
    expect(readFailed().map(j => j.id)).toEqual(['j2']);
  });

  it('can be requeued at the front', () => {
    writeOutbox([{ id: 'j9', op: 'delete', payload: { id: 'x' } }]);
    writeFailed([{ id: 'j1', op: 'add', payload: {}, attempts: 1 }]);
    expect(retryFailed('j1')).toBe(true);
    expect(readOutbox().map(j => j.id)).toEqual(['j1', 'j9']);
    expect(readOutbox()[0].attempts).toBe(2);
    expect(readFailed()).toEqual([]);
  });

  it('reports when there is nothing to retry', () => {
    expect(retryFailed('nope')).toBe(false);
  });
});

describe('workspaceIdentity', () => {
  it('is the same for an identical config', () => {
    const a = { token: 't1', transactionsDb: 'db1', categoriesDb: 'db2' };
    const b = { token: 't1', transactionsDb: 'db1', categoriesDb: 'db2' };
    expect(workspaceIdentity(a)).toBe(workspaceIdentity(b));
  });

  it('differs when the token changes', () => {
    expect(workspaceIdentity({ token: 't1', transactionsDb: 'db1' }))
      .not.toBe(workspaceIdentity({ token: 't2', transactionsDb: 'db1' }));
  });

  it('differs when a database id changes', () => {
    expect(workspaceIdentity({ token: 't1', transactionsDb: 'db1' }))
      .not.toBe(workspaceIdentity({ token: 't1', transactionsDb: 'db2' }));
  });

  it('is one fixed identity for demo mode regardless of leftover fields', () => {
    expect(workspaceIdentity({ demoMode: true, token: 'stale-1' }))
      .toBe(workspaceIdentity({ demoMode: true, token: 'stale-2' }));
  });

  it('is empty for a missing config', () => {
    expect(workspaceIdentity(null)).toBe('');
    expect(workspaceIdentity(undefined)).toBe('');
  });
});

describe('canSwitchWorkspace', () => {
  const workspaceA = { token: 'tA', transactionsDb: 'dbA' };
  const workspaceB = { token: 'tB', transactionsDb: 'dbB' };

  it('allows switching workspaces when nothing is queued', () => {
    expect(canSwitchWorkspace(workspaceA, workspaceB)).toEqual({ ok: true, changed: true });
  });

  it('allows saving within the same workspace even with items queued', () => {
    enqueue('add', tx());
    expect(canSwitchWorkspace(workspaceA, { ...workspaceA, theme: 'dark' })).toEqual({ ok: true, changed: false });
  });

  it('blocks switching workspaces while writes are still queued for the one being left', () => {
    enqueue('add', tx());
    const result = canSwitchWorkspace(workspaceA, workspaceB);
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/have not synced/);
  });
});

describe('clearWorkspaceCache', () => {
  it('wipes the snapshot, outbox, failed jobs and id map together', async () => {
    saveSnapshot({ transactions: [tx()] });
    enqueue('add', tx({ id: 'local_tx_1' }));
    writeFailed([{ id: 'j1', op: 'add', payload: {} }]);
    const client = { addTransaction: vi.fn().mockResolvedValue({ id: 'notion-1' }) };
    // Prime the id map the way `flushOutbox` would leave it behind.
    const stuck = { updateTransaction: vi.fn().mockRejectedValueOnce(new NotionError('offline', 0)) };
    enqueue('update', { id: 'local_tx_1', updates: { amount: 1 } });
    await flushOutbox({ ...client, ...stuck });

    clearWorkspaceCache();

    expect(readSnapshot()).toBeNull();
    expect(readOutbox()).toEqual([]);
    expect(readFailed()).toEqual([]);
    // Nothing left over to resolve a future local id against the old workspace.
    const client2 = { updateTransaction: vi.fn().mockResolvedValue({}) };
    enqueue('update', { id: 'local_tx_1', updates: { amount: 2 } });
    await flushOutbox(client2);
    expect(client2.updateTransaction).toHaveBeenCalledWith('local_tx_1', { amount: 2 });
  });
});
