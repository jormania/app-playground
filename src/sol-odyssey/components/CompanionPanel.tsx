import { Loader2, MessageCircleHeart, RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from './Button'
import { useCompanion } from '../lib/useCompanion'
import type { CompanionPrompt } from '../lib/companion'

/** The optional AI companion — a brief reflective witness for the in-between. Deliberately quiet
 *  and visually distinct from the human-buddy elements: it is never the buddy and never replaces
 *  one. Ephemeral: the reflection lives only in this view. */
export function CompanionPanel({ prompt }: { prompt: CompanionPrompt }) {
  const companion = useCompanion()
  const reflection = companion.data

  return (
    <section className="so-companion">
      <h3>
        <MessageCircleHeart size={18} className="text-accent" aria-hidden />
        Your companion
      </h3>
      <p className="so-note">
        An optional witness for the in-between — it mirrors back what you wrote. Your buddy is still
        the heart of this.
      </p>

      {reflection && <blockquote>{reflection}</blockquote>}

      {companion.isError && (
        <p role="alert" className="so-alert">
          {companion.error.message}
        </p>
      )}

      <div className="so-row">
        <Button variant="secondary" size="sm" onClick={() => companion.mutate(prompt)} disabled={companion.isPending}>
          {companion.isPending ? (
            <Loader2 size={16} className="animate-spin" aria-hidden />
          ) : reflection ? (
            <RefreshCw size={16} aria-hidden />
          ) : (
            <MessageCircleHeart size={16} aria-hidden />
          )}
          {reflection ? 'Reflect again' : 'Reflect on this'}
        </Button>
        {reflection && <span className="so-label">Not saved — just for this moment.</span>}
      </div>
    </section>
  )
}

/** Before there's anything to reflect on: one line, so the companion can be found. */
export function CompanionHint({ children }: { children: ReactNode }) {
  return (
    <p className="so-companion-hint">
      <MessageCircleHeart size={16} aria-hidden />
      {children}
    </p>
  )
}
