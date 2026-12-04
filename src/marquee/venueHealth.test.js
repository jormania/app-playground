import { describe, it, expect } from 'vitest';
import { venueHealth, healthSummary, handCheckNote, handCheckedOn, isReadText, localDay } from './venueHealth.js';

const venue = (over = {}) => ({
  id: 'v1', name: 'Cinema Europa', url: 'https://www.iabilet.ro/bilete-cinema-europa-venue-1/',
  adapter: 'europa', status: 'active', lastChecked: '2026-12-01', lastResult: '17 events', ...over,
});

describe('venueHealth — the row model (§9.98)', () => {
  it('reads a working venue from Notion alone', () => {
    const h = venueHealth(venue());
    expect(h).toMatchObject({ monitoring: 'automated', tone: 'ok', label: 'working', lastWorked: '2026-12-01', stale: false, attention: false });
  });

  it('calls a quiet but read venue "nothing upcoming", not broken', () => {
    const h = venueHealth(venue({ lastResult: 'nothing upcoming' }));
    expect(h.tone).toBe('quiet');
    expect(h.label).toBe('nothing upcoming');
    expect(h.attention).toBe(false);
  });

  it('a failed read is stale against the last day it worked, and needs attention', () => {
    const h = venueHealth(venue({ lastResult: 'not read on 2026-12-04 — The site answered with a bot check.' }), {
      record: { lastOkAt: '2026-11-28T03:00:00Z', lastAttemptAt: '2026-12-04T03:00:00Z', entries: [] },
    });
    expect(h.lastWorked).toBe('2026-11-28');
    expect(h.lastTried).toBe('2026-12-04');
    expect(h.stale).toBe(true);
    expect(h.attention).toBe(true);
  });

  it('prefers this session\'s scan verdict over Notion text', () => {
    const scanned = { status: 'ok', checkedAt: '2026-12-04', events: [{}, {}], health: { verdict: 'partial', note: 'Usually lists about 20.' } };
    const h = venueHealth(venue(), { scanned });
    expect(h.label).toBe('partial read');
    expect(h.note).toBe('Usually lists about 20.');
    expect(h.attention).toBe(true);
    expect(h.outcome).toBe('2 events');
  });

  it('never calls a throttle a breakage, even without a verdict', () => {
    const h = venueHealth(venue(), { scanned: { status: 'throttled', detail: 'Rate-limited.', events: [] } });
    expect(h.label).toBe('rate-limited');
  });

  it('counts a failure streak from history, skipping scheduled skips', () => {
    const record = { entries: [{ status: 'unreachable' }, { status: 'skipped', kind: 'skipped' }, { status: 'throttled' }, { status: 'ok' }] };
    expect(venueHealth(venue(), { record }).streak).toBe(2);
  });

  it('a paused venue is quiet; a hand-checked one says so', () => {
    expect(venueHealth(venue({ status: 'paused' }))).toMatchObject({ monitoring: 'paused', label: 'paused', attention: false });
    const h = venueHealth(venue({ status: 'paused', lastResult: handCheckNote('2026-12-03') }));
    expect(h).toMatchObject({ monitoring: 'by-hand', label: 'checked by hand', handChecked: '2026-12-03', attention: false });
  });

  it('marks the generic reader', () => {
    expect(venueHealth(venue({ adapter: 'jsonld' })).generic).toBe(true);
  });
});

describe('venueHealth helpers', () => {
  it('recognises read texts and only those', () => {
    expect(isReadText('1 event')).toBe(true);
    expect(isReadText('24 events · usually about 30')).toBe(true);
    expect(isReadText('nothing upcoming')).toBe(true);
    expect(isReadText('not read on 2026-12-04 — x')).toBe(false);
    expect(isReadText('The site answered with a bot check.')).toBe(false);
  });

  it('round-trips the hand-check note', () => {
    expect(handCheckedOn(handCheckNote('2026-12-04'))).toBe('2026-12-04');
    expect(handCheckedOn('17 events')).toBeNull();
  });

  it('dates by the device calendar', () => {
    expect(localDay(new Date(2026, 11, 4, 23, 30))).toBe('2026-12-04');
  });

  it('summarises the collection', () => {
    const rows = [
      venueHealth(venue()),
      venueHealth(venue({ status: 'paused' })),
      venueHealth(venue({ status: 'paused', lastResult: handCheckNote('2026-12-01') })),
      venueHealth(venue({ lastResult: 'not read on 2026-12-04 — x' })),
    ];
    expect(healthSummary(rows)).toEqual({ total: 4, active: 2, byHand: 1, paused: 1, attention: 1 });
  });
});

describe('venueHealth — never checked', () => {
  it('is quiet, not a call to action', () => {
    const h = venueHealth({ id: 'n', name: 'New', url: 'https://x.ro/p', adapter: 'jsonld', status: 'active' });
    expect(h).toMatchObject({ label: 'never checked', tone: 'quiet', attention: false });
  });
});
