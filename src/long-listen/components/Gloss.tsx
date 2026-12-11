import { useState } from 'react'
import { useServices } from '../app/services'
import { glossPieces, sentenceAround } from '../domain/glossary'
import { messageOf } from './common'
import s from '../styles/editorial.module.css'

/**
 * Words on tap: a passage of the curator's notes with its terms (passacaglia,
 * col legno, sonata form) under a faint dotted line. A tap opens two lines
 * just under the passage — the app's own (glossaryDefinitions.ts), or in a
 * language it keeps none for, the curator's, asked once per term and kept;
 * a second tap folds it. Without a key, the passage is plain text.
 */
export function Gloss({ text }: { text: string }) {
  const { journey, curatorReady, say, room } = useServices()
  const [open, setOpen] = useState<{ term: string; text?: string } | null>(null)
  if (!curatorReady) return <>{text}</>
  // The room's own book: the side room underlines its words, the main hall its own (domain/sideGlossary.ts).
  const pieces = glossPieces(text, undefined, room)

  async function tap(term: string) {
    if (open?.term === term) { setOpen(null); return }
    setOpen({ term })
    try {
      const definition = (await journey.definition(term)) ?? (await journey.define(term, sentenceAround(text, term)))
      setOpen((o) => (o?.term === term ? { term, text: definition } : o))
    } catch (e) {
      setOpen((o) => (o?.term === term ? null : o))
      say(messageOf(e), 'danger')
    }
  }

  return (
    <>
      {pieces.map((p, i) => (typeof p === 'string' ? p : (
        // A span acting as a button, not a <button>: a button is an inline block, which a drop cap
        // (::first-letter) and a small-caps first line (::first-line) can't reach into.
        <span
          key={i} role="button" tabIndex={0}
          className={`${s.term} ${open?.term === p.term ? s.termOn : ''}`} aria-expanded={open?.term === p.term}
          onClick={() => void tap(p.term)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void tap(p.term) } }}
        >{p.text}</span>
      )))}
      {open && (
        <span className={s.termNote} role="note" aria-live="polite">
          <span className={s.termWord}>{open.term}</span> {open.text ?? '…'}
        </span>
      )}
    </>
  )
}
