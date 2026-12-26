import { describe, expect, it } from 'vitest'
import { shownLabels } from './ScoreMark'

describe('the numerals under a work’s drawing', () => {
  // 26 December 2026: Under the Skin's twelve tracks on a phone read "VII VIIIX": VIII and IX ran together.
  it('leaves out a numeral too close to the last shown, so two never touch', () => {
    const labels = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
    const starts = [0, 20, 52, 70, 86, 120, 145, 165, 185, 215, 235, 265]
    const shown = shownLabels(labels, starts)
    for (let k = 1; k < shown.length; k++) {
      const a = shown[k - 1], b = shown[k]
      expect(starts[b] - starts[a]).toBeGreaterThanOrEqual(labels[a].length * 7.5 + 8)
    }
    // VIII and IX, 20 units apart, are never both shown.
    expect(shown.includes(7) && shown.includes(8)).toBe(false)
    expect(shown[0]).toBe(0)
    expect(shown[shown.length - 1]).toBe(11) // the last says how many there are
  })

  it('shows every numeral when there is room', () => {
    expect(shownLabels(['I', 'II', 'III'], [0, 100, 200])).toEqual([0, 1, 2])
  })
})
