import { expect, it } from 'vitest'
import { newDays } from './PlanSheet.jsx'

it('offers tomorrow, the weekend and the last day, none of them after it closes', () => {
  // 2026-12-23 is a Wednesday.
  expect(newDays({ dateExpiring: '2026-12-31' }, '2026-12-23').map((d) => [d.day, d.label.split(',')[0]]))
    .toEqual([['2026-12-24', 'Tomorrow'], ['2026-12-26', 'Saturday'], ['2026-12-27', 'Sunday'], ['2026-12-31', 'Last day']])
  expect(newDays({ dateExpiring: '2026-12-24' }, '2026-12-23').map((d) => d.label)).toEqual(['Tomorrow'])
  expect(newDays({ dateExpiring: '2026-12-23' }, '2026-12-23').map((d) => d.day)).toEqual(['2026-12-23'])
})
