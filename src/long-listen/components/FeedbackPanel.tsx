import { useState } from 'react'
import { useKept } from '../app/kept'
import type { Feedback, FeedbackTargetType, Reaction, WantMore } from '../domain/types'
import { REACTIONS, WANT_MORE, latestFeedback, reactionLabel } from '../domain/listening'
import { useServices } from '../app/services'
import { CharCount, MAX_ASK, messageOf } from './common'
import { Mic, Square } from 'lucide-react'
import { addToNote, useDictation } from './dictation'

/**
 * One tap, words added to the note (December 2026): what the notes kept coming back to — the build-up,
 * the horns, the storm, the stillness — and what made a work hard going. Words, never a score.
 */
export const QUICK_PHRASES = ['the build-up', 'the colour', 'the stillness', 'the brass', 'the strings', 'too long', 'too dark', 'hard to follow']
import s from '../styles/editorial.module.css'

/**
 * "How did this land?" — a few words and an optional sentence. Nothing here
 * is a rating: there are no numbers, no stars, and nothing is totalled. What
 * the listener writes is read by the curator into their taste.
 */
export function FeedbackPanel({
  targets, programmeId, feedback, prompt = 'How did this land?', startOpen = false, onClose, place = 'work',
}: {
  /** The first is the default; a second lets the listener say it's about the work, not the recording. */
  targets: { type: FeedbackTargetType; id: string; label: string }[]
  programmeId?: string
  feedback: Feedback[]
  prompt?: string
  /** Where the panel stands, when the same work can be asked about in two places at once (`'landed'`: the prompt above the page). */
  place?: string
  startOpen?: boolean
  /** Told when the panel closes, saved or not ("Not now" is an answer too). */
  onClose?: (saved: boolean) => void
}) {
  const { journey, bump, say } = useServices()
  // What stayed with you, half-written, is kept until it is kept properly (or emptied) — and so are the
  // chips: "Loved it" tapped and then "Play next" used to be lost without a word.
  // Its own draft per panel: what it asks about (every target, by kind), the question, and where it stands
  // (`place`), so two panels open at once on the same work never share — or twice save — one sentence.
  const draft = `${programmeId}:${place}:${prompt}:${targets.map((x) => `${x.type}=${x.id}`).join(',')}`
  const [note, setNote, clearNote] = useKept(`note:${draft}`, 'device')
  const [reactionKept, setReactionKept, clearReaction] = useKept(`reaction:${draft}`, 'device')
  const [moreKept, setMoreKept, clearMore] = useKept(`more:${draft}`, 'device')
  const [targetKept, setTargetKept, clearTarget] = useKept(`about:${draft}`, 'device')
  const reaction = REACTIONS.find((r) => r.value === reactionKept)?.value as Reaction | undefined
  const more = WANT_MORE.find((m) => m.value === moreKept)?.value as WantMore | undefined
  const target = Math.min(Math.max(0, Number(targetKept) || 0), targets.length - 1)
  const setReaction = (r: Reaction | undefined) => setReactionKept(r ?? '')
  const setMore = (m: WantMore | undefined) => setMoreKept(m ?? '')
  const setTarget = (i: number) => setTargetKept(i ? String(i) : '')
  // Said aloud, added to the note as each sentence settles; typed text and spoken text are one note.
  const dictation = useDictation((t) => { if (!saving) setNote(addToNote(note, t).slice(0, MAX_ASK)) })
  // Something half-said waits open, not behind "Add a thought".
  const [open, setOpen] = useState(() => startOpen || Boolean(reaction || more || note.trim()))
  const [saving, setSaving] = useState(false)

  const said = targets.map((t) => ({ t, f: latestFeedback(feedback, t.id) })).filter(({ f }) => f.reaction || f.notes.length)

  async function save() {
    if (!reaction && !more && !note.trim()) return
    // The microphone ends with the note: what is said after "Keep this" is never a new, unseen draft.
    dictation.stop()
    setSaving(true)
    try {
      await journey.giveFeedback({ target: { type: targets[target].type, id: targets[target].id }, programmeId, reaction, more, note })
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
    <div>
      {said.map(({ t, f }) => (
        <p key={t.id} className={s.said}>
          {targets.length > 1 && <span className={s.label}>{t.label} · </span>}
          {reactionLabel(f.reaction)}
          {f.notes.length > 0 && <>{f.reaction ? ' — ' : ''}<q>{f.notes[f.notes.length - 1]}</q></>}
        </p>
      ))}
      {!open ? (
        <button className={s.textButton} onClick={() => setOpen(true)}>{said.length ? 'Add a thought' : prompt}</button>
      ) : (
        <div className={s.feedback}>
          {targets.length > 1 && (
            <div className={s.chips} role="radiogroup" aria-label="This is about">
              {targets.map((t, i) => (
                <button key={t.id} role="radio" aria-checked={target === i} className={`${s.chip} ${target === i ? s.chipOn : ''}`} onClick={() => setTarget(i)}>
                  {t.label}
                </button>
              ))}
            </div>
          )}
          <p className={s.feedbackQ}>{prompt}</p>
          <div className={s.chips} role="radiogroup" aria-label={prompt}>
            {REACTIONS.map((r) => (
              <button key={r.value} role="radio" aria-checked={reaction === r.value} className={`${s.chip} ${reaction === r.value ? s.chipOn : ''}`} onClick={() => setReaction(reaction === r.value ? undefined : r.value)}>
                {r.label}
              </button>
            ))}
          </div>
          <label className={s.feedbackQ} htmlFor={`note-${targets[0].id}`}>What stayed with you?</label>
          <textarea id={`note-${targets[0].id}`} className={s.textarea} maxLength={MAX_ASK} value={note} onChange={(e) => setNote(e.target.value)} disabled={saving} placeholder="Optional — a sentence is plenty." />
          <CharCount value={note} />
          <div className={s.notePhrases} aria-label="Add to the note">
            {dictation.supported && (
              <button type="button" className={`${s.chip} ${dictation.listening ? s.chipOn : ''}`} aria-pressed={dictation.listening} onClick={dictation.toggle} disabled={saving}>
                {dictation.listening ? <><Square size={12} strokeWidth={2} aria-hidden="true" /> Stop</> : <><Mic size={13} strokeWidth={1.8} aria-hidden="true" /> Speak it</>}
              </button>
            )}
            {QUICK_PHRASES.map((ph) => (
              <button key={ph} type="button" className={s.chip} onClick={() => setNote(addToNote(note, ph).slice(0, MAX_ASK))} disabled={saving}>{ph}</button>
            ))}
          </div>
          {dictation.problem && <p className={s.note}>{dictation.problem}</p>}
          <p className={`${s.feedbackQ} ${s.mtMd}`}>Want more of this?</p>
          <div className={s.chips} role="radiogroup" aria-label="Want more of this?">
            {WANT_MORE.map((m) => (
              <button key={m.value} role="radio" aria-checked={more === m.value} className={`${s.chip} ${more === m.value ? s.chipOn : ''}`} onClick={() => setMore(more === m.value ? undefined : m.value)}>
                {m.label}
              </button>
            ))}
          </div>
          <div className={s.actions}>
            <button className={s.primaryButton} onClick={save} disabled={saving || (!reaction && !more && !note.trim())}>{saving ? 'Keeping it…' : 'Keep this'}</button>
            <button className={s.textButton} onClick={() => { dictation.stop(); setOpen(false); onClose?.(false) }}>Not now</button>
          </div>
        </div>
      )}
    </div>
  )
}
