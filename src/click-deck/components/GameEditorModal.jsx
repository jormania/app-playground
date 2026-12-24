import React, { useState, useEffect, useRef } from 'react'
import { TAG_MIN, TAG_MAX } from '../lib/tags'
import { TagGroups } from './TagGroups'
import { findBestSteamMatch } from '../lib/steamMatch'
import { findBestLengthMatch } from '../lib/lengthMatch'
import { readReleaseStatus, isActiveCollectionGame } from '../lib/releaseStatus'
import { isPlayNext, playNextBlock } from '../lib/playNext'
import { ABANDON_REASONS } from '../lib/abandonReason'
import { useConfirm } from '../../shared/useConfirm'
import { useBackToClose } from '../../shared/useBackToClose'
import { Ask } from './Ask'

export function GameEditorModal({ game, onSave, onDelete, onClose, onToast, isLiveNotion = true, watchlistSchemaReady = false, completedAtSchemaReady = false, lengthHoursSchemaReady = false, reviewSchemaReady = false, playNextReady = false, abandonReady = false }) {
  // Only offer the Release Status control once we know Notion actually has
  // the property — either the collection already has at least one game
  // carrying it (watchlistSchemaReady, computed in App.jsx), or this
  // specific game already carries it individually. Otherwise formData never
  // gets a releaseStatus key at all, so mapGameToProperties correctly omits
  // it from the save and an ordinary edit never references a Notion
  // property that doesn't exist yet for anyone who hasn't patched.
  const schemaSupportsReleaseStatus = watchlistSchemaReady || (game && game.releaseStatus !== undefined)
  // Same presence-gated pattern for the R2 Completed At field — see the
  // comment above and App.jsx's completedAtSchemaReady.
  const schemaSupportsCompletedAt = completedAtSchemaReady || (game && game.completedAt !== undefined)
  // Same presence-gated pattern for the R2 Length (hrs) field.
  const schemaSupportsLengthHours = lengthHoursSchemaReady || (game && game.lengthHours !== undefined)
  // Same presence-gated pattern for the Steam Reviews schema patch.
  const schemaSupportsSteamReview = reviewSchemaReady || (game && game.steamReviewPercent !== undefined)
  const [formData, setFormData] = useState({
    title: '',
    year: new Date().getFullYear(),
    developer: '',
    tags: [],
    status: 'Backlog',
    rating: null,
    journal: '',
    coverUrl: ''
  })
  const [isFetchingCover, setIsFetchingCover] = useState(false)
  const [isFetchingLength, setIsFetchingLength] = useState(false)
  const [isFetchingRating, setIsFetchingRating] = useState(false)
  const [validationError, setValidationError] = useState('')
  // What the last FETCH STEAM actually matched, shown under the cover field
  // so an uncertain or wrong match is visible in the form itself rather
  // than only in a toast that disappears — the App ID it sets drives
  // pricing, reviews and every store link, and wasn't shown anywhere.
  const [steamMatchNote, setSteamMatchNote] = useState(null)

  useEffect(() => {
    if (game) {
      setFormData({
        ...game,
        rating: game.rating || null,
        // A tick the rule hides (set in Notion on a Playing game) is dropped
        // here, so changing the status can't bring it back.
        ...(game.playNext ? { playNext: isPlayNext(game) } : {})
      })
    }
  }, [game])

  // Fields the Editor can change. The fetched ones (App ID, length, Steam
  // review data, Completed At, Release Status) used to be missing here, so
  // FETCH LENGTH / FETCH RATING followed by Escape discarded the result with
  // no prompt.
  const EDITABLE_KEYS = ['title', 'year', 'developer', 'tags', 'status', 'rating', 'journal', 'coverUrl',
    'appId', 'releaseStatus', 'completedAt', 'lengthHours', 'steamReviewPercent', 'steamReviewDesc', 'steamReviewCount', 'playNext', 'abandonReason']
  const norm = (v) => (v == null || v === '' ? null : (typeof v === 'number' || /^\d+$/.test(String(v)) ? String(v) : JSON.stringify(v)))
  const isDirty = () => {
    if (!game) {
      return formData.title !== '' || formData.developer !== '' || formData.tags.length > 0 || formData.journal !== '' || formData.coverUrl !== '' || formData.appId != null ||
        formData.status !== 'Backlog' || formData.rating != null || formData.lengthHours != null || Boolean(formData.playNext)
    }
    return EDITABLE_KEYS.some(k => {
      if (k === 'rating') return norm(formData.rating || null) !== norm(game.rating || null)
      if (k === 'playNext') return isPlayNext(formData) !== isPlayNext(game)
      if (k === 'status') return (formData.status || 'Backlog') !== (game.status || 'Backlog')
      return norm(formData[k]) !== norm(game[k])
    })
  }

  const [ask, question] = useConfirm()
  const handleClose = async () => {
    if (isDirty() && !(await ask({ title: 'DISCARD_CHANGES?', message: 'What you changed here has not been saved.', yes: 'DISCARD', no: 'KEEP EDITING', danger: true }))) {
      return
    }
    onClose()
  }

  // Back closes it too, asking first when something is unsaved.
  useBackToClose(true, () => {
    if (!isDirty()) return onClose()
    handleClose()
    return false
  })

  // Escape reads the latest close through a ref, set on every render: the listener used to be swapped in an
  // effect after each change, so an Escape pressed between a fetched value landing and that effect running
  // closed with the old form data, saw nothing unsaved, and discarded the fetch without asking.
  const closeRef = useRef(handleClose)
  // With the question open, Escape answers it (Ask.jsx).
  closeRef.current = question ? () => question.answer(false) : handleClose
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        closeRef.current()
      }
    }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [])

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: name === 'year' ? parseInt(value) || value : value,
      // Same as the quick-status buttons: only Backlog keeps a game shortlisted.
      ...(name === 'status' && value !== 'Backlog' && prev.playNext ? { playNext: false } : {})
    }))
  }

  const toggleTag = (tag) => {
    setFormData(prev => {
      if (prev.tags.includes(tag)) {
        return { ...prev, tags: prev.tags.filter(t => t !== tag) }
      } else {
        if (prev.tags.length >= TAG_MAX) return prev
        return { ...prev, tags: [...prev.tags, tag] }
      }
    })
  }
  const tagsFull = formData.tags.length >= TAG_MAX

  // True only when the plain-text journal shown in the textarea is exactly what was
  // loaded from the original rich-text entry — i.e. the user hasn't touched it, so
  // it's safe to write the original formatted segments straight back on save.
  const journalUnchanged = Boolean(game) && Array.isArray(game.journalRich) && game.journalRich.length > 0 && formData.journal === game.journal
  const journalHasRichFormatting = Array.isArray(game?.journalRich) && game.journalRich.some(rt =>
    rt.annotations && (rt.annotations.bold || rt.annotations.italic || rt.annotations.strikethrough || rt.annotations.underline || rt.annotations.code || (rt.annotations.color && rt.annotations.color !== 'default'))
  )

  const handleSave = () => {
    if (!formData.title) {
      setValidationError('TITLE REQUIRED')
      return
    }
    if (!formData.status) return // simple validation
    setValidationError('')
    // Only forward journalRich when it's confirmed unchanged — otherwise a stale
    // rich-text array (from the initial `...game` spread) would override the
    // edited plain text, or worse, silently resurrect formatting the user just
    // tried to remove. mapGameToProperties falls back to plain text when absent.
    const dataToSave = journalUnchanged ? formData : { ...formData, journalRich: undefined }
    onSave(dataToSave)
  }

  const fetchCover = async () => {
    if (!formData.title) return;
    setIsFetchingCover(true)
    setSteamMatchNote(null)
    try {
      const targetUrl = `/api/steam-search?term=${encodeURIComponent(formData.title)}`;
      const res = await fetch(targetUrl);
      const json = await res.json().catch(() => ({}));
      // A failed search used to fall through to "No cover found" — reading
      // as "Steam has no such game" when Steam simply wasn't reached.
      if (!res.ok) {
        if (onToast) onToast(`⚠ Steam search failed (${json.message || `HTTP ${res.status}`}) — nothing was changed. Try again.`)
        return
      }

      // Steam's search is fuzzy-ranked, not exact — classics are frequently
      // re-listed with a "Remastered"/"Special Edition" suffix, so the
      // literal first result isn't always the right game. Score candidates
      // by normalized title instead of trusting items[0] blindly.
      const { match, confident } = findBestSteamMatch(json.items, formData.title);
      if (match) {
        let finalCoverUrl = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${match.id}/header.jpg`;
        // Populated alongside the cover, straight from the same ?appId= call
        // (widened server-side to also return a review summary) — so a new
        // game added via FETCH STEAM already has its Steam rating the
        // moment it's saved, rather than waiting on the nightly cron.
        let reviewSummary = null;
        try {
          const coverRes = await fetch(`/api/steam-search?appId=${match.id}`);
          if (coverRes.ok) {
            const coverData = await coverRes.json();
            if (coverData.coverUrl) {
              finalCoverUrl = coverData.coverUrl;
            }
            reviewSummary = coverData.reviewSummary || null;
          }
        } catch (e) {
          console.warn('Failed to fetch hashed cover url', e);
        }

        setFormData(prev => ({
          ...prev,
          coverUrl: finalCoverUrl,
          // Previously only the cover URL was saved here, never the App ID —
          // meaning a game whose cover came from this button would silently
          // never get pricing (the nightly cron only picks up games with a
          // Steam App ID) and its cover would never link to the store page.
          appId: match.id,
          ...(reviewSummary ? {
            steamReviewPercent: reviewSummary.percent,
            steamReviewDesc: reviewSummary.desc,
            steamReviewCount: reviewSummary.count,
            reviewCheckedAt: new Date().toISOString()
          } : {})
        }));
        // A short or generic title (e.g. "Loom", "Norco") can coincidentally
        // match an unrelated Steam listing rather than the real game — this
        // is still applied as a best-effort guess, but flagged so it gets a
        // manual look instead of silently writing a possibly-wrong App ID.
        setSteamMatchNote({ name: match.name, appId: match.id, confident, previousAppId: formData.appId ?? null })
        if (!confident && onToast) {
          onToast(`⚠ Uncertain Steam match for "${match.name}" — please verify the cover and App ID.`)
        }
      } else {
        if (onToast) onToast(`No Steam listing matched "${formData.title}" — nothing was changed.`);
      }
    } catch (err) {
      console.error(err);
      if (onToast) onToast('⚠ Could not reach Steam — nothing was changed. Try again.');
    } finally {
      setIsFetchingCover(false);
    }
  };

  // From IGDB (see api/_lib/clickdeckLength.js), by Steam App ID when the game
  // has one, else by title. Every failure here degrades to "enter Length (hrs)
  // manually," never blocks the rest of the Editor.
  const fetchLength = async () => {
    if (!formData.title) return
    setIsFetchingLength(true)
    try {
      const params = new URLSearchParams({ mode: 'length', term: formData.title })
      if (formData.steamAppId) params.set('appId', String(formData.steamAppId))
      const res = await fetch(`/api/steam-search?${params}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (onToast) onToast(`⚠ ${json.message || 'Could not look up the length.'} Enter the length by hand if you know it.`)
        return
      }
      const { match, confident } = findBestLengthMatch(json.items, formData.title)
      if (match) {
        setFormData(prev => ({ ...prev, lengthHours: match.hours }))
        if (!confident && onToast) {
          onToast(`⚠ Uncertain length match for "${match.name}" — please verify the length.`)
        } else if (onToast) {
          onToast(`Length set from IGDB: "${match.name}", ${match.hours}h (saved when you SAVE_DATA).`)
        }
      } else if (onToast) {
        onToast('IGDB has no length for that game yet — nothing was changed.')
      }
    } catch (err) {
      console.error(err)
      if (onToast) onToast('Error fetching the length.')
    } finally {
      // Was after the try/catch: the early `return` on a non-OK response
      // skipped it, leaving the button stuck on FETCHING... until the
      // Editor was closed.
      setIsFetchingLength(false)
    }
  }

  // Manual re-fetch for a game that already has a Steam App ID — same shape
  // as FETCH LENGTH, but simpler: this keys off the game's own already-known
  // App ID (set via FETCH STEAM), not a fuzzy title search, so there's no
  // confidence/matching ambiguity to warn about, just success or failure.
  const fetchRating = async () => {
    if (!formData.appId) return
    setIsFetchingRating(true)
    try {
      const res = await fetch(`/api/steam-search?appId=${formData.appId}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (onToast) onToast(`⚠ ${json.message || 'Could not reach Steam for review data.'}`)
        return
      }
      if (json.reviewSummary) {
        setFormData(prev => ({
          ...prev,
          steamReviewPercent: json.reviewSummary.percent,
          steamReviewDesc: json.reviewSummary.desc,
          steamReviewCount: json.reviewSummary.count,
          reviewCheckedAt: new Date().toISOString()
        }))
      } else if (onToast) {
        // The endpoint returns no summary both when Steam has no reviews and
        // when the review lookup itself failed, so this can't claim which.
        onToast('Steam returned no review data for this title (unreleased, no reviews yet, or the lookup failed) — nothing was changed.')
      }
    } catch (err) {
      console.error(err)
      if (onToast) onToast('Error fetching Steam rating.')
    } finally {
      // Same stuck-button fix as FETCH LENGTH above.
      setIsFetchingRating(false)
    }
  }

  const showRating = ['Completed', 'Playing', 'Abandoned'].includes(formData.status)

  // Title, cover, year and developer: first on a new game, folded on an existing one.
  const identity = (
      <>
        <div className="cd-form-group">
          <label>TITLE</label>
          <input name="title" value={formData.title} onChange={handleChange} autoFocus={!game} />
        </div>

        <div className="cd-form-group">
          <label>COVER_URL (Optional)</label>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input name="coverUrl" placeholder="https://..." value={formData.coverUrl || ''} onChange={handleChange} />
            <button type="button" onClick={fetchCover} disabled={isFetchingCover} style={{ whiteSpace: 'nowrap', fontSize: '0.9rem', padding: '0 1rem' }}>
              {isFetchingCover ? 'FETCHING...' : 'FETCH STEAM'}
            </button>
          </div>
          <p className="cd-tag-warning cd-field-note is-muted">
            FETCH STEAM searches Steam by the title above and fills the cover, Steam App ID and (when available) Steam rating. Nothing is saved until SAVE_DATA.
          </p>
          {formData.appId ? (
            <p className={`cd-tag-warning cd-field-note ${steamMatchNote && !steamMatchNote.confident ? '' : 'is-muted'}`}>
              STEAM APP ID: {formData.appId}
              {steamMatchNote && ` — matched "${steamMatchNote.name}"${steamMatchNote.confident ? '' : ' ⚠ UNCERTAIN, please verify'}`}
              {steamMatchNote && steamMatchNote.previousAppId && steamMatchNote.previousAppId !== steamMatchNote.appId && ` (was ${steamMatchNote.previousAppId})`}
            </p>
          ) : (
            <p className="cd-tag-warning cd-field-note is-muted">NO STEAM APP ID — no price tracking, reviews or store link until one is fetched.</p>
          )}
        </div>

        <div className="cd-form-row">
          <div className="cd-form-group">
            <label>RELEASE_YEAR</label>
            <input name="year" type="number" value={formData.year} onChange={handleChange} />
          </div>
          <div className="cd-form-group">
            <label>DEVELOPER/STUDIO</label>
            <input name="developer" value={formData.developer} onChange={handleChange} />
          </div>
        </div>

      </>
  )

  return (
    <div className="cd-modal-overlay">
      <div className="cd-modal cd-panel cd-editor" role="dialog" aria-modal="true" aria-labelledby="cd-editor-title">
        <div className="cd-modal-header">
          <h2 id="cd-editor-title">{game ? 'EDIT_ENTRY' : 'NEW_ENTRY'}{game && <span className="cd-editor-name">{formData.title}</span>}</h2>
          <button className="cd-btn-icon" onClick={handleClose} aria-label="Close">[X]</button>
        </div>

        {/* What changes from week to week comes first. What a game *is* gets filled in
            once, so on a game you already have it is folded at the end. */}
        {!game && identity}

        <div className="cd-form-row">
          <div className="cd-form-group">
            <label>STATUS</label>
            <select name="status" value={formData.status} onChange={handleChange}>
              <option value="Backlog">Backlog</option>
              <option value="Playing">Playing</option>
              <option value="Completed">Completed</option>
              <option value="Abandoned">Abandoned</option>
            </select>
          </div>
          {showRating && (
            <div className="cd-form-group">
              <label>RATING (1-5)</label>
              <select name="rating" value={formData.rating || ''} onChange={handleChange}>
                <option value="">--</option>
                {[1, 2, 3, 4, 5].map(n => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {abandonReady && formData.status === 'Abandoned' && (
          <div className="cd-form-group">
            <label htmlFor="cd-abandon-reason">WHY YOU STOPPED (OPTIONAL)</label>
            <select id="cd-abandon-reason" name="abandonReason" value={formData.abandonReason || ''}
              onChange={e => setFormData(prev => ({ ...prev, abandonReason: e.target.value || null }))}>
              <option value="">--</option>
              {ABANDON_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
        )}

        {playNextReady && (
          <div className="cd-form-group">
            <label>PLAY NEXT</label>
            <button
              type="button"
              className={isPlayNext(formData) ? 'cd-playnext-on' : ''}
              aria-pressed={isPlayNext(formData)}
              disabled={Boolean(playNextBlock(formData))}
              onClick={() => setFormData(prev => ({ ...prev, playNext: !isPlayNext(prev) }))}
            >
              {isPlayNext(formData) ? 'ON PLAY NEXT' : 'ADD TO PLAY NEXT'}
            </button>
            {playNextBlock(formData) && (
              <p className="cd-tag-warning cd-field-note is-muted">Can't be on Play Next: {playNextBlock(formData)}.</p>
            )}
          </div>
        )}

        <div className="cd-form-group">
          <label>JOURNAL/NOTES</label>
          <textarea
            name="journal"
            value={formData.journal || ''}
            onChange={handleChange}
            rows={4}
          />
          {journalHasRichFormatting && !journalUnchanged && (
            <p className="cd-tag-warning">⚠ This entry has Notion rich-text formatting (bold/color). Saving your edit here will replace it with plain text.</p>
          )}
        </div>

        <div className="cd-form-group">
          <label>TAGS ({formData.tags.length}/{TAG_MAX}){tagsFull && <span className="cd-tag-full"> — FULL, remove one to swap</span>}</label>
          {formData.tags.length > 0 && (
            <div className="cd-tag-group-body">
              {formData.tags.map(tag => (
                <button key={tag} type="button" className="cd-picker-tag active" onClick={() => toggleTag(tag)} aria-label={`Remove tag ${tag}`}>{tag} ×</button>
              ))}
            </div>
          )}
          <details className="cd-editor-more">
            <summary>CHOOSE TAGS</summary>
            <TagGroups selected={formData.tags} onToggle={toggleTag} full={tagsFull} />
          </details>
          {/* The tag policy is for games in the collection — a Coming Soon
              or Ignored entry has no tags by design, so the warning would otherwise be a permanent,
              unfixable false positive. */}
          {isActiveCollectionGame(formData) && formData.tags.length > 0 && formData.tags.length < TAG_MIN && (
            <p className="cd-tag-warning">⚠ Collection policy calls for {TAG_MIN}–{TAG_MAX} tags per entry — only {formData.tags.length} selected.</p>
          )}
          {isActiveCollectionGame(formData) && formData.tags.length > TAG_MAX && (
            <p className="cd-tag-warning">⚠ Collection policy calls for {TAG_MIN}–{TAG_MAX} tags per entry — {formData.tags.length} selected (predates the current cap).</p>
          )}
        </div>

        {schemaSupportsCompletedAt && (
          <div className="cd-form-group">
            <label>COMPLETED AT</label>
            <input
              name="completedAt"
              type="date"
              value={formData.completedAt || ''}
              onChange={(e) => setFormData(prev => ({ ...prev, completedAt: e.target.value || null }))}
            />
            <p className="cd-tag-warning" style={{ color: 'var(--cd-text-muted)' }}>
              Auto-stamped the moment you mark a game Completed on its card or page — edit here to backdate or correct it.
            </p>
          </div>
        )}

        {schemaSupportsLengthHours && (
          <div className="cd-form-group">
            <label>LENGTH (HRS) — MAIN + SIDES</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                name="lengthHours"
                type="number"
                min="0"
                step="0.5"
                value={formData.lengthHours ?? ''}
                onChange={(e) => setFormData(prev => ({ ...prev, lengthHours: e.target.value === '' ? null : parseFloat(e.target.value) }))}
              />
              <button type="button" onClick={fetchLength} disabled={isFetchingLength} style={{ whiteSpace: 'nowrap', fontSize: '0.9rem', padding: '0 1rem' }}>
                {isFetchingLength ? 'FETCHING...' : 'FETCH LENGTH'}
              </button>
            </div>
          </div>
        )}

        <details className="cd-editor-more" open={!game || undefined}>
          <summary>{game ? 'TITLE, COVER, DEVELOPER, STEAM' : 'RELEASE AND STEAM RATING'}</summary>
          {game && identity}

        {schemaSupportsReleaseStatus && (
          <div className="cd-form-group">
            <label>RELEASE STATUS</label>
            <select
              name="releaseStatus"
              value={formData.releaseStatus ?? (game ? readReleaseStatus(game) : 'Released')}
              onChange={handleChange}
            >
              <option value="Released">Released</option>
              <option value="Coming Soon">Coming Soon</option>
            </select>
            <p className="cd-tag-warning" style={{ color: 'var(--cd-text-muted)' }}>
              Coming Soon games are left out of the Collection, Stats and the random pick. They are on the Watchlist.
            </p>
          </div>
        )}

        {schemaSupportsSteamReview && (
          <div className="cd-form-group">
            <label>STEAM RATING (%)</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                name="steamReviewPercent"
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={formData.steamReviewPercent ?? ''}
                onChange={(e) => setFormData(prev => ({ ...prev, steamReviewPercent: e.target.value === '' ? null : parseFloat(e.target.value) }))}
              />
              <button
                type="button"
                onClick={fetchRating}
                disabled={isFetchingRating || !formData.appId}
                title={!formData.appId ? 'Fetch a Steam App ID first (FETCH STEAM above)' : undefined}
                style={{ whiteSpace: 'nowrap', fontSize: '0.9rem', padding: '0 1rem' }}
              >
                {isFetchingRating ? 'FETCHING...' : 'FETCH RATING'}
              </button>
            </div>
            {formData.steamReviewDesc && (
              <p className="cd-tag-warning" style={{ color: 'var(--cd-text-muted)' }}>
                {formData.steamReviewDesc}{typeof formData.steamReviewCount === 'number' ? ` — ${formData.steamReviewCount.toLocaleString()} reviews` : ''}
              </p>
            )}
            {!formData.appId && (
              <p className="cd-tag-warning" style={{ color: 'var(--cd-text-muted)' }}>Fetch a Steam App ID first (FETCH STEAM above) to enable this.</p>
            )}
          </div>
        )}
        </details>

        <div className="cd-modal-actions cd-editor-actions" style={{ justifyContent: game ? 'space-between' : 'flex-end', display: 'flex', flexWrap: 'wrap-reverse', gap: '0.6rem', alignItems: 'center' }}>
          {game && (
            <button
              onClick={async () => {
                const consequence = isLiveNotion
                  ? 'It moves to Notion\'s trash, where it can be restored for 30 days.'
                  : 'This demo entry is removed from this browser for good.'
                if (await ask({ title: 'DELETE_ENTRY?', message: `“${game.title}”. ${consequence}`, yes: 'DELETE', danger: true })) onDelete(game.id)
              }}
              style={{ color: 'var(--cd-accent-amber)', borderColor: 'var(--cd-accent-amber)', whiteSpace: 'nowrap' }}>
              [DELETE]
            </button>
          )}
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
            {validationError && <span style={{ color: 'var(--cd-accent-amber)', fontSize: '0.9rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>* {validationError}</span>}
            {/* Same unsaved-changes check as [X] and Escape — CANCEL used to skip it. */}
            <button onClick={handleClose} style={{ whiteSpace: 'nowrap' }}>CANCEL</button>
            <button className="primary" onClick={handleSave} style={{ whiteSpace: 'nowrap' }}>SAVE_DATA</button>
          </div>
        </div>
      </div>

      <Ask question={question} />
      <style>{`
        .cd-playnext-on, .cd-playnext-on:hover { background: var(--cd-accent-cyan-dim); border-color: var(--cd-accent-cyan); color: var(--cd-accent-cyan); font-weight: bold; }
        .cd-tag-warning {
          margin: 0.5rem 0 0;
          font-size: 0.85rem;
          color: var(--cd-accent-amber);
        }
        .cd-field-note {
          margin-top: 0.3rem;
        }
        .cd-field-note.is-muted {
          color: var(--cd-text-muted);
        }
        .cd-tag-full {
          color: var(--cd-text-muted);
          font-size: 0.8rem;
          letter-spacing: 0;
        }
        .cd-editor-name { display: block; font-size: 1rem; color: var(--cd-text-primary); text-transform: none; letter-spacing: 0; }
        .cd-editor-more > summary { cursor: pointer; padding: 0.7rem 0; font-family: var(--cd-font-terminal); color: var(--cd-accent-cyan); letter-spacing: 1px; }
        .cd-editor > .cd-editor-more { border-top: 1px solid var(--cd-border-color); }
        .cd-editor > .cd-editor-more > summary { margin-bottom: 0.5rem; }
        /* Saving is always in reach, however long the form is. */
        .cd-editor-actions { position: sticky; bottom: -1rem; z-index: 2; margin: 1rem -1rem -1rem; padding: 0.8rem 1rem; background: var(--cd-bg-panel); }
        @media (max-width: 600px) { .cd-editor-actions button { padding: 0.5rem 0.7rem; font-size: 1rem; } }
      `}</style>
    </div>
  )
}
