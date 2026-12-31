import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { compare, FILE, fromBooker, fromHugo, fromWikipedia, written } from './check-prizes.mjs'

describe('the prize lists', () => {
  it('reads the Booker’s page, with two winners in one year and a translator', () => {
    const page = (...xs) => xs.map((x) => `<p>${x}</p>`).join('')
    expect(fromBooker(page('1992', 'Winners:', 'The English Patient', 'by', 'Michael Ondaatje', '(Bloomsbury)', 'and', 'Sacred Hunger', 'by', 'Barry Unsworth', '(Hamish Hamilton)', 'Shortlist:', 'Black Dogs', 'by', 'Ian McEwan', '(Jonathan Cape)'))).toEqual([
      { year: 1992, title: 'The English Patient', author: 'Michael Ondaatje' }, { year: 1992, title: 'Sacred Hunger', author: 'Barry Unsworth' },
    ])
    expect(fromBooker(page('2018', 'Winner:', 'Flights', 'by', 'Olga Tokarczuk', ', translated from Polish by', 'Jennifer Croft', '(Fitzcarraldo)', 'Shortlist:'))).toEqual([{ year: 2018, title: 'Flights', author: 'Olga Tokarczuk' }])
  })
  it('reads a year of the Hugos, ties too, and only what is marked as the winner', () => {
    const html = '<title>2010 Hugo Awards | The Hugo Award</title><ul><li>menu</li></ul><p><strong>Best Novel</strong></p><ul><li class="winner"><em>The City &amp; The City</em>, China Miéville (Del Rey) (tie)</li><li class="winner"><em>The Windup Girl</em> by Paolo Bacigalupi [Night Shade] (tie)</li><li><em>Wake</em>, Robert J. Sawyer (Ace)</li></ul>'
    expect(fromHugo(html)).toEqual([{ year: 2010, title: 'The City & The City', author: 'China Miéville' }, { year: 2010, title: 'The Windup Girl', author: 'Paolo Bacigalupi' }])
  })
  it('reads the Pulitzer’s table, where two winners share the cell of their year', () => {
    const text = "{|\n|- style=x\n! rowspan=\"3\" scope=\"row\"|[[2022 in literature|2023]]\n|[[Barbara Kingsolver]]\n|'''''[[Demon Copperhead]]'''''{{efn|x}}\n|- style=x\n|[[Hernan Diaz (writer)|Hernan Diaz]]\n|'''''[[Trust (novel)|Trust]]'''''\n|-\n|[[Vauhini Vara]]\n|''[[The Immortal King Rao]]''\n"
    expect(fromWikipedia(text)).toEqual([{ year: 2023, title: 'Demon Copperhead', author: 'Barbara Kingsolver' }, { year: 2023, title: 'Trust', author: 'Hernan Diaz' }])
  })
  it('tells a new winner from an old one that no longer agrees', () => {
    const ours = [{ year: 2024, title: 'Orbital', author: 'Samantha Harvey' }, { year: 2025, title: 'Flesh', author: 'David Szalay' }]
    const c = compare(ours, [{ year: 2024, title: 'Orbital', author: 'Samantha Harvey' }, { year: 2025, title: 'Another', author: 'Some One' }, { year: 2026, title: 'A New One', author: 'New Name' }])
    expect(c.fresh.map((x) => x.title)).toEqual(['A New One'])
    expect(c.other.map((x) => x.title)).toEqual(['Another'])
    expect(c.unconfirmed.map((x) => x.title)).toEqual(['Flesh'])
  })
  it('writes a new one at the end of its own prize, and the day', () => {
    const s = written(readFileSync(FILE, 'utf8'), { international: [{ year: 2099, title: "Nobody's Book", author: 'New Name' }] }, '2099-05-20')
    expect(s).toContain("PRIZES_READ_ON = '2099-05-20'")
    const at = s.indexOf("[2099, 'Nobody’s Book', 'New Name'],")
    expect(at).toBeGreaterThan(s.indexOf("id: 'international'"))
    expect(at).toBeLessThan(s.indexOf("id: 'pulitzer'"))
  })
})
