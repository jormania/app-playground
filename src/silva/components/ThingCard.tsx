import { useState } from 'react'
import type { Thing } from '../lib/notion'
import type { LinkPreview } from '../lib/linkPreviewCache'
import { useLinkPreview } from './useLinkPreview'
import { domainOf, highlightRuns, isLinkThing, kindGroupOf, linkOf, titleOf } from '../lib/library'
import { formatShortDate } from '../lib/dates'
import styles from './ThingCard.module.css'

export type CardLayout = 'card' | 'row'

export interface ThingCardProps {
  thing: Thing
  layout: CardLayout
  sourceTitle?: string
  /** The query being searched, if any — its terms are marked in the title,
   *  the note and the excerpt. */
  highlight?: string
  /** A line saying why this thing is here ("Found in your note"). */
  reason?: string
  selected?: boolean
  /** True once the link has been opened from Silva (lib/opened.ts). */
  opened?: boolean
  onOpen: (id: string) => void
  /** Called when the link itself is followed from the card. */
  onVisit?: (id: string) => void
  /** A preview the parent already holds (the library's cache map), shown
   *  until — or instead of — the card's own fetch. */
  preview?: LinkPreview | null
}

/**
 * A thing as it appears in a collection — the library's grid, a list, a
 * search result, the overview — as against the plate it is *read* on.
 *
 * Links get the richest treatment because a link is the one kind whose
 * substance is somewhere else: the page's image, the site's mark and name,
 * the standfirst, and then your note, which is the only part of a link that
 * is actually yours. Every other kind is its own words, set in the plate's
 * serif and clamped. The hierarchy is the same in both layouts: title first,
 * your note second, technical facts (site, date, kind) last and smallest.
 *
 * The whole card opens the thing's detail; the site line is a real link to
 * the page, so a link can be followed without opening anything first.
 */
export function ThingCard({ thing, layout, sourceTitle, highlight = '', reason, selected, opened, onOpen, onVisit, preview: known = null }: ThingCardProps) {
  const link = linkOf(thing)
  const isLink = isLinkThing(thing)
  // Only links fetch: a passage that happens to carry a link (a cutting) is
  // set as words, and need not cost a request to be listed.
  const fetched = useLinkPreview(isLink ? link : null)
  const preview = fetched ?? known
  const title = titleOf(thing, preview)
  const domain = link ? domainOf(thing, preview) : null
  const date = thing.kept ?? thing.encountered
  const group = kindGroupOf(thing)
  const excerpt = isLink ? (preview?.description ?? '') : ''

  return (
    <article
      className={styles.card}
      data-layout={layout}
      data-group={group}
      data-selected={selected || undefined}
    >
      <button
        type="button"
        className={styles.hit}
        onClick={() => onOpen(thing.id)}
        aria-label={`Open: ${title.slice(0, 120)}`}
      />
      {isLink && layout === 'card' && <CardImage preview={preview} />}
      <div className={styles.body}>
        {!isLink && <p className={styles.kind}>{thing.kind ?? labelOfGroup(group)}</p>}
        <h3 className={isLink ? styles.linkTitle : styles.passage} data-clamp={layout}>
          <Marked text={title} query={highlight} />
        </h3>
        {excerpt && layout === 'card' && <p className={styles.excerpt}>{excerpt}</p>}
        {thing.note && (
          <p className={styles.note}>
            <Marked text={thing.note} query={highlight} />
          </p>
        )}
        {reason && <p className={styles.reason}>{reason}</p>}
        <p className={styles.meta}>
          {isLink && domain && (
            <a
              className={styles.site}
              href={link ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onVisit?.(thing.id)}
              title={`Open ${domain} in a new tab`}
            >
              <Favicon preview={preview} domain={domain} />
              <span className={styles.siteName}>{domain}</span>
            </a>
          )}
          {!isLink && sourceTitle && <span className={styles.source}>{sourceTitle}</span>}
          {date && <span className={styles.date}>{formatShortDate(date)}</span>}
          {thing.favourite && <span className={styles.mark} title="A favourite">Favourite</span>}
          {isLink && opened === false && <span className={styles.unopened} title="Not yet opened from Silva">Not yet opened</span>}
          {(thing.tags ?? []).slice(0, 3).map((tag) => <span key={tag} className={styles.tag}>{tag}</span>)}
        </p>
      </div>
      {isLink && layout === 'row' && <RowThumb preview={preview} />}
    </article>
  )
}

function labelOfGroup(group: string): string {
  return group === 'notes' ? 'Note' : group === 'questions' ? 'Question' : group === 'images' ? 'Image' : 'Passage'
}

function Marked({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>
  return (
    <>
      {highlightRuns(text, query).map((run, i) => (run.match ? <mark key={i} className={styles.markText}>{run.text}</mark> : <span key={i}>{run.text}</span>))}
    </>
  )
}

/** The page's own image, framed like a plate's photograph. An image that
 *  fails to load — an expired CDN URL, a hotlink block — is simply not
 *  shown, rather than leaving a broken-image glyph on the card. */
function CardImage({ preview }: { preview: LinkPreview | null }) {
  const [failed, setFailed] = useState(false)
  if (!preview?.image || failed) return <div className={styles.imagePlaceholder} aria-hidden="true" />
  return (
    <img
      className={styles.image}
      src={preview.image}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  )
}

function RowThumb({ preview }: { preview: LinkPreview | null }) {
  const [failed, setFailed] = useState(false)
  if (!preview?.image || failed) return null
  return (
    <img
      className={styles.thumb}
      src={preview.image}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  )
}

/** The site's mark, or its initial when there is none to show. */
export function Favicon({ preview, domain }: { preview: LinkPreview | null; domain: string }) {
  const [failed, setFailed] = useState(false)
  if (preview?.favicon && !failed) {
    return (
      <img
        className={styles.favicon}
        src={preview.favicon}
        alt=""
        width={16}
        height={16}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    )
  }
  return <span className={styles.monogram} aria-hidden="true">{domain.charAt(0).toUpperCase()}</span>
}
