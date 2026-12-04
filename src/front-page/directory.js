// The front page's app directory (index.html): filtering, URL state and card
// markup, as plain functions so they can be tested without a browser. The page
// script in index.html owns the DOM, the events and the footer; everything it
// renders from the registry goes through here.
//
// src/apps-registry.js stays the single source of truth for the apps. Marks and
// plate colours come from src/shared/appMarks.js, the same module The Cabinet
// draws from, so the two pages show the same icons.

import { appHue, appMarkHtml } from '../shared/appMarks.js'

/** Escapes text for HTML content and double- or single-quoted attributes. */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

// ── Tags ─────────────────────────────────────────────────────────────────────

/** The filter row's tags: every tag in use, minus the stack tags, sorted.
 *  Stack tags (react/vite/notion) are already the card's "tech" line and barely
 *  narrow anything; they stay searchable and clickable from a card's own tags. */
export function filterRowTags(apps, stackTags) {
  return [...new Set(apps.flatMap((a) => a.tags || []))].filter((t) => !stackTags.has(t)).sort()
}

/** Which tags the row shows: the first `count` while collapsed, plus the active
 *  tag if it would otherwise be hidden, so a shared ?tag= never hides its pill. */
export function visibleRowTags(allTags, { expanded, activeTag, count }) {
  if (expanded) return allTags
  const slice = allTags.slice(0, count)
  return activeTag && !slice.includes(activeTag) && allTags.includes(activeTag) ? [...slice, activeTag] : slice
}

// ── Filter ───────────────────────────────────────────────────────────────────

/** Search covers title, subtitle, description, features, tags and tech; the
 *  tag filter narrows on top of it. */
export function filterApps(apps, { query = '', tag = '' } = {}) {
  const q = query.toLowerCase().trim()
  return apps.filter((app) => {
    if (tag && !(app.tags || []).includes(tag)) return false
    if (!q) return true
    return (
      (app.title || '').toLowerCase().includes(q) ||
      (app.subtitle || '').toLowerCase().includes(q) ||
      (app.description || '').toLowerCase().includes(q) ||
      (app.features || []).some((f) => f.toLowerCase().includes(q)) ||
      (app.tags || []).some((t) => t.toLowerCase().includes(q)) ||
      (app.tech || '').toLowerCase().includes(q)
    )
  })
}

// ── URL state: ?q= and ?tag= ─────────────────────────────────────────────────

export function readFilterState(search) {
  const p = new URLSearchParams(search)
  return { query: p.get('q') || '', tag: p.get('tag') || '' }
}

/** '?q=…&tag=…', or '' when nothing is filtered (the caller then drops the query). */
export function filterStateToSearch({ query = '', tag = '' }) {
  const p = new URLSearchParams()
  if (query.trim()) p.set('q', query.trim())
  if (tag) p.set('tag', tag)
  const qs = p.toString()
  return qs ? `?${qs}` : ''
}

// ── Dates ────────────────────────────────────────────────────────────────────

export const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December']
const MONTHS_SHORT = MONTHS_FULL.map((m) => m.slice(0, 3).toLowerCase())

/** "Nov 2026" → { y: 2026, m: 10 }, or null. */
export function parseDeployed(s) {
  const [mon, yr] = (s || '').trim().split(/\s+/)
  const m = MONTHS_SHORT.indexOf((mon || '').slice(0, 3).toLowerCase())
  const y = parseInt(yr, 10)
  return m < 0 || Number.isNaN(y) ? null : { y, m }
}

/** The newest `deployed` month across the registry — the fallback "updated"
 *  date when no build stamp is present (vite dev). */
export function latestDeployedDate(apps) {
  let best = null
  for (const a of apps) {
    const d = parseDeployed(a.deployed)
    if (d && (!best || d.y > best.y || (d.y === best.y && d.m > best.m))) best = d
  }
  return best
}

// ── Card ─────────────────────────────────────────────────────────────────────

const QR_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20.5 14v3M14 20.5h3M20.5 20.5v.01"/></svg>`
const ARROW_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`

/** An id-safe slug for aria-labelledby. */
function slug(file) {
  return String(file).replace(/[^a-z0-9]+/gi, '-')
}

/**
 * One app's card. Every registry value is escaped; the mark is static markup
 * from appMarks.js. `isLatest` is the caller's APPS[0] check — the registry
 * keeps new apps at the top, so there is no flag to maintain.
 */
export function renderCard(app, { activeTag = '', isLatest = false, catTags = new Set() } = {}) {
  const id = `app-${slug(app.file)}`
  const { h, s } = appHue(app.iconBg)
  const href = `/${app.file}`

  const meta = [
    isLatest ? `<span class="meta-latest">Latest</span>` : '',
    app.deployed ? `<span>${escapeHtml(app.deployed)}</span>` : '',
    app.tech ? `<span>${escapeHtml(app.tech)}</span>` : '',
    app.version ? `<span class="meta-mono">${escapeHtml(app.version)}</span>` : '',
    app.ds ? '' : `<span title="Built before the shared design system">legacy</span>`,
  ].filter(Boolean).join('')

  const tags = (app.tags || []).map((t) => {
    const cls = ['card-tag', catTags.has(t) ? 'is-cat' : '', t === activeTag ? 'is-active' : ''].filter(Boolean).join(' ')
    return `<button type="button" class="${cls}" data-tag="${escapeHtml(t)}" aria-pressed="${t === activeTag}">${escapeHtml(t)}</button>`
  }).join('')

  const features = (app.features || []).length
    ? `<details class="card-details">
        <summary>What’s inside</summary>
        <ul class="card-features">${app.features.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>
      </details>`
    : ''

  const guide = app.guide
    ? `<a class="card-guide" href="/${escapeHtml(app.guide)}" target="_blank" rel="noopener">Guide<span class="sr-only"> to ${escapeHtml(app.title)} (opens in a new tab)</span></a>`
    : ''

  return `<article class="card${isLatest ? ' is-latest' : ''}" aria-labelledby="${id}">
  <div class="card-head">
    <div class="plate" style="--app-h:${h};--app-s:${s}" aria-hidden="true">${appMarkHtml(app, 'mark')}</div>
    <div class="card-heading">
      <h3 class="card-title" id="${id}">${escapeHtml(app.title)}</h3>
      ${app.subtitle ? `<p class="card-subtitle">${escapeHtml(app.subtitle)}</p>` : ''}
    </div>
  </div>
  ${app.description ? `<p class="card-desc">${escapeHtml(app.description)}</p>` : ''}
  ${tags ? `<div class="card-tags">${tags}</div>` : ''}
  ${features}
  <div class="card-foot">
    <p class="card-meta">${meta}</p>
    <div class="card-actions">
      ${guide}
      <button type="button" class="btn-qr" data-file="${escapeHtml(app.file)}" aria-label="QR code to open ${escapeHtml(app.title)} on your phone" title="Scan to open on your phone">${QR_ICON}</button>
      <a class="btn-launch" href="${escapeHtml(href)}" target="_blank" rel="noopener">Launch<span class="sr-only"> ${escapeHtml(app.title)} (opens in a new tab)</span>${ARROW_ICON}</a>
    </div>
  </div>
</article>`
}
