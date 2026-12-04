import { Fragment, useEffect, useState } from 'react'
import { sortByDateDesc, formatShort, keyToDate, monthLabel } from './dates.js'
import { snippet } from './search.js'
import { span } from './rediscover.js'
import EntryMeta from './EntryMeta.jsx'
import Lightbox from './Lightbox.jsx'
import PhotoImg from './PhotoImg.jsx'
import { PeopleIcon, TagIcon } from './icons.jsx'

// Primary read view: reverse-chronological list, grouped under subtle month headers so a
// growing journal stays scannable.
//
// Each row has ONE open control — a button over its date, title and excerpt — with the
// filter chips and the photo as separate controls beside it (a row that was itself a
// role="button" with buttons inside it read as one muddled control to a screen reader).
// A click anywhere else on the card still opens it, for the mouse.
//
// While searching, the excerpt shows the text around the match, the words marked. When
// the search is one tag or one person, a thread card sums it up first: how many, over
// what stretch, and who or what most often comes with it (tap to narrow further).
//
// A long journal renders in pages of PAGE rows ("Show more"), so a thousand delights
// don't all reach the DOM on first paint.
const PAGE = 150

function monthKeyOf(dateKey) {
  const d = keyToDate(dateKey)
  return d ? `${d.getFullYear()}-${d.getMonth()}` : ''
}

// Interrupted, unfinished delights kept locally — shown above the list so they're
// easy to pick back up. Resume reopens the editor seeded from the draft.
function DraftsStrip({ drafts, onResume, onDiscard }) {
  if (!drafts.length) return null
  return (
    <div className="drafts-strip">
      <div className="drafts-head">unfinished · kept on this device</div>
      {drafts.map(d => (
        <div key={d.date} className="draft-row">
          <button className="draft-open" onClick={() => onResume(d.date)} title="Resume this draft">
            <span className="row-date">{formatShort(d.date)}</span>
            <span className="draft-title">{d.title?.trim() || d.entry?.trim() || 'untitled draft'}</span>
            <span className="draft-pill">draft</span>
          </button>
          <button className="draft-discard" onClick={() => onDiscard(d.date)} aria-label="Discard draft" title="Discard draft">Discard</button>
        </div>
      ))}
    </div>
  )
}

function ThreadCard({ thread, label, onChip }) {
  if (!thread) return null
  return (
    <section className="thread-card" aria-label={`About ${label}`}>
      <p className="thread-line">
        <b>{label}</b> · {thread.count} {thread.count === 1 ? 'delight' : 'delights'}
        <span className="thread-span"> · {span(thread.first, thread.last)}{thread.years > 1 ? ` · ${thread.years} years` : ''}</span>
      </p>
      {(thread.people.length > 0 || thread.tags.length > 0) && (
        <div className="meta-row">
          <span className="field-label">often with</span>
          {thread.people.map(p => (
            <button key={`p-${p.name}`} type="button" className="chip person" onClick={() => onChip('people', p.name)} title={`Narrow to delights with ${p.name} too`}>
              <PeopleIcon /> {p.name} · {p.count}
            </button>
          ))}
          {thread.tags.map(t => (
            <button key={`t-${t.name}`} type="button" className="chip tag" onClick={() => onChip('tags', t.name)} title={`Narrow to delights tagged ${t.name} too`}>
              <TagIcon /> {t.name} · {t.count}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

function Excerpt({ text, query }) {
  const parts = query ? snippet(text, query) : null
  if (!parts) return text ? <div className="row-excerpt">{text}</div> : null
  return <div className="row-excerpt">{parts.map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : <Fragment key={i}>{p.text}</Fragment>))}</div>
}

export default function ListView({ entries, total, drafts = [], onResumeDraft, onDiscardDraft, onOpen, onChip, emptyMessage, query, thread, threadLabel, onStale }) {
  const [lightbox, setLightbox] = useState(null) // null | { src, alt }
  const [shown, setShown] = useState(PAGE)
  // A new search starts from the first page again.
  useEffect(() => { setShown(PAGE) }, [query])

  if (!entries.length) {
    return (
      <>
        <DraftsStrip drafts={drafts} onResume={onResumeDraft} onDiscard={onDiscardDraft} />
        <div className="empty">
          <p>{emptyMessage || 'No delights yet. The first one is waiting to be noticed.'}</p>
        </div>
      </>
    )
  }

  const sorted = sortByDateDesc(entries)
  const count = entries.length
  const countText = (total != null && count !== total)
    ? `${count} of ${total} delights`
    : `${count} ${count === 1 ? 'delight' : 'delights'}`
  const visible = sorted.slice(0, shown)

  let lastMonth = null
  return (
    <div className="list">
      <DraftsStrip drafts={drafts} onResume={onResumeDraft} onDiscard={onDiscardDraft} />
      <ThreadCard thread={thread} label={threadLabel} onChip={onChip} />
      <div className="list-count" aria-live="polite">{countText}</div>
      {visible.map(e => {
        const mk = monthKeyOf(e.date)
        const showDivider = mk !== lastMonth
        lastMonth = mk
        const d = keyToDate(e.date)
        return (
          <Fragment key={e.id}>
            {showDivider && d && <div className="list-divider">{monthLabel(d.getFullYear(), d.getMonth())}</div>}
            <article className="entry-row" onClick={() => onOpen(e)}>
              <div className="row-main">
                <button type="button" className="row-open" onClick={ev => { ev.stopPropagation(); onOpen(e) }}>
                  <span className="row-top">
                    <span className="row-date">{formatShort(e.date)}</span>
                    <span className="row-title">{e.title || 'untitled'}</span>
                    {e.pending && <span className="pending-pill" title="Saved on this device — will sync to Notion when you’re online">{e.blocked ? 'not synced' : 'unsynced'}</span>}
                  </span>
                  <Excerpt text={e.entry} query={query} />
                </button>
                <EntryMeta people={e.people} tags={e.tags} onChip={onChip} />
              </div>
              {e.photo && (
                <button
                  type="button"
                  className="photo-thumb photo-thumb-sepia"
                  title="View photo"
                  aria-label={`Photo: ${e.title || 'untitled'}`}
                  onClick={ev => { ev.stopPropagation(); setLightbox({ src: e.photo.url, alt: e.title }) }}
                >
                  <PhotoImg src={e.photo.url} loading="lazy" onStale={onStale} />
                </button>
              )}
            </article>
          </Fragment>
        )
      })}
      {sorted.length > shown && (
        <button type="button" className="btn row-more" onClick={() => setShown(n => n + PAGE)}>
          Show {Math.min(PAGE, sorted.length - shown)} more · {sorted.length - shown} older
        </button>
      )}
      {lightbox && <Lightbox src={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} />}
    </div>
  )
}
