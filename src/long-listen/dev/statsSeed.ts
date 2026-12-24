import type { StatsInput } from '../domain/stats'
import type { Feedback, ListeningEvent, OptionMood, Programme, ProgrammeItem, ProgrammeOption, Reaction, Recording, WeekRecord, Work } from '../domain/types'
import { addWeeks } from '../domain/season'
import { weekFromKey } from '../domain/week'

/**
 * DEVELOPMENT AND TESTS ONLY — an invented journey of ten weeks for the stats page (domain/stats.test.ts, and to
 * look at the page by hand). The works are real; who listened to what, when, and what was said of it, is made up.
 */
type Row = [composer: string, title: string, composed: string, form: string, minutes: number, conductor: string, orchestra: string, character: string]
const HALL: Row[] = [
  ['Claude Debussy', 'La mer', '1903–05', 'symphonic sketches', 24, 'Pierre Boulez', 'The Cleveland Orchestra', 'transparent'],
  ['Maurice Ravel', 'Daphnis et Chloé', '1909–12', 'ballet', 55, 'Pierre Monteux', 'London Symphony Orchestra', 'warm'],
  ['Lili Boulanger', 'D’un matin de printemps', '1918', 'orchestral piece', 5, 'Yan Pascal Tortelier', 'BBC Philharmonic', 'luminous'],
  ['Jean Sibelius', 'Symphony No. 5', '1915–19', 'symphony', 31, 'Herbert von Karajan', 'Berliner Philharmoniker', 'spacious'],
  ['Jean Sibelius', 'Tapiola', '1926', 'tone poem', 18, 'Herbert von Karajan', 'Berliner Philharmoniker', 'spacious'],
  ['Carl Nielsen', 'Symphony No. 4, “The Inextinguishable”', '1914–16', 'symphony', 36, 'Herbert Blomstedt', 'San Francisco Symphony', 'urgent'],
  ['Béla Bartók', 'Concerto for Orchestra', '1943', 'concerto for orchestra', 38, 'Pierre Boulez', 'Chicago Symphony Orchestra', 'transparent'],
  ['Béla Bartók', 'The Miraculous Mandarin', '1918–24', 'ballet', 31, 'Pierre Boulez', 'Chicago Symphony Orchestra', 'violent'],
  ['Igor Stravinsky', 'The Rite of Spring', '1911–13', 'ballet', 33, 'Pierre Boulez', 'The Cleveland Orchestra', 'violent'],
  ['Joseph Haydn', 'Symphony No. 104', '1795', 'symphony', 28, 'Nikolaus Harnoncourt', 'Concentus Musicus Wien', 'dry'],
  ['Wolfgang Amadeus Mozart', 'Symphony No. 41', '1788', 'symphony', 34, 'Nikolaus Harnoncourt', 'Concentus Musicus Wien', 'dry'],
  ['Ludwig van Beethoven', 'Symphony No. 7', '1811–12', 'symphony', 38, 'Carlos Kleiber', 'Wiener Philharmoniker', 'driven'],
  ['Johannes Brahms', 'Symphony No. 4', '1884–85', 'symphony', 40, 'Carlos Kleiber', 'Wiener Philharmoniker', 'driven'],
  ['Antonín Dvořák', 'Symphony No. 7', '1884–85', 'symphony', 37, 'István Kertész', 'London Symphony Orchestra', 'warm'],
  ['Anton Bruckner', 'Symphony No. 8', '1884–90', 'symphony', 80, 'Günter Wand', 'Berliner Philharmoniker', 'monumental'],
  ['Gustav Mahler', 'Symphony No. 3', '1893–96', 'symphony', 97, 'Claudio Abbado', 'Berliner Philharmoniker', 'monumental'],
  ['Alban Berg', 'Three Pieces for Orchestra', '1914–15', 'orchestral pieces', 20, 'Pierre Boulez', 'Chicago Symphony Orchestra', 'dense'],
  ['György Ligeti', 'Atmosphères', '1961', 'orchestral piece', 9, 'Claudio Abbado', 'Wiener Philharmoniker', 'luminous'],
  ['Henri Dutilleux', 'Métaboles', '1964', 'concerto for orchestra', 17, 'Yan Pascal Tortelier', 'BBC Philharmonic', 'luminous'],
  ['Witold Lutosławski', 'Symphony No. 3', '1983', 'symphony', 31, 'Esa-Pekka Salonen', 'Los Angeles Philharmonic', 'dense'],
  ['Kaija Saariaho', 'Orion', '2002', 'orchestral piece', 22, 'Jukka-Pekka Saraste', 'Finnish Radio Symphony Orchestra', 'luminous'],
  ['George Enescu', 'Orchestral Suite No. 1', '1903', 'suite', 27, 'Lawrence Foster', 'Orchestre Philharmonique de Monte-Carlo', 'warm'],
  ['Ottorino Respighi', 'Pines of Rome', '1924', 'symphonic poem', 22, 'Fritz Reiner', 'Chicago Symphony Orchestra', 'bright'],
  ['Modest Mussorgsky', 'Pictures at an Exhibition', '1874', 'suite', 34, 'Fritz Reiner', 'Chicago Symphony Orchestra', 'bright'],
  ['Hector Berlioz', 'Symphonie fantastique', '1830', 'symphony', 52, 'Colin Davis', 'Royal Concertgebouw Orchestra', 'driven'],
  ['Felix Mendelssohn', 'The Hebrides', '1830', 'overture', 10, 'Claudio Abbado', 'London Symphony Orchestra', 'bright'],
  ['Edward Elgar', 'Enigma Variations', '1898–99', 'variations', 30, 'Pierre Monteux', 'London Symphony Orchestra', 'warm'],
  ['Leoš Janáček', 'Sinfonietta', '1926', 'sinfonietta', 23, 'Charles Mackerras', 'Wiener Philharmoniker', 'bright'],
  ['Arvo Pärt', 'Cantus in memoriam Benjamin Britten', '1977', 'orchestral piece', 6, 'Neeme Järvi', 'Bournemouth Sinfonietta', 'spacious'],
  ['Einojuhani Rautavaara', 'Cantus Arcticus', '1972', 'concerto', 18, 'Leif Segerstam', 'Helsinki Philharmonic Orchestra', 'spacious'],
]
const SIDE: Row[] = [
  ['Nils Frahm', 'Felt', '2011', 'album', 45, '', '', 'intimate'], ['Max Richter', 'The Blue Notebooks', '2004', 'album', 41, '', '', 'intimate'],
  ['Max Richter', 'Sleep', '2015', 'album', 504, '', '', 'slow'], ['Ólafur Arnalds', 're:member', '2018', 'album', 46, '', '', 'bright'],
  ['Hauschka', 'Abandoned City', '2014', 'album', 43, '', '', 'restless'], ['Jóhann Jóhannsson', 'IBM 1401, A User’s Manual', '2006', 'album', 42, '', '', 'slow'],
  ['Brian Eno', 'Music for Airports', '1978', 'album', 48, '', '', 'slow'], ['Hildur Guðnadóttir', 'Chernobyl', '2019', 'film score', 39, '', '', 'dark'],
  ['Philip Glass', 'Glassworks', '1981', 'album', 39, '', '', 'restless'], ['Nils Frahm', 'Spaces', '2013', 'album', 76, '', '', 'bright'],
  ['Stars of the Lid', 'And Their Refinement of the Decline', '2007', 'album', 121, '', '', 'slow'], ['Ryuichi Sakamoto', 'async', '2017', 'album', 61, '', '', 'dark'],
]
const NOTES: Record<number, string> = {
  0: 'The brass near the end, and the colour before it.', 3: 'The horns, swinging. The brass at the close stopped me.', 4: 'The stillness after the storm.', 13: 'Darker than I expected, and the strings sing.',
  18: 'The colour of the strings in the last pages.', 9: 'Too long for what it says.', 16: 'Hard to follow after a day of meetings.',
}
/** What came of the n-th work: heard and how it landed, begun, skipped, left. */
const FATE: ('loved' | 'liked' | 'interesting' | 'not-for-me' | 'too-difficult' | 'silent' | 'begun' | 'skipped' | 'startSkip' | 'left')[] = [
  'loved', 'liked', 'left', 'loved', 'loved', 'liked', 'liked', 'startSkip', 'interesting', 'not-for-me', 'skipped', 'liked', 'silent', 'loved', 'skipped',
  'skipped', 'too-difficult', 'liked', 'loved', 'startSkip', 'left', 'liked', 'silent', 'liked', 'left', 'liked', 'begun', 'silent', 'loved', 'left',
]

export function statsSeed(room: 'journal' | 'side' = 'journal', week = '2026-W52'): StatsInput {
  const rows = room === 'side' ? SIDE : HALL
  const per = 3
  const data: StatsInput = { works: [], recordings: [], programmes: [], comparisons: [], events: [], feedback: [], concerts: [], weeks: [], explorations: [], explanations: [], options: [] }
  const count = Math.ceil(rows.length / per)
  const first = addWeeks(week, 1 - count)
  let n = 0
  const id = (k: string) => `${k}-${++n}`
  for (let i = 0; i < count; i++) {
    // Every fourth programme is an evening asked for, in the week of the one before it.
    const evening = i % 4 === 3
    const weekKey = addWeeks(first, i)
    const monday = Date.parse(`${weekFromKey(weekKey).startsOn}T08:00:00Z`)
    const at = (day: number, hour = 19) => new Date(monday + day * 86_400_000 + (hour - 8) * 3_600_000).toISOString()
    const pid = `prog-${i}`
    const items = rows.slice(i * per, i * per + per).map(([composer, title, composed, form, minutes, conductor, orchestra, character], j): ProgrammeItem => {
      const k = i * per + j
      const album = room === 'side'
      data.works.push({ id: `w-${k}`, composerId: composer, title, composed, form } satisfies Work)
      data.recordings.push({
        id: `r-${k}`, workId: `w-${k}`, soloistIds: [], character: [character], verification: k % 5 === 4 ? 'not-found' : 'verified',
        ...(k % 5 === 4 ? {} : { spotify: { albumId: `a-${k}`, albumName: title, albumUri: '', artistNames: [composer], trackIds: [`t-${k}-1`, `t-${k}-2`], trackUris: [], confidence: 'strong', matchedAt: at(0), durationMs: minutes * 60_000, trackDurationsMs: [minutes * 30_000, minutes * 30_000] } }),
      } satisfies Recording)
      const said = (reaction?: Reaction, note?: string) => data.feedback.push({ id: id('fb'), at: at(j * 2, 21), target: { type: 'recording', id: `r-${k}` }, programmeId: pid, ...(reaction ? { reaction } : {}), ...(note ? { note } : {}) } satisfies Feedback)
      const event = (kind: ListeningEvent['kind'], hour: number, source: ListeningEvent['source'] = 'manual') => data.events.push({ id: id('ev'), at: at(j * 2, hour), kind, recordingId: `r-${k}`, workId: `w-${k}`, programmeId: pid, source })
      const fate = room === 'side' && title === 'Sleep' ? 'skipped' : FATE[k]
      if (fate === 'skipped') event('skipped', 20)
      else if (fate === 'startSkip') { event('listening', 19, 'app'); event('skipped', 20) }
      else if (fate === 'begun') event('listening', 19, 'app')
      else if (fate !== 'left') { event('play-started', 19, 'app'); event('heard', 20); if (fate !== 'silent') said(fate, NOTES[k]) }
      return {
        id: `i-${k}`, workId: `w-${k}`, recordingId: `r-${k}`, usualMinutes: minutes, why: '', whyThisRecording: '', listenFor: [],
        proposed: { composer, work: title, soloists: album ? [{ name: composer, instrument: 'piano' }] : [], ...(album ? { album: title } : { conductor, orchestra }) },
      }
    })
    const title = evening ? ['Something big after a long day', 'Quiet, nothing I know', 'An hour of strings'][Math.floor(i / 4)] : `${items[0].proposed.work} and what follows`
    data.programmes.push({
      id: pid, weekKey, optionId: `o-${i}-1`, themeId: `t-${i}`, explorationId: `x-${i}`, stage: 1, title, dek: '', introduction: '', whyNow: '', historicalPlace: '', howTheyRelate: '',
      ...(evening ? { sitting: { request: title, hours: 2 as const } } : {}), sections: items.map((item, j) => ({ id: `s-${j}`, role: 'start', heading: 'I', items: [item] })), comparisonIds: [], createdAt: at(0, 9), promptVersion: '', model: '',
    } satisfies Programme)
    const three = (['immersive', 'curious', 'adventurous'] as OptionMood[]).map((mood, j): ProgrammeOption => ({ id: `o-${i}-${j}`, weekKey, position: (j + 1) as 1 | 2 | 3, mood, title: `Direction ${j + 1}`, pitch: '', character: [], why: '', angle: '', status: j === i % 2 ? 'chosen' : 'open' }))
    data.options.push(...three)
    data.weeks.push({ weekKey, startsOn: weekFromKey(weekKey).startsOn, endsOn: weekFromKey(weekKey).endsOn, createdAt: at(0, 9), optionIds: three.map((o) => o.id), chosenOptionId: `o-${i}-${i % 2}`, programmeId: evening ? undefined : pid, setAsideProgrammeIds: [], promptVersion: '' } satisfies WeekRecord)
  }
  if (room === 'side') return data
  const later = (weeks: number, k: number) => data.events.push({ id: id('ev'), at: `${weekFromKey(addWeeks(first, weeks)).endsOn}T17:00:00.000Z`, kind: 'heard', recordingId: `r-${k}`, workId: `w-${k}`, source: 'manual' })
  later(5, 3)
  later(7, 2)
  data.feedback.push({ id: id('fb'), at: `${weekFromKey(first).startsOn}T12:00:00.000Z`, target: { type: 'work', id: 'w-10' }, known: true }, { id: id('fb'), at: `${weekFromKey(first).startsOn}T12:00:00.000Z`, target: { type: 'work', id: 'w-11' }, known: true })
  data.explanations.push({ id: 'prog-1:i-3:q_1', question: 'Why does the end of the Fifth have those silences between the chords?', heading: '', body: '', createdAt: `${weekFromKey(addWeeks(first, 1)).endsOn}T19:00:00.000Z`, promptVersion: '' })
  const on = (w: number, d = 4) => weekFromKey(addWeeks(first, w)).startsOn.slice(0, 8) + String(Number(weekFromKey(addWeeks(first, w)).startsOn.slice(8)) + (Number(weekFromKey(addWeeks(first, w)).startsOn.slice(8)) + d > 28 ? 0 : d)).padStart(2, '0')
  data.concerts.push(
    { id: 'c-1', venue: 'Ateneul Român', date: on(2), orchestra: 'Filarmonica George Enescu', conductor: 'Cristian Mandeal', soloists: [], works: [{ workId: 'w-3', composer: 'Jean Sibelius', title: 'Symphony No. 5' }, { workId: 'w-90', composer: 'Edvard Grieg', title: 'Piano Concerto' }], note: 'The last chords, live, are a different thing.', source: 'typed', createdAt: `${on(2)}T22:00:00.000Z` },
    { id: 'c-2', venue: 'Sala Radio', date: on(6), orchestra: 'Orchestra Națională Radio', conductor: 'Cristian Mandeal', soloists: [{ name: 'Alexandra Dariescu', instrument: 'piano' }], works: [{ workId: 'w-91', composer: 'Sergei Rachmaninoff', title: 'Symphonic Dances' }, { workId: 'w-23', composer: 'Modest Mussorgsky', title: 'Pictures at an Exhibition' }], source: 'typed', createdAt: `${on(6)}T22:00:00.000Z` },
  )
  data.works.push({ id: 'w-90', composerId: 'Edvard Grieg', title: 'Piano Concerto' }, { id: 'w-91', composerId: 'Sergei Rachmaninoff', title: 'Symphonic Dances' })
  return data
}
