import { useEffect, useId, useRef, useState } from 'react'
import { useKept } from '../app/kept'
import type { Feedback, FeedbackTargetType, ProgrammeItem, Reaction, WantMore } from '../domain/types'
import type { Room } from '../app/room'
import { REACTIONS, WANT_MORE, latestFeedback, notesOn, reactionLabel, wantMoreLabel } from '../domain/listening'
import { useServices } from '../app/services'
import { CharCount, MAX_ASK, messageOf } from './common'
import { addToNote } from './dictation'
import { Dictated } from './Dictated'
import { ChoiceChips } from '../../ds'
import s from '../styles/editorial.module.css'

/**
 * One tap, words added to the note (December 2026): what the notes kept coming back to — the build-up,
 * the horns, the storm, the stillness — and what made a work hard going. Words, never a score.
 */
export const QUICK_PHRASES = ['the build-up', 'the colour', 'the stillness', 'the brass', 'the strings', 'too long', 'too dark', 'hard to follow']

/**
 * The side room's (12 December 2026): what its music is heard for — texture, the electronics, the piano,
 * the stillness — and how it goes wrong: by going round without going anywhere, by leaning on feeling,
 * by fading into the room. No brass section to praise, and little that is hard to follow.
 */
export const SIDE_QUICK_PHRASES = ['the build-up', 'the texture', 'the stillness', 'the electronics', 'the piano', 'too repetitive', 'too sentimental', 'just background']

/**
 * The back room's (26 December 2026): what a record by a band is heard for — the voice, the words, the guitars,
 * the production, the rhythm section — and how it goes wrong: all surface, too polished, or simply one song too many.
 */
export const BACK_QUICK_PHRASES = ['the voice', 'the words', 'the guitars', 'the production', 'the bass and drums', 'too polished', 'all surface', 'too long']

/** A room's one-tap words for the note. */
export const quickPhrasesIn = (room: Room): readonly string[] => (room === 'side' ? SIDE_QUICK_PHRASES : room === 'back' ? BACK_QUICK_PHRASES : QUICK_PHRASES)

/**
 * The reactions a room offers. "Too difficult" is the main hall's: what goes wrong in the side room is
 * said in the note ("too repetitive", "just background"), and the curator reads the value as difficulty.
 */
export const reactionsIn = (room: Room): typeof REACTIONS => (room !== 'journal' ? REACTIONS.filter((r) => r.value !== 'too-difficult') : REACTIONS)

/**
 * What a word on a heard work can be about: this recording, or the work itself. An album or a score
 * heard as a whole (the side room's `proposed.album`) is its recording, so there is one thing to speak
 * of, "This album", and no choice to make.
 */
export function workTargets(item: Pick<ProgrammeItem, 'workId' | 'recordingId' | 'proposed'>, playedId: string): { type: FeedbackTargetType; id: string; label: string }[] {
  if (item.proposed.album) return [{ type: 'recording', id: playedId, label: 'This album' }]
  return [
    { type: 'recording', id: playedId, label: playedId === item.recordingId ? 'This recording' : 'The recording you heard' },
    { type: 'work', id: item.workId, label: 'The work itself' },
  ]
}

type Target = { type: FeedbackTargetType; id: string; label: string }

/** The reaction chips, in both forms. Tapping the lit one again takes it back: a radio group that can be left empty. */
function ReactionChips({ prompt, offer, value, had, onChange }: { prompt: string; offer?: readonly Reaction[]; value?: Reaction; had?: Reaction; onChange: (r: Reaction | undefined) => void }) {
  const { room } = useServices()
  // What was said before is always among them, even where it isn't offered now, or it could not be seen or taken back.
  const options = REACTIONS.filter((r) => r.value === had || (reactionsIn(room).includes(r) && (!offer || offer.includes(r.value))))
  return (
    <>
      <p className={s.feedbackQ}>{prompt}</p>
      <ChoiceChips className={s.chipsGap} mode="one" label={prompt} options={options} value={value ?? ''} onChange={(v) => onChange(v === value ? undefined : (v as Reaction))} />
    </>
  )
}

function WantMoreChips({ value, onChange }: { value?: WantMore; onChange: (m: WantMore | undefined) => void }) {
  return (
    <>
      <p className={`${s.feedbackQ} ${s.mtMd}`}>Want more of this?</p>
      <ChoiceChips className={s.chipsGap} mode="one" label="Want more of this?" options={WANT_MORE} value={value ?? ''} onChange={(v) => onChange(v === value ? undefined : (v as WantMore))} />
    </>
  )
}

/**
 * What was said, opened for editing: the reaction, every note and the wish for more, each as it stands. A note's
 * words are mended in place, a typo being no change of mind; a new reaction is said anew, so the curator reads the
 * change (`journey.reviseFeedback`). Any of them can be taken back.
 */
function EditSaid({ target, named, programmeId, feedback, prompt, offer, onDone }: {
  target: Target
  /** Say which it is about: there are others beside it. */
  named: boolean
  programmeId?: string
  feedback: Feedback[]
  prompt: string
  offer?: readonly Reaction[]
  onDone: () => void
}) {
  const { journey, bump, say } = useServices()
  const id = useId()
  // As it was when Edit was tapped: a word arriving meanwhile isn't what is being edited.
  const [was] = useState(() => ({ ...latestFeedback(feedback, target.id), notes: notesOn(feedback, target.id) }))
  const [reaction, setReaction] = useState(was.reaction)
  const [more, setMore] = useState(was.more)
  const [words, setWords] = useState(() => was.notes.map((n) => n.note))
  const [saving, setSaving] = useState(false)
  // The Edit button is gone once tapped: a keyboard or a screen reader goes on from here.
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.focus({ preventScroll: true }) }, [])

  async function keep() {
    setSaving(true)
    try {
      const anew = await journey.reviseFeedback({
        target: { type: target.type, id: target.id },
        programmeId,
        ...(reaction !== was.reaction ? { reaction: reaction ?? null } : {}),
        ...(more !== was.more ? { more: more ?? null } : {}),
        notes: was.notes.flatMap((n, i) => (words[i].trim() === n.note.trim() ? [] : [{ ids: n.ids, note: words[i] }])),
      })
      if (anew) journey.scheduleTasteReading(bump)
      bump()
      onDone()
    } catch (e) {
      say(messageOf(e), 'danger')
      setSaving(false)
    }
  }

  return (
    <div ref={box} tabIndex={-1} className={s.feedback} role="group" aria-label={`Edit what you said: ${target.label}`}>
      {named && <p className={s.saidWord}><span className={s.label}>{target.label}</span></p>}
      <ReactionChips prompt={prompt} offer={offer} had={was.reaction} value={reaction} onChange={setReaction} />
      {was.notes.map((n, i) => {
        const set = (v: string) => setWords((all) => all.map((w, j) => (j === i ? v : w)))
        const name = was.notes.length > 1 ? `Your note, ${i + 1} of ${was.notes.length}` : 'Your note'
        return (
          <div key={n.ids[0]} className={i > 0 ? s.mtMd : undefined}>
            <label className={s.feedbackQ} htmlFor={`${id}-${i}`}>{name}</label>
            <Dictated value={words[i]} onChange={set} max={MAX_ASK} disabled={saving} label={`Speak: ${name.toLowerCase()}`}>
              <textarea id={`${id}-${i}`} className={s.textarea} maxLength={MAX_ASK} value={words[i]} onChange={(e) => set(e.target.value)} disabled={saving} />
            </Dictated>
            <CharCount value={words[i]} />
            {!words[i].trim() && <p className={s.saidFate} role="status">Left empty, this note is removed.</p>}
          </div>
        )
      })}
      <WantMoreChips value={more} onChange={setMore} />
      <div className={s.actions}>
        <button type="button" className={s.primaryButton} onClick={() => void keep()} disabled={saving}>{saving ? 'Keeping it…' : 'Keep the changes'}</button>
        <button type="button" className={s.textButton} onClick={onDone} disabled={saving}>Cancel</button>
      </div>
    </div>
  )
}

/**
 * "How did this land?" — a few words and an optional sentence. Nothing here
 * is a rating: there are no numbers, no stars, and nothing is totalled. What
 * the listener writes is read by the curator into their taste.
 *
 * What was said stands above, whole, with its own Edit; below it "Add a thought" asks only what hasn't been
 * answered (1 January 2027: it asked "How did this land?" again, blank, under "Loved it").
 */
export function FeedbackPanel({
  targets, programmeId, feedback, prompt = 'How did this land?', startOpen = false, onClose, place = 'work', offer, ask = 'What stayed with you?',
}: {
  /** The first is the default; a second lets the listener say it's about the work, not the recording. */
  targets: Target[]
  programmeId?: string
  feedback: Feedback[]
  prompt?: string
  /** Where the panel stands, when the same work can be asked about in two places at once (`'landed'`: the prompt above the page). */
  place?: string
  startOpen?: boolean
  /** Only these reactions: a work skipped isn't asked whether it was loved (screens/Stats.tsx). */
  offer?: readonly Reaction[]
  /** What the note is asked with. */
  ask?: string
  /** Told when the panel closes, saved or not ("Not now" is an answer too). */
  onClose?: (saved: boolean) => void
}) {
  const { journey, bump, say, room } = useServices()
  const noteId = useId()
  // What stayed with you, half-written, is kept until it is kept properly (or emptied) — and so are the
  // chips: "Loved it" tapped and then "Play next" used to be lost without a word.
  // Its own draft per panel: what it asks about (every target, by kind), the question, and where it stands
  // (`place`), so two panels open at once on the same work never share — or twice save — one sentence.
  const draft = `${programmeId}:${place}:${prompt}:${targets.map((x) => `${x.type}=${x.id}`).join(',')}`
  const [note, setNote, clearNote] = useKept(`note:${draft}`, 'device')
  const [reactionKept, setReactionKept, clearReaction] = useKept(`reaction:${draft}`, 'device')
  const [moreKept, setMoreKept, clearMore] = useKept(`more:${draft}`, 'device')
  const [targetKept, setTargetKept, clearTarget] = useKept(`about:${draft}`, 'device')
  const target = targets[Math.min(Math.max(0, Number(targetKept) || 0), targets.length - 1)]
  // Only what hasn't been answered is asked; an answer already given is changed by its own Edit.
  const answered = latestFeedback(feedback, target.id)
  const reaction = answered.reaction ? undefined : REACTIONS.find((r) => r.value === reactionKept)?.value
  const more = answered.more ? undefined : WANT_MORE.find((m) => m.value === moreKept)?.value
  const something = Boolean(reaction || more || note.trim())
  // Something half-said waits open, not behind "Add a thought".
  const [open, setOpen] = useState(() => startOpen || something)
  const [saving, setSaving] = useState(false)

  const said = targets.map((t) => ({ t, f: latestFeedback(feedback, t.id) })).filter(({ f }) => f.reaction || f.more || f.notes.length)
  const [editing, setEditing] = useState<string | null>(null)
  // Closed again, the editor hands the focus back to the button that opened it.
  const backTo = useRef<string | null>(null)

  async function save() {
    if (!something) return
    setSaving(true)
    try {
      await journey.giveFeedback({ target: { type: target.type, id: target.id }, programmeId, reaction, more, note })
      clearReaction()
      clearMore()
      clearTarget()
      clearNote()
      setOpen(false)
      onClose?.(true)
      bump()
      // Read into taste with whatever else is said in this sitting, in one request
      // a few minutes after the last word; if the page closes first, on the next open.
      journey.scheduleTasteReading(bump)
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={said.length ? s.saidPanel : undefined}>
      {said.map(({ t, f }) => editing === t.id ? (
        <EditSaid key={t.id} target={t} named={targets.length > 1} programmeId={programmeId} feedback={feedback} prompt={prompt} offer={offer} onDone={() => { backTo.current = t.id; setEditing(null) }} />
      ) : (
        <div key={t.id} className={s.saidBlock}>
          <div className={s.saidWords}>
            {(targets.length > 1 || f.reaction || f.more) && (
              <p className={s.saidWord}>
                {targets.length > 1 && <span className={s.label}>{t.label}{f.reaction || f.more ? ' · ' : ''}</span>}
                {[reactionLabel(f.reaction), wantMoreLabel(f.more)].filter(Boolean).join(' · ')}
              </p>
            )}
            {f.notes.map((n) => <p key={n} className={s.said}><q>{n}</q></p>)}
          </div>
          <button
            type="button"
            ref={(el) => { if (el && backTo.current === t.id) { backTo.current = null; el.focus({ preventScroll: true }) } }}
            className={`${s.textButton} ${s.saidEdit}`}
            onClick={() => setEditing(t.id)}
            aria-label={targets.length > 1 ? `Edit what you said: ${t.label}` : 'Edit what you said'}
          >
            Edit
          </button>
        </div>
      ))}
      {/* One form at a time: what was being added waits, as it was, while something said is edited. */}
      {editing && said.some(({ t }) => t.id === editing) ? null : !open ? (
        <button type="button" className={s.textButton} onClick={() => setOpen(true)}>{said.length ? 'Add a thought' : prompt}</button>
      ) : (
        <div className={s.feedback}>
          {targets.length > 1 && (
            <ChoiceChips className={s.chipsGap} mode="one" label="This is about" options={targets.map((t) => ({ value: t.id, label: t.label }))} value={target.id} onChange={(id) => { const i = targets.findIndex((t) => t.id === id); setTargetKept(i > 0 ? String(i) : '') }} />
          )}
          {!answered.reaction && <ReactionChips prompt={prompt} offer={offer} value={reaction} onChange={(r) => setReactionKept(r ?? '')} />}
          <label className={s.feedbackQ} htmlFor={noteId}>{ask}</label>
          <Dictated value={note} onChange={setNote} max={MAX_ASK} disabled={saving} label={ask === 'What stayed with you?' ? 'Speak what stayed with you' : 'Speak your answer'}>
            <textarea id={noteId} className={s.textarea} maxLength={MAX_ASK} value={note} onChange={(e) => setNote(e.target.value)} disabled={saving} placeholder={answered.reaction ? 'A sentence is plenty.' : 'Optional — a sentence is plenty.'} />
          </Dictated>
          <CharCount value={note} />
          <div className={s.notePhrases} role="group" aria-label="Add to the note">
            {quickPhrasesIn(room).map((ph) => (
              <button key={ph} type="button" className={s.chip} onClick={() => setNote(addToNote(note, ph).slice(0, MAX_ASK))} disabled={saving}>{ph}</button>
            ))}
          </div>
          {!answered.more && <WantMoreChips value={more} onChange={(m) => setMoreKept(m ?? '')} />}
          <div className={s.actions}>
            <button type="button" className={s.primaryButton} onClick={() => void save()} disabled={saving || !something}>{saving ? 'Keeping it…' : 'Keep this'}</button>
            <button type="button" className={s.textButton} onClick={() => { setOpen(false); onClose?.(false) }} disabled={saving}>Not now</button>
          </div>
        </div>
      )}
    </div>
  )
}
