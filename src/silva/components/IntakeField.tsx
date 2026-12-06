import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../../ds'
import type { Source } from '../lib/sources'
import { sourceInputValue } from '../lib/sourceCapture'
import { intakeFields } from '../lib/intakeFields'
import { domainOf } from '../lib/library'
import { useLinkPreview } from './useLinkPreview'
import styles from './IntakeField.module.css'

const SOURCE_LIST_ID = 'silva-source-suggestions'

export interface IntakeFieldProps {
  onSubmit: (body: string, locator: string, sourceInput: string) => void
  onPhoto: (file: File) => void
  /** A share arriving from elsewhere on the device (lib/sharedIntake.ts) —
   *  pre-fills the field rather than landing silently, so the one moment when
   *  a note is easiest to write isn't thrown away. */
  prefill?: { body: string; locator: string } | null
  /** Set while a photograph is being processed and uploaded. */
  busy?: boolean
  /** Said, not enforced, when what just arrived from the share sheet is a
   *  link the forest already holds (lib/linkDuplicate.ts) — sharing is the
   *  one lane with no memory in it, and an article kept in June looks
   *  exactly like one never seen before. Never blocks the capture: a second
   *  encounter with the same piece is a real thing to record, and only you
   *  know whether this one is. */
  notice?: string | null
  /** Sources already in the collection, offered back as the source field is
   *  typed — so retyping "Meditations" a fourth time completes it rather
   *  than risking a slightly different string that reads as a new book to
   *  `resolveSource`'s similarity check. Absent, the field is exactly the
   *  plain text input it always was. */
  sources?: Source[]
  /** Given the link being typed, the notice to show if the forest already
   *  holds it — the same "said, not enforced" line as `notice`, for a link
   *  pasted by hand rather than shared in. */
  duplicateFor?: (link: string) => string | null
}

/** Type-or-paste intake — one required field, no required metadata beyond it
 *  (SILVA.md "Intake"). Kind and locus are still assigned later, if ever.
 *
 *  Source is the one deliberate exception, and still not required: it's the
 *  piece of context most likely to evaporate before curation ever happens —
 *  you'll remember *why* a line stopped you months from now, not which of
 *  four books you were holding. Offered here as a plain typed line
 *  ("Shelby Foote — The Civil War"), never a picker; resolving that text
 *  into a real Source (reuse a match, create otherwise) happens in App.tsx
 *  (lib/sourceCapture.ts), which is the only place that needs the store. */
export function IntakeField({ onSubmit, onPhoto, prefill = null, busy = false, sources = [], notice = null, duplicateFor }: IntakeFieldProps) {
  const [value, setValue] = useState('')
  const [locator, setLocator] = useState('')
  const [source, setSource] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // The same "Title by Author" string SpecimenPlate's own edit screen
  // reads a source back into (sourceInputValue) — so an option picked here
  // round-trips through `resolveSource` as the exact-match tier rather than
  // merely a close one. De-duplicated: two sources can legitimately share a
  // title (different editions), and a repeated <option> is otherwise just
  // visual noise in the suggestion list.
  const sourceOptions = useMemo(
    () => [...new Set(sources.map(sourceInputValue).filter(Boolean))],
    [sources],
  )

  // A share opens the app straight here, filled in and focused, with the
  // cursor at the end so a note can be added without repositioning first.
  useEffect(() => {
    if (!prefill) return
    setValue(prefill.body)
    setLocator(prefill.locator)
    const field = textareaRef.current
    if (field) {
      field.focus()
      field.setSelectionRange(field.value.length, field.value.length)
    }
  }, [prefill])

  // The link this capture carries, read the same way App will read it on
  // submit — settled for half a second so a URL being typed is not fetched
  // once per keystroke.
  const typedLink = useMemo(() => intakeFields(value, locator).link, [value, locator])
  const [settledLink, setSettledLink] = useState<string | null>(null)
  useEffect(() => {
    const timer = setTimeout(() => setSettledLink(typedLink), typedLink ? 500 : 0)
    return () => clearTimeout(timer)
  }, [typedLink])
  const typedDuplicate = settledLink && duplicateFor ? duplicateFor(settledLink) : null
  const shownNotice = notice ?? typedDuplicate

  function submit() {
    const body = value.trim()
    if (!body && !locator.trim()) return
    onSubmit(body, locator.trim(), source.trim())
    setValue('')
    setLocator('')
    setSource('')
  }

  return (
    <div className={styles.wrap}>
      <textarea
        ref={textareaRef}
        className={styles.textarea}
        aria-label="Type or paste something worth keeping"
        placeholder="Type or paste something worth keeping…"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit()
        }}
        rows={3}
      />

      <input
        className={styles.source}
        value={source}
        onChange={(e) => setSource(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit()
        }}
        // Trimmed from the longer "…(optional — a book, a person, a place)"
        // — with the datalist now doing the job of showing what this field
        // is for (existing sources appear as you type), the parenthetical
        // was mostly just what got clipped first in the narrow field.
        placeholder="Where did you encounter this?"
        aria-label="Where did you encounter this"
        // A native datalist rather than a custom dropdown: it needs no
        // styling of its own to work correctly with a mobile keyboard, and
        // degrades to nothing (a plain text field, exactly as before) if
        // `sources` is ever empty.
        list={sourceOptions.length > 0 ? SOURCE_LIST_ID : undefined}
      />
      {sourceOptions.length > 0 && (
        <datalist id={SOURCE_LIST_ID}>
          {sourceOptions.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </datalist>
      )}

      {/* Only shown once something arrived carrying one — an empty locator
       *  field on every capture would be exactly the required metadata this
       *  lane is meant not to ask for. */}
      {locator && (
        <input
          className={styles.locator}
          value={locator}
          onChange={(e) => setLocator(e.target.value)}
          aria-label="Where this came from"
        />
      )}

      {settledLink && <CapturePreview url={settledLink} />}

      {shownNotice && <p className={styles.notice} role="status">{shownNotice}</p>}

      <div className={styles.actions}>
        <Button className={styles.actionButton} size="sm" onClick={submit} disabled={busy || (!value.trim() && !locator.trim())}>
          Add to the nursery
        </Button>
        {/* The photograph lane. `Image` has been a Kind in the vocabulary with
         *  no way to create one; a picture of a page is a legitimate thing,
         *  deliberately not OCR'd (SILVA.md "Intake"). */}
        <Button className={styles.actionButton} size="sm" variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? 'Adding the photo…' : 'Add a photo'}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          // No `capture`: with it, Android went straight to the camera and
          // a screenshot or a photo already taken could not be chosen at
          // all. Without it the phone offers camera and gallery both.
          className={styles.fileInput}
          onChange={(e) => {
            const file = e.target.files?.[0]
            // Cleared so photographing the same page twice in a row still fires.
            e.target.value = ''
            if (file) onPhoto(file)
          }}
        />
      </div>
    </div>
  )
}

/**
 * What the pasted link is, before it is kept: the page's title, site and
 * image, so a bare URL is recognisable at the moment you decide whether to
 * add a note. Uses the same cache and the same privacy gate as every other
 * preview (lib/linkPrivacy.ts) — a link that may not be fetched simply shows
 * its address.
 */
function CapturePreview({ url }: { url: string }) {
  const preview = useLinkPreview(url)
  const domain = domainOf({ body: url, link: url }, preview)
  return (
    <div className={styles.preview} aria-label="The link you are adding">
      {preview?.image && (
        <img className={styles.previewImage} src={preview.image} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true }} />
      )}
      <div className={styles.previewText}>
        <p className={styles.previewTitle}>{preview?.title || url}</p>
        <p className={styles.previewSite}>{domain}</p>
      </div>
    </div>
  )
}
