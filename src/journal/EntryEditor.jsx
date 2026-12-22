import Ask from './Ask.jsx'
import { useConfirm } from '../shared/useConfirm'
import { useState, useMemo, useEffect, useRef } from 'react'
import { wordCount, collectOptions } from './notion.js'
import { findByDate, formatHuman, entriesOnSameDay, todayKey } from './dates.js'
import { getDraft, saveDraft, clearDraft, getClient, getEditDraft, saveEditDraft, clearEditDraft } from './store.js'
import TagInput from './TagInput.jsx'
import PhotoField from './PhotoField.jsx'
import Lightbox from './Lightbox.jsx'
import Dictate from './Dictate.jsx'
import { TitleIcon, DateIcon, EntryIcon, TagIcon, PeopleIcon, HistoryIcon } from './icons.jsx'

// Create or edit one delight. Enforces the journal's single hard rule at the app
// level — one entry per calendar date — by detecting a clash and offering to open
// the existing entry rather than silently creating a duplicate (Notion itself
// won't stop two pages sharing a Date).
export default function EntryEditor({ initial, entries, onSave, onSaveDraft, onCancel, onOpenExisting, onOnThisDay, saving, error, offline, backRef, conflict, onUseTheirs }) {
  const isNew = !initial.id
  // Resilience: for a new entry, pick up any locally-saved draft for this date so a
  // failed save or closed tab never loses what was written.
  const draft = isNew ? getDraft(initial.date) : null
  const seed = draft || initial

  const [title, setTitle] = useState(seed.title || '')
  const [date, setDate] = useState(seed.date || initial.date || '')
  const [text, setText] = useState(seed.entry || '')
  const [tags, setTags] = useState(seed.tags || [])
  const [people, setPeople] = useState(seed.people || [])
  const titleRef = useRef(null)
  // Unsaved edits to this saved delight, left by a closed tab or a crash — offered back,
  // never applied unasked. Only when they differ from what Notion holds now.
  const [savedEdit, setSavedEdit] = useState(() => {
    const d = !isNew ? getEditDraft(initial.id) : null
    if (!d) return null
    const same = (d.title || '') === (initial.title || '') && (d.entry || '') === (initial.entry || '') && d.date === initial.date &&
      JSON.stringify(d.tags || []) === JSON.stringify(initial.tags || []) && JSON.stringify(d.people || []) === JSON.stringify(initial.people || [])
    if (same) { clearEditDraft(initial.id); return null }
    return d
  })
  function restoreEdit() {
    setTitle(savedEdit.title || ''); setDate(savedEdit.date || initial.date); setText(savedEdit.entry || '')
    setTags(savedEdit.tags || []); setPeople(savedEdit.people || [])
    setSavedEdit(null)
  }
  function dropEdit() { clearEditDraft(initial.id); setSavedEdit(null) }

  // Photo: uploads the moment it's picked (see PhotoField); `pendingPhoto` holds
  // the not-yet-attached result, `photoRemoved` marks the existing one for removal.
  // Neither is drafted locally — photos need a live save, unlike text.
  const [pendingPhoto, setPendingPhoto] = useState(null)
  const [photoRemoved, setPhotoRemoved] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [lightboxSrc, setLightboxSrc] = useState(null)
  const client = useMemo(() => getClient(), [])

  // A picked photo's local preview is a blob: URL — release it whenever it's
  // replaced or the editor closes, so we don't leak it.
  useEffect(() => () => { if (pendingPhoto?.previewUrl) URL.revokeObjectURL(pendingPhoto.previewUrl) }, [pendingPhoto])

  const tagOptions = useMemo(() => collectOptions(entries, 'tags'), [entries])
  const peopleOptions = useMemo(() => collectOptions(entries, 'people'), [entries])
  const pastCount = useMemo(() => entriesOnSameDay(entries, date).length, [entries, date])

  const count = wordCount(text)
  const inRange = count >= 25 && count <= 500

  // One-per-date clash: an entry on this date that isn't the one we're editing.
  const clash = useMemo(() => {
    const existing = findByDate(entries, date)
    return existing && existing.id !== initial.id ? existing : null
  }, [entries, date, initial.id])

  // A delight is something already noticed — never a future, scheduled date.
  const today = todayKey()
  const isFuture = date > today

  // For existing entries, whether anything has actually been changed (used to
  // confirm before discarding edits; new entries are auto-drafted, so no guard).
  const dirty = !isNew && (
    title !== (initial.title || '') || date !== (initial.date || '') || text !== (initial.entry || '') ||
    JSON.stringify(tags) !== JSON.stringify(initial.tags || []) ||
    JSON.stringify(people) !== JSON.stringify(initial.people || []) ||
    Boolean(pendingPhoto) || photoRemoved
  )

  const canSave = text.trim().length > 0 && date && !clash && !isFuture && !saving && !photoBusy
  const hasContent = title.trim() || text.trim() || tags.length || people.length

  // Keep an in-progress delight to finish later. The auto-draft below already
  // persists it; this makes the intent explicit and returns to the list.
  function handleSaveDraft() {
    if (hasContent) saveDraft(date, { id: null, title, date, entry: text, tags, people })
    else clearDraft(date)
    onSaveDraft(Boolean(hasContent))
  }

  const [ask, question] = useConfirm()
  const askDiscard = () => ask({ title: 'Discard your changes?', message: 'What you changed in this delight goes. The saved one stays as it was.', yes: 'Discard', no: 'Keep writing', danger: true })
  function leave() {
    clearEditDraft(initial.id)
    onCancel()
  }

  async function handleCancel() {
    if (isNew) {
      // A new entry auto-drafts as you type; cancelling means "don't keep it", so
      // clear that draft rather than leaving an orphan in the drafts strip.
      if (hasContent && !(await ask({ title: 'Discard this delight?', message: 'It won’t be kept as a draft.', yes: 'Discard', no: 'Keep writing', danger: true }))) return
      clearDraft(date)
      return onCancel()
    }
    if (dirty && !(await askDiscard())) return
    leave()
  }

  // The phone's Back (App.jsx asks through `backRef`; false keeps the editor open). A
  // stray back gesture must never cost words: a new delight is kept as a draft, exactly
  // as Save draft would (the auto-draft already holds it), rather than asking whether to
  // throw it away; changes to a saved delight ask first, as Cancel does.
  function requestBack() {
    if (isNew) { handleSaveDraft(); return true }
    if (dirty) {
      // Back wants its answer now: stay, ask, and leave once it is yes.
      void askDiscard().then((yes) => { if (yes) leave() })
      return false
    }
    leave()
    return true
  }
  if (backRef) backRef.current = requestBack

  // Edits to a saved delight are kept on this device as you type (not while an earlier
  // unsaved edit is still on offer, which would overwrite it).
  useEffect(() => {
    if (isNew || savedEdit) return
    if (dirty) saveEditDraft(initial.id, { title, date, entry: text, tags, people })
  }, [isNew, savedEdit, dirty, initial.id, title, date, text, tags, people])

  // Quick entry: drop the cursor into the Title for a new delight.
  useEffect(() => { if (isNew) titleRef.current?.focus() }, [isNew])

  // Auto-persist the draft for new entries on every change (cheap, local-only). Drafts are
  // keyed by date, so moving the date moves the draft: the copy left under the old date
  // used to linger in the "unfinished" strip after the delight itself was saved.
  const draftDateRef = useRef(date)
  useEffect(() => {
    if (!isNew) return
    if (draftDateRef.current !== date) { clearDraft(draftDateRef.current); draftDateRef.current = date }
    if (title || text || tags.length || people.length) {
      saveDraft(date, { id: null, title, date, entry: text, tags, people })
    }
  }, [isNew, title, date, text, tags, people])

  function submit(e, { force = false } = {}) {
    e?.preventDefault()
    if (!canSave) return
    let photoAction
    if (pendingPhoto) photoAction = { type: 'set', ref: pendingPhoto.ref, name: pendingPhoto.name }
    else if (photoRemoved) photoAction = { type: 'remove' }
    onSave({ id: initial.id ?? null, title: title.trim(), date, entry: text, tags, people, photoAction }, { force })
  }

  // ⌘/Ctrl+Enter saves from anywhere in the form.
  function onKeyDown(e) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit(e)
  }

  return (
    <form className="editor" onSubmit={submit} onKeyDown={onKeyDown}>
      <div className="editor-head">
        <div>
          <h2>{isNew ? <>A new <em>delight</em></> : <>Edit <em>delight</em></>}</h2>
          <p className="sub">
            {isNew ? 'Retrace the texture of something you noticed today.' : `Written for ${formatHuman(date)}.`}
          </p>
        </div>
        {pastCount > 0 && (
          <button type="button" className="btn btn-sm" onClick={() => onOnThisDay(date)} title="Past delights from this day">
            <HistoryIcon /> On this day
          </button>
        )}
      </div>

      {savedEdit && (
        <div className="banner restore-note" role="status">
          <span>Unsaved changes to this delight from {new Date(savedEdit.savedAt).toLocaleString()} are kept on this device.</span>
          <span className="banner-actions">
            <button type="button" onClick={restoreEdit}>Restore</button>
            <button type="button" onClick={dropEdit}>Discard</button>
          </span>
        </div>
      )}
      {conflict ? (
        <div className="error-note conflict-note" role="alert">
          <p><b>This delight changed elsewhere</b> since you opened it — on another device, or in Notion. Your words are still here, and kept on this device.</p>
          <p className="conflict-theirs">Notion now has: “{conflict.remote?.title || 'untitled'}” — {String(conflict.remote?.entry || '').slice(0, 140)}{String(conflict.remote?.entry || '').length > 140 ? '…' : ''}</p>
          <div className="btn-row">
            <button type="button" className="btn btn-sm" onClick={() => submit(null, { force: true })} disabled={saving}>Save mine over it</button>
            <button type="button" className="btn btn-sm" onClick={onUseTheirs} disabled={saving}>Read Notion’s version</button>
          </div>
        </div>
      ) : error && <div className="error-note" aria-live="polite">{error}</div>}

      <div className="field">
        <label htmlFor="f-title"><TitleIcon /> Title</label>
        <input id="f-title" className="title-input" ref={titleRef} type="text" value={title}
          placeholder="Name its essence in a few words…" onChange={e => setTitle(e.target.value)} />
      </div>

      <div className="field">
        <label htmlFor="f-date"><DateIcon /> Date</label>
        <input id="f-date" type="date" value={date} max={today} onChange={e => setDate(e.target.value)} />
        {clash && (
          <div className="dupe-warn">
            There's already a delight on {formatHuman(date)} — “{clash.title || 'untitled'}”.{' '}
            <a role="button" tabIndex={0} onClick={() => onOpenExisting(clash)} onKeyDown={e => e.key === 'Enter' && onOpenExisting(clash)}>Open it instead</a>.
          </div>
        )}
        {isFuture && <div className="dupe-warn">A delight is something already noticed — choose today or earlier.</div>}
      </div>

      <div className="field">
        <label htmlFor="f-entry"><EntryIcon /> Entry</label>
        <textarea id="f-entry" value={text} placeholder="Write it down before it dissolves…" onChange={e => setText(e.target.value)} />
        <div className="entry-meta">
          <Dictate offline={offline} value={text} onChange={setText} />
          <span className={`wordcount ${inRange ? 'in-range' : ''}`}>{count} {count === 1 ? 'word' : 'words'}</span>
        </div>
      </div>

      <PhotoField
        client={client}
        dateKey={date}
        currentPhoto={initial.photo || null}
        removed={photoRemoved}
        pending={pendingPhoto}
        saving={saving}
        offline={offline}
        onPicked={setPendingPhoto}
        onBusyChange={setPhotoBusy}
        onRemove={() => setPhotoRemoved(true)}
        onUndoRemove={() => setPhotoRemoved(false)}
        onClearPending={() => setPendingPhoto(null)}
        onView={() => setLightboxSrc(pendingPhoto ? pendingPhoto.previewUrl : initial.photo?.url)}
      />
      {lightboxSrc && <Lightbox src={lightboxSrc} alt={title} onClose={() => setLightboxSrc(null)} />}

      <div className="field">
        <label><TagIcon /> Tags</label>
        <TagInput values={tags} options={tagOptions} onChange={setTags} kind="tag" placeholder="emergent themes — type and press Enter" />
      </div>

      <div className="field">
        <label><PeopleIcon /> People</label>
        <TagInput values={people} options={peopleOptions} onChange={setPeople} kind="person" placeholder="anyone who appears" />
      </div>

      <div className="btn-row">
        <button type="submit" className="btn primary" disabled={!canSave}>{saving ? 'Saving…' : isNew ? 'Keep this delight' : 'Save changes'}</button>
        {isNew && <button type="button" className="btn" onClick={handleSaveDraft} disabled={!hasContent} title="Keep it as a draft to finish later">Save draft</button>}
        <button type="button" className="btn-ghost" onClick={handleCancel}>Cancel</button>
      </div>
      <Ask question={question} />
    </form>
  )
}
