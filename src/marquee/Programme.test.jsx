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
    const poster = container.querySelector('.prod__poster')
    expect(poster.classList.contains('prod__poster--placeholder')).toBe(false)
    expect(poster.querySelector('img')?.src).toBe('https://example.com/poster.jpg')
  })

  it('falls back to the placeholder outline when there is no cover — never a blank gap', () => {
    const days = byDate(toProductions([event({ image: null })]))
    const { container } = render(<Programme {...baseProps} days={days} venues={[{ name: 'Teatrul Excelsior', category: 'play' }]} />)
    const poster = container.querySelector('.prod__poster')
    expect(poster.classList.contains('prod__poster--placeholder')).toBe(true)
    expect(poster.querySelector('img')).toBeNull()
    expect(poster.querySelector('svg')).toBeTruthy()
  })

  it('falls back to the placeholder once a real cover URL has failed three times', () => {
    // One failure no longer settles it (§9.92): cndb.ro answers roughly half of
    // its image requests with a bot-check page instead of the file, so the slot
    // asks three times before believing it. Poster.test.jsx covers the retry
    // itself; this pins that the fallback still arrives at the end of it.
    const days = byDate(toProductions([event({ image: 'https://example.com/broken.jpg' })]))
    const { container } = render(<Programme {...baseProps} days={days} venues={[{ name: 'Teatrul Excelsior', category: 'play' }]} />)
    for (let i = 0; i < 3; i++) {
      const img = container.querySelector('.prod__poster img')
      expect(img).not.toBeNull()
      fireEvent.error(img)
    }
    const poster = container.querySelector('.prod__poster')
    expect(poster.classList.contains('prod__poster--placeholder')).toBe(true)
    expect(poster.querySelector('img')).toBeNull()
  })
})

describe('Programme — swipe to Keep/Ignore (promoted from Loom’s ThreadRow)', () => {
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
    const body = container.querySelector('.prod__body')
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
    const body = container.querySelector('.prod__body')
    drag(body, [{ x: 100, y: 0 }, { x: 200, y: 0 }])
    fireEvent.pointerUp(body, { pointerId: 1, clientX: 200, clientY: 0 })
    expect(onKeep).toHaveBeenCalledTimes(1)
    expect(onKeep.mock.calls[0][0].date).toBe('2026-09-23')
  })

  it('a swipe starting on a real control (the title link, a date button) fires neither', () => {
    const onIgnore = vi.fn()
    const onKeep = vi.fn()
    const days = byDate(toProductions([
      event({ key: 'a', date: '2026-09-23' }),
      event({ key: 'b', date: '2026-09-24' }),
    ]))
    render(
      <Programme {...baseProps} onIgnore={onIgnore} onKeep={onKeep} days={days} venues={[{ name: 'Teatrul Excelsior', category: 'play' }]} />,
    )
    const dateButton = screen.getAllByRole('button', { name: /Sep/ })[0]
    drag(dateButton, [{ x: 200, y: 0 }, { x: 100, y: 0 }])
    fireEvent.pointerUp(dateButton, { pointerId: 1, clientX: 100, clientY: 0 })
    drag(dateButton, [{ x: 100, y: 0 }, { x: 200, y: 0 }])
    fireEvent.pointerUp(dateButton, { pointerId: 1, clientX: 200, clientY: 0 })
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
    const body = container.querySelector('.prod__body')
    drag(body, [{ x: 200, y: 0 }, { x: 160, y: 0 }])
    fireEvent.pointerUp(body, { pointerId: 1, clientX: 160, clientY: 0 })
    drag(body, [{ x: 160, y: 0 }, { x: 190, y: 0 }])
    fireEvent.pointerUp(body, { pointerId: 1, clientX: 190, clientY: 0 })
    expect(onIgnore).not.toHaveBeenCalled()
    expect(onKeep).not.toHaveBeenCalled()
  })

  it('does nothing in either direction when swipeEnabled is false, buttons still work', () => {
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
    const body = container.querySelector('.prod__body')
    drag(body, [{ x: 200, y: 0 }, { x: 100, y: 0 }])
    fireEvent.pointerUp(body, { pointerId: 1, clientX: 100, clientY: 0 })
    expect(onIgnore).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Ignore' }))
    expect(onIgnore).toHaveBeenCalledTimes(1)
  })
})

describe('Programme — the viewMode prop switches layouts', () => {
  // The List/Posters SWITCH itself lives in App.jsx's topbar now (three icon
  // buttons, freeing the vertical space this row used to take) — Programme
  // only has to render whichever layout `viewMode` says, which is what these
  // pin down.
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
        viewMode="posters"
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
    expect(screen.getByText('tickets')).toBeTruthy()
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

  it('prints a roomy count too, without the warning colour (§9.72)', () => {
    // The app knew the Ateneu was 140-of-736 full and showed "tickets", which
    // is what the buy button already said. The number is the point; the colour
    // is what says how urgent it is.
    const days = byDate(toProductions([event({ ticketState: 'open', seatsLeft: 140, seatsTotal: 736 })]))
    const { container } = render(<Programme {...baseProps} days={days} venues={venues} />)
    expect(screen.getByText('140 seats left')).toBeTruthy()
    expect(screen.queryByText('tickets')).toBeNull()
    expect(container.querySelector('.chip--seats')).toBeTruthy()
    expect(container.querySelector('.chip--scarce')).toBeNull()
  })

  it('wears the warning colour for a small share of a big hall', () => {
    // 40 of 736 is not scarce by the absolute ten, and is very scarce by any
    // reading of the room.
    const days = byDate(toProductions([event({ ticketState: 'open', seatsLeft: 40, seatsTotal: 736 })]))
    const { container } = render(<Programme {...baseProps} days={days} venues={venues} />)
    expect(container.querySelector('.chip--scarce').textContent).toBe('40 seats left')
  })

  it('keeps the plain chip when nobody counted', () => {
    const days = byDate(toProductions([event({ ticketState: 'open', seatsLeft: null })]))
    render(<Programme {...baseProps} days={days} venues={venues} />)
    expect(screen.getByText('tickets')).toBeTruthy()
  })

  it('a run of several nights says nothing at card level unless one is tight (§9.74)', () => {
    // The reported repeat: "119 seats left" on the card was 9 + 110 from the two
    // buttons right below it. Every night's number is already there, so the chip
    // stops adding them up — and a roomy run falls back to the plain "tickets".
    const days = byDate(toProductions([
      event({ key: 'a', date: '2026-09-27', time: '19:00', ticketState: 'open', seatsLeft: 110, seatsTotal: 220 }),
      event({ key: 'b', date: '2026-10-30', time: '19:00', ticketState: 'open', seatsLeft: 119, seatsTotal: 220 }),
    ]))
    render(<Programme {...baseProps} days={days} venues={venues} />)
    expect(screen.queryByText('229 seats left')).toBeNull()
    expect(screen.getByText('tickets')).toBeTruthy()
    // Both nights still show their own count on their own button.
    expect(screen.getByText(/110 left/)).toBeTruthy()
    expect(screen.getByText(/119 left/)).toBeTruthy()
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

  it('colours the tight night on its own button and leaves the roomy one plain', () => {
    const days = byDate(toProductions([
      event({ key: 'a', date: '2026-09-27', time: '19:00', ticketState: 'open', seatsLeft: 9, seatsTotal: 220 }),
      event({ key: 'b', date: '2026-10-30', time: '19:00', ticketState: 'open', seatsLeft: 110, seatsTotal: 220 }),
    ]))
    const { container } = render(<Programme {...baseProps} days={days} venues={venues} />)
    const marks = [...container.querySelectorAll('.date__seats')]
    expect(marks).toHaveLength(2)
    expect(marks[0].className).toContain('date__seats--scarce')
    expect(marks[1].className).not.toContain('date__seats--scarce')
  })

  it('marks the scarce night itself, not just the run', () => {
    const days = byDate(toProductions([
      event({ key: 'a', date: '2026-09-23', time: '17:00', ticketState: 'open', seatsLeft: 2 }),
      event({ key: 'b', date: '2026-09-23', time: '20:00', ticketState: 'sold-out' }),
    ]))
    const { container } = render(<Programme {...baseProps} days={days} venues={venues} />)
    const dates = [...container.querySelectorAll('.date')]
    expect(dates[0].textContent).toContain('2 left')
    expect(dates[1].textContent).not.toContain('left')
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
    const watch = screen.getByRole('button', { name: 'Watch' })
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

// §9.64 — the audit's card-level findings.
describe('Programme — a watch you can always call off', () => {
  const venues = [{ name: 'Teatrul Excelsior', category: 'play' }]

  it('offers a way off the watchlist once the show is back on sale', () => {
    // The watch outlives the sell-out that started it, so a returned show
    // renders the Keep branch — and rendered no way to stop watching, while
    // being too listed to appear in "nothing listed yet". The mark was stuck.
    const onWatch = vi.fn()
    const days = byDate(toProductions([event({ ticketState: 'open' })]))
    render(
      <Programme {...baseProps} days={days} venues={venues} onWatch={onWatch}
        watchlist={{ 'teatrul excelsior::tomcat': { title: 'Tomcat', venue: 'Teatrul Excelsior' } }} />,
    )
    expect(screen.getByRole('button', { name: 'Keep' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Watching/ }))
    expect(onWatch).toHaveBeenCalledTimes(1)
  })

  it('leaves an unwatched card exactly as it was — two buttons, not three', () => {
    const days = byDate(toProductions([event({ ticketState: 'open' })]))
    render(<Programme {...baseProps} days={days} venues={venues} />)
    expect(screen.queryByRole('button', { name: /Watching/ })).toBeNull()
  })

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

// §9.82 — the venue's programme page called a night sold out while its own
// ticketing still answered with seats. Neither could be shown to be wrong, so
// the card shows both halves instead of picking one.
describe('Programme — a contested showing', () => {
  const venues = [{ name: 'Teatrul Excelsior', category: 'play' }];
  const contested = () => byDate(toProductions([
    event({ key: 'a', time: '17:00', ticketState: 'open', seatsLeft: 2, listingSoldOut: true }),
    event({ key: 'b', time: '20:00', ticketState: 'open', seatsLeft: 2, listingSoldOut: false }),
  ]));

  it('prints the seat count AND the venue’s denial on the contested night', () => {
    render(<Programme {...baseProps} days={contested()} venues={venues} />);
    // The count is what makes it worth a try...
    expect(screen.getAllByText(/2 left/).length).toBeGreaterThan(0);
    // ...and the mark is why it might not work.
    expect(screen.getByText(/venue says sold out/)).toBeTruthy();
  });

  it('marks only the contested night, never the one nobody disagreed about', () => {
    const { container } = render(<Programme {...baseProps} days={contested()} venues={venues} />);
    expect(container.querySelectorAll('.date__contested')).toHaveLength(1);
  });

  it('leaves the showing keepable — the whole point is that it might be buyable', () => {
    // A sold-out date is disabled so it can't be kept. A contested one must
    // not be: the seats are the reason to look at it at all.
    const { container } = render(<Programme {...baseProps} days={contested()} venues={venues} />);
    const dates = [...container.querySelectorAll('.date')];
    expect(dates.every((d) => !d.disabled)).toBe(true);
  });

  it('says nothing at all when no reader found a disagreement', () => {
    const days = byDate(toProductions([
      event({ key: 'a', time: '17:00', ticketState: 'open', seatsLeft: 2 }),
      event({ key: 'b', time: '20:00', ticketState: 'open', seatsLeft: 2 }),
    ]));
    const { container } = render(<Programme {...baseProps} days={days} venues={venues} />);
    expect(container.querySelectorAll('.date__contested')).toHaveLength(0);
  });
});

describe('Programme — a partial read is warned about, and its shows stay', () => {
  it('lists the venue in amber with the note, and still shows its show', () => {
    const note = 'Only 3 events could be read, fewer than the 4 this venue normally lists — shown anyway.'
    const partialScan = { ...scan, venues: [{ venue: 'Teatrul Metropolis', status: 'ok', kind: 'below-floor', detail: note, health: { verdict: 'partial', partial: true, note } }] }
    const days = byDate(toProductions([event({ venue: 'Teatrul Metropolis', title: 'Club 27' })]))
    const { container } = render(<Programme {...baseProps} scan={partialScan} days={days} venues={[{ name: 'Teatrul Metropolis', category: 'play' }]} />)
    const row = container.querySelector('.trouble__row--partial')
    expect(row).toBeTruthy()
    expect(row.textContent).toContain('Teatrul Metropolis')
    expect(row.textContent).toContain('shown anyway')
    expect(container.querySelector('.trouble__row--parser-broken')).toBeNull()
    expect(screen.getByText('Club 27')).toBeTruthy()
  })
})
