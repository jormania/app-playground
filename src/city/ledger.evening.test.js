import { expect, test } from 'vitest'
import { sameEvent } from './ledger.js'

const venue = 'Filarmonica George Enescu'
const night = (id, date, over) => ({ id, title: 'Concert simfonic', venue, dates: [date], byDay: true, ...over })

test('an evening whose title says only its kind is told apart by its day', () => {
  const items = [night('14', '2027-01-14'), night('21', '2027-01-21')]
  expect(sameEvent(items, { title: 'Concert simfonic', venue, dates: ['2027-01-21'] }).id).toBe('21')
  expect(sameEvent(items, { title: 'Concert simfonic', venue, dates: ['2027-03-04'] })).toBeNull()
})
test('a show of that name is still found on another of its nights', () => {
  expect(sameEvent([{ id: 'h', title: 'Hamlet', venue, dates: ['2027-01-14'] }], { title: 'Hamlet', venue, dates: ['2027-02-01'] }).id).toBe('h')
})
