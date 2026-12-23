import { describe, expect, it } from 'vitest'
import { eventPreview } from './eventPreview.js'

const page = (...nodes) => nodes.map((n) => `<script type="application/ld+json">${JSON.stringify(n)}</script>`).join('')
const at = (html, url = 'https://x.ro/bilete-a', today = '2026-12-23') => eventPreview(html, new URL(url), today)
const concert = { '@type': 'MusicEvent', name: 'Black Pearls la Quantic', url: 'https://x.ro/bilete-a/', startDate: '2027-01-29T19:00:00+02:00', endDate: '2027-01-30', location: { name: 'Quantic', address: { streetAddress: 'Soseaua Grozavesti 82, 060752', addressLocality: 'București' } }, offers: { price: '72.98', priceCurrency: 'RON' } }

describe('eventPreview', () => {
  it('reads one evening, even one that ends after midnight', () => {
    expect(at(page(concert))).toEqual({ name: 'Black Pearls', description: null, venue: 'Quantic', address: 'Soseaua Grozavesti 82, București', category: 'concert', price: 72.98, date: '2027-01-29', time: '19:00', until: '2027-01-29', dates: 1, over: false })
  })
  it('reads mystage’s own way of writing a date, and an hour given in UTC', () => {
    expect(at(page({ ...concert, startDate: '2027-01-14 19:30:00T19:30:00', endDate: undefined }))).toMatchObject({ date: '2027-01-14', time: '19:30' })
    expect(at(page({ ...concert, startDate: '2027-01-14T17:30:00Z', endDate: undefined }))).toMatchObject({ date: '2027-01-14', time: '19:30' })
  })
  it('leaves the day to you when there are several, or a run', () => {
    expect(at(page(concert, { ...concert, startDate: '2027-02-05T19:00:00+02:00', endDate: undefined }))).toMatchObject({ date: null, time: null, until: '2027-02-05', dates: 2 })
    expect(at(page({ '@type': 'ExhibitionEvent', name: 'El Greco', startDate: '2026-10-01', endDate: '2027-02-28' }))).toMatchObject({ category: 'art', date: null, until: '2027-02-28', over: false })
  })
  it('gives no hour when two sittings share the day, and no lei for a price in euro', () => {
    expect(at(page(concert, { ...concert, startDate: '2027-01-29T22:00:00+02:00' }))).toMatchObject({ date: '2027-01-29', time: null })
    expect(at(page({ ...concert, offers: { price: 20, priceCurrency: 'EUR' } })).price).toBeNull()
  })
  it('says when it is over, and gives no date for it', () => {
    expect(at(page({ ...concert, startDate: '2026-11-01', endDate: '2026-11-01' }))).toMatchObject({ over: true, date: null, until: null })
  })
  it('is null for a listing of several shows, a page with none, and broken data', () => {
    expect(at(page({ ...concert, url: 'https://x.ro/1' }, { ...concert, name: 'Other', url: 'https://x.ro/2' }), 'https://x.ro/hall')).toBeNull()
    expect(at('<title>Hi</title>')).toBeNull()
    expect(at('<script type="application/ld+json">{nope</script>')).toBeNull()
  })
})
