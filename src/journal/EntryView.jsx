import { useEffect, useMemo, useRef, useState } from 'react'
import { formatHuman, formatMedium, entriesOnSameDay } from './dates.js'
import { CountIcon, BackIcon, NextIcon, HistoryIcon, ShareIcon, MailIcon, PeopleIcon, TagIcon } from './icons.jsx'
import Lightbox from './Lightbox.jsx'
import PhotoImg from './PhotoImg.jsx'
import { related, describeReason } from './connections.js'
import { shareEntry, shareByEmail } from './share.js'
import { paragraphs } from '../shared/text'
import { useSwipePager } from '../shared/useSwipePager'

// Single-delight read view, in the grammar Wanderlist's item view settled on (which
// came from The Long Listen): the date as a small kicker above the title, the photo
// (tap for full size), the essayette as paragraphs, then each fact under its own small
// capitalised label — People, Tags — each only when it has something to say. Chips
// still filter the list. One actions row closes it: Email and Share, with one-word
// labels on a phone, and the word count beside them.
//
// Header: Back + Edit sit together on the left (Back drops to its arrow on a phone);
// On this day, when there is one, hugs the right.
//
// Previous/Next walk the order the delight was opened from (App.jsx's viewOrder): a
// swipe on the page, the arrow keys, or the bar fixed to the foot of the screen.
// Shared gesture and motion: src/shared/useSwipePager; this file draws the bar.
//
// "Related" closes the page: up to four other delights that share a person, a tag, the
// calendar day, or distinctive words with this one (connections.js), each with its
// reason in words. Opening one keeps the pager's order; it isn't a step in it.
export default function EntryView({ entry, entries, index, onBack, onEdit, onChip, onOnThisDay, prev, next, position, count, onGo, onStale, paging = true }) {
  const pastCount = useMemo(() => entriesOnSameDay(entries, entry.date).length, [entries, entry.date])
  const kin = useMemo(() => (index ? related(index, entry.id) : []), [index, entry.id])
  const paras = paragraphs(entry.entry)
  const people = entry.people || []
  const tags = entry.tags || []
  const [lightboxOpen, setLightboxOpen] = useState(false)
  // Only surfaced after the OS share sheet isn't available and we copied to
  // the clipboard instead — the native sheet already gives its own feedback.
  const [shareStatus, setShareStatus] = useState(null) // null | 'copied' | 'copied-photo' | 'error'
  // Email always opens a mailto: link (visibly obvious on its own), but the
  // photo-copied-to-clipboard part needs its own callout since nothing else
  // signals it happened.
  const [emailPhotoCopied, setEmailPhotoCopied] = useState(false)
  const [emailBusy, setEmailBusy] = useState(false)

  // Moving to another delight lands on its title, so a keyboard or screen-reader user
  // starts reading the new one at the top (not on a pager button at the far end).
  const titleRef = useRef(null)
  const shownId = useRef(entry.id)
  useEffect(() => {
    if (shownId.current === entry.id) return
    shownId.current = entry.id
    setLightboxOpen(false)
    setShareStatus(null)
    setEmailPhotoCopied(false)
    titleRef.current?.focus({ preventScroll: true })
  }, [entry.id])
  const { ref: pageRef, dx, style: pageStyle, bind, go } = useSwipePager({
    onPrev: prev && onGo ? () => onGo(prev) : null,
    onNext: next && onGo ? () => onGo(next) : null,
    disabled: !paging || lightboxOpen,
  })

  async function handleShare() {
    setShareStatus(null)
    const result = await shareEntry(entry)
    if (!result.ok) {
      setShareStatus('error')
    } else if (result.copied) {
      setShareStatus(result.withPhoto ? 'copied-photo' : 'copied')
    } else {
      return
    }
    window.setTimeout(() => setShareStatus(null), 4000)
  }

  // Always a mailto: link (correct subject/body on every mail client, no
  // exceptions) — when there's a photo, it's copied to the clipboard first
  // so it can be pasted into the compose window that opens, since mailto:
  // itself can never carry an attachment. shareByEmail() itself must be
  // called synchronously, right from this click (not after an earlier
  // await), so its clipboard write still counts as part of the user's
  // gesture — see its own comment. Waiting for `ready` before opening the
  // mailto: link (rather than firing both at once) is deliberate too: open
  // the mail app first and the paste can land before the copy actually
  // finished, especially once the tab backgrounds.
  async function handleEmail() {
    setEmailPhotoCopied(false)
    const { mailto, ready } = shareByEmail(entry)
    setEmailBusy(true)
    const copied = await ready
    setEmailBusy(false)
    if (copied) {
      setEmailPhotoCopied(true)
      window.setTimeout(() => setEmailPhotoCopied(false), 6000)
    }
    window.location.href = mailto
  }

  const chip = (kind, value) => onChip
    ? <button key={value} type="button" className={`chip ${kind}`} onClick={() => onChip(kind === 'person' ? 'people' : 'tags', value)} title={`Filter by ${value}`}>{value}</button>
    : <span key={value} className={`chip ${kind}`}>{value}</span>

  return (
    <>
    <article className={`entry-view${prev || next ? ' has-pager' : ''}${dx ? ' is-paging' : ''}`} ref={pageRef} {...bind} style={pageStyle}>
      <div className="detail-head">
        <div className="detail-nav">
          <button className="btn btn-back" onClick={onBack} aria-label="Back"><BackIcon /> <span className="lbl-full">Back</span></button>
          <button className="btn" onClick={() => onEdit(entry)} title="Edit this delight">Edit</button>
        </div>
        {pastCount > 0 && (
          <button className="btn" onClick={() => onOnThisDay(entry.date)} title="Past delights from this day">
            <HistoryIcon /> On this day
          </button>
        )}
      </div>

      {/* The kicker: when it was noticed, above what it was. */}
      <p className="ev-kicker">
        {formatHuman(entry.date)}
        {entry.pending && <span className="pending-pill" title="Saved on this device — will sync to Notion when you’re online">unsynced</span>}
      </p>
      <h1 ref={titleRef} tabIndex={-1}>{entry.title || 'untitled'}</h1>

      {entry.photo && (
        <div className="entry-photo" data-no-swipe>
          <button type="button" className="photo-thumb photo-thumb-plain" onClick={() => setLightboxOpen(true)} title="View full size">
            <PhotoImg src={entry.photo.url} onStale={onStale} />
          </button>
        </div>
      )}
      {lightboxOpen && entry.photo && <Lightbox src={entry.photo.url} alt={entry.title} onClose={() => setLightboxOpen(false)} />}

      {paras.length > 0 && (
        <div className="ev-body">{paras.map((p, i) => <p key={i}>{p}</p>)}</div>
      )}

      {people.length > 0 && (
        <section className="ev-section" aria-labelledby="ev-h-people">
          <h2 className="ev-label" id="ev-h-people"><PeopleIcon /> People</h2>
          <div className="meta-row">{people.map(p => chip('person', p))}</div>
        </section>
      )}
      {tags.length > 0 && (
        <section className="ev-section" aria-labelledby="ev-h-tags">
          <h2 className="ev-label" id="ev-h-tags"><TagIcon /> Tags</h2>
          <div className="meta-row">{tags.map(t => chip('tag', t))}</div>
        </section>
      )}

      {kin.length > 0 && (
        <section className="ev-section" aria-labelledby="ev-h-related">
          <h2 className="ev-label" id="ev-h-related">Related</h2>
          <ul className="related-list">
            {kin.map(r => (
              <li key={r.entry.id}>
                <button type="button" className="related-item" onClick={() => onGo?.(r.entry)}>
                  <span className="related-top">
                    <span className="related-date">{formatMedium(r.entry.date)}</span>
                    <span className="related-title">{r.entry.title || 'untitled'}</span>
                  </span>
                  <span className="related-why">{r.reasons.map(describeReason).join(' · ')}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="ev-foot">
        {entry.wordCount != null && (
          <span className="count"><CountIcon /> {entry.wordCount} {entry.wordCount === 1 ? 'word' : 'words'}</span>
        )}
        <div className="ev-actions">
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleEmail}
            disabled={emailBusy}
            title="Email this delight — the photo (if any) is copied to your clipboard to paste in, since mailto: can't attach it directly"
          >
            <MailIcon /> {emailBusy ? 'Copying photo…' : 'Email'}
          </button>
          <button type="button" className="btn btn-sm" onClick={handleShare} aria-label="Share"><ShareIcon /> <span className="lbl-full">Share…</span><span className="lbl-short">Share</span></button>
        </div>
      </div>
      {shareStatus === 'copied' && <span className="share-status">Copied to clipboard</span>}
      {shareStatus === 'copied-photo' && <span className="share-status">Copied (text + photo) to clipboard</span>}
      {shareStatus === 'error' && <span className="share-status share-status-error">Couldn't share — try again</span>}
      {emailPhotoCopied && <span className="share-status">Photo copied — paste it into the email</span>}
    </article>

      {/* Fixed to the bottom of the screen, outside the article: the article moves
          with a swipe (a transformed parent would carry a fixed child with it). */}
      {(prev || next) && (
        <nav className="ev-pager" aria-label="Other delights">
          {prev
            ? <button type="button" className="ev-pager-btn prev" onClick={() => go('prev')}>
                <span className="ev-pager-dir"><BackIcon /> Previous</span>
                <span className="ev-pager-name">{prev.title || formatHuman(prev.date)}</span>
              </button>
            : <span />}
          {count > 1 && <span className="ev-pager-pos" aria-label={`Delight ${position} of ${count}`}>{position} / {count}</span>}
          {next
            ? <button type="button" className="ev-pager-btn next" onClick={() => go('next')}>
                <span className="ev-pager-dir">Next <NextIcon /></span>
                <span className="ev-pager-name">{next.title || formatHuman(next.date)}</span>
              </button>
            : <span />}
        </nav>
      )}
    </>
  )
}
