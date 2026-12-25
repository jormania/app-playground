import type { ListeningState, TasteObservation } from '../domain/types'
import type { ShapeMark } from '../domain/shape'
import s from '../styles/editorial.module.css'

const SHAPE_CLASS: Record<ListeningState, string> = { heard: s.shapeHeard, listening: s.shapeListening, skipped: s.shapeSkipped, 'not-started': '' }

/**
 * The shape of a stretch of listening (a week, a visit to a thread, a composer's works): one mark a work, filled
 * heard, half begun, struck skipped, hollow not reached. A picture, never a count (LONG_LISTEN.md §1: figures are
 * Stats' alone), so it is hidden from screen readers: the list beside it says the same in words.
 */
export function ShapeStrip({ marks }: { marks: ShapeMark[] }) {
  if (!marks.length) return null
  return (
    <span className={s.weekShape} aria-hidden="true">
      {marks.map((m) => <span key={m.key} className={`${s.shapeMark} ${SHAPE_CLASS[m.state]} ${m.loved ? s.shapeLoved : ''}`} />)}
    </span>
  )
}

/**
 * What the marks mean, said once at the head of the Journal (26 December 2026): the row is the Journal's alone, and a
 * picture nobody can read is noise. Drawn with the same marks; the weeks' lists say it in words for a screen reader.
 */
export function ShapeKey() {
  const item = (cls: string, words: string) => <span className={s.shapeKeyItem}><span className={`${s.shapeMark} ${cls}`} /> {words}</span>
  return (
    <p className={s.shapeKey} aria-hidden="true">
      {item(s.shapeHeard, 'heard')}{item(s.shapeListening, 'started')}{item(s.shapeSkipped, 'skipped')}{item('', 'not reached')}{item(`${s.shapeHeard} ${s.shapeLoved}`, 'loved')}
    </p>
  )
}

const SURE: Record<TasteObservation['confidence'], { cls: string; words: string }> = {
  tentative: { cls: '', words: 'a first impression' },
  emerging: { cls: s.shapeListening, words: 'becoming clearer' },
  settled: { cls: s.shapeHeard, words: 'settled' },
}

/** How sure the curator is of a line in the Notebook, drawn as the shape's marks draw a work: hollow, half, full. */
export function ConfidenceMark({ confidence }: { confidence: TasteObservation['confidence'] }) {
  const c = SURE[confidence] ?? SURE.tentative
  return <span className={`${s.shapeMark} ${s.confidenceMark} ${c.cls}`} role="img" aria-label={c.words} title={c.words} />
}
