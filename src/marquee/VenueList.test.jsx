// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import VenueList from './VenueList.jsx';
import { troubleByVenue } from './programme.js';

afterEach(cleanup);

/**
 * "Is this venue okay?" used to be a separate read-only list in Settings
 * ("Venue health") that showed a strict SUBSET of what this screen already
 * shows — name, paused, reader, last checked, last result — while answering
 * the question no better: a failure reason landed in the same grey as
 * "24 events". The list is gone; the answer lives here, taken from the last
 * scan's own per-venue status rather than by parsing that text.
 */

const venue = (over = {}) => ({
  id: 'v1', name: 'Teatrul Excelsior', url: 'https://teatrul-excelsior.ro/program/',
  adapter: 'excelsior', status: 'active', category: 'play',
  lastChecked: '2026-08-26', lastResult: '24 events', config: null, notes: null, ...over,
});

const noop = () => {};
const props = { busyId: null, onTogglePause: noop, onEdit: noop, onRemove: noop };

describe('VenueList — everything the old Venue health list showed', () => {
  it('shows the reader, when it was last checked, and what that check found', () => {
    render(<VenueList {...props} venues={[venue()]} />);
    expect(screen.getByText('Teatrul Excelsior')).toBeTruthy();
    expect(screen.getByText(/Teatrul Excelsior reader|Last checked/)).toBeTruthy();
    expect(screen.getByText(/24 events/)).toBeTruthy();
  });

  it('marks a paused venue, and an unchecked one honestly', () => {
    render(<VenueList {...props} venues={[venue({ status: 'paused', lastChecked: null, lastResult: null })]} />);
    expect(screen.getByText('paused')).toBeTruthy();
    expect(screen.getByText(/Never checked/)).toBeTruthy();
  });

  it('says "no reader" when nothing can read the venue', () => {
    render(<VenueList {...props} venues={[venue({ adapter: null })]} />);
    expect(screen.getByText(/no reader/)).toBeTruthy();
  });
});

describe('VenueList — the trouble marker', () => {
  it('marks a venue the last check could not read, and colours its scan line', () => {
    const trouble = troubleByVenue([
      { venue: 'Teatrul Excelsior', status: 'parser-broken', detail: 'The markup has probably changed.' },
    ]);
    const { container } = render(<VenueList {...props} venues={[venue()]} troubleByVenue={trouble} />);
    expect(screen.getByText('not readable')).toBeTruthy();
    expect(container.querySelector('.venue__scan--trouble')).toBeTruthy();
  });

  it('distinguishes rate-limited from broken — throttled is not a breakage', () => {
    // MARQUEE.md §6's own rule: a 403 from a venue that answered moments ago
    // must never read as "this reader needs fixing".
    const trouble = troubleByVenue([{ venue: 'Teatrul Excelsior', status: 'throttled', detail: 'Rate-limited.' }]);
    render(<VenueList {...props} venues={[venue()]} troubleByVenue={trouble} />);
    expect(screen.getByText('rate-limited')).toBeTruthy();
    expect(screen.queryByText('not readable')).toBeNull();
  });

  it('marks nothing for a venue that answered, or one the check never covered', () => {
    const trouble = troubleByVenue([{ venue: 'Teatrul Excelsior', status: 'ok', detail: null }]);
    const { container, rerender } = render(
      <VenueList {...props} venues={[venue()]} troubleByVenue={trouble} />,
    );
    expect(container.querySelector('.venue__scan--trouble')).toBeNull();

    // Not in the scan at all (paused, or added since): unknown is not trouble.
    rerender(<VenueList {...props} venues={[venue()]} troubleByVenue={troubleByVenue([])} />);
    expect(container.querySelector('.venue__scan--trouble')).toBeNull();
  });

  it('defaults to no markers at all when no scan has run', () => {
    const { container } = render(<VenueList {...props} venues={[venue()]} />);
    expect(container.querySelector('.venue__scan--trouble')).toBeNull();
  });
});

describe('troubleByVenue', () => {
  it('keeps only the statuses that mean "could not read", with their reason', () => {
    const map = troubleByVenue([
      { venue: 'A', status: 'ok', detail: null },
      { venue: 'B', status: 'empty', detail: 'Nothing upcoming.' },
      { venue: 'C', status: 'throttled', detail: 'Rate-limited.' },
      { venue: 'D', status: 'parser-broken', detail: 'Markup changed.' },
      { venue: 'E', status: 'unreachable', detail: 'Answered 404.' },
    ]);
    expect([...map.keys()]).toEqual(['C', 'D', 'E']);
    expect(map.get('D')).toEqual({ status: 'parser-broken', detail: 'Markup changed.' });
  });

  it('is empty for no scan at all', () => {
    expect(troubleByVenue(undefined).size).toBe(0);
    expect(troubleByVenue([]).size).toBe(0);
  });
});

describe('the production-page cache, said in plain words (§9.79)', () => {
  const venue = { id: 'v1', name: 'TNB', url: 'https://www.tnb.ro/x', adapter: 'tnb', active: true };
  const render1 = (cache) => render(
    <VenueList
      venues={[venue]}
      cacheByVenue={cache ? new Map([['TNB', cache]]) : new Map()}
      onTogglePause={() => {}}
      onEdit={() => {}}
      onRemove={() => {}}
    />,
  );

  it('says a warm cache is warm, in words that name the thing', () => {
    // Not "61 remembered" — precise, and meaningless to anyone who did not
    // write the cache. The subject is a saved copy versus a fresh download.
    render1({ fromCache: 61, fetched: 0, queued: 0 });
    expect(screen.getByText(/61 from cache, 0 fetched fresh/)).toBeTruthy();
  });

  it('says a cold cache is cold', () => {
    render1({ fromCache: 0, fetched: 12, queued: 0 });
    expect(screen.getByText(/0 from cache, 12 fetched fresh/)).toBeTruthy();
  });

  it('explains a cache that is still filling, rather than looking broken', () => {
    // 12 of 61 with no further word reads as a failure. The third number is the
    // difference between "it only managed twelve" and "twelve this check, by
    // design, the rest next time".
    render1({ fromCache: 0, fetched: 12, queued: 49 });
    expect(screen.getByText(/0 from cache, 12 fetched fresh, 49 queued for next check/)).toBeTruthy();
  });

  it('calls them production pages, the word the rest of the app uses', () => {
    render1({ fromCache: 3, fetched: 0, queued: 0 });
    expect(screen.getByText(/Production pages/)).toBeTruthy();
    expect(screen.queryByText(/Detail pages/)).toBeNull();
  });

  it('stays quiet for a venue whose reader caches nothing', () => {
    render1(null);
    expect(screen.queryByText(/from cache/)).toBeNull();
  });

  it('stays quiet when the venue was never reached', () => {
    render1(undefined);
    expect(screen.queryByText(/Production pages/)).toBeNull();
  });
});

describe('VenueList — the operational dashboard (§9.98)', () => {
  it('sums the collection above the list', () => {
    render(<VenueList {...props} venues={[
      venue(),
      venue({ id: 'v2', name: 'Sala Radio', status: 'paused' }),
      venue({ id: 'v3', name: 'TNB', status: 'paused', lastResult: 'checked by hand on 2026-12-03' }),
      venue({ id: 'v4', name: 'Odeon', lastResult: 'not read on 2026-12-04 — bot check' }),
    ]} />);
    expect(screen.getByText(/4 venues · 2 monitored · 1 paused · 1 checked by hand/)).toBeTruthy();
    expect(screen.getByText(/1 needs attention/)).toBeTruthy();
  });

  it('says a failed venue\'s showings are left off, from when it last worked', () => {
    const scan = new Map([['Teatrul Excelsior', { venue: 'Teatrul Excelsior', status: 'unreachable', kind: 'waiting-room', detail: 'A waiting room.', checkedAt: '2026-12-04', events: [] }]]);
    render(<VenueList {...props} venues={[venue()]} scanByVenue={scan}
      healthByUrl={{ [venue().url]: { lastOkAt: '2026-08-26T03:00:00Z', entries: [] } }} />);
    expect(screen.getByText(/left off the programme until a check reads it again/)).toBeTruthy();
    expect(screen.getByText(/nothing of it is reported as cancelled/)).toBeTruthy();
  });

  it('shows the recent-check history folded away', () => {
    const record = { lastOkAt: '2026-12-03T03:00:00Z', entries: [
      { at: '2026-12-04T03:00:00Z', status: 'throttled', kind: 'rate-limited', http: 429, ms: 1200, requests: 1, detail: 'Rate-limited.' },
      { at: '2026-12-03T03:00:00Z', status: 'ok', events: 24, http: 200, ms: 900, requests: 3 },
    ] };
    const { container } = render(<VenueList {...props} venues={[venue()]} healthByUrl={{ [venue().url]: record }} />);
    expect(container.querySelector('details.venue__history')).toBeTruthy();
    expect(screen.getByText('Recent checks (2)')).toBeTruthy();
    expect(screen.getByText(/held at the door · rate limited · HTTP 429/)).toBeTruthy();
  });

  it('runs a source test on request and shows the verdict', async () => {
    const onTest = vi.fn().mockResolvedValue({
      status: 'ok', http: 200, ms: 800, requests: 2, events: 12, parsed: 12,
      reader: { id: 'excelsior', generic: false, minItems: 3 },
      quality: { coverage: { time: 100, image: 90, price: 80, link: 100 } },
      samples: [{ date: '2026-12-10', time: '19:00', title: 'Peter Pan' }],
      trust: { level: 'ready', reasons: [] },
    });
    render(<VenueList {...props} venues={[venue()]} onTest={onTest} />);
    fireEvent.click(screen.getByRole('button', { name: /Test the source for Teatrul Excelsior/ }));
    expect(await screen.findByText(/Readable — fine to monitor/)).toBeTruthy();
    expect(onTest).toHaveBeenCalledWith(expect.objectContaining({ name: 'Teatrul Excelsior' }));
    expect(screen.getByText(/Peter Pan/)).toBeTruthy();
  });

  it('says so when the test itself cannot run', async () => {
    const onTest = vi.fn().mockRejectedValue(new Error('The test could not run (500).'));
    render(<VenueList {...props} venues={[venue()]} onTest={onTest} />);
    fireEvent.click(screen.getByRole('button', { name: /Test the source/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not run/);
  });

  it('offers "Checked today" only on venues that are not checked automatically', () => {
    const onHandCheck = vi.fn();
    render(<VenueList {...props} onHandCheck={onHandCheck} venues={[venue(), venue({ id: 'v2', name: 'TNB', status: 'paused' })]} />);
    const buttons = screen.getAllByRole('button', { name: /^Checked today/ });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);
    expect(onHandCheck).toHaveBeenCalledWith(expect.objectContaining({ name: 'TNB' }));
  });

  it('links the official page by host', () => {
    render(<VenueList {...props} venues={[venue()]} />);
    const link = screen.getByRole('link', { name: /Open programme · teatrul-excelsior\.ro/ });
    expect(link.getAttribute('href')).toBe('https://teatrul-excelsior.ro/program/');
  });
});
