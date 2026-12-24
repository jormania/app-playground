import type { Feedback, TasteObservation, TasteProfile } from '../domain/types'
import { newId } from '../domain/identity'
import type { TasteResponse } from './api'

/**
 * Fold the taste interpreter's answer into the profile.
 *
 * Nothing is overwritten in place. An observation that refines or contradicts
 * an earlier one supersedes it — the earlier one stays, marked, so the notebook
 * can show how a taste moved ("first wary of minimalism; by spring, curious").
 * The same subject and stance seen again strengthens what's there rather than
 * adding a duplicate.
 */
const STRONGER = { tentative: 'emerging', emerging: 'settled', settled: 'settled' } as const

/**
 * Past this many active observations the profile stops reading as a portrait
 * and becomes a log: the next reading also merges what overlaps (TASTE's
 * "tidy"), and the Notebook folds its first impressions away.
 */
export const TASTE_TIDY_ABOVE = 24

export function applyTasteUpdate(profile: TasteProfile, update: TasteResponse, now: string): TasteProfile {
  const observations = profile.observations.map((o) => ({ ...o }))
  const active = () => observations.filter((o) => !o.supersededBy)

  for (const u of update.observations) {
    const replaced = u.replaces ? observations.find((o) => o.id === u.replaces && !o.supersededBy) : undefined
    // Looked for even when the update replaces something: if wary-of turns into
    // drawn-to and drawn-to is already held, the replaced one is superseded by
    // that, which grows stronger — two active copies of one taste would read
    // as two opinions.
    const same = active().find((o) => o !== replaced && o.facet === u.facet && o.subject.toLowerCase() === u.subject.toLowerCase() && o.stance === u.stance)

    // Observations it makes redundant: still active, and not the one it lands on.
    const absorbed = (u.absorbs ?? [])
      .map((id) => observations.find((o) => o.id === id && !o.supersededBy))
      .filter((o): o is TasteObservation => Boolean(o) && o !== replaced && o !== same)
    const carried = [...(replaced ? [replaced] : []), ...absorbed]
    // What it absorbs is the same view said before, so its evidence and certainty come along. What it
    // replaces is a view being corrected — narrower, softer, turned round — so only the model's word counts.
    const evidence = [...new Set([...u.evidence, ...absorbed.flatMap((o) => o.evidence)])]
    const confidence = absorbed.reduce<TasteObservation['confidence']>((c, o) => (rank(o.confidence) > rank(c) ? o.confidence : c), u.confidence)

    if (same) {
      for (const o of carried) o.supersededBy = same.id
      same.statement = u.statement
      same.confidence = rank(confidence) > rank(same.confidence) ? confidence : STRONGER[same.confidence]
      same.evidence = [...new Set([...same.evidence, ...evidence])]
      same.lastSeen = now
      continue
    }

    const fresh: TasteObservation = {
      id: newId('obs'),
      facet: u.facet,
      subject: u.subject,
      statement: u.statement,
      stance: u.stance,
      confidence,
      evidence,
      firstSeen: carried.reduce((first, o) => (o.firstSeen < first ? o.firstSeen : first), now),
      lastSeen: now,
    }
    for (const o of carried) o.supersededBy = fresh.id
    observations.push(fresh)
  }

  return {
    ...profile,
    observations,
    questions: update.questions.length ? update.questions : profile.questions,
    updatedAt: now,
  }
}

function rank(c: TasteObservation['confidence']): number {
  return { tentative: 0, emerging: 1, settled: 2 }[c]
}

/** A skip said in no words of the listener's own: the work it was of, and the reason tapped (or the reaction left on it). */
export interface SkipSaid { workId: string; why: string }

/**
 * What one skip may teach (24 December 2026): a little, and never a dislike. A line resting only on wordless skips
 * (`skips`, by feedback id) says no more than one work passed over, until a second work is passed over for the same
 * reason. Until then it can't call the listener wary of anything (an evening leaves out what they are wary of), can't
 * be surer than a first impression, and can't touch an observation already held. The prompt asks for this; here it is
 * made sure of.
 */
export function temperSkips(profile: TasteProfile, update: TasteResponse, skips: ReadonlyMap<string, SkipSaid>): TasteResponse {
  const active = profile.observations.filter((o) => !o.supersededBy)
  // Two works, one reason: a pattern. One work twice, or two works for two reasons, isn't.
  const recurs = (ids: string[]) => {
    const works = new Map<string, Set<string>>()
    for (const { workId, why } of ids.flatMap((id) => skips.get(id) ?? [])) works.set(why, (works.get(why) ?? new Set()).add(workId))
    return [...works.values()].some((w) => w.size > 1)
  }
  return {
    ...update,
    observations: update.observations.flatMap((u) => {
      if (!u.evidence.length || !u.evidence.every((id) => skips.has(id))) return [u]
      // Passing music over is never a sign of being drawn to it.
      if (u.stance === 'drawn-to') return []
      const held = active.find((o) => o.id === u.replaces)
      const same = active.find((o) => o.facet === u.facet && o.subject.toLowerCase() === u.subject.toLowerCase() && o.stance === u.stance)
      if (recurs([...u.evidence, ...(held?.evidence ?? []), ...(same?.evidence ?? [])])) return [u]
      if (held) return []
      // Said already, on what they heard or wrote: one more sign of it. On this same skip alone: nothing new.
      if (same) return same.evidence.some((id) => !skips.has(id)) ? [u] : []
      return [{ ...u, stance: u.stance === 'wary-of' ? 'mixed' as const : u.stance, confidence: 'tentative' as const, absorbs: [] }]
    }),
  }
}

/** Feedback worth reading and not yet read: words, a reaction, a wish for more or less, or a reason for a skip that is about the music. "Not tonight" isn't. */
export function pendingFeedback(all: Feedback[]): Feedback[] {
  return all.filter((f) => !f.interpretedAt && (f.note || f.reaction || f.more || f.skip === 'too-long' || f.skip === 'not-my-kind'))
}

/** Active observations, grouped for the Notebook. */
export function observationsByStance(profile: TasteProfile): Record<TasteObservation['stance'], TasteObservation[]> {
  const out: Record<TasteObservation['stance'], TasteObservation[]> = { 'drawn-to': [], 'curious-about': [], mixed: [], 'wary-of': [] }
  for (const o of profile.observations) if (!o.supersededBy) out[o.stance].push(o)
  for (const k of Object.keys(out) as TasteObservation['stance'][]) {
    out[k].sort((a, b) => rank(b.confidence) - rank(a.confidence) || b.lastSeen.localeCompare(a.lastSeen))
  }
  return out
}
