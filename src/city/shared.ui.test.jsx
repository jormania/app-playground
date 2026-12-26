// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { __resetBackToClose } from '../shared/useBackToClose'
import { Bar } from './Bar.jsx'
import { Card, Yes } from './Card.jsx'
import { DayHead } from './DayHead.jsx'
import { KeptFold, reveal } from './Fold.jsx'
import { KeepSheet } from './KeepSheet.jsx'
import { KindRow } from './KindRow.jsx'
import { Masthead } from './Masthead.jsx'
import { Notice, useNotices } from './Notice.jsx'
import { CardsIcon, RowsIcon } from './icons.jsx'
import { FilterFoot, Sheet } from './Sheet.jsx'
import { fullness, WeekStrip } from './WeekStrip.jsx'
import { useDays } from './useDays.js'

beforeEach(() => { localStorage.clear(); __resetBackToClose(); window.history.replaceState(null, '') })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

function swipe(el, by) {
  fireEvent.pointerDown(el, { pointerId: 1, clientX: 200, clientY: 10, pointerType: 'touch', button: 0 })
  fireEvent.pointerMove(el, { pointerId: 1, clientX: 200 + by / 2, clientY: 10 })
  fireEvent.pointerMove(el, { pointerId: 1, clientX: 200 + by, clientY: 10 })
  fireEvent.pointerUp(el, { pointerId: 1, clientX: 200 + by, clientY: 10 })
}

describe('the card', () => {
  const card = (over = {}) => <Card title="Hamlet" when="19:00" price="60 lei" where="Odeon" facts="tickets" about="Shakespeare" brief="Odeon" lead={['19:00', '+2']}
    onOpen={() => {}} yes={<Yes kind="keep" label="Keep Hamlet" onClick={() => {}} />} {...over} />
  test('each kind of information has a line of its own, and the price is at the edge of the first', () => {
    render(card())
    const lines = [...document.querySelectorAll('.ct-row__text p')].map((p) => p.className)
    expect(lines).toEqual(['ct-when', 'ct-about', 'ct-where', 'ct-facts'])
    expect(document.querySelector('.ct-when .ct-price').textContent).toBe('60 lei')
  })
  test('compact is two lines, with the price still there and the description not', () => {
    render(card({ compact: true }))
    expect(document.querySelector('.ct-line__when').textContent).toBe('19:00+2')
    expect(document.querySelector('.ct-line__facts').textContent).toBe('Odeon60 lei')
    expect(screen.queryByText('Shakespeare')).toBeNull()
  })
  test('right is always the yes and left the no; a drag that starts on the button is neither', () => {
    const yes = vi.fn(), no = vi.fn()
    render(card({ right: { label: 'Keep', run: yes }, left: { label: 'Hide', run: no } }))
    swipe(screen.getByRole('button', { name: 'Hamlet' }), 120)
    expect([yes.mock.calls.length, no.mock.calls.length]).toEqual([1, 0])
    swipe(document.querySelector('.ct-card__body'), -120)
    expect([yes.mock.calls.length, no.mock.calls.length]).toEqual([1, 1])
    swipe(screen.getByRole('button', { name: 'Keep Hamlet' }), 120)
    expect([yes.mock.calls.length, no.mock.calls.length]).toEqual([1, 1])
  })
  test('with swiping off there is nothing behind it and nothing to drag', () => {
    const yes = vi.fn()
    render(card({ swipe: false, right: { label: 'Keep', run: yes } }))
    swipe(screen.getByRole('button', { name: 'Hamlet' }), 120)
    expect(yes).not.toHaveBeenCalled()
    expect(document.querySelector('.ct-behind')).toBeNull()
  })
})

describe('a notice', () => {
  function Page({ stamp }) {
    const n = useNotices('radar', stamp)
    return n.shows('old') ? <Notice tone="care" onAway={() => n.putAway('old')}>Two weeks old</Notice> : <p>clear</p>
  }
  test('a swipe either way puts it away, a reload keeps it away, and new data brings it back', () => {
    render(<Page stamp="mon" />)
    swipe(screen.getByText('Two weeks old'), -120)
    expect(screen.getByText('clear')).toBeTruthy()
    cleanup()
    render(<Page stamp="mon" />)
    expect(screen.getByText('clear')).toBeTruthy()
    cleanup()
    render(<Page stamp="tue" />)
    expect(screen.getByText('Two weeks old')).toBeTruthy()
    swipe(screen.getByText('Two weeks old'), 120)
    expect(screen.getByText('clear')).toBeTruthy()
  })
  test('its ✕ does the same, and says for how long', async () => {
    render(<Page stamp="mon" />)
    await userEvent.click(screen.getByRole('button', { name: 'Hide until the next check' }))
    expect(screen.getByText('clear')).toBeTruthy()
  })
})

describe('the top of the page', () => {
  const top = (over = {}) => <Masthead here="radar" name="Radar-B" status="today" onStatus={() => {}} statusLabel="Read again" guide="/g.html" onSettings={() => {}} onTheme={() => {}} onFilter={() => {}}
    action={{ label: 'Check', short: 'Check', Icon: CardsIcon, onClick: () => {} }} search={{ value: '', onChange: () => {}, open: false, onOpen: () => {}, label: 'Search' }} {...over} />
  test('the same things in the same order, whatever the app', async () => {
    render(top({ own: [{ label: 'Map', onClick: () => {} }] }))
    expect(within(document.querySelector('.ct-acts')).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Check', 'Search', 'Filter', 'More'])
    await userEvent.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getAllByRole('menuitem').map((b) => b.textContent)).toEqual(['Map', 'Dark look', 'How it works', 'Settings'])
  })
  test('the three apps are there with this one marked, and each link carries where you are', () => {
    render(top({ context: { day: '2026-12-24' } }))
    const nav = screen.getByRole('navigation', { name: 'Your city apps' })
    expect(within(nav).getAllByRole('link').every((a) => a.getAttribute('href').endsWith('#/at?day=2026-12-24'))).toBe(true)
    expect(nav.querySelector('[aria-current]').textContent).toBe('Radar-B')
  })
  test('a search filled in for you doesn’t take the focus; the magnifier does', async () => {
    const { rerender } = render(top({ search: { value: 'odeon', onChange: () => {}, open: false, onOpen: () => {}, label: 'Search' } }))
    expect(document.activeElement).toBe(document.body)
    let open = false
    const search = () => ({ value: '', onChange: () => {}, open, onOpen: (v) => { open = v; rerender(top({ search: search() })) }, label: 'Words' })
    rerender(top({ search: search() }))
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Words' }))
  })
  test('the bar: tapping the tab you are on goes back to the top', async () => {
    const onTab = vi.fn(), onTop = vi.fn(), onView = vi.fn()
    render(<Bar label="Parts" tabs={[{ id: 'a', label: 'One' }, { id: 'b', label: 'Two' }]} tab="a" onTab={onTab} onTop={onTop} views={[{ id: 'c', label: 'Cards', Icon: CardsIcon }, { id: 'r', label: 'Compact', Icon: RowsIcon }]} view="c" onView={onView} />)
    await userEvent.click(screen.getByRole('tab', { name: 'One' }))
    await userEvent.click(screen.getByRole('tab', { name: 'Two' }))
    expect([onTop.mock.calls.length, onTab.mock.calls]).toEqual([1, [['b']]])
    await userEvent.click(screen.getByRole('button', { name: 'Show as: Cards' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Compact' }))
    expect(onView).toHaveBeenCalledWith('r')
  })
  test('the kinds: one tap for one, the same tap for all, and no row for a single kind', async () => {
    const onChange = vi.fn()
    const kinds = [{ kind: 'play', count: 3 }, { kind: 'movie', count: 0 }, { kind: 'art', count: 1 }]
    const { rerender } = render(<KindRow kinds={kinds} value={[]} onChange={onChange} />)
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['All', 'Theatre3', 'Art1'])
    await userEvent.click(screen.getByRole('button', { name: 'Art' }))
    expect(onChange).toHaveBeenLastCalledWith(['art'])
    rerender(<KindRow kinds={kinds} value={['art']} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: 'Art' }))
    expect(onChange).toHaveBeenLastCalledWith([])
    rerender(<KindRow kinds={[{ kind: 'play', count: 3 }]} value={[]} onChange={onChange} />)
    expect(screen.queryByRole('group')).toBeNull()
  })
})

describe('the week row and the list', () => {
  const DAYS = ['2026-12-22', '2026-12-23', '2026-12-26']
  let tops
  function Page() {
    const days = useDays({ changed: DAYS })
    return (
      <>
        <div className="ct-stick"><WeekStrip mark="cell" label="Week" active={days.active} onPick={days.go} days={DAYS.map((date) => ({ date, count: 1 }))} /></div>
        {DAYS.map((d) => <section key={d} data-day={d} />)}
        <section data-day="" />
      </>
    )
  }
  const at = () => document.querySelector('.week-strip [aria-current="date"]')?.textContent ?? null
  const scroll = async (to) => { tops = to; await act(async () => { window.dispatchEvent(new Event('scroll')); await new Promise((r) => setTimeout(r, 30)) }) }
  beforeEach(() => {
    tops = [60, 400, 800, 1200]
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function () { return { top: tops[[...document.querySelectorAll('[data-day]')].indexOf(this)] ?? 0 } })
    window.scrollTo = vi.fn()
  })
  test('the marker follows the day under it, and there is none past the last', async () => {
    render(<Page />)
    expect(at()).toContain('22')
    await scroll([-390, 10, 350, 700])
    expect(at()).toContain('23')
    await scroll([-900, -500, 10, 400])
    expect(at()).toContain('26')
    await scroll([-1300, -900, -400, 0])
    expect(at()).toBeNull()
  })
  test('a tapped day stays marked while the page gets there, until you scroll yourself', async () => {
    render(<Page />)
    await userEvent.click(screen.getByRole('button', { name: /26/ }))
    expect(window.scrollTo).toHaveBeenCalled()
    await scroll([-390, 10, 350, 700])
    expect(at()).toContain('26')
    window.dispatchEvent(new Event('touchmove'))
    await scroll([-390, 10, 350, 700])
    expect(at()).toContain('23')
  })
})

describe('keeping', () => {
  const draft = { name: 'Hamlet', plannedDate: '2026-12-23', plannedTime: '19:00', place: 'Odeon', category: 'play', cost: 60, going: false }
  test('says what that day already holds, and follows the day you choose', async () => {
    const plansOn = (d) => (d === '2026-12-23' ? [{ name: 'Trio Nocturn', time: '21:00' }] : [])
    render(<KeepSheet draft={draft} plansOn={plansOn} onKeep={async () => {}} onClose={() => {}} />)
    expect(screen.getByText('That day you already have 21:00 Trio Nocturn.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-12-24' } })
    expect(screen.queryByText(/already have/)).toBeNull()
  })
  test('a save that fails keeps the sheet, the words and says why', async () => {
    const onClose = vi.fn()
    render(<KeepSheet draft={draft} onKeep={async () => { throw new Error('Notion said no') }} onClose={onClose} />)
    await userEvent.type(screen.getByLabelText('Name'), ' again')
    await userEvent.click(screen.getByRole('button', { name: 'Keep it' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Notion said no')
    expect(screen.getByLabelText('Name').value).toBe('Hamlet again')
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('the bar under a day', () => {
  test('is measured against the fullest day, never reads one event as a full day, and can always be seen', () => {
    expect([0, 1, 20, 40].map((n) => fullness(n, 40))).toEqual([0, 18, 50, 100])
    expect(fullness(1, 1)).toBe(25)
  })
})

describe('what is folded away', () => {
  test('a row inside it can be shown', () => {
    render(<KeptFold count={2} note="1 nearly sold out" lang="en"><p>Hamlet</p></KeptFold>)
    const fold = screen.getByText('2 already in Wanderlist').closest('details')
    expect(fold.open).toBe(false)
    reveal(screen.getByText('Hamlet'))
    expect(fold.open).toBe(true)
  })

  test('there is no line when nothing is kept', () => {
    const { container } = render(<KeptFold count={0} lang="en"><p>Hamlet</p></KeptFold>)
    expect(container.innerHTML).toBe('')
  })

  test('a plan already in the day’s list is not named again, unless you are going', () => {
    const plans = [{ id: 'a', name: 'Hamlet' }, { id: 'b', name: 'Sirât', going: true }, { id: 'c', name: 'Mnemonic' }]
    render(<DayHead title="Today" date="2026-12-26" plans={plans} listed={new Set(['a', 'b'])} lang="en" />)
    expect(screen.queryByText(/Hamlet/)).toBeNull()
    expect(screen.getByText(/Sirât/)).toBeTruthy()
    expect(screen.getByText(/Mnemonic/)).toBeTruthy()
  })
})

test('Escape still closes the filters after Clear has gone out', async () => {
  const onClose = vi.fn()
  function Filters() {
    const [on, setOn] = useState(true)
    return <Sheet title="Filter" onClose={onClose} lang="en" foot={<FilterFoot count="3 left" active={on} onClear={() => setOn(false)} onDone={onClose} lang="en" />}>x</Sheet>
  }
  render(<Filters />)
  await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
  await userEvent.keyboard('{Escape}')
  expect(onClose).toHaveBeenCalledTimes(1)
})
