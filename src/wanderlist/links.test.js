// @vitest-environment happy-dom
import { test, expect, describe, vi, beforeEach } from 'vitest'
import { mapsLink, openTickets, safeHref } from './links.js'

describe('mapsLink', () => {
  test('prefers the resolved placeUrl', () => {
    expect(mapsLink('Cinema Pro', 'https://maps.example/pin')).toBe('https://maps.example/pin')
  })
  test('falls back to a Maps search by name when there is no placeUrl', () => {
    expect(mapsLink('Cinema Pro, București', '')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Cinema%20Pro%2C%20Bucure%C8%99ti'
    )
  })
  test('null when there is no place at all', () => {
    expect(mapsLink('', '')).toBe(null)
    expect(mapsLink(null, null)).toBe(null)
  })
})

describe('openTickets', () => {
  let openSpy
  beforeEach(() => {
    openSpy?.mockRestore()
    openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
  })

  test('one ticket opens it directly', () => {
    const onOpen = vi.fn()
    openTickets({ tickets: [{ url: 'https://x.example/t.pdf' }] }, onOpen)
    expect(openSpy).toHaveBeenCalledWith('https://x.example/t.pdf', '_blank', 'noopener')
    expect(onOpen).not.toHaveBeenCalled()
  })
  test('more than one opens the entry instead', () => {
    const onOpen = vi.fn()
    const entry = { tickets: [{ url: 'https://x.example/a.pdf' }, { url: 'https://x.example/b.pdf' }] }
    openTickets(entry, onOpen)
    expect(openSpy).not.toHaveBeenCalled()
    expect(onOpen).toHaveBeenCalledWith(entry)
  })
  test('no tickets does nothing', () => {
    const onOpen = vi.fn()
    openTickets({ tickets: [] }, onOpen)
    expect(openSpy).not.toHaveBeenCalled()
    expect(onOpen).not.toHaveBeenCalled()
  })
})

describe('safeHref', () => {
  test('keeps http(s) addresses as they are', () => {
    expect(safeHref('https://example.com/a?b=1')).toBe('https://example.com/a?b=1')
    expect(safeHref(' http://ex.ro ')).toBe('http://ex.ro')
  })
  test('a bare domain from another writer becomes https', () => {
    expect(safeHref('example.com')).toBe('https://example.com')
    expect(safeHref('www.cinemapro.ro/program')).toBe('https://www.cinemapro.ro/program')
  })
  test('anything else gets no link at all', () => {
    for (const bad of ['javascript:alert(1)', 'mailto:a@b.ro', 'not a link', 'Cinema Pro', '', null, undefined, 42]) {
      expect(safeHref(bad)).toBeNull()
    }
  })
  test('mapsLink ignores an unusable placeUrl and falls back to a search', () => {
    expect(mapsLink('MNAR', 'javascript:alert(1)')).toMatch(/^https:\/\/www\.google\.com\/maps\/search\//)
  })
})
