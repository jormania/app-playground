import type { EveningIdea, OptionMood, TasteConfidence, TasteFacet, TasteStance, ResourceKind, WeekForm } from '../domain/types'

/**
 * The curator's contract: `call(op, payload)` and the shapes it answers with.
 * The implementation is curator/curator.js — Claude called from the browser
 * with the listener's own key, the way every app in the playground does it.
 */
export type CuratorErrorCode = 'locked' | 'bad-key' | 'busy' | 'offline' | 'declined' | 'failed'

export class CuratorUnavailable extends Error {
  constructor(readonly code: CuratorErrorCode, message: string) {
    super(message)
  }
}

/**
 * A failure that a later try may get past by itself (no connection, the
 * curator busy): worth asking again when things change. Anything else — a
 * reply that wouldn't validate, a refusal — would fail, and be paid for,
 * the same way again, so it waits for the listener's own tap.
 */
export const passing = (e: unknown): boolean => e instanceof CuratorUnavailable && (e.code === 'offline' || e.code === 'busy')

/** What the listener reads when the curator can't answer. Never an internal error. */
const FRIENDLY: Record<CuratorErrorCode, string> = {
  locked: 'The curator needs your Anthropic key — add it in Settings, then test it.',
  'bad-key': 'Anthropic didn’t accept that key. Check it in Settings.',
  busy: 'The curator is busy. Try again in a minute.',
  offline: 'You seem to be offline. What’s already here is still yours to read.',
  declined: 'The curator couldn’t help with that one.',
  failed: 'The curator couldn’t finish just now. Nothing was lost — try again shortly.',
}

export function friendly(code: CuratorErrorCode): string {
  return FRIENDLY[code]
}

export interface CuratorClient {
  call<T>(op: string, payload: unknown): Promise<T>
}

// ── response shapes (mirroring curator/validate.js) ───────────────────────

export interface CuratedOption {
  mood: OptionMood
  title: string
  pitch: string
  character: string[]
  why: string
  angle: string
  returning?: { themeId: string; note: string }
  form?: WeekForm
  /** The title of the listener's sketch this option was written from, or "". */
  shapedFrom?: string
}

export interface ThemesResponse {
  options: CuratedOption[]
  promptVersion: string
  model: string
}

export interface CuratedPerformers {
  conductor?: string
  orchestra?: string
  ensemble?: string
  soloists: { name: string; instrument?: string }[]
  year?: string
}

export interface CuratedItem extends CuratedPerformers {
  composer: string
  workTitle: string
  /** How long the work usually runs, in minutes (programme@2026-12-11.1): times an evening until Spotify gives the recording's own length. */
  minutes?: number
  /** The work is this whole album, as released (the side room's films and albums): matched as an album, its tracks the movements. */
  album?: string
  catalogue?: string
  composed?: string
  form?: string
  workContext?: string
  character: string[]
  why: string
  whyThisRecording: string
  listenFor: string[]
  /** In order with listenFor: the movement's Roman numeral, or "" for the whole work. */
  listenForMovement?: string[]
  revisitReason?: string
}

export interface CuratedComparison {
  composer: string
  workTitle: string
  catalogue?: string
  framing: string
  whyBoth: string
  /** `album`: a stand-in for a work that is a whole album, its own album as Spotify bills it (compare). */
  perspectives: (CuratedPerformers & { character: string; listenFor?: string; album?: string })[]
}

export interface CuratedProgramme {
  title: string
  dek: string
  introduction: string
  whyNow: string
  historicalPlace: string
  howTheyRelate: string
  continuityNote?: string
  /** A sitting's last word, after its music; "" otherwise. */
  closingNote?: string
  sections: { role: string; heading: string; note?: string; items: CuratedItem[] }[]
  comparisons: CuratedComparison[]
}

export interface ProgrammeResponse {
  programme: CuratedProgramme
  removedRepeats: number
  promptVersion: string
  model: string
}

export interface TasteResponse {
  observations: {
    facet: TasteFacet
    subject: string
    statement: string
    stance: TasteStance
    confidence: TasteConfidence
    evidence: string[]
    replaces?: string
    /** Other current observations this one makes redundant: retired, their evidence carried over. */
    absorbs?: string[]
  }[]
  questions: string[]
  promptVersion: string
}

export interface ContinuityResponse {
  reaction: string
  openQuestions: string[]
  adjacentTopics: string[]
  nextDirections: string[]
  closingNote: string
  promptVersion: string
}

export interface BackgroundResponse {
  whyNow: string
  historicalPlace: string
  howTheyRelate: string
  promptVersion: string
}

export interface ExplainResponse {
  heading: string
  body: string
  promptVersion: string
}

export interface CompareResponse {
  framing: string
  whyBoth: string
  current: { character: string; listenFor?: string }
  other: CuratedPerformers & { character: string; listenFor?: string; album?: string }
  /** A stand-in's next choices, best first; [] for a comparison. */
  alternatives?: (CuratedPerformers & { character: string; listenFor?: string; framing: string; album?: string })[]
  promptVersion: string
}

export interface ResourcesResponse {
  resources: { kind: ResourceKind; title: string; url: string; source: string; purpose: string; relatesTo?: string }[]
  dropped: number
  promptVersion: string
}

export interface CompanionResponse {
  works: { key: string; movements: { numeral: string; title: string; note: string }[] }[]
  promptVersion: string
}

export interface TagsResponse {
  works: { key: string; movements: string[] }[]
  promptVersion: string
}

export interface SeasonReview {
  title: string
  opening: string
  threads: { title: string; body: string }[]
  taste: string
  open: string
  again: { composer: string; work: string; why: string }[]
  closing: string
}

export interface SeasonResponse extends SeasonReview {
  promptVersion: string
}

export interface ConcertResponse {
  venue: string
  hall?: string
  date: string
  time?: string
  orchestra?: string
  conductor?: string
  soloists: { name: string; instrument?: string }[]
  works: { composer: string; title: string; catalogue?: string; soloists?: string[] }[]
  promptVersion: string
}

export interface DefineResponse {
  definition: string
  promptVersion: string
}

export interface PreparedWork {
  composer: string
  title: string
  catalogue?: string
  soloists?: string[]
  about: string
  listenFor: string
  recording?: { conductor?: string; orchestra?: string; soloists: { name: string; instrument?: string }[]; year?: string }
}

export interface PrepareResponse {
  intro: string
  inTheHall: string
  orchestra?: string
  conductor?: string
  soloists: { name: string; instrument?: string }[]
  works: PreparedWork[]
  promptVersion: string
}

export interface SketchResponse {
  sketches: { mood: OptionMood; title: string; line: string; from: string }[]
  promptVersion: string
}

export interface EveningsResponse {
  evenings: EveningIdea[]
  promptVersion: string
}

export interface PortraitResponse {
  lifespan?: string
  portrait: string
  promptVersion: string
}

export interface PingResponse {
  ok: boolean
  model: string
}
