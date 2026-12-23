import { useState, useMemo, useRef, useEffect } from 'react'
import { collectOptions } from './notion.js'
import { todayKey } from './dates.js'
import { foldText } from './search.js'
import { getClient } from './store.js'
import { isWebUrl } from './links.js'
export { isWebUrl }
import { fieldsFrom, readLink } from './fromLink.js'
import { formatMedium } from './dates.js'
import ChipInput from './ChipInput.jsx'
import PlaceInput from './PlaceInput.jsx'
import PhotoField from './PhotoField.jsx'
import TicketsField from './TicketsField.jsx'
import Lightbox from './Lightbox.jsx'
import { NameIcon, TextIcon, LinkIcon, CategoryIcon, PlaceIcon, TagIcon, HourglassIcon, CalendarIcon, CoinIcon } from './icons.jsx'

// Create or edit one item. Everything but a Name is optional — this is a low-friction
// backlog, so you can jot a bare idea now and flesh it out later. Category is a single
// chip, Place is Google-autocompleted (with plain-text fallback), Tags are freeform.
// `offline` comes from App (live mode and no connection): uploads need Notion, so the
// photo/ticket pickers say so instead of failing. It used to be read off a client this
// editor built for itself, whose `offline` flag was never set — so it was always false.
export default function EntryEditor({ initial, entries, onSave, onCancel, onDelete, dirtyRef, saving, error, offline = false }) {
  const isNew = !initial.id

  const [name, setName] = useState(initial.name || '')
  const [description, setDescription] = useState(initial.description || '')
  const [link, setLink] = useState(initial.link || '')
  const [category, setCategory] = useState(initial.category ? [initial.category] : [])
  const [place, setPlace] = useState(initial.place || '')
  const [placeUrl, setPlaceUrl] = useState(initial.placeUrl || '')
  const [tags, setTags] = useState(initial.tags || [])
  // Cost in lei — a bare number, optional. Kept as a string in the field (empty = unpriced);
  // coerced to a number | null on submit.
  const [cost, setCost] = useState(initial.cost != null ? String(initial.cost) : '')
  const [dateExpiring, setDateExpiring] = useState(initial.dateExpiring || '')
  const [plannedDate, setPlannedDate] = useState(initial.plannedDate || '')
  // Start time only — no end time tracked. Meaningless without a plannedDate, so clearing
  // the date clears the time too (see the date field's onChange below).
  const [plannedTime, setPlannedTime] = useState(initial.plannedTime || '')
  // Going answers "have I decided to go", separate from Attended's "did it happen" — it
  // only means anything once there's a Planned Date, so it clears along with the date.
  const [going, setGoing] = useState(Boolean(initial.going))
  // Attended is toggled from the list (round ✓) and the detail view, never here — but we
  // carry the existing value through so editing an already-attended item doesn't clear it.
  // Skipped and Paid go the same way, where the database has them.
  const attended = Boolean(initial.attended)
  const kept = Object.fromEntries(['skipped', 'paid'].filter(k => initial[k] !== undefined).map(k => [k, initial[k]]))
  // A new day for something you had skipped puts it back on the list, as the Plan sheet does.
  const again = (day) => (initial.skipped && day && day !== initial.plannedDate && day >= todayKey() ? { skipped: false } : {})
  const nameRef = useRef(null)
  const client = useMemo(() => getClient(), [])

  // Photo: uploads the moment it's picked (see PhotoField); `pendingPhoto` holds the
  // not-yet-attached result, `photoRemoved` marks the existing one for removal. Neither is
  // drafted — photos need a live save, unlike the plain-text fields.
  const [pendingPhoto, setPendingPhoto] = useState(null)
  const [photoRemoved, setPhotoRemoved] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [ticketsBusy, setTicketsBusy] = useState(false)
  const [lightboxSrc, setLightboxSrc] = useState(null)

  // Tickets: the CURRENT desired final set (existing ones from `initial.tickets`, minus any
  // removed this session, plus any freshly uploaded) — TicketsField only curates this list;
  // the whole thing is written to Notion in one go on Save (see notionClient.setTickets).
  const [tickets, setTicketsState] = useState(initial.tickets || [])

  // The first ticket for something ahead says you are going, as paying for it does. The switch above shows it, and
  // turning that off wins; taking the ticket out again takes it back.
  const [byTicket, setByTicket] = useState(false)
  function changeTickets(list) {
    setTicketsState(list)
    if (list.length && !tickets.length && !initial.tickets?.length && !going && !attended && plannedDate >= todayKey()) { setGoing(true); setByTicket(true) }
    else if (!list.length && byTicket) { setGoing(false); setByTicket(false) }
  }

  // A picked photo's local preview is a blob: URL — release it whenever it's replaced or
  // the editor closes without saving, so we don't leak it. NOT when it WAS just saved,
  // though: in demo/fixture mode (no Notion token), that preview blob URL is literally the
  // photo's persisted url (fixtureClient.uploadFile has no real backend to hand back a
  // separate one) — revoking it on the unmount-after-save would make the just-saved photo
  // vanish immediately. This ref, set synchronously in submit(), tells the cleanup to skip
  // that one case.
  const photoSavedRef = useRef(false)
  useEffect(() => () => {
    if (pendingPhoto?.previewUrl && !photoSavedRef.current) URL.revokeObjectURL(pendingPhoto.previewUrl)
  }, [pendingPhoto])
  // A save that failed leaves the editor open with the photo still pending — it wasn't
  // saved after all, so a later replace/cancel/close must release its preview again.
  useEffect(() => { if (error) photoSavedRef.current = false }, [error])
  // Tickets uploaded this session carry blob: previews; release them when the editor
  // closes. (The saved row never points at them: it uses the upload ref / Notion's URL.)
  const ticketsRef = useRef(tickets)
  ticketsRef.current = tickets
  useEffect(() => () => {
    for (const t of ticketsRef.current) if (t?.pending && t.previewUrl) URL.revokeObjectURL(t.previewUrl)
  }, [])

  const categoryOptions = useMemo(() => collectOptions(entries, 'category'), [entries])
  const tagOptions = useMemo(() => collectOptions(entries, 'tags'), [entries])

  useEffect(() => { if (isNew) nameRef.current?.focus() }, [isNew])

  // Field checks that block Save, each shown under its field. Kept to what would
  // otherwise be lost or rejected: a link that isn't a web address (Notion's URL field
  // would store it, but every Open button would then go nowhere) and a cost that isn't a
  // number of lei 0 or more (it used to be dropped silently on save).
  const linkError = link.trim() && !isWebUrl(link.trim()) ? 'Use a full web address, starting with https://' : ''
  const costError = !tags.includes('free') && cost.trim() !== '' && !(Number.isFinite(Number(cost)) && Number(cost) >= 0)
    ? 'Cost is a number of lei, 0 or more — or leave it empty.' : ''
  const canSave = name.trim().length > 0 && !saving && !photoBusy && !ticketsBusy

  // Unsaved changes, for App's "Discard your changes?" on Cancel and on the phone's Back.
  const snapshot = JSON.stringify([name, description, link, category, place, placeUrl, tags, cost, dateExpiring, plannedDate, plannedTime, going, tickets.map(t => t.fileUploadId || t.url).join('|'), Boolean(pendingPhoto), photoRemoved])
  const [initialSnapshot] = useState(snapshot)
  const dirty = snapshot !== initialSnapshot
  useEffect(() => {
    if (!dirtyRef) return
    dirtyRef.current = dirty
  }, [dirty, dirtyRef])
  useEffect(() => () => { if (dirtyRef) dirtyRef.current = false }, [dirtyRef])

  // Adding something already on the list is the easiest duplicate to make (Radar-B and
  // Claude add rows too). Names are compared with case and Romanian diacritics folded.
  const duplicate = useMemo(() => {
    if (!isNew) return null
    const n = foldText(name)
    if (n.length < 4) return null
    return (entries || []).find(e => foldText(e.name) === n) ?? null
  }, [isNew, name, entries])

  // Delete is two taps — the first arms it, the second sends the row to Notion's trash.
  const [confirmDelete, setConfirmDelete] = useState(false)

  // A new item can start from a link: the page's own event data fills whatever is still empty.
  const [linkNote, setLinkNote] = useState('')
  const readUrl = useRef('')
  const empty = useRef(null)
  empty.current = { name: !name.trim(), description: !description.trim(), category: !category.length, place: !place.trim(), cost: cost.trim() === '' && !tags.includes('free'), dates: !plannedDate && !dateExpiring }
  async function fillFrom(raw) {
    const url = raw.trim()
    if (!isNew || !isWebUrl(url) || url === readUrl.current) return
    readUrl.current = url
    if (offline) { setLinkNote('You’re offline, so the page can’t be read. The link is kept.'); return }
    setLinkNote('Reading the page…')
    const page = await readLink(url)
    if (readUrl.current !== url) return
    if (!page) { setLinkNote('That page couldn’t be read. The link is kept; the rest is yours to fill in.'); return }
    // Asked again now: you may have typed while it was being read.
    const free = empty.current, f = fieldsFrom(page, entries), done = []
    const put = (word, open, value, set) => { if (open && value) { set(value); done.push(word) } }
    put('name', free.name, f.name, setName)
    put('description', free.description, f.description, setDescription)
    put('category', free.category, f.category, (v) => setCategory([v]))
    put('place', free.place, f.place, (v) => { setPlace(v); setPlaceUrl(f.placeUrl) })
    if (free.dates) {
      put(f.plannedTime ? 'date and time' : 'date', true, f.plannedDate, (v) => { setPlannedDate(v); setPlannedTime(f.plannedTime) })
      put(f.plannedDate ? '' : 'last day', true, f.dateExpiring, setDateExpiring)
    }
    put('price', free.cost, f.cost, setCost)
    put('free', free.cost, f.free, () => setTags((t) => [...t, 'free']))
    const words = done.filter(Boolean), e = page.event
    setLinkNote([
      words.length ? `Filled in from the page: ${words.join(', ')}.` : 'Nothing on that page to add.',
      e?.over ? 'It looks like it is over.' : e?.dates > 1 ? `It lists ${e.dates} dates up to ${formatMedium(e.until)}; pick yours under Planned.` : '',
    ].filter(Boolean).join(' '))
  }
  const linkField = (
    <div className="field">
      <label htmlFor="f-link"><LinkIcon /> Link {isNew && <span className="opt">— paste one and the rest fills in where it can</span>}</label>
      <input id="f-link" type="url" inputMode="url" value={link} placeholder="https://…" onChange={e => setLink(e.target.value)}
        onPaste={e => { const text = e.clipboardData?.getData('text') ?? ''; if (!link && isWebUrl(text.trim())) { e.preventDefault(); setLink(text.trim()); fillFrom(text) } }}
        onBlur={e => fillFrom(e.target.value)}
        aria-invalid={linkError ? true : undefined} aria-describedby={linkError ? 'f-link-err' : undefined} />
      {linkError && <p className="field-error" id="f-link-err">{linkError}</p>}
      {linkNote && !linkError && <p className="hint" role="status">{linkNote}</p>}
    </div>
  )

  // Whether the tickets set actually changed, so a Save that only edited (say) the
  // description doesn't trigger a needless extra Tickets write.
  function ticketsChanged() {
    const key = (list) => list.map(t => t.fileUploadId || t.url).join('|')
    return key(tickets) !== key(initial.tickets || [])
  }

  function submit(e) {
    e?.preventDefault()
    if (!canSave) return
    // Save stays pressable with a field error showing: a disabled button explains
    // nothing, and the error can sit under the sticky action bar on a phone. Pressing it
    // takes you to the first field that needs fixing instead.
    const invalid = linkError ? 'f-link' : costError ? 'f-cost' : null
    if (invalid) {
      const el = document.getElementById(invalid)
      el?.focus()
      el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
      return
    }
    let photoAction
    if (pendingPhoto) { photoAction = { type: 'set', ref: pendingPhoto.ref, name: pendingPhoto.name }; photoSavedRef.current = true }
    else if (photoRemoved) photoAction = { type: 'remove' }
    const ticketsAction = ticketsChanged() ? { files: tickets } : undefined

    onSave({
      id: initial.id ?? null,
      name: name.trim(),
      description: description.trim(),
      link: link.trim(),
      category: category[0] || null,
      place: place.trim(),
      placeUrl: placeUrl.trim(),
      tags,
      cost: tags.includes('free') || cost.trim() === '' ? null : Number(cost),
      dateExpiring: dateExpiring || null,
      plannedDate: plannedDate || null,
      plannedTime: plannedDate ? (plannedTime || null) : null,
      going: plannedDate ? going : false,
      attended,
      ...kept,
      ...again(plannedDate),
      dateAdded: initial.dateAdded || todayKey(),
      photoAction,
      ticketsAction,
    })
  }

  function onKeyDown(e) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit(e)
  }

  return (
    <form className="editor" onSubmit={submit} onKeyDown={onKeyDown} noValidate>
      <div className="editor-head">
        <div>
          <h2 className="ct-title">{isNew ? <>Add to your <em>list</em></> : <>Edit <em>this</em></>}</h2>
          <p className="sub">{isNew ? 'Something to go and see — a bare idea is enough to start.' : 'Refine what you’re keeping.'}</p>
        </div>
      </div>

      {error && <div className="error-note" aria-live="polite">{error}</div>}

      {isNew && linkField}

      <div className="field">
        <label htmlFor="f-name"><NameIcon /> Name</label>
        <input id="f-name" ref={nameRef} type="text" value={name}
          placeholder="What is it?" onChange={e => setName(e.target.value)} />
        {duplicate && (
          <p className="dup-hint" role="status">
            Already on your list{duplicate.attended ? ' (attended)' : duplicate.skipped ? ' (skipped)' : ''} — this would add a second one.
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="f-desc"><TextIcon /> Description</label>
        <textarea id="f-desc" value={description} placeholder="Notes, programme, why it caught your eye…" onChange={e => setDescription(e.target.value)} />
      </div>

      <div className="field-grid">
        <div className="field">
          <label><CategoryIcon /> Category</label>
          <ChipInput values={category} options={categoryOptions} onChange={setCategory} kind="category" single placeholder="one — e.g. Event, Culture, Art" />
        </div>
        {!isNew && linkField}
      </div>

      <div className="field">
        <label><PlaceIcon /> Place</label>
        <PlaceInput value={place} url={placeUrl} onChange={({ place: p, placeUrl: u }) => { setPlace(p); setPlaceUrl(u) }} />
      </div>

      {/* Cost is meaningless on a free thing — so the field is hidden entirely once "free"
          is tagged (and any value is dropped on save, below), rather than shown with a note. */}
      {!tags.includes('free') && (
        <div className="field">
          <label htmlFor="f-cost"><CoinIcon /> Cost <span className="opt">— one ticket, in lei, optional</span></label>
          <input id="f-cost" type="number" inputMode="decimal" min="0" step="1" value={cost}
            placeholder="e.g. 80" onChange={e => setCost(e.target.value)}
            aria-invalid={costError ? true : undefined} aria-describedby={costError ? 'f-cost-err' : undefined} />
          {costError && <p className="field-error" id="f-cost-err">{costError}</p>}
        </div>
      )}

      <div className="field">
        <label><TagIcon /> Tags</label>
        <ChipInput values={tags} options={tagOptions} onChange={setTags} kind="tag" placeholder="free, ticketed, outdoor, with-friends…" />
      </div>

      <div className={`field-grid${plannedDate ? ' has-time' : ''}`}>
        {/* The two dates are deliberately unconstrained against each other: a ticket
            window often closes BEFORE the day you attend (expiry < planned), and an
            exhibition's run can end after the day you pick (planned < expiry) — both are
            normal. A min/max pairing here once blocked saving perfectly valid entries. */}
        <div className="field">
          <label htmlFor="f-exp"><HourglassIcon /> Expires <span className="opt">— deadline to act</span></label>
          <input id="f-exp" type="date" value={dateExpiring} onChange={e => setDateExpiring(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="f-when"><CalendarIcon /> Planned <span className="opt">— when you'll go</span></label>
          <input id="f-when" type="date" value={plannedDate}
            onChange={e => { const v = e.target.value; setPlannedDate(v); if (!v) { setPlannedTime(''); setGoing(false) } }} />
          {/* Going is separate from a bare Planned Date: the date/time just means "this is
              when it happens", not "I've committed" — a concert you're still deciding on
              still wants its date tracked. Only surfaces once there's a date to anchor it;
              a plain checkbox row (same pattern as Settings' reminder toggle) reads as part
              of the field instead of a badge stuck on underneath it. */}
          {plannedDate && (
            <label className="check-row">
              <input type="checkbox" className="ct-switch" checked={going} onChange={e => setGoing(e.target.checked)} />
              <span>I've decided I'm going</span>
            </label>
          )}
        </div>
        {/* Start time gets its own column rather than squeezing into Planned's — that kept
            Expires and Planned at mismatched widths. Only once a date's picked: a time
            with no day to anchor it to means nothing. No end time: the app tracks a fixed
            start, not a duration. */}
        {plannedDate && (
          <div className="field time-field">
            <label htmlFor="f-time">Time <span className="opt">— optional</span></label>
            <input id="f-time" type="time" value={plannedTime} onChange={e => setPlannedTime(e.target.value)}
              aria-label="Start time (optional)" title="Start time — optional" />
          </div>
        )}
      </div>

      <PhotoField
        client={client}
        nameHint={name}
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
      {lightboxSrc && <Lightbox src={lightboxSrc} alt={name} onClose={() => setLightboxSrc(null)} />}

      <TicketsField
        client={client}
        tickets={tickets}
        onChange={changeTickets}
        onBusyChange={setTicketsBusy}
        saving={saving}
        offline={offline}
      />
      {byTicket && going && <p className="hint" role="status">You have a ticket, so this is marked as going.</p>}

      {/* Sticks to the bottom of the screen while the form scrolls: the editor is long on
          a phone, and Save used to be a scroll away from every field but Tickets. */}
      <div className="btn-row editor-actions">
        <button type="submit" className="btn primary" disabled={!canSave}>{saving ? 'Saving…' : isNew ? 'Add to list' : 'Save changes'}</button>
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
        {!isNew && onDelete && (
          <button
            type="button"
            className={`btn-ghost danger${confirmDelete ? ' armed' : ''}`}
            disabled={saving}
            onClick={() => { if (confirmDelete) onDelete(initial); else setConfirmDelete(true) }}
            onBlur={() => setConfirmDelete(false)}
          >
            {confirmDelete ? 'Tap again to delete' : 'Delete'}
          </button>
        )}
      </div>
    </form>
  )
}
