import { describe, it, expect } from 'vitest'
import type { ProgrammeItem, Resource } from './types'
import { resourcesByWork } from './resourceWorks'

const item = (id: string, composer: string, work: string) => ({ id, workId: id, recordingId: `r-${id}`, proposed: { composer, work, soloists: [] }, why: '', whyThisRecording: '', listenFor: [] }) as unknown as ProgrammeItem
const res = (id: string, title: string, relatesTo?: string): Resource => ({ id, programmeId: 'p', kind: 'read', title, url: 'https://x', source: 'S', purpose: '', foundAt: 'x', ...(relatesTo ? { relatesTo } : {}) })
const items = [
  item('bach3', 'Johann Sebastian Bach', 'Brandenburg Concerto No. 3 in G major'),
  item('bach-suite', 'Johann Sebastian Bach', 'Orchestral Suite No. 3 in D major'),
  item('stravinsky', 'Igor Stravinsky', 'Concerto in E-flat "Dumbarton Oaks"'),
  item('tippett', 'Michael Tippett', 'Concerto for Double String Orchestra'),
  item('britten', 'Benjamin Britten', 'Simple Symphony'),
]

describe('further reading under its work (December 2026)', () => {
  it('places each link under the work it is about, in running order, and the week’s last', () => {
    const groups = resourcesByWork(items, [
      res('a', 'Work of the Week 2. Simple Symphony'),
      res('b', 'Stravinsky’s Concerto in E-flat, “Dumbarton Oaks”: A Sparkling Neoclassical Dialogue'),
      res('c', 'Concerto in E-flat major, "Dumbarton Oaks"'),
      res('d', 'His Own Sort of Outsider: Tippett’s Knack', 'Tippett — Concerto for Double String Orchestra'),
      res('e', 'Why the Baroque came back in the 1920s', 'the week’s theme'),
    ])
    expect(groups.map((g) => [g.item?.id, g.resources.map((r) => r.id)])).toEqual([
      ['stravinsky', ['b', 'c']],
      ['tippett', ['d']],
      ['britten', ['a']],
      [undefined, ['e']],
    ])
  })

  it('never places a link by the composer alone when the week has two of their works', () => {
    const [g] = resourcesByWork(items, [res('x', 'Bach in Leipzig: the coffee-house concerts')])
    expect(g.item).toBeUndefined()
  })
})
