import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Button, Field, TextAreaField, ConfirmModal } from '../../ds'
import type { Thing, ThingKind } from '../lib/notion'
import type { Source } from '../lib/sources'
import { inferKind, effectiveLink } from '../lib/kindInference'
import { cuttingGist } from '../lib/cuttings'
import { readImageViewMode, writeImageViewMode, type ImageViewMode } from '../lib/imageViewPref'
import { sourceInputValue } from '../lib/sourceCapture'
import { useDwell } from './useDwell'
import { usePhotoUrl } from './usePhotoUrl'
import { useLinkPreview } from './useLinkPreview'
import styles from './SpecimenPlate.module.css'

const ALL_KINDS: ThingKind[] = ['Passage', 'Observation', 'Dialogue', 'Question', 'Image', 'Link', 'Fragment', 'Mine']

export interface SpecimenPlateProps {
  thing: Thing
  source?: Source
  locusNames?: string[]
  /** `sourceInput` is the raw text from the Source field — resolving it into
   *  a real `sourceId` (reuse a match, create otherwise) needs the store, so
   *  App.tsx does that, not this component. Present only when the save
   *  actually touched the Source field, so a save that never opened it can't
   *  accidentally clear an existing source. */
  onEdit: (id: string, patch: Partial<Thing>, sourceInput?: string) => void
  /** Every source in the collection, offered back as the Source field is
   *  typed. Absent, the field is exactly the plain text input it was. */
  allSources?: Source[]
  /** Lets go of a kept thing from wherever it is being read. Optional so a
   *  surface can present a plate as read-only; every surface that shows a
   *  kept thing currently passes it. */
  onRelease?: (id: string) => void
  /** Deletes the thing outright, with the cleanup Notion cannot do on its
   *  own (App.tsx's `handleDeleteThing`). Optional, same as onRelease. */
  onDelete?: (id: string) => void
  /**
   * Plants a passage taken out of this thing's own page as a new thing of
   * its own — see App.tsx's `handleCutting`.
   *
   * A link is the only thing in the forest with no text of its own: it
   * carries a headline and points at the words, which live elsewhere. That
   * matters more than it looks, because everything underground — the
   * mycorrhiza, the near-neighbour provocations, the walk's affinity step —
   * reads `body`. A forest drifting toward links is one whose serendipity
   * engine has nothing but headlines to think with, and it degrades
   * invisibly.
   *
   * So the cutting: the paragraph that actually stopped you, in the forest
   * as a thing, under the same source and still pointing at the page it came
   * from. Offered only where there is a page to take it from, and only ever
   * by hand — nothing is extracted for you.
   */
  onCutting?: (thing: Thing, body: string) => void
  /**
   * What has already come out of this thing's page (`lib/cuttings.ts`).
   *
   * Taking a cutting used to be silent past the moment of planting: the
   * toast passed, the form closed, and the plate looked exactly as it had
   * before. Tapping **Cutting** again a week later gave the same empty
   * field, with no way to tell whether the passage you were about to
   * transcribe was one you already had. Listed at the head of the form,
   * where that question is actually being asked.
   */
  cuttings?: Thing[]
  /** Called once the plate has genuinely been looked at, not merely rendered
   *  (see useDwell). Both the walk and the scroll pass this, so the history
   *  accrues from all reading rather than only from the ritual. */
  onSeen?: (id: string) => void
  /** The neighbourhood panel, when there is one. Rendered under the actions so
   *  the passage is still the first and largest thing on the plate. */
  children?: React.ReactNode
  /** Leaves the link card out — the detail view sets the page above the
   *  plate in a larger form (LinkHero), and printing it twice is noise. */
  hideLinkCard?: boolean
  /** Set at the head of the plate, above the passage — the detail view puts
   *  a link's page image here, so the link and what you wrote about it are
   *  one specimen rather than two boxes. */
  lead?: React.ReactNode
  /** Set straight after your note, before the plate's dates — the detail
   *  view puts what the page says about itself and the way to open it here. */
  afterNote?: React.ReactNode
  /** Leaves out the kind label, for a surface that already names it. */
  hideKind?: boolean
  /** A photograph failed to load. For a live thing that is almost always a
   *  signed Notion URL past its hour (App.tsx re-reads the row). */
  onImageExpired?: (id: string) => void
  /** Edit's "Add a photo": sends the chosen picture to be attached at once.
   *  Absent, the edit form offers no photo control. */
  onAttachPhoto?: (id: string, file: File) => void
}

/**
 * One thing, mounted and typeset to be read.
 *
 * Shared by the Forest's scroll, today's walk, and anywhere else a thing needs
 * to appear at reading size. SILVA.md is more insistent about this than about
 * anything else in the app — "passages must feel *set*, like type on a plate,
 * never like a text field" — so everything that has since accrued around the
 * passage (label, clearings, actions, neighbourhood) stays visually subordinate
 * to it, and the neighbourhood in particular arrives collapsed.
 */
export function SpecimenPlate({
  thing,
  source,
  locusNames = [],
  onEdit,
  onRelease,
  onDelete,
  onCutting,
  cuttings = [],
  onSeen,
  allSources = [],
  children,
  hideLinkCard = false,
  lead,
  afterNote,
  hideKind = false,
  onImageExpired,
  onAttachPhoto,
}: SpecimenPlateProps) {
  // Unique per plate: the Forest mounts a window of these at once, and a
  // datalist id repeated across them would be duplicate ids in one document.
  const sourceListId = useId()
  const moreId = useId()
  // The same "Title by Author" string `sourceInputValue` reads a source back
  // into, so picking a suggestion resolves as an exact match rather than a
  // near one. De-duplicated — two sources can share a display string.
  const sourceOptions = useMemo(
    () => [...new Set(allSources.map(sourceInputValue).filter(Boolean))],
    [allSources],
  )

  const [editing, setEditing] = useState(false)
  const photoInputRef = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  // Which view — photo or transcribed text — this thing last showed. Only
  // meaningful once both exist; defaults to text (a passage, set to be
  // read) the first time, since the image is supporting evidence for it,
  // not the other way round — but stays remembered per-thing after that.
  const [viewMode, setViewMode] = useState<ImageViewMode>(() => readImageViewMode(thing.id) ?? 'text')
  const [body, setBody] = useState(thing.body)
  const [kind, setKind] = useState<ThingKind | ''>(thing.kind ?? '')
  const [sourceInput, setSourceInput] = useState('')
  const [locator, setLocator] = useState(thing.locator)
  const [note, setNote] = useState(thing.note)
  const [link, setLink] = useState(thing.link ?? '')
  // The cutting form, open beside the thing rather than instead of it.
  const [cuttingOpen, setCuttingOpen] = useState(false)
  const [cutting, setCutting] = useState('')
  // Release and Delete, revealed rather than listed. See the actions row.
  const [moreOpen, setMoreOpen] = useState(false)
  const hasSource = Boolean(thing.sourceId)
  // A Link-kind thing whose own `link` field is empty — a row created or
  // edited straight in Notion, or one kept before Silva started filling
  // `link` at intake — otherwise sat here as an inert wall of text with no
  // card at all. See lib/kindInference.ts's `effectiveLink`.
  const readLink = effectiveLink(thing.body, thing.link)
  // The plain body paragraph and the link card would otherwise both print
  // the same bare URL when there's nothing else to the thing — the card
  // already carries it (as its title, if nothing better), so the paragraph
  // is redundant precisely in the case this exists to fix.
  const bodyIsJustTheLink = Boolean(readLink) && thing.body.trim() === readLink

  const plateRef = useDwell({
    onSeen: () => onSeen?.(thing.id),
    disabled: !onSeen,
  })

  function plantCutting() {
    const body = cutting.trim()
    if (!body || !onCutting) return
    onCutting(thing, body)
    setCutting('')
    setCuttingOpen(false)
  }

  function startEditing() {
    setBody(thing.body)
    setKind(thing.kind ?? '')
    setSourceInput(sourceInputValue(source))
    setLocator(thing.locator)
    setNote(thing.note)
    setLink(thing.link ?? '')
    setEditing(true)
  }

  // Escape backs out of an edit — the same reflex as every other text field on
  // the platform, and the only keyboard affordance this screen needs.
  useEffect(() => {
    if (!editing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditing(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing])

  async function copyBody() {
    try {
      await navigator.clipboard.writeText(thing.body)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // No clipboard permission — the text is on screen and selectable anyway.
    }
  }

  function save() {
    onEdit(
      thing.id,
      {
        body: body.trim(),
        kind: kind || null,
        locator: locator.trim(),
        note: note.trim(),
        link: link.trim() || null,
      },
      sourceInput.trim(),
    )
    setEditing(false)
  }

  if (editing) {
    return (
      <article className={styles.plate}>
        <div className={styles.editBlock}>
          {/* A passage is the whole object of this app and is very often
           *  several lines long — editing it through a 44px single-line input
           *  meant scrolling sideways through your own quotation. */}
          <TextAreaField label="The thing itself" value={body} onChange={(e) => setBody(e.target.value)} rows={6} />
          <div className={styles.kindRow}>
            <select className={styles.select} value={kind} onChange={(e) => setKind(e.target.value as ThingKind | '')}>
              <option value="">No kind set</option>
              {ALL_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setKind(inferKind(body, hasSource, Boolean(link.trim())) ?? '')}
              disabled={!body.trim()}
            >
              Suggest a kind
            </Button>
          </div>
          {/* Ahead of Locator, matching SILVA.md's own label order (source ·
              locator · encountered · kept) — and because a source is the
              thing most likely to be lost if this edit is the last chance to
              record it. Plain typed text, same as at capture. */}
          <Field
            label="Source"
            /* Both facts, in one line each: the field picks a source (or
             * makes one), and renaming a source is an edit to the source,
             * which lives in Roots. The longer version of this explained the
             * mechanism and cost four lines on a phone. */
            hint="Pick one, or type a new name. Rename a source in Roots."
            value={sourceInput}
            onChange={(e) => setSourceInput(e.target.value)}
            placeholder="e.g. Shelby Foote — The Civil War"
            className={styles.sourceInput}
            list={sourceOptions.length > 0 ? sourceListId : undefined}
          />
          {sourceOptions.length > 0 && (
            <datalist id={sourceListId}>
              {sourceOptions.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </datalist>
          )}
          <Field
            label="Locator"
            hint="Where in the source — a page, a timestamp, where you were."
            value={locator}
            onChange={(e) => setLocator(e.target.value)}
            placeholder="e.g. p. 142, or overheard on the 32 tram"
          />
          <TextAreaField
            label="Note"
            hint="Why this. What it rhymed with."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
          />
          <Field label="Link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" />
          {/* No `capture` on the input: the phone then offers the camera
              and the gallery both, so a screenshot or an old photo can go
              beside a passage as easily as a new one. Attached at once, not
              on Save — a photo is not a draft field, and Cancel then reads
              as "keep the words as they were", which is what it does. */}
          {onAttachPhoto && (
            <div className={styles.photoRow}>
              <Button size="sm" variant="outline" onClick={() => photoInputRef.current?.click()}>
                {thing.image ? 'Replace the photo' : 'Add a photo'}
              </Button>
              <span className={styles.photoHint}>Saved straight away. Camera or gallery.</span>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className={styles.fileInput}
                aria-label={thing.image ? 'Replace the photo' : 'Add a photo'}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) onAttachPhoto(thing.id, file)
                }}
              />
            </div>
          )}
          <div className={styles.actions}>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
            <Button size="sm" disabled={!body.trim()} onClick={save}>Save</Button>
          </div>
        </div>
      </article>
    )
  }

  return (
    <article className={styles.plate} ref={plateRef as React.Ref<HTMLElement>}>
      {thing.kind && !hideKind && <p className={styles.kind}>{thing.kind}</p>}
      {lead}
      {thing.image && thing.body && (
        <div className={styles.viewToggle} role="group" aria-label="Show photograph or transcribed text">
          <button
            type="button"
            className={styles.viewToggleBtn}
            data-active={viewMode === 'image'}
            onClick={() => {
              setViewMode('image')
              writeImageViewMode(thing.id, 'image')
            }}
          >
            Photograph
          </button>
          <button
            type="button"
            className={styles.viewToggleBtn}
            data-active={viewMode === 'text'}
            onClick={() => {
              setViewMode('text')
              writeImageViewMode(thing.id, 'text')
            }}
          >
            Text
          </button>
        </div>
      )}
      {thing.image && (!thing.body || viewMode === 'image') && (
        <PlateImage image={thing.image} alt={thing.handle || 'A photographed page'} onError={() => onImageExpired?.(thing.id)} />
      )}
      {thing.body && !bodyIsJustTheLink && (!thing.image || viewMode === 'text') && <p className={styles.body}>{thing.body}</p>}
      {thing.note && <p className={styles.note}>{thing.note}</p>}
      {afterNote}
      <ThingLabel thing={thing} sourceTitle={source?.title} />
      {/* Named as clearings for anyone meeting a bare "What outlasts" on a
       *  plate with no idea what it refers to — the word appears nowhere
       *  else on this screen. */}
      {locusNames.length > 0 && (
        <p className={styles.clearings} aria-label={`In ${locusNames.length === 1 ? 'the clearing' : 'the clearings'} ${locusNames.join(', ')}`}>
          {locusNames.map((name) => (
            <span key={name} className={styles.clearingTag} title="A clearing this belongs to">{name}</span>
          ))}
        </p>
      )}
      {readLink && !hideLinkCard && <LinkCard url={readLink} body={bodyIsJustTheLink ? '' : thing.body} />}
      <div className={styles.plateActions}>
        <Button size="sm" variant="ghost" onClick={startEditing}>Edit</Button>
        <Button size="sm" variant="ghost" onClick={copyBody}>{copied ? 'Copied' : 'Copy'}</Button>
        {/* The way out of the forest. Without it, "compost, not debt" only
         *  applied before a thing was kept — after that the sole way to
         *  remove anything was deleting it in Notion, which is the one route
         *  that strands a path with a dangling end. No confirm, because
         *  release is the one action here that already offers a real way
         *  back (App.tsx's undo toast restores the exact prior state). */}
        {/* Only where there is a page to take one from, and only for a thing
         *  that is already kept — a cutting is something you take from what
         *  is growing, not from a seedling still being decided about.
         *
         *  Labelled with the noun so four actions fit one row on a phone;
         *  the accessible name keeps the whole phrase, which is what a
         *  screen reader reads out and what the guide calls it. */}
        {onCutting && readLink && thing.state === 'Kept' && (
          <Button
            size="sm"
            variant="ghost"
            aria-label="Take a cutting"
            aria-expanded={cuttingOpen}
            onClick={() => setCuttingOpen((open) => !open)}
          >
            Cutting
          </Button>
        )}
        {/* The two ways out, behind one more tap.
         *
         *  Five labels never fitted a plate's width on a phone — four
         *  didn't either, inside the walk's narrower frame — and a row that
         *  wraps mid-word reads as a mistake rather than a design. Revealing
         *  them also happens to put the irreversible pair one deliberate
         *  step away from a thumb, which is the same reasoning that already
         *  puts Delete last and behind a confirm.
         *
         *  A revealed row, not a floating menu: the nursery's "+ Why" and
         *  the neighbourhood panel are the same gesture, and this way there
         *  is no popover to position, dismiss or trap focus in. */}
        {(onRelease || onDelete) && (
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={moreOpen}
            aria-controls={moreId}
            onClick={() => setMoreOpen((open) => !open)}
          >
            {moreOpen ? 'Less' : 'More'}
          </Button>
        )}
      </div>
      {moreOpen && (
        <div className={styles.plateActions} id={moreId}>
          {onRelease && (
            <Button size="sm" variant="ghost" onClick={() => onRelease(thing.id)}>Release</Button>
          )}
          {/* Last, and the only one that asks first — the order runs from
           *  harmless to irreversible, so the sharp edge is never where a
           *  thumb lands by accident. */}
          {onDelete && (
            <Button size="sm" variant="ghost" onClick={() => setConfirmingDelete(true)}>Delete</Button>
          )}
        </div>
      )}
      {cuttingOpen && onCutting && (
        <div className={styles.cutting}>
          {cuttings.length > 0 && (
            <div className={styles.cuttingsTaken}>
              <p className={styles.cuttingsTakenLabel}>
                {cuttings.length === 1 ? 'One cutting already' : `${cuttings.length} cuttings already`}
              </p>
              <ul className={styles.cuttingsList}>
                {cuttings.map((taken) => (
                  <li key={taken.id}>
                    {cuttingGist(taken)}
                    {taken.state === 'Understory' && <span className={styles.cuttingsState}> — in the nursery</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className={styles.cuttingHint}>
            {cuttings.length > 0
              ? 'Another passage from the same page — they stack up like a book\u2019s, rather than replacing each other.'
              : 'The passage you took from it — in your own transcription, as if you had typed it out of a book.'}
          </p>
          <textarea
            className={styles.cuttingField}
            aria-label="The passage you took from this"
            placeholder="Paste or type the passage…"
            value={cutting}
            onChange={(e) => setCutting(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && cutting.trim()) plantCutting()
            }}
            rows={4}
          />
          <div className={styles.cuttingActions}>
            <Button size="sm" variant="ghost" onClick={() => { setCutting(''); setCuttingOpen(false) }}>
              Cancel
            </Button>
            {/* The nursery, like every other arrival — SILVA.md: "Everything
             *  arrives unkept". A cutting is a new thing and gets its own
             *  decision, even though the thing it came from is already kept. */}
            <Button size="sm" disabled={!cutting.trim()} onClick={plantCutting}>Add to the nursery</Button>
          </div>
        </div>
      )}
      {onDelete && (
        <ConfirmModal
          isOpen={confirmingDelete}
          title="Delete this thing"
          message="This leaves the collection for good, along with any path drawn to it. Notion keeps it in its own trash for 30 days if you need it back. To simply let it go instead, use Release — it stays in the collection as compost."
          confirmText="Delete"
          variant="danger"
          onCancel={() => setConfirmingDelete(false)}
          onConfirm={() => {
            setConfirmingDelete(false)
            onDelete(thing.id)
          }}
        />
      )}
      {children}
    </article>
  )
}

/** A photographed page, in the same framed, low-key treatment as a link
 *  card's own image (see LinkCard below) — a border and rounded corners,
 *  never a drop shadow: SILVA.md's "depth read through an inset line" rule
 *  applies as much to a photograph as to a plate. */
function PlateImage({ image, alt, onError }: { image: string; alt: string; onError?: () => void }) {
  const src = usePhotoUrl(image)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (!src) return null
  // A failed photograph says so in words instead of a broken-image glyph,
  // and asks once for a fresh URL — keyed on the src, so a refreshed one
  // gets its own chance to load.
  if (failedSrc === src) return <p className={styles.imageMissing}>The photograph could not be loaded just now.</p>
  return (
    <img
      className={styles.image}
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => {
        setFailedSrc(src)
        onError?.()
      }}
    />
  )
}

/** A link, shown the way a label would print it: host and path, without the
 *  scheme's noise, truncated rather than wrapping across the plate. */
function displayUrl(url: string): string {
  try {
    const parsed = new URL(url)
    const shown = `${parsed.host}${parsed.pathname === '/' ? '' : parsed.pathname}`
    return shown.length > 48 ? `${shown.slice(0, 48)}…` : shown
  } catch {
    return url.length > 48 ? `${url.slice(0, 48)}…` : url
  }
}

/**
 * A link's Open Graph card — image, title, description, site — the same
 * framed, low-key treatment as a photographed page's `.image` (a border and
 * rounded corners, no drop shadow, no vignette or colour fade), so a Link
 * and an Image thing read as visual cousins rather than two unrelated
 * kinds. Degrades gracefully at every stage: no fetch yet, a fetch with no
 * image, or a fetch that failed all fall back to the plain host/path line
 * this used to be unconditionally — nothing here ever blocks reading.
 */
function LinkCard({ url, body = '' }: { url: string; body?: string }) {
  const preview = useLinkPreview(url)
  const [imageFailed, setImageFailed] = useState(false)

  // The plate already prints the body at reading size, and a link kept from
  // a share sheet *is* its own headline — the card underneath then repeated
  // it word for word, twice on one plate, the second time in small grey
  // type. So the card keeps its image, standfirst and site, and drops the
  // line the plate has already said. `startsWith` rather than equality
  // because a share sheet's title arrives with the publication stapled to
  // the end of it, and stays that way until Keep trims it
  // (lib/linkFacts.ts).
  const title = preview?.title || ''
  const echoesBody = Boolean(title) && collapse(body).startsWith(collapse(title))

  if (!preview || (!title && !preview.image) || (echoesBody && !preview.image && !preview.description)) {
    return (
      <p className={styles.linkRow}>
        <a className={styles.link} href={url} target="_blank" rel="noopener noreferrer">
          {displayUrl(url)}
        </a>
      </p>
    )
  }

  return (
    <a className={styles.linkCard} href={url} target="_blank" rel="noopener noreferrer">
      {preview.image && !imageFailed && (
        <img className={styles.linkCardImage} src={preview.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} />
      )}
      <span className={styles.linkCardBody}>
        {!echoesBody && <span className={styles.linkCardTitle}>{title || displayUrl(url)}</span>}
        {preview.description && <span className={styles.linkCardDesc}>{preview.description}</span>}
        <span className={styles.linkCardSite}>{preview.siteName}</span>
      </span>
    </a>
  )
}

/** Whitespace-and-case flattened, for comparing two renderings of what is
 *  meant to be the same headline. */
function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase()
}

/** Specimen-label order per SILVA.md: source · locator · encountered · kept.
 *  Source/locator read fine unlabelled (a title, a page reference); the two
 *  dates don't — "2025-10-05 · 2026-08-18" doesn't say which is which — so
 *  those get an explicit, low-key field word (a colour shift, not a pill:
 *  the herbarium label is engraved text, not a chip). Collapsed to one date
 *  when they're the same day, the common case for a thing kept straight
 *  from a fresh note. */
function ThingLabel({ thing, sourceTitle }: { thing: Thing; sourceTitle?: string }) {
  const values = [sourceTitle, thing.locator].filter(Boolean) as string[]
  // "sown" and "grown" rather than "encountered" and "kept" — the two dates
  // are the two ends of the same life, and the nursery already casts an
  // arrival as a seedling waiting to be planted out or not. Label layer
  // only: the Notion properties are still `Encountered` and `Kept`, and
  // the *act* is still Keep. Verb and timestamp, not two names for one
  // thing — you keep it, and from that day it grows.
  const dated = thing.kept && thing.kept !== thing.encountered
    ? [{ field: 'sown', value: thing.encountered }, { field: 'grown', value: thing.kept }]
    : [{ field: 'grown', value: thing.kept ?? thing.encountered }]

  return (
    <p className={styles.label}>
      {values.map((value, i) => (
        <span key={value}>
          {i > 0 && <span className={styles.labelSep}> · </span>}
          {value}
        </span>
      ))}
      {dated.map((d, i) => (
        <span key={d.field}>
          {(values.length > 0 || i > 0) && <span className={styles.labelSep}> · </span>}
          <span className={styles.labelField}>{d.field}</span> {d.value}
        </span>
      ))}
    </p>
  )
}
