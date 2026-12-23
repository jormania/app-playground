// A company's night (§9.107): saved where it is played, and quiet when a theatre's own row takes it over.
import { describe, it, expect } from 'vitest'
import { diff, toSnapshot } from './changes.js'
import { diff as serverDiff, toSnapshot as serverSnapshot } from '../../api/_lib/marquee/diff.js'
import { toDraft, whereOf } from './wanderlist.js'
import { buildFindingsIndex, savedShowing } from './findings.js'

const place = { id: '11', name: 'Teatrul Nottara', address: 'Bd. Magheru 20, București' }
const cock = { key: 'c:1', venue: 'Compania', title: 'COCK', date: '2027-01-14', time: '19:00', ticketState: 'open', place }
const company = { name: 'Compania', address: null }

describe('a touring company’s night', () => {
  it('is saved, mapped and recognised under its theatre', () => {
    const draft = toDraft(cock, { venue: company })
    expect(draft.place).toBe('Teatrul Nottara, Bd. Magheru 20, București')
    expect(draft.placeUrl).toContain('Nottara')
    const index = buildFindingsIndex([{ id: 'r', name: 'COCK', place: draft.place, plannedDate: cock.date }])
    expect(savedShowing(index, cock)?.id).toBe('r')
    expect(whereOf({ title: 'x' }, company)).toBe(company)
  })

  it.each([['app', diff, toSnapshot], ['server', serverDiff, serverSnapshot]])('is not called cancelled when the theatre’s own row takes it over (%s)', (_, compare, snap) => {
    const now = new Date('2026-12-23')
    const own = { ...cock, key: 'n:1', venue: 'Nottara', place: undefined }
    const answeredVenues = ['Compania', 'Nottara']
    const kinds = (events) => compare(snap([cock]), { ...snap(events), answeredVenues }, { now }).changes.map((c) => c.kind)
    expect(kinds([own])).not.toContain('cancelled')
    expect(kinds([])).toEqual(['cancelled'])
  })
})
