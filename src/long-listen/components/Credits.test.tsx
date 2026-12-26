// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { PerformerLine, albumFacts, creditRows, programmeCreditRows } from './Credits'
import { Traits, traitsOf } from './Traits'

afterEach(cleanup)

describe('a stand-in’s performers', () => {
  // The curator filled orchestra and ensemble both with the Berlin Philharmonic (29 October 2026).
  it('names an orchestra once when the ensemble is the same band', () => {
    const r = { orchestra: 'Berlin Philharmonic', ensemble: 'Berliner Philharmoniker', conductor: 'Jonathan Nott', soloists: [] }
    expect(programmeCreditRows(r)).toEqual([['Berlin Philharmonic', ''], ['Jonathan Nott', 'conductor']])
    expect(creditRows(r).map(([role]) => role)).toEqual(['conductor', 'orchestra'])
  })

  it('keeps an ensemble that is another group', () => {
    const r = { orchestra: 'London Symphony Orchestra', ensemble: 'Monteverdi Choir', soloists: [] }
    expect(programmeCreditRows(r).map(([name]) => name)).toEqual(['London Symphony Orchestra', 'Monteverdi Choir'])
  })
})

describe('the playing', () => {
  it('sets a few words as tags', () => {
    const { container } = render(<Traits label="The playing" words="warm, expansive" />)
    expect([...container.querySelectorAll('span')].map((n) => n.textContent)).toEqual(['The playing', 'warm', 'expansive'])
  })

  it('takes a sentence’s short opening words as its tags, and leaves the rest', () => {
    const words = 'Warm, velvety and fluid; a rich blended orchestral sound in which the transitions glow'
    const { container } = render(<Traits label="The playing" words={words} />)
    expect([...container.querySelectorAll('span')].map((n) => n.textContent)).toEqual(['The playing', 'warm', 'velvety and fluid'])
    expect(traitsOf('rich, deep-piled and luminous, with the Berliners’ string sound blooming slowly').tags).toEqual(['rich', 'deep-piled and luminous'])
  })

  it('says a sentence with no short opening as written', () => {
    const words = 'a rich blended orchestral sound in which the transitions glow'
    const { container } = render(<Traits label="The playing" words={words} />)
    expect(container.querySelector('em')?.textContent).toBe(words)
  })
})

describe('a soloist who directs (December 2026)', () => {
  it('is named once, the conductor as the soloist’s second role', async () => {
    const { creditRows, programmeCreditRows, performerLine } = await import('./Credits')
    const { creditLine } = await import('../domain/identity')
    const pinnock = { conductor: 'Trevor Pinnock', orchestra: undefined, ensemble: 'The English Concert', soloists: [{ name: 'Trevor Pinnock', instrument: 'harpsichord' }] }
    expect(creditRows(pinnock)).toEqual([['harpsichord and director', 'Trevor Pinnock'], ['ensemble', 'The English Concert']])
    expect(programmeCreditRows(pinnock)).toEqual([['Trevor Pinnock', 'harpsichord and director'], ['The English Concert', '']])
    expect(performerLine(pinnock)).toBe('Trevor Pinnock · The English Concert')
    expect(creditLine(pinnock)).toBe('Trevor Pinnock · The English Concert')
    // A conductor who isn't the soloist is still the conductor.
    expect(creditRows({ conductor: 'Claudio Abbado', soloists: [{ name: 'Gidon Kremer', instrument: 'violin' }] })[0]).toEqual(['conductor', 'Claudio Abbado'])
  })
})

describe('albumFacts', () => {
  it('says the year once when the ℗ line opens with it', () => {
    expect(albumFacts("c. 17'", '1982', '1982 Decca Music Group Limited')).toBe("c. 17' · ℗ 1982 Decca Music Group Limited")
  })
  it('keeps the release year when the ℗ line differs or is missing', () => {
    expect(albumFacts(undefined, '1996', '1990 EMI Records Ltd')).toBe('released 1996 · ℗ 1990 EMI Records Ltd')
    expect(albumFacts("c. 30'", '2001', undefined)).toBe("c. 30' · released 2001")
  })
})

describe('Listen along’s shorter line', () => {
  it('names the conductor without the word, while the programme keeps it', () => {
    const r = { conductor: 'Neville Marriner', orchestra: 'Academy of St Martin in the Fields', soloists: [] }
    const short = render(<PerformerLine r={r} roles bareConductor />)
    expect(short.container.textContent).toBe('Academy of St Martin in the Fields · Neville Marriner')
    cleanup()
    const full = render(<PerformerLine r={r} roles />)
    expect(full.container.textContent).toBe('Academy of St Martin in the Fields · Neville Marriner conductor')
    cleanup()
  })
})

describe('a performer who is also the band', () => {
  it('is named once', () => {
    const frahm = { orchestra: 'Nils Frahm', soloists: [{ name: 'Nils Frahm', instrument: 'piano' }] }
    expect(programmeCreditRows(frahm)).toEqual([['Nils Frahm', 'piano']])
    expect(creditRows({ ...frahm, ensemble: 'Nils Frahm', orchestra: undefined })).toEqual([['piano soloist', 'Nils Frahm']])
  })
})

describe('the ℗ line, short', () => {
  it('keeps the year and the label, drops the company', async () => {
    const { shortPhonographic } = await import('./Credits')
    expect(shortPhonographic('1994 Universal International Music B.V.')).toBe('℗ 1994 Universal')
    expect(shortPhonographic('2011 Erased Tapes Records Ltd.')).toBe('℗ 2011 Erased Tapes')
    expect(shortPhonographic('℗ 1995 Deutsche Grammophon GmbH, Berlin')).toBe('℗ 1995 Deutsche Grammophon')
    expect(shortPhonographic('2003 Hänssler Classic GmbH')).toBe('℗ 2003 Hänssler Classic')
    expect(shortPhonographic('2019 Some Small Label Records')).toBe('℗ 2019 Some Small Label')
    expect(shortPhonographic(undefined)).toBeUndefined()
  })
})

describe('the composer, not named again as the one who plays', () => {
  it('leaves the composer out of a line of names, and keeps whoever else plays', async () => {
    const { performerLine } = await import('./Credits')
    expect(performerLine({ soloists: [], orchestra: 'Nils Frahm' }, ' · ', 'Nils Frahm')).toBe('')
    expect(performerLine({ soloists: [{ name: 'Alice Sara Ott' }], orchestra: 'Ólafur Arnalds' }, ', ', 'Ólafur Arnalds')).toBe('Alice Sara Ott')
    expect(performerLine({ soloists: [], conductor: 'Neville Marriner', orchestra: 'Academy of St Martin in the Fields' }, ' · ', 'Edward Elgar')).toBe('Neville Marriner · Academy of St Martin in the Fields')
  })

  it('keeps a role that says something beside others, and drops the composer alone or as a bare soloist (26 December 2026)', async () => {
    const { programmeCreditRows, creditRows } = await import('./Credits')
    expect(programmeCreditRows({ soloists: [], orchestra: 'Max Richter' }, 'Max Richter')).toEqual([])
    // An album of their own: the composer alone at the piano is not named again.
    expect(programmeCreditRows({ soloists: [{ name: 'Nils Frahm', instrument: 'piano' }] }, 'Nils Frahm')).toEqual([])
    expect(creditRows({ soloists: [{ name: 'Ólafur Arnalds', instrument: 'piano' }] }, 'Ólafur Arnalds')).toEqual([])
    // A bare "soloist" says nothing; the composer at the piano with an orchestra still does.
    expect(programmeCreditRows({ soloists: [{ name: 'Ólafur Arnalds' }], orchestra: 'Iceland Symphony Orchestra' }, 'Ólafur Arnalds')).toEqual([['Iceland Symphony Orchestra', '']])
    expect(programmeCreditRows({ soloists: [{ name: 'Sergei Rachmaninoff', instrument: 'piano' }], orchestra: 'Philadelphia Orchestra' }, 'Sergei Rachmaninoff'))
      .toEqual([['Sergei Rachmaninoff', 'piano'], ['Philadelphia Orchestra', '']])
    expect(programmeCreditRows({ soloists: [], conductor: 'Ennio Morricone', orchestra: 'Unione Musicisti di Roma' }, 'Ennio Morricone')).toEqual([['Unione Musicisti di Roma', ''], ['Ennio Morricone', 'conductor']])
  })
})
