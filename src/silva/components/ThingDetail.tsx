import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Thing, ThingCapabilities } from '../lib/notion'
import type { Source } from '../lib/sources'
import type { Locus } from '../lib/loci'
import type { Path } from '../lib/paths'
import type { LinkPreview } from '../lib/linkPreviewCache'
import type { SeenMap } from '../lib/seen'
import { useBackToClose } from '../../shared/useBackToClose'
import { useLinkPreview } from './useLinkPreview'
import { SpecimenPlate } from './SpecimenPlate'
import { Neighbourhood } from './Neighbourhood'
import { ThingCard, Favicon } from './ThingCard'
import { cuttingsFrom } from '../lib/cuttings'
import { domainOf, isLinkThing, linkOf, titleOf } from '../lib/library'
import { isBareUrl } from '../lib/kindInference'
import { formatShortDate } from '../lib/dates'
import styles from './ThingDetail.module.css'

export interface ThingDetailProps {
  thing: Thing
  things: Thing[]
  sources: Source[]
  loci: Locus[]
  paths: Path[]
  vectorsById: Map<string, Float32Array>
  previews: Map<string, LinkPreview>
  opened: SeenMap
  capabilities: ThingCapabilities
  allTags: string[]
  showGraph: boolean
  onClose: () => void
  onOpenThing: (id: string) => void
  onVisit: (id: string) => void
  onEdit: (id: string, patch: Partial<Thing>, sourceInput?: string) => void
  onRelease: (id: string) => void
  onDelete: (id: string) => void
  onCutting: (thing: Thing, body: string) => void
  onSeen: (id: string) => void
  onMakePath: (fromId: string, toId: string, why: string) => void
  onImageExpired: (id: string) => void
  /** Opens the library narrowed to one site. */
  onBrowseDomain: (domain: string) => void
}

/**
 * One thing, opened: the plate it is read on, with everything around it
 * that helps you do something with it — the page it points at, your tags,
 * the paths you walked from it and the threads Silva noticed, and what else
 * you kept from the same site or root.
 *
 * Presented as a sheet over whatever you were browsing, so closing it puts
 * you back exactly where you were, scroll and filters intact: a side panel
 * on a wide screen (master and detail side by side), the whole screen on a
 * phone. Back — the gesture, the button, Escape — closes it.
 */
export function ThingDetail(props: ThingDetailProps) {
  const {
    thing, things, sources, loci, paths, vectorsById, previews, opened, capabilities, allTags, showGraph,
    onClose, onOpenThing, onVisit, onEdit, onRelease, onDelete, onCutting, onSeen, onMakePath, onImageExpired,
    onBrowseDomain,
  } = props
  const headingId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  useBackToClose(true, onClose)

  // Moving from one thing to another inside the sheet (a related card) keeps
  // the sheet — and its one history entry — and starts the new thing at the
  // top, with focus where a keyboard user expects it.
  useEffect(() => {
    scrollRef.current?.scrollTo?.({ top: 0 })
    closeRef.current?.focus({ preventScroll: true })
  }, [thing.id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // An Escape inside a field belongs to the field (the plate's edit
      // form backs out on it); only a bare Escape closes the sheet.
      const target = e.target as HTMLElement | null
      if (e.key === 'Escape' && !target?.closest('input, textarea, select, [role="dialog"]')) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const source = thing.sourceId ? sources.find((s) => s.id === thing.sourceId) : undefined
  const locusById = useMemo(() => new Map(loci.map((l) => [l.id, l])), [loci])
  const link = linkOf(thing)
  const isLink = isLinkThing(thing)
  const preview = useLinkPreview(link)
  const domain = link ? domainOf(thing, preview) : null
  const kept = useMemo(() => things.filter((t) => t.state === 'Kept'), [things])

  const sameSite = useMemo(
    () => (domain ? kept.filter((t) => t.id !== thing.id && domainOf(t, previews.get(linkOf(t) ?? '')) === domain) : []),
    [domain, kept, thing.id, previews],
  )
  const sameRoot = useMemo(
    () => (thing.sourceId ? kept.filter((t) => t.id !== thing.id && t.sourceId === thing.sourceId && !sameSite.includes(t)) : []),
    [thing.sourceId, thing.id, kept, sameSite],
  )

  const plateHasHeadline = Boolean(thing.body.trim()) && !isBareUrl(thing.body)

  return (
    <aside className={styles.sheet} aria-labelledby={headingId} role="complementary">
      <div className={styles.bar}>
        <button ref={closeRef} type="button" className={styles.close} onClick={onClose}>
          <span aria-hidden="true">←</span> Back
        </button>
        <h2 id={headingId} className={styles.barTitle}>{isLink ? 'Link' : thing.kind ?? 'Thing'}</h2>
        {capabilities.favourite && thing.state === 'Kept' && (
          <button
            type="button"
            className={styles.favourite}
            aria-pressed={Boolean(thing.favourite)}
            onClick={() => onEdit(thing.id, { favourite: !thing.favourite })}
          >
            {thing.favourite ? '★ Favourite' : '☆ Favourite'}
          </button>
        )}
      </div>

      <div className={styles.scroll} ref={scrollRef}>
        <SpecimenPlate
          key={`plate-${thing.id}`}
          thing={thing}
          source={source}
          locusNames={thing.lociIds.map((id) => locusById.get(id)?.name).filter((n): n is string => Boolean(n))}
          onEdit={onEdit}
          onRelease={onRelease}
          onDelete={onDelete}
          onCutting={onCutting}
          cuttings={cuttingsFrom(thing, things)}
          onSeen={onSeen}
          allSources={sources}
          hideLinkCard={isLink}
          hideKind
          // One specimen, not two boxes: the page's image heads the plate,
          // and what the page says about itself, with the way to open it,
          // follows your note.
          lead={isLink && link ? (
            <LinkLead
              preview={preview}
              headline={plateHasHeadline ? null : titleOf(thing, preview)}
            />
          ) : undefined}
          afterNote={isLink && link ? (
            <LinkPage
              url={link}
              preview={preview}
              domain={domain}
              headline={titleOf(thing, preview)}
              plateHasHeadline={plateHasHeadline}
              openedOn={opened[thing.id]}
              onVisit={() => onVisit(thing.id)}
              onBrowseDomain={domain && sameSite.length > 0 ? () => onBrowseDomain(domain) : undefined}
            />
          ) : undefined}
          onImageExpired={onImageExpired}
        >
          <Neighbourhood
            thing={thing}
            things={things}
            paths={paths}
            vectorsById={vectorsById}
            onMakePath={onMakePath}
            showGraph={showGraph}
          />
        </SpecimenPlate>

        {capabilities.tags && thing.state !== 'Released' && (
          <TagEditor key={`tags-${thing.id}`} tags={thing.tags ?? []} allTags={allTags} onChange={(tags) => onEdit(thing.id, { tags })} />
        )}

        {sameSite.length > 0 && domain && (
          <section className={styles.section} aria-label={`More from ${domain}`}>
            <h3 className={styles.sectionTitle}>More from {domain}</h3>
            <div className={styles.related}>
              {sameSite.slice(0, 4).map((t) => (
                <ThingCard key={t.id} thing={t} layout="row" opened={Boolean(opened[t.id])} onOpen={onOpenThing} onVisit={onVisit} />
              ))}
            </div>
            {sameSite.length > 4 && (
              <button type="button" className={styles.more} onClick={() => onBrowseDomain(domain)}>
                All {sameSite.length + 1} from {domain}
              </button>
            )}
          </section>
        )}

        {sameRoot.length > 0 && source && (
          <section className={styles.section} aria-label={`Also from ${source.title}`}>
            <h3 className={styles.sectionTitle}>Also from {source.title}</h3>
            <div className={styles.related}>
              {sameRoot.slice(0, 4).map((t) => (
                <ThingCard key={t.id} thing={t} layout="row" sourceTitle={source.title} onOpen={onOpenThing} onVisit={onVisit} />
              ))}
            </div>
          </section>
        )}
      </div>
    </aside>
  )
}

/** The head of a link's plate: the page's own image, mounted like a
 *  photograph on the sheet, and — when the body is only the URL, so the
 *  plate has no words of its own to set — the page's title in their place. */
function LinkLead({ preview, headline }: { preview: LinkPreview | null; headline: string | null }) {
  const [imageFailed, setImageFailed] = useState(false)
  const image = preview?.image && !imageFailed ? preview.image : null
  if (!image && !headline) return null
  return (
    <>
      {image && (
        <img className={styles.leadImage} src={image} alt="" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} />
      )}
      {headline && <p className={styles.leadTitle}>{headline}</p>}
    </>
  )
}

/** What the page says about itself, and the way there, set under your note
 *  inside the same plate. The site and year are not repeated: the plate's
 *  own label line already carries the root and its year. */
function LinkPage({
  url, preview, domain, headline, plateHasHeadline, openedOn, onVisit, onBrowseDomain,
}: {
  url: string
  preview: LinkPreview | null
  domain: string | null
  headline: string
  plateHasHeadline: boolean
  openedOn?: string
  onVisit: () => void
  onBrowseDomain?: () => void
}) {
  const [copied, setCopied] = useState(false)
  // The plate sets the body as its headline; the page's own title is worth
  // a line only when it says something different.
  const pageTitle = plateHasHeadline && preview?.title && preview.title.trim().toLowerCase() !== headline.trim().toLowerCase()
    ? preview.title
    : null
  const description = preview?.description && preview.description.trim().toLowerCase() !== headline.trim().toLowerCase()
    ? preview.description
    : null

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // The address is on screen and selectable.
    }
  }

  return (
    <section className={styles.page} aria-label="The page">
      {(pageTitle || description) && (
        <div className={styles.pageSays}>
          {domain && (
            <p className={styles.pageFrom}>
              <Favicon preview={preview} domain={domain} />
              <span>From {preview?.siteName && preview.siteName !== domain ? preview.siteName : domain}</span>
            </p>
          )}
          {pageTitle && <p className={styles.pageTitle}>{pageTitle}</p>}
          {description && <p className={styles.pageDesc}>{description}</p>}
        </div>
      )}
      <div className={styles.pageActions}>
        <a className={styles.openButton} href={url} target="_blank" rel="noopener noreferrer" onClick={onVisit}>
          Open the page <span aria-hidden="true">↗</span>
        </a>
        <button type="button" className={styles.secondary} onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
        {onBrowseDomain && (
          <button type="button" className={styles.secondary} onClick={onBrowseDomain}>Everything from this site</button>
        )}
      </div>
      <p className={styles.pageFoot}>
        <span className={styles.url}>{url}</span>
        <span>{openedOn ? `Last opened from Silva ${formatShortDate(openedOn)}` : 'Not yet opened from Silva'}</span>
      </p>
    </section>
  )
}

/** Tags as removable chips and one field to add more — comma or Enter
 *  adds, existing tags are offered back as you type. Saved on every change:
 *  there is no form to submit. */
function TagEditor({ tags, allTags, onChange }: { tags: string[]; allTags: string[]; onChange: (tags: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const listId = useId()
  const suggestions = allTags.filter((t) => !tags.some((own) => own.toLowerCase() === t.toLowerCase()))

  function add(raw: string) {
    const tag = raw.replace(/,/g, ' ').replace(/\s+/g, ' ').trim()
    setDraft('')
    if (!tag || tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return
    onChange([...tags, tag])
  }

  return (
    <section className={styles.section} aria-label="Tags">
      <h3 className={styles.sectionTitle}>Tags</h3>
      <p className={styles.hint}>Handles for finding this again — practical, not thematic. Themes are what clearings are for.</p>
      <div className={styles.tags}>
        {tags.map((tag) => (
          <span key={tag} className={styles.tag}>
            {tag}
            <button type="button" className={styles.tagRemove} aria-label={`Remove the tag ${tag}`} onClick={() => onChange(tags.filter((t) => t !== tag))}>×</button>
          </span>
        ))}
        <input
          className={styles.tagInput}
          value={draft}
          list={suggestions.length > 0 ? listId : undefined}
          placeholder={tags.length ? 'Add another…' : 'Add a tag…'}
          aria-label="Add a tag"
          onChange={(e) => {
            const value = e.target.value
            if (value.endsWith(',')) add(value.slice(0, -1))
            else setDraft(value)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add(draft)
            } else if (e.key === 'Backspace' && !draft && tags.length > 0) {
              onChange(tags.slice(0, -1))
            }
          }}
          onBlur={() => draft.trim() && add(draft)}
        />
        {suggestions.length > 0 && (
          <datalist id={listId}>
            {suggestions.map((t) => <option key={t} value={t} />)}
          </datalist>
        )}
      </div>
    </section>
  )
}
