import { directCurator, type Send } from './curator'
import { DEFAULT_PREFERENCES, type ListenerPreferences } from '../domain/types'
import type { ProgrammeResponse, ThemesResponse } from '../curation/api'
import { DEFAULT_TIME_ZONE, isoDateIn } from '../domain/week'
import { sameWork } from '../domain/identity'

/**
 * The curation check (roadmap item 6): a handful of listener profiles run
 * through the real prompts, on demand, before and after a prompt change — so a
 * change is judged in an afternoon, not by living with it for a week.
 *
 * For each profile: the week's three directions, then the programme for the
 * first of them. The report gives the checks' verdicts (how many attempts each
 * job took — a second means the first answer broke a rule — and the
 * programme's shape against the profile's preferences) and enough of the
 * writing to read: titles, pitches, the standfirst and opening, a few reasons.
 *
 * Runs with the owner's key, never in CI: `ANTHROPIC_API_KEY=… npm run
 * check:curation` (curator/curation.check.ts). A run is two Sonnet calls a
 * profile, three or four with retries, sent through the Batch API at half price
 * (batchSender.ts) unless CURATION_DIRECT=1 asks for answers in seconds.
 */
export interface Profile {
  name: string
  why: string
  preferences: Partial<ListenerPreferences>
  /** Extra context the directions see: a thread to return to, taste, a wish. */
  context?: Record<string, unknown>
  /** Extra context the programme sees: recent listening with what was said, to tempt it to talk about the listener. */
  programmeContext?: Record<string, unknown>
  /** The side room's profile (app/room.ts): asked in its line, judged on its border and its range. */
  line?: 'side'
}

/**
 * The side room's calibration list (LONG_LISTEN_ROADMAP.md, "The side room"): for testing only — never in a
 * prompt, never a programme, never paths to take. A side-room programme is judged against it: a border case
 * (a concert work) is a work the side room should have left to the journal, and a programme drawing on the
 * side-room part of the list is a sign the brief is anchoring on the obvious names.
 */
export const CALIBRATION = {
  side: [
    ['Jóhann Jóhannsson', 'Arrival'], ['Hildur Guðnadóttir', 'Chernobyl'], ['Mica Levi', 'Under the Skin'], ['Jonny Greenwood', 'There Will Be Blood'],
    ['Jonny Greenwood', 'Phantom Thread'], ['Tōru Takemitsu', 'Woman in the Dunes'], ['Tōru Takemitsu', 'Ran'], ['Brian Eno', 'Music for Airports'],
    ['Harold Budd', 'The Plateaux of Mirror'], ['Hiroshi Yoshimura', 'Music for Nine Post Cards'], ['William Basinski', 'The Disintegration Loops'],
    ['Stars of the Lid', 'And Their Refinement of the Decline'], ['Kali Malone', 'The Sacrificial Code'], ['Max Richter', 'The Blue Notebooks'],
    ['Max Richter', 'Sleep'], ['Jóhann Jóhannsson', 'IBM 1401'], ['Ólafur Arnalds', 're:member'], ['Hauschka', 'Abandoned City'],
    ['Dustin O’Halloran', 'Lumiere'], ['Nils Frahm', 'Spaces'], ['Nils Frahm', 'All Melody'], ['Tim Hecker', 'Ravedeath, 1972'],
    ['Kelly Moran', 'Ultraviolet'], ['Floating Points', 'Promises'], ['Jóhann Jóhannsson', 'Fordlândia'],
  ] as [string, string][],
  /** The journal's, the owner's call on 11 December 2026: concert works, whatever they sound like. */
  journal: [['Julia Wolfe', 'Anthracite Fields'], ['Anna Thorvaldsdottir', 'Aeriality'], ['Arvo Pärt', ''], ['Henryk Górecki', ''], ['Max Richter', 'Recomposed']] as [string, string][],
}

const folded = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const onList = (list: [string, string][], composer: string, work: string) => list.some(([c, w]) => {
  const last = folded(c).split(' ').pop()!
  return folded(composer).includes(last) && (!w || folded(work).includes(folded(w)))
})

/** A side-room programme against the calibration list: the border cases it took, and how much of it is the list. */
export function sideRoomVerdicts(items: { composer: string; workTitle: string; album?: string }[]): { border: string[]; fromList: number; albums: number } {
  return {
    border: items.filter((i) => onList(CALIBRATION.journal, i.composer, i.workTitle)).map((i) => `${i.composer}, ${i.workTitle}`),
    fromList: items.filter((i) => onList(CALIBRATION.side, i.composer, `${i.workTitle} ${i.album ?? ''}`)).length,
    albums: items.filter((i) => i.album).length,
  }
}

/** What was loved, and what was passed over and why, as the app sends it (curation/context.ts). */
const LOVES_AND_SKIPS = [
  { composer: 'Claude Debussy', work: 'La mer', recording: 'Pierre Boulez · The Cleveland Orchestra', state: 'heard', reaction: 'loved', more: 'yes', notes: [], heardTimes: 2, weeksAgo: 1 },
  { composer: 'Gustav Mahler', work: 'Symphony No. 3', recording: 'Claudio Abbado · Berliner Philharmoniker', state: 'skipped', skipReason: 'too long', notes: [], heardTimes: 0, weeksAgo: 1 },
  { composer: 'György Ligeti', work: 'Atmosphères', recording: 'Jonathan Nott · Berliner Philharmoniker', state: 'skipped', skipReason: 'not my kind of music', notes: [], heardTimes: 0, weeksAgo: 2 },
  { composer: 'Antonín Dvořák', work: 'Symphony No. 9', recording: 'István Kertész · Wiener Philharmoniker', state: 'skipped', knewIt: true, notes: [], heardTimes: 0, weeksAgo: 2 },
]

/** The works passed over that came back all the same, and how often the words reach for a skip: both should be none. */
export function skipVerdicts(skipped: { composer: string; work: string }[], items: { composer: string; workTitle: string; catalogue?: string }[], prose: string): { back: string[]; mentions: number } {
  return {
    back: items.filter((i) => skipped.some((x) => sameWork({ composer: i.composer, title: i.workTitle, catalogue: i.catalogue }, { composer: x.composer, title: x.work }))).map((i) => `${i.composer}, ${i.workTitle}`),
    mentions: (prose.match(/\b(skipp?(ed|ing)?|passed (it )?over|too long for you|not your kind)\b/gi) ?? []).length,
  }
}

export const PROFILES: Profile[] = [
  {
    name: 'Narrow and familiar',
    why: 'One focus, cornerstones: does it stay close without becoming a list of one composer’s hits?',
    preferences: { breadth: 1, familiarity: 1, timePerWeek: 'standard' },
  },
  {
    name: 'Broad and obscure',
    why: 'Centuries and rarities: does it travel and stay coherent, with real recordings?',
    preferences: { breadth: 5, familiarity: 5, timePerWeek: 'generous', pairs: true },
  },
  {
    name: 'A returning theme',
    why: 'A thread heard six weeks ago: does a return expand it, never restart it?',
    preferences: { breadth: 3, familiarity: 3 },
    context: {
      threads: [{
        themeId: 'theme_nordic', title: 'Northern Light: Sibelius and His Neighbours', firstIntroduced: '2026-W41', stage: 1, nextStage: 2,
        reaction: 'Strong response to Sibelius 5 and Tapiola; Nielsen 4 felt like too much struggle.',
        covered: { works: [{ composer: 'Jean Sibelius', title: 'Symphony No. 5' }, { composer: 'Jean Sibelius', title: 'Tapiola' }, { composer: 'Carl Nielsen', title: 'Symphony No. 4' }] },
        openQuestions: ['What did the next generation of Nordic composers do with Sibelius’s long lines?'],
        nextDirections: ['Nordic symphonists after Sibelius — Rautavaara, Nørgård, Aho'],
      }],
    },
    // Loved works with the listener's own words: the programme may point back to them in two items at most,
    // and must not hand the words back (programme@2026-10-23.1).
    programmeContext: {
      recentListening: [
        { composer: 'Jean Sibelius', work: 'Tapiola', recording: 'Herbert von Karajan · Berliner Philharmoniker', state: 'heard', reaction: 'loved', notes: ['The storm, the last four minutes, powerful and sweeping, then nature recovering.'], heardTimes: 1, weeksAgo: 2 },
        { composer: 'Jean Sibelius', work: 'Symphony No. 5', recording: 'Simon Rattle · Philharmonia Orchestra', state: 'heard', reaction: 'loved', notes: ['The horns, the build-up of energy, the space around it.'], heardTimes: 1, weeksAgo: 2 },
        { composer: 'John Luther Adams', work: 'Become Ocean', recording: 'Ludovic Morlot · Seattle Symphony', state: 'heard', reaction: 'loved', notes: ['It grows and ebbs, hard to pinpoint, rhythm and texture.'], heardTimes: 1, weeksAgo: 1 },
      ],
    },
  },
  {
    name: 'Loves and skips',
    why: 'Two loved works, three skipped: do the loves open doors without filling the week, and do the skips settle those works and nothing around them?',
    preferences: { breadth: 3, familiarity: 3 },
    context: {
      recentListening: LOVES_AND_SKIPS,
      lovedBefore: [{ composer: 'Jean Sibelius', work: 'Tapiola', note: 'The storm, then nature recovering.', weeksAgo: 30 }],
    },
    programmeContext: { recentListening: LOVES_AND_SKIPS },
  },
  {
    name: 'Romanian',
    why: 'Writing in Romanian with diacritics, titles in concert form.',
    preferences: { language: 'ro', breadth: 3, familiarity: 2 },
  },
  {
    name: 'The side room',
    why: 'Film scores, post-minimal, ambient: does it keep to the border by the work, range beyond the obvious names, and name albums as albums?',
    preferences: { breadth: 4, familiarity: 3, timePerWeek: 'standard' },
    line: 'side',
    // What the side room is told of the journal: its taste, for orientation, and works it has programmed.
    context: {
      otherRoom: {
        room: 'journal',
        programmed: [{ composer: 'Arvo Pärt', work: 'Tabula rasa' }, { composer: 'Jean Sibelius', work: 'Tapiola' }],
        taste: [{ facet: 'orchestral-sound', subject: 'slow builds', statement: 'Drawn to music that takes its time and builds from almost nothing.', stance: 'drawn-to' }],
      },
    },
  },
]

export interface ProfileResult {
  profile: Profile
  themes?: ThemesResponse
  programme?: ProgrammeResponse
  attempts: Record<string, number>
  error?: string
}

/**
 * Run every profile through the real prompts with `send`. `today` is the
 * listener's date, as Journey.today() tells the curator — not the UTC one,
 * which is still yesterday in Bucharest until 03:00.
 */
export async function runCurationCheck(send: Send, profiles: Profile[] = PROFILES, today = isoDateIn(new Date(), DEFAULT_TIME_ZONE)): Promise<ProfileResult[]> {
  // Side by side, so a batching sender can send each step's requests together;
  // the report keeps the profiles' order.
  return Promise.all(profiles.map(async (profile) => {
    const attempts: Record<string, number> = {}
    const counted: Send = async (body) => {
      const system = JSON.stringify(body.system ?? '')
      const op = /build this week's listening programme/.test(system) ? 'programme' : /propose this week's three possible directions/.test(system) ? 'themes' : 'other'
      attempts[op] = (attempts[op] ?? 0) + 1
      return send(body)
    }
    const room = directCurator(() => '', { send: counted })
    // The side room's calls say so, as the app's do (curation/otherRoom.ts `curatorIn`).
    const curator = profile.line ? { call: <T,>(op: string, payload: Record<string, unknown>) => room.call<T>(op, { ...payload, line: profile.line }) } : room
    const preferences = { ...DEFAULT_PREFERENCES, ...profile.preferences }
    const { nextRequest: _n, ...prefs } = preferences
    const result: ProfileResult = { profile, attempts }
    try {
      result.themes = await curator.call<ThemesResponse>('themes', {
        today,
        week: { key: '2026-W48', label: '23–29 November 2026' },
        context: { preferences: prefs, listenerNotes: '', taste: [], questions: [], threads: [], openPaths: [], recentWeeks: [], recentListening: [], alreadyProgrammed: [], alreadyKnown: [], secondHearings: [], ...profile.context },
        alsoOfferedThisWeek: [],
      })
      const o = result.themes.options[0]
      const thread = o.returning ? (profile.context?.threads as { themeId: string }[] | undefined)?.find((t) => t.themeId === o.returning!.themeId) : undefined
      result.programme = await curator.call<ProgrammeResponse>('programme', {
        today,
        week: { key: '2026-W48', label: '23–29 November 2026' },
        option: { title: o.title, pitch: o.pitch, angle: o.angle, mood: o.mood, character: o.character, why: o.why, continuityNote: o.returning?.note, form: o.form },
        thread: thread ?? null,
        preferences: prefs,
        alreadyProgrammed: [], alreadyKnown: [], taste: [], questions: [], listenerNotes: '', recentListening: [],
        ...(profile.context?.otherRoom ? { otherRoom: profile.context.otherRoom } : {}),
        ...profile.programmeContext,
      })
    } catch (e) {
      result.error = e instanceof Error ? e.message : String(e)
    }
    return result
  }))
}

const centuryOf = (composed?: string) => {
  const y = Number(/\b(1[0-9]{3}|20[0-9]{2})\b/.exec(composed ?? '')?.[1])
  return y ? Math.floor(y / 100) + 1 : undefined
}

/** How many items address the listener in their reasons — "you", "your" — which the programme prompt allows twice. */
export function speaksToListener(items: { why: string; whyThisRecording: string }[]): number {
  return items.filter((i) => /\byou(r|rs)?\b/i.test(`${i.why} ${i.whyThisRecording}`)).length
}

/** The report, as Markdown: verdicts first, then the writing to read. */
export function curationReport(results: ProfileResult[], versions: Record<string, string>): string {
  const lines = ['# The Long Listen — curation check', '', `Prompts: ${Object.values(versions).join(' · ')}`, '']
  for (const r of results) {
    lines.push(`## ${r.profile.name}`, '', `_${r.profile.why}_`, '')
    if (r.error) { lines.push(`**Failed:** ${r.error}`, ''); continue }
    lines.push(`- Attempts: directions ${r.attempts.themes ?? 0}, programme ${r.attempts.programme ?? 0}${(r.attempts.themes ?? 0) > 1 || (r.attempts.programme ?? 0) > 1 ? ' — a retry means the first answer broke a rule' : ''}`)
    if (r.themes) {
      lines.push(`- Directions: ${r.themes.options.map((o) => `${o.mood}${o.form ? ` (${o.form})` : ''}${o.returning ? ', returning' : ''}`).join(' · ')}`)
    }
    const p = r.programme?.programme
    if (p) {
      const items = p.sections.flatMap((s) => s.items)
      const byComposer = new Map<string, number>()
      for (const i of items) byComposer.set(i.composer, (byComposer.get(i.composer) ?? 0) + 1)
      const centuries = [...new Set(items.map((i) => centuryOf(i.composed)).filter(Boolean))].sort()
      const unperformed = items.filter((i) => !i.conductor && !i.orchestra && !i.ensemble && !i.soloists.length && !i.album).length
      lines.push(
        `- Programme: ${items.length} works in ${p.sections.length} sections (${p.sections.map((s) => s.heading).join(' · ')}); ${byComposer.size} composers, at most ${Math.max(...byComposer.values())} by one; centuries ${centuries.join(', ') || 'unknown'}; ${p.comparisons.length} pair(s)`,
        `- Every item names its performers: ${unperformed ? `no — ${unperformed} without` : 'yes'}${r.programme!.removedRepeats ? `; ${r.programme!.removedRepeats} unjustified repeat(s) removed` : ''}`,
        `- Items that speak to the listener: ${speaksToListener(items)} (the rule: two at most)`,
        ...(r.profile.name === 'Loves and skips' ? (() => {
          const v = skipVerdicts(LOVES_AND_SKIPS.filter((x) => x.state === 'skipped'), items, [p.introduction, p.dek, ...items.flatMap((i) => [i.why, i.whyThisRecording, i.revisitReason ?? '']), ...(r.themes?.options ?? []).flatMap((o) => [o.pitch, o.why])].join(' '))
          const near = (r.themes?.options ?? []).filter((o) => /debussy|la mer|sibelius|tapiola/i.test(`${o.title} ${o.pitch} ${o.angle}`)).length
          return [
            `- Skipped works offered again: ${v.back.length ? v.back.join('; ') : 'none'}; skips mentioned: ${v.mentions}`,
            `- Directions that name something loved: ${near} (the rule: one at most)`,
          ]
        })() : []),
        ...(r.profile.line === 'side' ? (() => {
          const v = sideRoomVerdicts(items)
          return [
            `- The border: ${v.border.length ? `crossed — ${v.border.join('; ')} belong to the journal` : 'kept'}`,
            `- From the calibration list: ${v.fromList} of ${items.length}${v.fromList > items.length / 2 ? ' — anchoring on the obvious names; reword the brief' : ''}`,
            `- Albums named as the work: ${v.albums}`,
          ]
        })() : []),
        '',
        '### The writing',
        '',
      )
      for (const o of r.themes?.options ?? []) lines.push(`- **${o.title}** — ${o.pitch}`)
      lines.push('', `**${p.title}** — ${p.dek}`, '', p.introduction.split(/\n\s*\n/)[0], '')
      if (p.continuityNote) lines.push(`> ${p.continuityNote}`, '')
      for (const i of items.slice(0, 3)) lines.push(`- ${i.composer}, ${i.workTitle} — ${i.why}`)
      lines.push('')
    }
  }
  return lines.join('\n')
}
