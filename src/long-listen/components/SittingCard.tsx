import { useId, useState } from 'react'
import { useLoad, useServices } from '../app/services'
import { useKept } from '../app/kept'
import { go } from '../app/router'
import { CharCount, MAX_ASK, NeedsKey, messageOf } from './common'
import { Twisty } from './Twisty'
import { Dictated } from './Dictated'
import { ChoiceChips, ChoiceGroup, HintedAction, SettingsToggle } from '../../ds'
import { SITTING_LENGTHS, sittingMinutes, sittingShapesFor } from '../domain/sittings'
import { chipsIn, withChips } from './chipWords'
import type { EveningIdea, Programme, SittingMinutes, SittingShape } from '../domain/types'
import s from '../styles/editorial.module.css'

/** Moods to start from, for an evening asked for when tired: tapped, they add their words; tapped again, take them away. */
const MOODS = ['after a long day', 'something big', 'late and quiet', 'nothing I know']

const shapeLabel = (shapes: ReturnType<typeof sittingShapesFor>, shape: SittingShape) => shapes.find((x) => x.shape === shape)?.label ?? 'free'

/**
 * "A sitting for tonight": some weeks there is one evening, not seven. Say
 * what you'd like (or start from a mood, a work still waiting, a composer you
 * loved, a concert to come), how long you have and what shape the evening
 * takes; the curator pitches three evenings and writes the one you choose.
 * With a programme this week it is an evening of its own unless made beside
 * the theme (domain/evenings.ts); without one, it becomes the week's
 * programme and begins a thread.
 */
export function SittingCard({ joinsThread, busy = false, onMaking, keyHint = true, folded = false, from, label = 'A sitting for tonight' }: {
  joinsThread: boolean
  /** An evening just heard: "like this one" and "the opposite" are offered among the starting points. */
  from?: Programme
  /** The folded line's name: "Another evening" at the end of one. */
  label?: string
  /** One folded line among Where next's ways on, rather than a card of its own. */
  folded?: boolean
  /** Something else on the screen is with the curator (a direction being chosen): wait for it. */
  busy?: boolean
  /** Told when this card starts and stops asking, so the screen can hold its other requests meanwhile. */
  onMaking?: (making: boolean) => void
  /** Say here that a key is needed; off where the screen already says it once. */
  keyHint?: boolean
}) {
  const { journey, bump, say, curatorReady, week, room } = useServices()
  const shapes = sittingShapesFor(room === 'side')
  const id = useId()
  // What was asked for stays until the evening is made: the app closed (or the phone put down) before tapping
  // "Make", or while the curator was still building it, leaves the request here, not lost with the page.
  const [request, setRequestKept, clearRequest] = useKept('sitting-request', 'device')
  const [minutesKept, setMinutesKept, clearMinutes] = useKept('sitting-minutes', 'device')
  const [shapeKept, setShapeKept, clearShape] = useKept('sitting-shape', 'device')
  // The three pitched stay with what they were pitched for: any change to the asking sets them aside.
  const [ideasKept, setIdeasKept, clearIdeas] = useKept('sitting-ideas', 'device')
  const minutes: SittingMinutes = SITTING_LENGTHS.some((l) => String(l.minutes) === minutesKept) ? Number(minutesKept) as SittingMinutes : 60
  const shape: SittingShape = shapes.some((x) => x.shape === shapeKept) ? shapeKept as SittingShape : 'free'
  // Kept with the week they were pitched in: a new week sets them aside (the request itself stays, as typed).
  const ideas: EveningIdea[] = (() => {
    try {
      const kept = ideasKept ? JSON.parse(ideasKept) as { week?: string; ideas?: EveningIdea[] } : null
      return kept?.week === week.key && Array.isArray(kept.ideas) ? kept.ideas : []
    } catch { return [] }
  })()
  const setRequest = (v: string) => { setRequestKept(v.slice(0, MAX_ASK)); clearIdeas() }
  const setMinutes = (m: SittingMinutes) => { setMinutesKept(String(m)); clearIdeas() }
  const setShape = (x: SittingShape) => { setShapeKept(x); clearIdeas() }
  // With a thread this week the evening may sit beside its theme, or stand on its own: what you ask for decides, so own is the default.
  const [beside, setBesideState] = useState(false)
  const setBeside = (b: boolean) => { setBesideState(b); clearIdeas() }
  // Off the record (domain/offRecord.ts): chosen for each evening, never a setting, so it can't be left on by mistake.
  // Kept with the request while it is being asked for, and cleared with it once the evening is made.
  const [offKept, setOffKept, clearOff] = useKept('sitting-off-record', 'device')
  const offRecord = joinsThread && offKept === 'yes'
  const setOffRecord = (on: boolean) => { if (on) setOffKept('yes'); else clearOff(); clearIdeas() }
  const own = !(joinsThread && beside) || offRecord
  // 'ideas' while three are pitched; an idea's title while that evening is written; 'straight' for one made without choosing.
  const [making, setMaking] = useState<string | null>(null)
  const held = making !== null || busy
  // Starting points from the listener's own record: a work still waiting, a composer loved, a concert to come.
  const { data: starts } = useLoad(() => journey.sittingStarts(), [])

  async function pitch() {
    setMaking('ideas')
    onMaking?.(true)
    try {
      setIdeasKept(JSON.stringify({ week: week.key, ideas: await journey.eveningIdeas(request, minutes, own, shape) }))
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
      const p = await journey.sitting(request, minutes, joinsThread && (!beside || offRecord), { ...(chosen ? { shape: chosen.shape, chosen: { title: chosen.title, line: chosen.line } } : { shape }), offRecord })
      clearRequest()
      clearMinutes()
      clearShape()
      clearIdeas()
      clearOff()
      bump()
      go({ name: 'programme', id: p.id })
      // Where it went, said once: the page it opens on says the same at the top.
      if (joinsThread) say(offRecord ? 'Off the record: an evening of its own, and nothing said of it reaches the curator.' : beside ? 'Made beside this week’s theme, in its thread.' : 'An evening of its own: in this week’s timeline, outside the theme.', 'success')
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setMaking(null)
      onMaking?.(false)
    }
  }

  // Starting points are chips whose value is the words they add: a mood, or a line from the listener's record.
  // After an evening, two more: one like it (its shape and length too), and its opposite. Said by its title and composers.
  const heardWith = from ? [...new Set(from.sections.flatMap((x) => x.items.map((i) => i.proposed.composer)))].slice(0, 4).join(', ') : ''
  const likeWords = from ? `another evening like “${from.title}” (${heardWith})` : ''
  const oppositeWords = from ? `the opposite of “${from.title}” (${heardWith})` : ''
  const startOptions = [
    ...(from ? [{ value: likeWords, label: 'another like this one' }, { value: oppositeWords, label: 'the opposite of this one' }] : []),
    ...MOODS.map((m) => ({ value: m, label: m })),
    ...(starts ?? []).map((x) => ({ value: x.words, label: x.label })),
  ]
  const startWords = startOptions.map((o) => o.value)
  const startsChosen = chipsIn(request, startWords)
  const chooseStarts = (chosen: string[]) => {
    // "Like this one" takes this evening's shape and length with it, as a starting point the listener can still change.
    if (from?.sitting && chosen.includes(likeWords) && !startsChosen.includes(likeWords)) {
      setShapeKept(from.sitting.shape ?? 'free')
      setMinutesKept(String(sittingMinutes(from.sitting)))
    }
    setRequest(withChips(request, startWords, chosen))
  }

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
        <ChoiceGroup heading="Start from" description="Each adds its words to yours; tap again to take them away.">
          <ChoiceChips mode="many" label="Start from" options={startOptions} value={startsChosen} onChange={chooseStarts} disabled={held} />
        </ChoiceGroup>
        <ChoiceGroup heading="The shape of the evening">
          <ChoiceChips mode="one" label="The shape of the evening" options={shapes.map((x) => ({ value: x.shape, label: x.label, hint: x.line }))} value={shape} onChange={setShape} disabled={held} />
        </ChoiceGroup>
        <ChoiceGroup heading="How long you have">
          <ChoiceChips mode="one" label="How long you have" options={SITTING_LENGTHS.map((l) => ({ value: String(l.minutes), label: l.label }))} value={String(minutes)} onChange={(m) => setMinutes(Number(m) as SittingMinutes)} disabled={held} />
        </ChoiceGroup>
        {/* Off the record: its own group, a switch rather than one more row of chips, so it is seen. */}
        {joinsThread && (
          <ChoiceGroup heading="Off the record">
            <SettingsToggle
              className={offRecord ? s.offRecordOn : undefined}
              label="Keep this evening off the record"
              hint="For music outside the journal. You hear it and keep notes as always, but nothing you say about it reaches the curator or your taste profile."
              checked={offRecord}
              onChange={(e) => setOffRecord(e.target.checked)}
              disabled={held}
            />
          </ChoiceGroup>
        )}
        {joinsThread && !offRecord && (
          <ChoiceGroup heading="Where it stands">
            <ChoiceChips
              mode="one"
              label="How it relates to this week"
              options={[
                { value: 'own', label: 'on its own', hint: 'It stands in the week’s timeline as an evening of its own, outside the theme.' },
                { value: 'beside', label: 'beside this week’s theme', hint: 'It joins this week’s thread, with nothing you’ve already been given.' },
              ]}
              value={beside ? 'beside' : 'own'}
              onChange={(v) => setBeside(v === 'beside')}
              disabled={held}
            />
          </ChoiceGroup>
        )}

        {/* The two ways to ask, each with a line saying what it does: the choices above go with either. */}
        <ChoiceGroup heading="Ask the curator">
          {offRecord && <p className={s.offRecordNote}>Off the record: an evening of its own, outside this week’s theme.</p>}
          <HintedAction hint={ideas.length
            ? 'Sets the three below aside and pitches three new ones from your choices.'
            : 'Three evenings from your choices, each a title and a line. Nothing is written until you pick one.'}>
            <button type="submit" className={s.outlineButton} disabled={held || !curatorReady}>
              {making === 'ideas' ? 'The curator is pitching three…' : ideas.length ? 'Three other evenings' : 'Suggest three evenings'}
            </button>
          </HintedAction>
          <HintedAction hint="Skips the three: the curator writes one evening from your choices, and its programme opens when it’s ready.">
            <button type="button" className={`${s.outlineButton} ${s.smallButton}`} onClick={() => void make()} disabled={held || !curatorReady}>
              {making === 'straight' ? 'The curator is building it…' : 'Make one straight away'}
            </button>
          </HintedAction>
        </ChoiceGroup>
      </form>
      {ideas.length > 0 && (
        <ChoiceGroup heading="Three evenings" description="Pick one: the curator writes its full programme, which opens when it’s ready.">
        <ul className={s.entries} aria-label="Three evenings">
          {ideas.map((idea) => (
            <li key={idea.title} className={s.entry}>
              <h4 className={s.nextOption}>{idea.title}</h4>
              <p className={s.quiet}>{idea.line}</p>
              <p className={s.faint}>Shape: {shapeLabel(shapes, idea.shape)}</p>
              <div className={s.actions}>
                <button type="button" className={`${s.outlineButton} ${s.smallButton}`} onClick={() => void make(idea)} disabled={held || !curatorReady}>
                  {making === idea.title ? 'The curator is building it…' : 'Make this evening'}
                </button>
              </div>
            </li>
          ))}
        </ul>
        </ChoiceGroup>
      )}
      {!curatorReady && keyHint && <NeedsKey />}
    </>
  )
  // A request not yet made is said on the folded line, so it is found again: the evening is not made until asked for.
  const value = `${ideas.length ? 'three evenings pitched, none chosen yet' : request.trim() ? `“${request.trim()}” — not made yet` : 'three evenings pitched, one written'}${offRecord ? ' · off the record' : ''}`
  if (folded) return <Twisty label={label} value={value} open={making !== null || ideas.length > 0}>{body}</Twisty>
  return (
    <div className={s.nextCard}>
      <h3 className={s.nextTitle}>A sitting for tonight</h3>
      {body}
    </div>
  )
}
