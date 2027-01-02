import { clean, type Details, type Library, type Title, type Viewing } from '../domain'
import { addDays, dayKey } from '../lib/days'

/** An invented person with real films and series. What they watched, and when, is made up; years, running times and numbers of episodes are not. */
const FILMS: [title: string, year: number, minutes: number][] = [
  ['Paris, Texas', 1984, 145], ['Playtime', 1967, 124], ['Stalker', 1979, 162], ['In the Mood for Love', 2000, 99], ['Perfect Days', 2023, 124], ['Past Lives', 2023, 106], ['The Third Man', 1949, 104], ['Aftersun', 2022, 102], ['Ran', 1985, 162],
  ['Toni Erdmann', 2016, 162], ['Portrait of a Lady on Fire', 2019, 122], ['Spirited Away', 2001, 125], ['Drive My Car', 2021, 179], ['The Straight Story', 1999, 112], ['Heat', 1995, 170], ['Amélie', 2001, 122], ['Paterson', 2016, 118], ['12:08 East of Bucharest', 2006, 89],
]
/** Genres, countries, who made it, who is in it. */
const WHO: Record<string, [genres: string, countries: string, by: string, cast: string]> = {
  'Paris, Texas': ['Drama', 'West Germany|France', 'Wim Wenders', 'Harry Dean Stanton|Nastassja Kinski'], Playtime: ['Comedy', 'France', 'Jacques Tati', 'Jacques Tati|Barbara Dennek'],
  Stalker: ['Drama|Sci-Fi', 'Soviet Union', 'Andrei Tarkovsky', 'Alisa Freyndlikh|Aleksandr Kaydanovskiy'], 'In the Mood for Love': ['Drama|Romance', 'Hong Kong', 'Wong Kar-wai', 'Tony Leung Chiu-wai|Maggie Cheung'],
  'Perfect Days': ['Drama', 'Japan|Germany', 'Wim Wenders', 'Koji Yakusho|Tokio Emoto'], 'Past Lives': ['Drama|Romance', 'United States|South Korea', 'Celine Song', 'Greta Lee|Teo Yoo'],
  'The Third Man': ['Mystery|Thriller', 'United Kingdom', 'Carol Reed', 'Orson Welles|Joseph Cotten'], Aftersun: ['Drama', 'United Kingdom|United States', 'Charlotte Wells', 'Paul Mescal|Frankie Corio'],
  Ran: ['Drama|War', 'Japan|France', 'Akira Kurosawa', 'Tatsuya Nakadai|Mieko Harada'], 'Toni Erdmann': ['Comedy|Drama', 'Germany|Austria', 'Maren Ade', 'Sandra Hüller|Peter Simonischek'],
  'Portrait of a Lady on Fire': ['Drama|Romance', 'France', 'Céline Sciamma', 'Noémie Merlant|Adèle Haenel'], 'Spirited Away': ['Animation|Fantasy', 'Japan', 'Hayao Miyazaki', 'Rumi Hiiragi|Miyu Irino'],
  'Drive My Car': ['Drama', 'Japan', 'Ryusuke Hamaguchi', 'Hidetoshi Nishijima|Toko Miura'], 'The Straight Story': ['Drama', 'United States|France', 'David Lynch', 'Richard Farnsworth|Sissy Spacek'],
  Heat: ['Crime|Drama', 'United States', 'Michael Mann', 'Al Pacino|Robert De Niro'], Amélie: ['Comedy|Romance', 'France|Germany', 'Jean-Pierre Jeunet', 'Audrey Tautou|Mathieu Kassovitz'],
  Paterson: ['Comedy|Drama', 'United States|France', 'Jim Jarmusch', 'Adam Driver|Golshifteh Farahani'], '12:08 East of Bucharest': ['Comedy|Drama', 'Romania', 'Corneliu Porumboiu', 'Mircea Andreescu|Teodor Corban'],
  Chernobyl: ['Drama|History', 'United States|United Kingdom', 'Craig Mazin', 'Jared Harris|Stellan Skarsgård'], 'Band of Brothers': ['Drama|War', 'United States|United Kingdom', '', 'Damian Lewis|Ron Livingston'],
  Dark: ['Mystery|Sci-Fi', 'Germany', 'Baran bo Odar', 'Louis Hofmann|Lisa Vicari'], 'The Queen’s Gambit': ['Drama', 'United States', 'Scott Frank', 'Anya Taylor-Joy|Bill Camp'],
  'The Leftovers': ['Drama|Mystery', 'United States', 'Damon Lindelof', 'Justin Theroux|Carrie Coon'], 'Planet Earth II': ['Documentary', 'United Kingdom', '', 'David Attenborough'],
  Borgen: ['Drama', 'Denmark', 'Adam Price', 'Sidse Babett Knudsen|Birgitte Hjort Sørensen'], 'Derry Girls': ['Comedy', 'United Kingdom', 'Lisa McGee', 'Saoirse-Monica Jackson|Nicola Coughlan'],
  Koyaanisqatsi: ['Documentary|Music', 'United States', 'Godfrey Reggio', ''], 'Bicycle Thieves': ['Drama', 'Italy', 'Vittorio De Sica', 'Lamberto Maggiorani|Enzo Staiola'], 'The Lives of Others': ['Drama|Thriller', 'Germany|France', 'Florian Henckel von Donnersmarck', 'Ulrich Mühe|Martina Gedeck'],
}
const detailsOf = (title: string, on: string, seasons?: number[]): Details => {
  const [genres, countries, by, cast] = WHO[title].map((s) => s.split('|').filter(Boolean))
  return clean({ on, genres, countries, ...(by.length ? { [seasons ? 'writers' : 'by']: by } : {}), cast: cast.length ? cast : undefined, seasons })
}
const id = (title: string) => `demo-${title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-')}`
type Run = { title: string; year: number; minutes: number; aired: number; /** Episodes in each season. */ seasons: number[]; /** Days ago it began. */ from: number; /** How many watched, and how many an evening. */ n: number; each: number; /** Days between evenings. */ every: number; skip?: number[]; over?: Partial<Title> }
const SERIES: Run[] = [
  { title: 'Chernobyl', year: 2019, minutes: 65, aired: 5, seasons: [5], from: 402, n: 5, each: 1, every: 2 },
  { title: 'Band of Brothers', year: 2001, minutes: 60, aired: 10, seasons: [10], from: 350, n: 10, each: 2, every: 3 },
  { title: 'Dark', year: 2017, minutes: 53, aired: 26, seasons: [10, 8, 8], from: 288, n: 26, each: 2, every: 2, skip: [13, 14] },
  { title: 'The Queen’s Gambit', year: 2020, minutes: 56, aired: 7, seasons: [7], from: 205, n: 7, each: 3, every: 1 },
  { title: 'The Leftovers', year: 2014, minutes: 56, aired: 28, seasons: [10, 10, 8], from: 166, n: 9, each: 1, every: 4 },
  { title: 'Planet Earth II', year: 2016, minutes: 58, aired: 6, seasons: [6], from: 120, n: 3, each: 1, every: 7, over: { mine: { says: 'watching', note: 'One each Sunday, with the children.' } } },
  { title: 'Borgen', year: 2010, minutes: 58, aired: 38, seasons: [10, 10, 10, 8], from: 46, n: 17, each: 1, every: 2, skip: [6] },
  { title: 'Derry Girls', year: 2018, minutes: 23, aired: 19, seasons: [6, 6, 7], from: 9, n: 8, each: 2, every: 2 },
]
/** A few evenings a month, never quite alike, the same each time it is made. */
const WHEN = [3, 17, 24, 41, 58, 63, 88, 101, 130, 139, 171, 196, 214, 236, 262, 301, 338]
export function buildDemo(now: Date): Library {
  const today = dayKey(now)
  const ago = (n: number) => addDays(today, -n)
  const at = (day: string, hour: number, minute: number) => { const d = new Date(`${day}T12:00:00`); d.setHours(hour, minute); return `${d.toISOString().slice(0, 16)}:00.000Z` }
  const titles: Title[] = []
  const viewings: Viewing[] = []
  let n = 0
  const saw = (v: Omit<Viewing, 'id' | 'by'> & { by?: Viewing['by'] }) => { n += 1; viewings.push(clean({ id: `demo-${n}`, by: 'trakt' as const, ...v })) }
  FILMS.forEach(([title, year, minutes], i) => {
    const t: Title = { id: id(title), kind: 'film', title, year, minutes, mine: {} }
    if (i === 16) { titles.push({ ...t, left: { percent: 38, at: at(ago(29), 23, 10) } }); return }
    if (i === 17) { titles.push({ ...t, stremio: { on: today, library: true, added: ago(6) } }); return }
    titles.push(i === 4 ? { ...t, mine: { note: 'The song over the last shot. Watch it again in spring.' } } : t)
    const cinema = [5, 7, 12].includes(i)
    saw({ title: t.id, at: cinema ? ago(WHEN[i]) : at(ago(WHEN[i]), 20 + (i % 4), (i * 13) % 60), where: cinema ? (i === 12 ? 'Open-air cinema' : 'Cinema Aurora') : undefined, by: cinema ? 'hand' : 'trakt' })
  })
  saw({ title: id('In the Mood for Love'), at: at(ago(12), 22, 5) })
  for (const s of SERIES) {
    titles.push({ id: id(s.title), kind: 'series', title: s.title, year: s.year, minutes: s.minutes, aired: s.aired, mine: {}, ...s.over })
    const eps = s.seasons.flatMap((count, i) => Array.from({ length: count }, (_, e) => [i + 1, e + 1] as const))
    for (let i = 0; i < s.n; i++) {
      if (s.skip?.includes(i)) continue
      const day = Math.floor(i / s.each)
      saw({ title: id(s.title), season: eps[i][0], episode: eps[i][1], at: at(ago(Math.max(0, s.from - day * s.every)), 20 + (i % s.each), 15 + (i * 7) % 40) })
    }
  }
  const film = (title: string, year: number, minutes: number, over: Partial<Title>): Title => ({ id: id(title), kind: 'film', title, year, minutes, mine: {}, ...over })
  titles.push(film('Koyaanisqatsi', 1982, 86, { left: { percent: 22, at: at(ago(75), 23, 40) }, mine: { says: 'dropped' } }), film('Bicycle Thieves', 1948, 89, { stremio: { on: today, library: true, added: ago(31) } }), film('The Lives of Others', 2006, 137, { stremio: { on: today, library: true, added: ago(18) } }))
  const seasonsOf = new Map(SERIES.map((s) => [s.title, s.seasons]))
  return { titles: titles.map((t) => ({ ...t, details: detailsOf(t.title, today, seasonsOf.get(t.title)) })), viewings: viewings.filter((v) => v.at.slice(0, 10) <= today || v.at <= now.toISOString()) }
}
