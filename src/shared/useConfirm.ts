import { useCallback, useEffect, useRef, useState } from 'react'

export interface Question {
  title: string
  message: string
  /** The button that goes ahead: "Discard", never "OK". */
  yes: string
  no?: string
  /** Something is lost. */
  danger?: boolean
}
export interface OpenQuestion extends Question { answer: (yes: boolean) => void }

/**
 * "Are you sure?", without the browser's own box. `ask` gives a promise of the answer and
 * `question` is what to draw, in the app's own dialog, while it waits:
 *
 *   const [ask, question] = useConfirm()
 *   if (await ask({ title: 'Delete it?', … })) remove()
 *   …
 *   <Ask question={question} />
 *
 * The mechanism is shared; the look is each app's, on purpose (the owner, 2026-12-22).
 * noBrowserDialogs.test.js fails on a window.confirm, alert or prompt anywhere.
 */
export function useConfirm(): [ask: (q: Question) => Promise<boolean>, question: OpenQuestion | null] {
  const [question, setQuestion] = useState<OpenQuestion | null>(null)
  const waiting = useRef<((yes: boolean) => void) | null>(null)
  // Left with the question open: that is a no.
  useEffect(() => () => { waiting.current?.(false); waiting.current = null }, [])
  const ask = useCallback((q: Question) => {
    waiting.current?.(false)
    return new Promise<boolean>((resolve) => {
      waiting.current = resolve
      const mine: OpenQuestion = {
        ...q,
        answer: (yes) => {
          waiting.current = null
          resolve(yes)
          // A tick later, so the question goes in the same render as whatever the answer closes:
          // two layers closing one after the other are two steps back, which browsers may merge
          // into one (useBackToClose).
          queueMicrotask(() => setQuestion((now) => (now === mine ? null : now)))
        },
      }
      setQuestion(mine)
    })
  }, [])
  return [ask, question]
}
