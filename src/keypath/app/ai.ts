import { extractAnthropicText, requestAnthropic } from '../../shared/anthropic'
import { claudeKey } from '../../shared/claudeKey'
import { usage } from './usage'

// Claude in KeyPath (KEYPATH_TUTOR.md §9, "The coach's note", "The weekly
// note", "Call and answer"): the phone's key and the one way every
// feature asks. The key is the phone's, not a player's; each feature builds
// its own prompt and checks the answer before anything is shown.

/** The key every app on the phone shares (src/shared/claudeKey.ts), outside KeyPath's store so a backup file never carries it. */
export const readAiKey = (): string => claudeKey('keypath')

export interface Ask {
  /** What it is for, as Settings counts it (usage.ts). */
  op: 'coach' | 'weekly' | 'answer'
  model: string
  maxTokens: number
  system: string
  user: string
  /** More of the request body, as the API names it (e.g. output_config). */
  extra?: Record<string, unknown>
}

/**
 * One request, its text back. Null on any failure (an error status, a refusal,
 * an answer cut off, no network): the caller shows nothing rather than half.
 */
export async function askClaude(key: string, ask: Ask, options: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {}): Promise<string | null> {
  try {
    const res = await requestAnthropic(
      key,
      { ...ask.extra, model: ask.model, max_tokens: ask.maxTokens, system: ask.system, messages: [{ role: 'user', content: ask.user }] },
      options,
    )
    if (!res.ok) return null
    const payload = (await res.json()) as { stop_reason?: string; usage?: unknown }
    // Counted before it is judged: a refused or cut-off answer was paid for too.
    usage.recordUsage(ask.model, payload.usage, new Date(), ask.op)
    if (payload.stop_reason === 'refusal' || payload.stop_reason === 'max_tokens') return null
    return extractAnthropicText(payload)
  } catch {
    return null
  }
}
