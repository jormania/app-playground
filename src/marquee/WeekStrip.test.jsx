// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import WeekStrip from './WeekStrip.jsx';

afterEach(cleanup);

const density = (over = []) => [
  { date: '2026-09-05', count: 0 },
  { date: '2026-09-06', count: 1 },
  { date: '2026-09-07', count: 4 },
  ...over,
];

describe('WeekStrip', () => {
  it('renders nothing without a density to show', () => {
    const { container } = render(<WeekStrip density={[]} />);
    expect(container.innerHTML).toBe('');
  });

  it('renders one cell per day, disabling only the ones with nothing on', () => {
    render(<WeekStrip density={density()} />);
    const cells = screen.getAllByRole('button');
    expect(cells).toHaveLength(3);
    expect(cells[0].disabled).toBe(true);   // 0 productions
    expect(cells[1].disabled).toBe(false);  // 1
    expect(cells[2].disabled).toBe(false);  // 4
  });

  it('hands over the day tapped, and marks the one you are at', () => {
    const onPick = vi.fn();
    render(<WeekStrip density={density()} active="2026-09-07" onPick={onPick} />);
    fireEvent.click(screen.getByTitle('1 production'));
    expect(onPick).toHaveBeenCalledWith('2026-09-06');
    expect(document.querySelector('[aria-current="date"]').textContent).toContain('7');
  });

  it('a day something is planned on is ringed, and can be gone to even with nothing listed', () => {
    render(<WeekStrip density={density()} plans={new Map([['2026-09-05', [{ name: 'Hamlet' }]]])} onPick={vi.fn()} />);
    const day = screen.getByTitle('Nothing on, 1 planned');
    expect(day.className).toContain('week-strip__day--planned');
    expect(day.disabled).toBe(false);
  });

  it('a disabled (empty) day does not throw when clicked', () => {
    render(<WeekStrip density={density()} />);
    expect(() => fireEvent.click(screen.getByTitle('Nothing on'))).not.toThrow();
  });

  it('draws a bar as long as the day is full, and none on an empty day', () => {
    const { container } = render(<WeekStrip density={density()} />);
    expect([...container.querySelectorAll('.week-strip__bar')].map((b) => b.firstChild?.style.width ?? null)).toEqual([null, '25%', '100%']);
  });
});
