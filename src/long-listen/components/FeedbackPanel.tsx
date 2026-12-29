import { useState } from 'react'
import { useKept } from '../app/kept'
import type { Feedback, FeedbackTargetType, ProgrammeItem, Reaction, WantMore } from '../domain/types'
import type { Room } from '../app/room'
import { REACTIONS, WANT_MORE, latestFeedback, reactionLabel } from '../domain/listening'
import { useServices } from '../app/services'
import { CharCount, MAX_ASK, messageOf } from './common'
import { addToNote } from './dictation'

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
import { Dictated } from './Dictated'
import { ChoiceChips } from '../../ds'
import s from '../styles/editorial.module.css'

/**
 * "How did this land?" — a few words and an optional sentence. Nothing here
 * is a rating: there are no numbers, no stars, and nothing is totalled. What
 * the listener writes is read by the curator into their taste.
 */
export function FeedbackPanel({
  targets, programmeId, feedback, prompt = 'How did this land?', startOpen = false, onClose, place = 'work', offer, ask = 'What stayed with you?',
}: {
  /** The first is the default; a second lets the listener say it's about the work, not the recording. */
  targets: { type: FeedbackTargetType; id: string; label: string }[]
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
  // Something half-said waits open, not behind "Add a thought".
  const [open, setOpen] = useState(() => startOpen || Boolean(reaction || more || note.trim()))
  const [saving, setSaving] = useState(false)

  const said = targets.map((t) => ({ t, f: latestFeedback(feedback, t.id) })).filter(({ f }) => f.reaction || f.notes.length)
  // What is being mended: whose it is, the note and the reaction as they were and as they stand (29 December 2026).
  // The words are mended in place, a typo being no change of mind; a new reaction is said anew, as "Add a
  // thought" would, so the curator reads the change and the latest word wins everywhere.
  const [mending, setMending] = useState<{ id: string; type: FeedbackTargetType; was: string; words: string; wasReaction?: Reaction; reaction?: Reaction } | null>(null)

  async function mend() {
    if (!mending) return
    setSaving(true)
    try {
      if (mending.was && mending.words.trim() && mending.words.trim() !== mending.was.trim()) await journey.correctNote(mending.id, mending.was, mending.words)
      if (mending.reaction && mending.reaction !== mending.wasReaction) {
        await journey.giveFeedback({ target: { type: mending.type, id: mending.id }, programmeId, reaction: mending.reaction })
        journey.scheduleTasteReading(bump)
      }
      setMending(null)
      bump()
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setSaving(false)
    }
  }

  async function save() {
    if (!reaction && !more && !note.trim()) return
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
      {said.map(({ t, f }) => mending?.id === t.id ? (
        <div key={t.id} className={s.feedback}>
          <p className={s.feedbackQ}>{prompt}</p>
          <ChoiceChips className={s.chipsGap} mode="one" label={prompt} options={reactionsIn(room).filter((r) => !offer || offer.includes(r.value)).map((r) => ({ value: r.value, label: r.label }))} value={mending.reaction ?? ''} onChange={(v) => setMending({ ...mending, reaction: v as Reaction })} />
          {mending.was && (
            <>
              <label className={s.feedbackQ} htmlFor={`mend-${t.id}`}>Your note</label>
              <textarea id={`mend-${t.id}`} className={s.textarea} maxLength={MAX_ASK} value={mending.words} onChange={(e) => setMending({ ...mending, words: e.target.value })} disabled={saving} />
            </>
          )}
          <div className={s.actions}>
            <button className={s.primaryButton} onClick={() => void mend()} disabled={saving || (mending.was !== '' && !mending.words.trim())}>{saving ? 'Keeping it…' : 'Keep the changes'}</button>
            <button className={s.textButton} onClick={() => setMending(null)} disabled={saving}>Cancel</button>
          </div>
        </div>
      ) : (
        <p key={t.id} className={s.said}>
          {targets.length > 1 && <span className={s.label}>{t.label} · </span>}
          {reactionLabel(f.reaction)}
          {f.notes.length > 0 && <>{f.reaction ? ' — ' : ''}<q>{f.notes[f.notes.length - 1]}</q></>}{' '}
          <button type="button" className={`${s.textButton} ${s.inlineButton}`} onClick={() => { const was = f.notes[f.notes.length - 1] ?? ''; setMending({ id: t.id, type: t.type, was, words: was, wasReaction: f.reaction, reaction: f.reaction }) }} aria-label="Edit what you said">Edit</button>
        </p>
      ))}
      {!open ? (
        <button className={s.textButton} onClick={() => setOpen(true)}>{said.length ? 'Add a thought' : prompt}</button>
      ) : (
        <div className={s.feedback}>
          {targets.length > 1 && (
            <ChoiceChips className={s.chipsGap} mode="one" label="This is about" options={targets.map((t) => ({ value: t.id, label: t.label }))} value={targets[target].id} onChange={(id) => setTarget(Math.max(0, targets.findIndex((t) => t.id === id)))} />
          )}
          <p className={s.feedbackQ}>{prompt}</p>
          {/* Tapping the lit one again takes it back: a radio group that can be left empty. */}
          <ChoiceChips className={s.chipsGap} mode="one" label={prompt} options={reactionsIn(room).filter((r) => !offer || offer.includes(r.value)).map((r) => ({ value: r.value, label: r.label }))} value={reaction ?? ''} onChange={(v) => setReaction(v === reaction ? undefined : (v as Reaction))} />
          <label className={s.feedbackQ} htmlFor={`note-${targets[0].id}`}>{ask}</label>
          <Dictated value={note} onChange={setNote} max={MAX_ASK} disabled={saving} label={ask === 'What stayed with you?' ? 'Speak what stayed with you' : 'Speak your answer'}>
            <textarea id={`note-${targets[0].id}`} className={s.textarea} maxLength={MAX_ASK} value={note} onChange={(e) => setNote(e.target.value)} disabled={saving} placeholder="Optional — a sentence is plenty." />
          </Dictated>
          <CharCount value={note} />
          <div className={s.notePhrases} role="group" aria-label="Add to the note">
            {quickPhrasesIn(room).map((ph) => (
              <button key={ph} type="button" className={s.chip} onClick={() => setNote(addToNote(note, ph).slice(0, MAX_ASK))} disabled={saving}>{ph}</button>
            ))}
          </div>
          <p className={`${s.feedbackQ} ${s.mtMd}`}>Want more of this?</p>
          <ChoiceChips className={s.chipsGap} mode="one" label="Want more of this?" options={WANT_MORE} value={more ?? ''} onChange={(v) => setMore(v === more ? undefined : (v as WantMore))} />
          <div className={s.actions}>
            <button className={s.primaryButton} onClick={save} disabled={saving || (!reaction && !more && !note.trim())}>{saving ? 'Keeping it…' : 'Keep this'}</button>
            <button className={s.textButton} onClick={() => { setOpen(false); onClose?.(false) }}>Not now</button>
          </div>
        </div>
      )}
    </div>
  )
}
