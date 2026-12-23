import { describe, expect, it } from 'vitest'
import { titleOf } from './title.js'

const film = (title, over) => titleOf({ title, ...over }, 'movie')

// Every title here was on a venue's page on 2026-12-23.
describe('a title as people write it', () => {
  it.each([
    ['IT WAS JUST AN ACCIDENT / UN SIMPLU ACCIDENT', 'It Was Just an Accident', 'Un Simplu Accident', null],
    ['EL SER QUERIDO / PERSOANA IUBITĂ 15+', 'El Ser Querido', 'Persoana Iubită', '15+'],
    ["L'ILLUSION DE YAKUSHIMA / ILUZIA DIN YAKUSHIMA", "L'Illusion de Yakushima", 'Iluzia din Yakushima', null],
    ['MARCEL LE PÈRE NOËL ET LE PETIT LIVREUR DE PIZZAS', 'Marcel le Père Noël et le Petit Livreur de Pizzas', null, null],
    ['SOUDAIN: ALL OF A SUDDEN 12+', 'Soudain: All of a Sudden', null, '12+'],
    ['A torinói ló | The Turin Horse', 'A torinói ló', 'The Turin Horse', null],
    ['Kárhozat|Damnare', 'Kárhozat', 'Damnare', null],
    ['Prințesele vikinge 6++', 'Prințesele vikinge', null, '6+'],
    ['Coyote vs ACME A.G.', 'Coyote vs ACME', null, 'all'],
    ['4 luni, 3 săptămâni și 2 zile 15+', '4 luni, 3 săptămâni și 2 zile', null, '15+'],
    ['BEHEMOTH!', 'Behemoth!', null, null],
  ])('%s', (title, name, second, age) => expect(film(title)).toEqual({ name, second, age }))

  it('drops a day the show is on anyway, and its own venue, and no other day', () => {
    const on = (date) => ({ showings: [{ date }] })
    expect(film('Dune: Partea III - 23 Decembrie', on('2026-12-23')).name).toBe('Dune: Partea III')
    expect(film('Dune: Partea III - 23 Decembrie', on('2026-12-26')).name).toBe('Dune: Partea III - 23 Decembrie')
    expect(titleOf({ title: 'Jay-Jay Johanson | Control Club | 10.04.2027', venue: 'Control Club', ...on('2027-04-10') }).name).toBe('Jay-Jay Johanson')
  })

  it('leaves names alone: bands on one bill, a short name, a name in capitals inside a sentence', () => {
    expect(titleOf({ title: 'Dordeduh / Heiden' }, 'concert')).toEqual({ name: 'Dordeduh / Heiden', second: null, age: null })
    expect(titleOf({ title: 'COCK' }, 'play').name).toBe('COCK')
    expect(titleOf({ title: 'KATATONIA la Quantic' }, 'concert').name).toBe('KATATONIA la Quantic')
    expect(titleOf({ title: 'CHAPTER XX CU DJ' }).name).toBe('Chapter XX cu DJ')
    expect(titleOf({ title: 'Revelion 2027' }).name).toBe('Revelion 2027')
  })

  it('never comes out empty', () => {
    expect(film('12+').name).toBe('12+')
    expect(film('/').name).toBe('/')
  })
})
