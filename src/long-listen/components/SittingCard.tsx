import { useId, useState } from 'react'
import { useLoad, useServices } from '../app/services'
import { useKept } from '../app/kept'
import { go } from '../app/router'
import { CharCount, MAX_ASK, NeedsKey, messageOf } from './common'
import { Twisty } from './Twisty'
import { Dictated } from './Dictated'
import { SITTING_LENGTHS, SITTING_SHAPES } from '../domain/sittings'
import type { EveningIdea, SittingMinutes, SittingShape } from '../domain/types'
import s from '../styles/editorial.module.css'

/** Moods to start from, for an evening asked for when tired: tapped, they add their words; tapped again, take them away. */
const MOODS = ['after a long day', 'something big', 'late and quiet', 'nothing I know']

/** Words added by a chip, kept apart from the listener's own by a comma. */
function toggleWords(request: string, words: string): string {
  const parts = request.split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean)
  const next = parts.includes(words) ? parts.filter((x) => x !== words) : [...parts, words]
  return next.join(', ')
}

const shapeLabel = (shape: SittingShape) => SITTING_SHAPES.find((x) => x.shape === shape)?.label ?? 'free'

/**
 * "A sitting for tonight": some weeks there is one evening, not seven. Say
 * what you'd like (or start from a mood, a work still waiting, a composer you
 * loved, a concert to come), how long you have and what shape the evening
 * takes; the curator pitches three evenings and writes the one you choose.
 * With a programme this week it is an evening of its own unless made beside
 * the theme (domain/evenings.ts); without one, it becomes the week's
 * programme and begins a thread.
 */
export function SittingCard({ joinsThread, busy = false, onMaking, keyHint = true, folded = false }: {
  joinsThread: boolean
  /** One folded line among Where next's ways on, rather than a card of its own. */
  folded?: boolean
  /** Something else on the screen is with the curator (a direction being chosen): wait for it. */
  busy?: boolean
  /** Told when this card starts and stops asking, so the screen can hold its other requests meanwhile. */
  onMaking?: (making: boolean) => void
  /** Say here that a key is needed; off where the screen already says it once. */
  keyHint?: boolean
}) {
  const { journey, bump, say, curatorReady } = useServices()
  const id = useId()
  // What was asked for stays until the evening is made: the app closed (or the phone put down) before tapping
  // "Make", or while the curator was still building it, leaves the request here, not lost with the page.
  const [request, setRequestKept, clearRequest] = useKept('sitting-request', 'device')
  const [minutesKept, setMinutesKept, clearMinutes] = useKept('sitting-minutes', 'device')
  const [shapeKept, setShapeKept, clearShape] = useKept('sitting-shape', 'device')
  // The three pitched stay with what they were pitched for: any change to the asking sets them aside.
  const [ideasKept, setIdeasKept, clearIdeas] = useKept('sitting-ideas', 'device')
  const minutes: SittingMinutes = SITTING_LENGTHS.some((l) => String(l.minutes) === minutesKept) ? Number(minutesKept) as SittingMinutes : 60
  const shape: SittingShape = SITTING_SHAPES.some((x) => x.shape === shapeKept) ? shapeKept as SittingShape : 'free'
  const ideas: EveningIdea[] = (() => { try { return ideasKept ? JSON.parse(ideasKept) as EveningIdea[] : [] } catch { return [] } })()
  const setRequest = (v: string) => { setRequestKept(v.slice(0, MAX_ASK)); clearIdeas() }
  const setMinutes = (m: SittingMinutes) => { setMinutesKept(String(m)); clearIdeas() }
  const setShape = (x: SittingShape) => { setShapeKept(x); clearIdeas() }
  // With a thread this week the evening may sit beside its theme, or stand on its own: what you ask for decides, so own is the default.
  const [beside, setBesideState] = useState(false)
  const setBeside = (b: boolean) => { setBesideState(b); clearIdeas() }
  const own = !(joinsThread && beside)
  // 'ideas' while three are pitched; an idea's title while that evening is written; 'straight' for one made without choosing.
  const [making, setMaking] = useState<string | null>(null)
  const held = making !== null || busy
  // Starting points from the listener's own record: a work still waiting, a composer loved, a concert to come.
  const { data: starts } = useLoad(() => journey.sittingStarts(), [])

  async function pitch() {
    setMaking('ideas')
    onMaking?.(true)
    try {
      setIdeasKept(JSON.stringify(await journey.eveningIdeas(request, minutes, own, shape)))
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setMaking(null)
      onMaking?.(false)
    }
  }

  async function make(chosen?: EveningIdea) {
    setMaking(chosen ? chosen.title : 'straight')
    onMaking?.(true)
    try {
      const p = await journey.sitting(request, minutes, joinsThread && !beside, chosen ? { shape: chosen.shape, chosen: { title: chosen.title, line: chosen.line } } : { shape })
      clearRequest()
      clearMinutes()
      clearShape()
      clearIdeas()
      bump()
      go({ name: 'programme', id: p.id })
      // Where it went, said once: the page it opens on says the same at the top.
      if (joinsThread) say(beside ? 'Made beside this week’s theme, in its thread.' : 'An evening of its own: in this week’s timeline, outside the theme.', 'success')
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setMaking(null)
      onMaking?.(false)
    }
  }

  const chosenWords = request.split(/\s*,\s*/).map((x) => x.trim())
  const chip = (label: string, words: string) => (
    <button key={label} type="button" aria-pressed={chosenWords.includes(words)} className={`${s.chip} ${chosenWords.includes(words) ? s.chipOn : ''}`} onClick={() => setRequest(toggleWords(request, words))} disabled={held}>
      {label}
    </button>
  )

  const body = (
    <>
      <p className={s.quiet}>
        One evening, not seven? Say what you’d like, or start from one of these, then choose how the evening is built and how long you have.
        {!joinsThread && ' It becomes this week’s programme and begins its thread.'}
      </p>
      {/* A form, so Enter asks for three evenings: one line, one request. */}
      <form className={s.cardForm} onSubmit={(e) => { e.preventDefault(); if (!held && curatorReady) void pitch() }}>
        <label className={s.visuallyHidden} htmlFor={id}>What would you like tonight?</label>
        <Dictated value={request} onChange={setRequest} max={MAX_ASK} disabled={held} label="Speak what you’d like tonight">
          <input id={id} className={s.input} maxLength={MAX_ASK} placeholder="quiet, nothing I know" value={request} onChange={(e) => setRequest(e.target.value)} disabled={held} />
        </Dictated>
        <CharCount value={request} />
        <p className={`${s.groupLabel} ${s.sittingLabel}`}>Start from</p>
        <div className={s.chipRow} aria-label="Starting points">
          {MOODS.map((m) => chip(m, m))}
          {(starts ?? []).map((x) => chip(x.label, x.words))}
        </div>
        <p className={`${s.groupLabel} ${s.sittingLabel}`}>The shape of the evening</p>
        <div className={s.chipRow} role="radiogroup" aria-label="The shape of the evening">
          {SITTING_SHAPES.map((x) => (
            <button key={x.shape} type="button" role="radio" aria-checked={shape === x.shape} className={`${s.chip} ${shape === x.shape ? s.chipOn : ''}`} onClick={() => setShape(x.shape)} disabled={held}>
              {x.label}
            </button>
          ))}
        </div>
        <p className={s.faint}>{SITTING_SHAPES.find((x) => x.shape === shape)?.line}</p>
        <p className={`${s.groupLabel} ${s.sittingLabel}`}>How long you have</p>
        <div className={s.chipRow} role="radiogroup" aria-label="How long you have">
          {SITTING_LENGTHS.map((l) => (
            <button key={l.minutes} type="button" role="radio" aria-checked={minutes === l.minutes} className={`${s.chip} ${minutes === l.minutes ? s.chipOn : ''}`} onClick={() => setMinutes(l.minutes)} disabled={held}>
              {l.label}
            </button>
          ))}
        </div>
        {joinsThread && <p className={`${s.groupLabel} ${s.sittingLabel}`}>Where it stands</p>}
        {joinsThread && (
          <div className={s.chipRow} role="radiogroup" aria-label="How it relates to this week">
            {([false, true] as const).map((b) => (
              <button key={String(b)} type="button" role="radio" aria-checked={beside === b} className={`${s.chip} ${beside === b ? s.chipOn : ''}`} onClick={() => setBeside(b)} disabled={held}>
                {b ? 'beside this week’s theme' : 'on its own'}
              </button>
            ))}
          </div>
        )}
        {joinsThread && (
          <p className={s.faint}>{beside ? 'It joins this week’s thread, with nothing you’ve already been given.' : 'It stands in the week’s timeline as an evening of its own, outside the theme.'}</p>
        )}

        {/* The two ways to ask, each with a line saying what it does: the choices above go with either. */}
        <p className={`${s.groupLabel} ${s.sittingLabel}`}>Ask the curator</p>
        <div className={s.sittingAction}>
          <button type="submit" className={s.outlineButton} disabled={held || !curatorReady}>
            {making === 'ideas' ? 'The curator is pitching three…' : ideas.length ? 'Three other evenings' : 'Suggest three evenings'}
          </button>
          <p className={s.faint}>
            {ideas.length
              ? 'Sets the three below aside and pitches three new ones from your choices.'
              : 'Three evenings from your choices, each a title and a line. Nothing is written until you pick one.'}
          </p>
        </div>
        <div className={s.sittingAction}>
          <button type="button" className={`${s.outlineButton} ${s.smallButton}`} onClick={() => void make()} disabled={held || !curatorReady}>
            {making === 'straight' ? 'The curator is building it…' : 'Make one straight away'}
          </button>
          <p className={s.faint}>Skips the three: the curator writes one evening from your choices, and its programme opens when it’s ready.</p>
        </div>
      </form>
      {ideas.length > 0 && <p className={`${s.groupLabel} ${s.sittingLabel}`}>Three evenings</p>}
      {ideas.length > 0 && <p className={s.faint}>Pick one: the curator writes its full programme, which opens when it’s ready.</p>}
      {ideas.length > 0 && (
        <ul className={s.entries} aria-label="Three evenings">
          {ideas.map((idea) => (
            <li key={idea.title} className={s.entry}>
              <h4 className={s.nextOption}>{idea.title}</h4>
              <p className={s.quiet}>{idea.line}</p>
              <p className={s.faint}>Shape: {shapeLabel(idea.shape)}</p>
              <div className={s.actions}>
                <button type="button" className={`${s.outlineButton} ${s.smallButton}`} onClick={() => void make(idea)} disabled={held || !curatorReady}>
                  {making === idea.title ? 'The curator is building it…' : 'Make this evening'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {!curatorReady && keyHint && <NeedsKey />}
    </>
  )
  // A request not yet made is said on the folded line, so it is found again: the evening is not made until asked for.
  const value = ideas.length ? 'three evenings pitched, none chosen yet' : request.trim() ? `“${request.trim()}” — not made yet` : 'three evenings pitched, one written'
  if (folded) return <Twisty label="A sitting for tonight" value={value} open={making !== null || ideas.length > 0}>{body}</Twisty>
  return (
    <div className={s.nextCard}>
      <h3 className={s.nextTitle}>A sitting for tonight</h3>
      {body}
    </div>
  )
}
