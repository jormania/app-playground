import { describe, it, expect } from 'vitest';
import { romanDate, toRoman } from './romanDate';

const d = (y: number, m: number, day: number) => romanDate(new Date(y, m - 1, day));

describe('romanDate', () => {
  it('names the three fixed points', () => {
    expect(d(2026, 12, 1)).toBe('Kal. Dec.');
    expect(d(2026, 12, 5)).toBe('Non. Dec.');
    expect(d(2026, 12, 13)).toBe('Id. Dec.');
    expect(d(2026, 3, 7)).toBe('Non. Mart.');
    expect(d(2026, 3, 15)).toBe('Id. Mart.');
  });

  it('counts inclusively towards the next one, and rolls into the next month', () => {
    expect(d(2026, 12, 21)).toBe('a.d. XII Kal. Ian.');
    expect(d(2026, 12, 31)).toBe('prid. Kal. Ian.');
    expect(d(2026, 12, 14)).toBe('a.d. XIX Kal. Ian.');
    expect(d(2026, 4, 2)).toBe('a.d. IV Non. Apr.');
    expect(d(2026, 3, 14)).toBe('prid. Id. Mart.');
    expect(d(2026, 2, 28)).toBe('prid. Kal. Mart.');
  });

  it('doubles the sixth day in a leap February', () => {
    expect(d(2028, 2, 24)).toBe('a.d. VI Kal. Mart.');
    expect(d(2028, 2, 25)).toBe('a.d. bis VI Kal. Mart.');
    expect(d(2028, 2, 26)).toBe('a.d. V Kal. Mart.');
    expect(d(2028, 2, 29)).toBe('prid. Kal. Mart.');
  });

  it('writes numerals', () => {
    expect([4, 9, 14, 19, 40, 56].map(toRoman)).toEqual(['IV', 'IX', 'XIV', 'XIX', 'XL', 'LVI']);
  });
});
