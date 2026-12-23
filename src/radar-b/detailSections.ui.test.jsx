// @vitest-environment happy-dom
// The detail view's shared grammar with Wanderlist: a category kicker above the
// name, and a Findings `Place` shown as venue over address.
import { test, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { EventDetail } from './EventDetail.jsx'
import { LangProvider } from './i18n.js'

afterEach(cleanup)
const now = new Date('2026-12-04T12:00:00+02:00')
const base = { id: 'e1', name: 'ctrl LIVE: The KVB', start: '2026-12-12', sources: [], signals: [] }
const show = (event, lang = 'ro') => render(
  <LangProvider lang={lang}><EventDetail event={event} now={now} onClose={() => {}} onSave={() => {}} onDismiss={() => {}} /></LangProvider>,
)

test('the category is a kicker above the name, in the reader’s language', () => {
  show({ ...base, category: 'art' })
  expect(document.querySelector('.detailKicker').textContent.trim()).toBe('artă')
  cleanup()
  show({ ...base, category: 'art' }, 'en')
  expect(document.querySelector('.detailKicker').textContent.trim()).toBe('art')
})

test('no kicker for a missing or unknown category', () => {
  show({ ...base, category: 'something-else' })
  expect(document.querySelector('.detailKicker')).toBeNull()
})

test('a combined Place reads as venue over address', () => {
  show({ ...base, venue: 'Club Control, Strada Constantin Mille 4, sector 1, București', address: null })
  expect(document.querySelector('.detailVenue').textContent).toBe('Club Control')
  expect(screen.getByText('Strada Constantin Mille 4, sector 1, București')).toBeTruthy()
})

test('a venue with its own address stays as it was', () => {
  show({ ...base, venue: 'Palatul Suțu', address: 'Bd. I.C. Brătianu 2, București' })
  expect(document.querySelector('.detailVenue').textContent).toBe('Palatul Suțu')
  expect(screen.getByText('Bd. I.C. Brătianu 2, București')).toBeTruthy()
})
