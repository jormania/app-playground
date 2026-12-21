// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CycleMosaic from './CycleMosaic';

vi.mock('../../shared/haptics', () => ({ triggerHaptic: vi.fn() }));

// The cycle begins on Monday 7 December 2026; day 29 opens the second.
const START = '2026-12-07';
const rec = (quoteId: number, more = {}) => ({ quoteId, date: '', text: '', ...more });
const stone = (n: number) => document.querySelector(`[data-tile="${n}"]`) as HTMLButtonElement;

function show(day: number, records: ReturnType<typeof rec>[], todayText = '') {
  return render(
    <CycleMosaic dayOfYear={day} records={records} todayLogged={!!todayText} todayText={todayText} cycleStartDate={START} />
  );
}

describe('CycleMosaic', () => {
  beforeEach(() => localStorage.setItem('daily-stoic:cycle-start-date', START));
  afterEach(() => { cleanup(); localStorage.clear(); });

  it('lays a stone only for a day with something in it, and closes the days to come', () => {
    show(4, [rec(1, { text: 'One.' }), rec(2, { favorite: true })], 'Now.');
    expect(document.querySelectorAll('.hb-stone')).toHaveLength(28);
    expect(stone(1).dataset.laid).toBe('true');
    expect(stone(2).dataset.laid).toBe('false'); // a favourite is not an entry
    expect(stone(4).dataset.laid).toBe('true');
    expect(stone(5).disabled).toBe(true);
  });

  it('reads a day back without its question headers, and closes on a second tap', async () => {
    const user = userEvent.setup();
    show(4, [rec(1, { text: '### Where did I stumble today?\nI hurried.' })]);
    await user.click(stone(1));
    expect(screen.getByText('I hurried.')).toBeTruthy();
    expect(screen.getByText('Monday 7 December')).toBeTruthy();
    await user.click(stone(1));
    expect(screen.queryByText('I hurried.')).toBeNull();
  });

  it('falls back to the obstacle, then the mood, then says so plainly', async () => {
    const user = userEvent.setup();
    show(4, [rec(1, { fateInput: 'the heat' }), rec(2, { mood: 'Good' })]);
    await user.click(stone(1));
    expect(screen.getByText('the heat')).toBeTruthy();
    await user.click(stone(2));
    expect(screen.getByText('It left you good.')).toBeTruthy();
    await user.click(stone(3));
    expect(screen.getByText('Nothing written.')).toBeTruthy();
  });

  it('starts a clean floor with a new cycle', () => {
    show(30, [rec(1, { text: 'Old.' }), rec(29, { text: 'New.' })]);
    expect(document.querySelectorAll('[data-laid="true"]')).toHaveLength(1);
    expect(stone(1).dataset.laid).toBe('true');
  });
});
