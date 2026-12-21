import { foldText } from '../../shared/text'
import type { ProgrammeOption, WeekKey } from './types'

/** A direction's title as compared: case, accents, punctuation and spacing aside. */
export const pathKey = (title: string): string => foldText(title).replace(/['’‘]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * The directions left open from weeks before `weekKey`, newest first, each title once
 * (21 December 2026). The curator may offer the same direction again in a later week;
 * only its newest copy is listed, and none is listed whose title is among `taken` —
 * this week's directions, the one chosen included, so a path already taken this week
 * under another copy is not offered back.
 */
export function openPathsOf(options: readonly ProgrammeOption[], weekKey: WeekKey, taken: readonly string[] = []): ProgrammeOption[] {
  const seen = new Set(taken.map(pathKey))
  const out: ProgrammeOption[] = []
  for (const o of [...options].filter((x) => x.status === 'open' && x.weekKey < weekKey).sort((a, b) => b.weekKey.localeCompare(a.weekKey))) {
    const k = pathKey(o.title)
    if (seen.has(k)) continue
    seen.add(k)
    out.push(o)
  }
  return out
}
