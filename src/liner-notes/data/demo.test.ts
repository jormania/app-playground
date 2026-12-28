import { describe, expect, it } from 'vitest'
import { TROUBLES } from '../domain'
import { compare } from '../lib/arrivals'
import { openTroubles, twiceOver } from '../lib/checks'
import { mergeReading } from '../lib/merge'
import { buildDemo, demoArrivals, demoFound } from './demo'

const now = new Date('2026-12-28T12:00:00')
describe('the demo', () => {
  const lib = buildDemo(now)
  it('shows nearly every trouble there is', () => {
    const seen = new Set(lib.albums.flatMap((a) => openTroubles(a, twiceOver(lib.albums)).map((c) => c.id)))
    expect(TROUBLES.filter((t) => !seen.has(t))).toEqual(['unread', 'short', 'twice']) // short is there, marked fine
  })
  it('moves when it is read again: three things done, one new to look at', () => {
    const { library, reading } = mergeReading(lib, demoFound(), now)
    expect(library.todos.filter((t) => t.state === 'done').map((t) => t.title).sort()).toEqual(['Afterimage', 'Glasshouse', 'Kaleidos', 'The Long Row'])
    expect(reading.added).toEqual(['Album/Tessera/2005 - Afterimage'])
    expect(reading.changed).toHaveLength(2)
    expect(openTroubles(library.albums.find((a) => a.title === 'Afterimage')!, new Set()).map((c) => c.id)).toEqual(['missing'])
  })
  it('has new files of every kind', () => {
    expect(demoArrivals().map((a) => compare(a, lib.albums).verdict)).toEqual(['better', 'new', 'worse', 'new'])
  })
})
