import { useEffect, useRef, useState } from 'react'
import { Button } from '../../../ds'
import { useApp } from '../context'
import { readAiKey } from '../ai'
import { askCoach, coachFacts, COACH_TIMEOUT_MS, type FactsInput } from './coach'
import styles from './songs.module.css'
import { Emblem } from '../Emblem'

type State = { kind: 'folded' } | { kind: 'asking' } | { kind: 'note'; text: string } | { kind: 'failed' }

/**
 * The coach's note under the report, folded: Claude is asked only when she opens
 * it, and once per attempt, so a note nobody reads costs nothing. Closing and
 * opening again shows the same note. Without a key there is no fold at all.
 */
export function CoachNote({ input }: { input: FactsInput }) {
  const { t } = useApp()
  const [hasKey] = useState(() => !!readAiKey())
  const [state, setState] = useState<State>({ kind: 'folded' })
  const abort = useRef<AbortController | null>(null)
  /** On its way or here: a second toggle before the next render must not pay twice. */
  const asked = useRef(false)
  useEffect(() => () => abort.current?.abort(), [])

  const ask = async () => {
    const key = readAiKey()
    if (!key || asked.current) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setState({ kind: 'failed' })
      return
    }
    asked.current = true
    setState({ kind: 'asking' })
    const mine = new AbortController()
    abort.current = mine
    // Too slow is the same as no answer.
    let slow = false
    const timer = setTimeout(() => {
      slow = true
      mine.abort()
    }, COACH_TIMEOUT_MS)
    const text = await askCoach(key, coachFacts(input), input.language, input.song, mine.signal)
    clearTimeout(timer)
    // Aborted, but not for being slow: she has left the report.
    if (mine.signal.aborted && !slow) return
    asked.current = !!text
    setState(text ? { kind: 'note', text } : { kind: 'failed' })
  }

  if (!hasKey) return null
  return (
    <details
      className={styles.coach}
      onToggle={(e) => {
        // The first opening asks; after a failure, only the button does.
        if (e.currentTarget.open && state.kind === 'folded') void ask()
      }}
    >
      <summary>
        <span className={styles.coachLabel}><Emblem inline name="coach" />{t('coachTitle')}</span>
        {state.kind === 'folded' && <span className={styles.coachOffer}>{t('coachOffer')}</span>}
      </summary>
      <div className={styles.coachBody} aria-live="polite" aria-busy={state.kind === 'asking'}>
        {state.kind === 'asking' && <p className={styles.coachWaiting}>{t('coachWriting')}</p>}
        {state.kind === 'note' && <p className={styles.coachText}>{state.text}</p>}
        {state.kind === 'failed' && (
          <>
            <p className={styles.coachText}>{t('coachFailed')}</p>
            <Button size="sm" variant="outline" onClick={() => void ask()}>{t('coachAgain')}</Button>
          </>
        )}
      </div>
    </details>
  )
}
