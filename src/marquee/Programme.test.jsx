// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import Programme from './Programme.jsx';
import { toProductions, byDate } from './programme.js';

/* The date labels below are rendered RELATIVE to the clock — `formatDay` gives a
 * bare weekday between two and six days out and the month form only from seven.
 * With the fixtures fixed and `now` left floating, this file passed the day it
 * was written and aged into failing: on 2026-09-18 the 09-23 and 09-24 fixtures
 * came inside the weekday window, `/Sep/` matched nothing, and `main` went red
 * without a commit touching it. The 09-27 assertion below was four days from the
 * same fate.
 *
 * So the clock is frozen, well before the earliest fixture. Tests that assert on
 * a rendered date must not also depend on the date they are run. */
const NOW = new Date('2026-09-01T09:00:00Z');

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const event = (over = {}) => ({
  key: 'k',
  venue: 'Teatrul Excelsior',
  title: 'Tomcat',
  date: '2026-09-23',
  time: '20:00',
  ticketState: 'none',
  hall: null,
  link: null,
  image: null,
  price: null,
  ...over,
});

const scan = { scannedAt: '2026-08-26T09:00:00.000Z', hadSnapshot: true, changes: [], venues: [] };

const baseProps = {
  scan,
  triage: {},
  onKeep: () => {},
  onIgnore: () => {},
};

// The category/venue/hall filter tiers moved up into App.jsx entirely
// (§9.50) — they used to render inside Programme, and this file tested them
// here. Programme no longer receives or renders any of the three; App.test.jsx
// covers the tiered filtering behaviour now, against the real stacked block.

describe('Programme — the poster slot renders for every card, cover or not', () => {
  it('shows the real cover when a reader returned one', () => {
    const days = byDate(toProductions([event({ image: 'https://example.com/poster.jpg' })]))
    const { container } = render(<Programme {...baseProps} days={days} venues={[{ name: 'Teatrul Excelsior', category: 'play' }]} />)
    const poster = container.querySelector('.ct-cover')
    expect(poster.classList.contains('ct-tile')).toBe(false)
    expect(poster.querySelector('img')?.src).toBe('https://example.com/poster.jpg')
  })

  it('falls back to the tile of its kind when there is no cover — never a blank gap', () => {
    const days = byDate(toProductions([event({ image: null })]))
    const { container } = render(<Programme {...baseProps} days={days} venues={[{ name: 'Teatrul Excelsior', category: 'play' }]} />)
    const poster = container.querySelector('.ct-cover')
    expect(poster.classList.contains('ct-tile')).toBe(true)
    expect(poster.querySelector('img')).toBeNull()
    expect(poster.querySelector('svg')).toBeTruthy()
  })

  it('falls back to the placeholder once a real cover URL has failed three times', () => {
    // One failure no longer settles it (§9.92): cndb.ro answers roughly half of
    // its image requests with a bot-check page instead of the file, so the slot
    // asks three times before believing it. ../city/Cover.test.jsx covers the retry
    // itself; this pins that the fallback still arrives at the end of it.
    const days = byDate(toProductions([event({ image: 'https://example.com/broken.jpg' })]))
    const { container } = render(<Programme {...baseProps} days={days} venues={[{ name: 'Teatrul Excelsior', category: 'play' }]} />)
    for (let i = 0; i < 3; i++) {
      const img = container.querySelector('.ct-cover img')
      expect(img).not.toBeNull()
      fireEvent.error(img)
    }
    const poster = container.querySelector('.ct-cover')
    expect(poster.classList.contains('ct-tile')).toBe(true)
    expect(poster.querySelector('img')).toBeNull()
  })
})

describe('Programme — swipe to keep or hide', () => {
  function drag(el, path) {
    fireEvent.pointerDown(el, { pointerId: 1, clientX: path[0].x, clientY: path[0].y, pointerType: 'touch', button: 0 })
    for (const { x, y } of path.slice(1)) fireEvent.pointerMove(el, { pointerId: 1, clientX: x, clientY: y })
  }

  it('fires onIgnore once a swipe left crosses the threshold', () => {
    const onIgnore = vi.fn()
    const days = byDate(toProductions([event()]))
    const { container } = render(
      <Programme {...baseProps} onIgnore={onIgnore} days={days} venues={[{ name: 'Teatrul Excelsior', category: 'play' }]} />,
    )
    const body = container.querySelector('.ct-card__body')
    drag(body, [{ x: 200, y: 0 }, { x: 100, y: 0 }])
    fireEvent.pointerUp(body, { pointerId: 1, clientX: 100, clientY: 0 })
    expect(onIgnore).toHaveBeenCalledTimes(1)
  })

  it('fires onKeep for the first showing once a swipe right crosses the threshold', () => {
    const onKeep = vi.fn()
    const days = byDate(toProductions([
      event({ key: 'a', date: '2026-09-23' }),
      event({ key: 'b', date: '2026-09-24' }),
    ]))
    const { container } = render(
      <Programme {...baseProps} onKeep={onKeep} days={days} venues={[{ name: 'Teatrul Excelsior', category: 'play' }]} />,
    )
    const body = container.querySelector('.ct-card__body')
    drag(body, [{ x: 100, y: 0 }, { x: 200, y: 0 }])
    fireEvent.pointerUp(body, { pointerId: 1, clientX: 200, clientY: 0 })
    expect(onKeep).toHaveBeenCalledTimes(1)
    expect(onKeep.mock.calls[0][0].date).toBe('2026-09-23')
  })

  it('a swipe starting on the round button fires neither', () => {
    const onIgnore = vi.fn()
    const onKeep = vi.fn()
    const days = byDate(toProductions([
      event({ key: 'a', date: '2026-09-23' }),
      event({ key: 'b', date: '2026-09-24' }),
    ]))
    render(
      <Programme {...baseProps} onIgnore={onIgnore} onKeep={onKeep} days={days} venues={[{ name: 'Teatrul Excelsior', category: 'play' }]} />,
    )
    const yes = screen.getByRole('button', { name: 'Keep Tomcat' })
    drag(yes, [{ x: 200, y: 0 }, { x: 100, y: 0 }])
    fireEvent.pointerUp(yes, { pointerId: 1, clientX: 100, clientY: 0 })
    drag(yes, [{ x: 100, y: 0 }, { x: 200, y: 0 }])
    fireEvent.pointerUp(yes, { pointerId: 1, clientX: 200, clientY: 0 })
    expect(onIgnore).not.toHaveBeenCalled()
    expect(onKeep).not.toHaveBeenCalled()
  })

  it('does not fire short of the swipe threshold, in either direction', () => {
    const onIgnore = vi.fn()
    const onKeep = vi.fn()
    const days = byDate(toProductions([event()]))
    const { container } = render(
      <Programme {...baseProps} onIgnore={onIgnore} onKeep={onKeep} days={days} venues={[{ name: 'Teatrul Excelsior', category: 'play' }]} />,
    )
    const body = container.querySelector('.ct-card__body')
    drag(body, [{ x: 200, y: 0 }, { x: 160, y: 0 }])
    fireEvent.pointerUp(body, { pointerId: 1, clientX: 160, clientY: 0 })
    drag(body, [{ x: 160, y: 0 }, { x: 190, y: 0 }])
    fireEvent.pointerUp(body, { pointerId: 1, clientX: 190, clientY: 0 })
    expect(onIgnore).not.toHaveBeenCalled()
    expect(onKeep).not.toHaveBeenCalled()
  })

  it('does nothing in either direction when swipeEnabled is false, the round button still works', () => {
    const onIgnore = vi.fn()
    const onKeep = vi.fn()
    const days = byDate(toProductions([event()]))
    const { container } = render(
      <Programme
        {...baseProps}
        onIgnore={onIgnore}
        onKeep={onKeep}
        days={days}
        venues={[{ name: 'Teatrul Excelsior', category: 'play' }]}
        swipeEnabled={false}
      />,
    )
    const body = container.querySelector('.ct-card__body')
    drag(body, [{ x: 200, y: 0 }, { x: 100, y: 0 }])
    fireEvent.pointerUp(body, { pointerId: 1, clientX: 100, clientY: 0 })
    expect(onIgnore).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Keep Tomcat' }))
    expect(onKeep).toHaveBeenCalledTimes(1)
  })

  it('a tap opens its page; the end of a swipe does not', () => {
    const onOpen = vi.fn()
    const { container } = render(<Programme {...baseProps} onOpen={onOpen} days={byDate(toProductions([event()]))} venues={[]} />)
    const name = screen.getByRole('button', { name: 'Tomcat' })
    drag(name, [{ x: 200, y: 0 }, { x: 100, y: 0 }])
    fireEvent.pointerUp(container.querySelector('.ct-card__body'), { pointerId: 1, clientX: 100, clientY: 0 })
    fireEvent.click(name)
    expect(onOpen).not.toHaveBeenCalled()
    fireEvent.click(name)
    expect(onOpen).toHaveBeenCalledTimes(1)
  })
})

describe('Programme — the view prop switches layouts', () => {
  // The choice itself is the "Show as" menu in the bar (src/city/Bar.jsx); Programme only has to
  // render whichever layout `view` says, which is what these pin down.
  it('defaults to the list', () => {
    const days = byDate(toProductions([event()]))
    const { container } = render(
      <Programme {...baseProps} days={days} venues={[{ name: 'Teatrul Excelsior', category: 'play' }]} />,
    )
    expect(container.querySelector('.prod')).toBeTruthy()
    expect(container.querySelector('.poster-grid')).toBeNull()
  })

  it('renders the poster grid instead when told to', () => {
    const days = byDate(toProductions([event()]))
    const { container } = render(
      <Programme
        {...baseProps}
        days={days}
        venues={[{ name: 'Teatrul Excelsior', category: 'play' }]}
        view="posters"
      />,
    )
    expect(container.querySelector('.poster-grid')).toBeTruthy()
    expect(container.querySelector('.prod')).toBeNull()
  })
})

describe('Programme — the "no tickets listed" chip', () => {
  const venues = [{ name: 'Teatrul Excelsior', category: 'play' }]

  it('marks a production the venue lists no tickets for', () => {
    const days = byDate(toProductions([event({ ticketState: 'none' })]))
    render(<Programme {...baseProps} days={days} venues={venues} />)
    expect(screen.getByText('no tickets listed')).toBeTruthy()
  })

  it('says nothing of the sort once any date is on sale', () => {
    const days = byDate(toProductions([
      event({ key: 'a', ticketState: 'none', date: '2026-09-23' }),
      event({ key: 'b', ticketState: 'open', date: '2026-09-24' }),
    ]))
    render(<Programme {...baseProps} days={days} venues={venues} />)
    expect(screen.queryByText('no tickets listed')).toBeNull()
    // Nor that there are tickets: the ordinary state goes unmarked (§9.111).
    expect(screen.queryByText('tickets')).toBeNull()
  })

  it('never shows alongside sold out — those are different claims', () => {
    const days = byDate(toProductions([event({ ticketState: 'sold-out' })]))
    render(<Programme {...baseProps} days={days} venues={venues} />)
    expect(screen.getByText('sold out')).toBeTruthy()
    expect(screen.queryByText('no tickets listed')).toBeNull()
  })
})

// §9.68 — "tickets on sale" said the same thing for one returned seat and for
// a full house, because the venue's own button does.
describe('Programme — the seat count', () => {
  const venues = [{ name: 'Teatrul Excelsior', category: 'play' }]

  it('replaces the "tickets" chip with the count when the house is nearly gone', () => {
    const days = byDate(toProductions([event({ ticketState: 'open', seatsLeft: 1 })]))
    render(<Programme {...baseProps} days={days} venues={venues} />)
    expect(screen.getByText('1 seat left')).toBeTruthy()
    expect(screen.queryByText('tickets')).toBeNull()
  })

  it('stands NEXT TO "tickets on sale" rather than being suppressed by it', () => {
    // The reported bug in one assertion: a change chip saying the tickets are
    // on sale, and beside it the fact that there is exactly one.
    const days = byDate(toProductions([event({ ticketState: 'open', seatsLeft: 1 })]))
    const changedKeys = new Map([['k', 'tickets-opened']])
    render(<Programme {...baseProps} changedKeys={changedKeys} days={days} venues={venues} />)
    expect(screen.getByText('tickets on sale')).toBeTruthy()
    expect(screen.getByText('1 seat left')).toBeTruthy()
  })

  it('leaves a roomy count to the show’s own page (§9.111)', () => {
    const days = byDate(toProductions([event({ ticketState: 'open', seatsLeft: 140, seatsTotal: 736 })]))
    const { container } = render(<Programme {...baseProps} days={days} venues={venues} />)
    expect(screen.queryByText('140 seats left')).toBeNull()
    expect(container.querySelector('.chip--scarce')).toBeNull()
  })

  it('wears the warning colour for a small share of a big hall', () => {
    // 40 of 736 is not scarce by the absolute ten, and is very scarce by any
    // reading of the room.
    const days = byDate(toProductions([event({ ticketState: 'open', seatsLeft: 40, seatsTotal: 736 })]))
    const { container } = render(<Programme {...baseProps} days={days} venues={venues} />)
    expect(container.querySelector('.chip--scarce').textContent).toBe('40 seats left')
  })

  it('says nothing when nobody counted', () => {
    const days = byDate(toProductions([event({ ticketState: 'open', seatsLeft: null })]))
    render(<Programme {...baseProps} days={days} venues={venues} />)
    expect(screen.queryByText('tickets')).toBeNull()
  })

  it('a run of several nights says nothing at card level unless one is tight (§9.74)', () => {
    // The reported repeat: "119 seats left" on the card was 9 + 110 from the two
    // buttons right below it. Every night's number is already there, so the chip
    // stops adding them up, and a roomy run says nothing.
    const days = byDate(toProductions([
      event({ key: 'a', date: '2026-09-27', time: '19:00', ticketState: 'open', seatsLeft: 110, seatsTotal: 220 }),
      event({ key: 'b', date: '2026-10-30', time: '19:00', ticketState: 'open', seatsLeft: 119, seatsTotal: 220 }),
    ]))
    render(<Programme {...baseProps} days={days} venues={venues} />)
    expect(screen.queryByText('229 seats left')).toBeNull()
    expect(document.querySelector('.chip--scarce')).toBeNull()
  })

  it('names the tight night when there is one, instead of summing the run', () => {
    const days = byDate(toProductions([
      event({ key: 'a', date: '2026-09-27', time: '19:00', ticketState: 'open', seatsLeft: 9, seatsTotal: 220 }),
      event({ key: 'b', date: '2026-10-30', time: '19:00', ticketState: 'open', seatsLeft: 110, seatsTotal: 220 }),
    ]))
    const { container } = render(<Programme {...baseProps} days={days} venues={venues} />)
    const chip = container.querySelector('.chip--scarce')
    expect(chip.textContent).toMatch(/9 left/)
    // And says WHICH night, so it doesn't read as the whole run going.
    expect(chip.textContent).toMatch(/27 Sept/)
    expect(screen.queryByText('119 seats left')).toBeNull()
  })

  it('names the nights of a run on one line, struck through when sold out, and how many more there are', () => {
    const days = byDate(toProductions([
      event({ key: 'a', date: '2026-09-23', ticketState: 'open' }), event({ key: 'b', date: '2026-09-24', ticketState: 'sold-out' }),
      event({ key: 'c', date: '2026-09-25' }), event({ key: 'd', date: '2026-10-02', ticketState: 'open' }),
    ]))
    const { container } = render(<Programme {...baseProps} days={days} venues={venues} />)
    const nights = [...container.querySelectorAll('.prod')[0].querySelectorAll('.night')]
    expect(nights.map((n) => n.className)).toEqual(['night', 'night night--out', 'night', 'night'])
    expect(nights.at(-1).textContent).toBe('+1')
  })

  it('says nothing at all about seats on a sold-out card', () => {
    const days = byDate(toProductions([event({ ticketState: 'sold-out', seatsLeft: 0 })]))
    render(<Programme {...baseProps} days={days} venues={venues} />)
    expect(screen.getByText('sold out')).toBeTruthy()
    expect(screen.queryByText('none left')).toBeNull()
  })
})

// §9.63 — the sold-out card used to be a dead end: a disabled Keep and nothing
// to do about it.
describe('Programme — watching a sold-out production', () => {
  const soldOut = () => byDate(toProductions([event({ ticketState: 'sold-out' })]))
  const venues = [{ name: 'Teatrul Excelsior', category: 'play' }]

  it('offers Watch where a sold-out card used to offer a disabled Keep', () => {
    const onWatch = vi.fn()
    render(<Programme {...baseProps} days={soldOut()} venues={venues} onWatch={onWatch} />)
    const watch = screen.getByRole('button', { name: 'Watch Tomcat' })
    fireEvent.click(watch)
    expect(onWatch).toHaveBeenCalledTimes(1)
    expect(onWatch.mock.calls[0][0].title).toBe('Tomcat')
  })

  it('shows a watched card as watching, and pressing again is the way off', () => {
    const onWatch = vi.fn()
    render(
      <Programme {...baseProps} days={soldOut()} venues={venues} onWatch={onWatch}
        watchlist={{ 'teatrul excelsior::tomcat': { title: 'Tomcat', venue: 'Teatrul Excelsior' } }} />,
    )
    const watching = screen.getByRole('button', { name: /Watching/ })
    expect(watching.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(watching)
    expect(onWatch).toHaveBeenCalledTimes(1)
  })

  it('lists what is watched but not on anywhere — the case a card cannot cover', () => {
    const onWatch = vi.fn()
    render(
      <Programme {...baseProps} days={[]} venues={venues} onWatch={onWatch}
        awaited={[{ id: 'teatrul excelsior::tomcat', title: 'Tomcat', venue: 'Teatrul Excelsior', missedDate: '2026-09-23' }]} />,
    )
    expect(screen.getByText(/Watching · nothing listed yet/)).toBeTruthy()
    expect(screen.getByText('Tomcat')).toBeTruthy()
    // …and the usual "nothing matches" line stands down, because the list above
    // is the answer.
    expect(screen.queryByText(/Nothing/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Stop watching' }))
    expect(onWatch).toHaveBeenCalledWith({ id: 'teatrul excelsior::tomcat' }, { forget: true })
  })
})

describe('Programme — an empty list', () => {
  const venues = [{ name: 'Teatrul Excelsior', category: 'play' }]

  it('says which filter emptied the list, rather than blaming the scan', () => {
    // "Nothing upcoming at any of your venues" is false with a facet on —
    // there is plenty on, none of it sold out — and sends you looking for a
    // failed check instead of at the button you pressed.
    render(<Programme {...baseProps} days={[]} venues={venues} statusFilter="sold-out" />)
    expect(screen.getByText('Nothing here is sold out.')).toBeTruthy()
    cleanup()
    render(<Programme {...baseProps} days={[]} venues={venues} statusFilter="watching" />)
    expect(screen.getByText(/Nothing you’re watching is on right now/)).toBeTruthy()
  })
})

describe('Programme — a partial read is warned about, and its shows stay', () => {
  it('says so on one line that leads to the venue, and still shows its show', () => {
    const note = 'Only 3 events could be read, fewer than the 4 this venue normally lists — shown anyway.'
    const onVenues = vi.fn()
    const partialScan = { ...scan, venues: [{ venue: 'Teatrul Metropolis', status: 'ok', kind: 'below-floor', detail: note, health: { verdict: 'partial', partial: true, note } }] }
    const days = byDate(toProductions([event({ venue: 'Teatrul Metropolis', title: 'Club 27' })]))
    const { container } = render(<Programme {...baseProps} onVenues={onVenues} scan={partialScan} days={days} venues={[{ name: 'Teatrul Metropolis', category: 'play' }]} />)
    expect(container.querySelector('.trouble').textContent).toContain('Teatrul Metropolis needs a look')
    fireEvent.click(screen.getByRole('button', { name: /Teatrul Metropolis needs a look/ }))
    expect(onVenues).toHaveBeenCalled()
    expect(screen.getByText('Club 27')).toBeTruthy()
  })

  it('stays one line however many venues there are', () => {
    const bad = ['A', 'B', 'C'].map((venue) => ({ venue, status: 'unreachable', detail: 'It timed out.' }))
    const { container } = render(<Programme {...baseProps} scan={{ ...scan, venues: bad }} days={byDate(toProductions([event()]))} venues={[]} />)
    expect(container.querySelector('.trouble').children).toHaveLength(1)
    expect(screen.getByRole('button', { name: /3 venues need a look/ }).title).toBe('A, B, C')
  })
})

describe('Programme — a title as people write it (title.js)', () => {
  it('shows the calmer name and the other language, and still hands over the show as the venue wrote it', () => {
    const onOpen = vi.fn()
    const days = byDate(toProductions([event({ title: 'IT WAS JUST AN ACCIDENT / UN SIMPLU ACCIDENT 15+' })]))
    const { container } = render(<Programme {...baseProps} onOpen={onOpen} kindOf={() => 'movie'} days={days} venues={[]} />)
    expect(container.querySelector('.ct-second').textContent).toBe('Un Simplu Accident')
    fireEvent.click(screen.getByRole('button', { name: 'It Was Just an Accident' }))
    expect(onOpen.mock.calls[0][0].title).toBe('IT WAS JUST AN ACCIDENT / UN SIMPLU ACCIDENT 15+')
  })
})

describe('Programme — a run on a later date', () => {
  it('is under a line that says its full card is above', () => {
    const [run] = toProductions([event({ key: 'a' }), event({ key: 'b', date: '2026-09-24' })]);
    render(<Programme {...baseProps} days={[{ date: '2026-09-23', productions: [run] }, { date: '2026-09-24', productions: [], also: [run] }]} />);
    expect(screen.getByText('1 more this day, shown in full above').closest('details').textContent).toContain('Tomcat');
  });
});

describe('Programme — a kept run on a later date', () => {
  it('is in that day’s fold, and its plan isn’t named in the heading as well', () => {
    const [run] = toProductions([event({ key: 'a' }), event({ key: 'b', date: '2026-09-24' })]).map((p) => ({ ...p, saved: true, savedAll: true, savedId: 'r1', savedIds: ['r1', 'r2'] }));
    const plans = new Map([['2026-09-24', [{ id: 'r2', name: 'Tomcat', going: false }]]]);
    render(<Programme {...baseProps} plans={plans} isFolded={(p) => p.savedAll}
      days={[{ date: '2026-09-23', productions: [run] }, { date: '2026-09-24', productions: [], also: [run] }]} />);
    expect(screen.getAllByText('1 already in Wanderlist')).toHaveLength(2);
    expect(screen.getAllByText('Tomcat')).toHaveLength(2);
  });
});

describe('Programme — what is already in Wanderlist', () => {
  const make = (over) => toProductions([event({ key: 'a', title: 'Hamlet' }), event({ key: 'b', title: 'Tomcat', ...over })])
    .map((p) => (p.title === 'Tomcat' ? { ...p, saved: true, savedAll: true } : p));
  const show = (productions, over = {}) => render(<Programme {...baseProps} days={byDate(productions)} isFolded={(p) => p.savedAll} {...over} />);

  it('is under one line of its day, which opens in place', () => {
    show(make());
    const fold = screen.getByText('1 already in Wanderlist').closest('details');
    expect(fold.open).toBe(false);
    expect(fold.textContent).toContain('Tomcat');
    expect(fold.textContent).not.toContain('Hamlet');
  });

  it('says on that line when one is nearly sold out', () => {
    show(make({ seatsLeft: 4, seatsTotal: 300, ticketState: 'open' }));
    expect(screen.getByText('· 1 nearly sold out')).toBeTruthy();
  });

  it('gives one venue one line, after its list, and the posters too', () => {
    show(make(), { venueFilter: 'Teatrul Excelsior', view: 'posters' });
    expect(screen.getAllByText('1 already in Wanderlist')).toHaveLength(1);
  });

  it('says so when nothing is left to decide', () => {
    show(make().filter((p) => p.savedAll));
    expect(screen.getByText(/Nothing left to decide/)).toBeTruthy();
  });
});
