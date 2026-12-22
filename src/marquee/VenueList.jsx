import { useState } from 'react'
import { getAdapter } from './adapters.js'
import { formatDay } from './format.js'
import { venueHealth, healthSummary } from './venueHealth.js'
import SourceTestReport from './SourceTestReport.jsx'

/** "12 from cache, 0 fetched fresh" — what the last check did with this venue's
 *  per-production pages.
 *
 *  Worded for someone who did not write the cache. The first draft said
 *  "61 remembered, 0 read", which is precise and means nothing to a reader: the
 *  thing being described is a saved copy versus a fresh download, so it says
 *  that. "Production pages" rather than "detail pages" for the same reason —
 *  the app already counts productions everywhere else, and "detail page" is a
 *  word from the adapters, not from the programme.
 *
 *  The third number appears only while a cache is still filling, which is
 *  exactly when it explains something: a venue fetching 12 of 61 looks broken
 *  until you can see the other 49 are queued behind a deliberate budget rather
 *  than lost. */
function cacheSummary(cache) {
  if (!cache) return null
  const parts = [`${cache.fromCache} from cache`, `${cache.fetched} fetched fresh`]
  if (cache.queued > 0) parts.push(`${cache.queued} queued for next check`)
  return parts.join(', ')
}

const when = (date) => (date ? formatDay(date, { relative: true }) : null)

const HISTORY_WORDS = {
  ok: 'read',
  empty: 'read, nothing upcoming',
  throttled: 'held at the door',
  unreachable: 'not reached',
  'parser-broken': 'not readable',
  skipped: 'not tried',
}

/** The last few checks, newest first — the history that one Last Result line
 *  cannot hold (§9.98). Folded away: it answers "how long has this been
 *  going on", which is a second question, not the first. */
function HistoryDetails({ record }) {
  const entries = record?.entries ?? []
  if (!entries.length) return null
  return (
    <details className="venue__history">
      <summary>Recent checks ({entries.length})</summary>
      <ol>
        {entries.map((e) => (
          <li key={e.at}>
            <span className="venue__history-when">{formatDay(String(e.at).slice(0, 10))}</span>
            {' — '}
            {HISTORY_WORDS[e.status] ?? e.status}
            {e.status === 'ok' ? ` (${e.events} event${e.events === 1 ? '' : 's'})` : ''}
            {e.kind && e.status !== 'ok' && e.status !== 'empty' ? ` · ${e.kind.replace(/-/g, ' ')}` : ''}
            {e.http ? ` · HTTP ${e.http}` : ''}
            {Number.isFinite(e.ms) ? ` · ${(e.ms / 1000).toFixed(1)}s` : ''}
            {e.requests ? `, ${e.requests} req` : ''}
            {e.carried ? ' · previous programme kept' : ''}
            {e.detail && e.status !== 'ok' && e.status !== 'empty' ? <span className="venue__history-detail">{e.detail}</span> : null}
          </li>
        ))}
      </ol>
    </details>
  )
}

/** One venue, as a row that answers five questions: is it monitored, when did
 *  it last work, what happened last time, is there anything to do, and where
 *  is its official page.
 *
 *  A paused venue is dimmed but never hidden or moved out of reach — pausing is
 *  meant to be as easy to undo as it was to do. One that cannot be read
 *  automatically can stay on the list as a venue you check by hand. */
function VenueRow({ venue, busy, scanned, record, cache, onTogglePause, onEdit, onRemove, onTest, onHandCheck }) {
  const h = venueHealth(venue, { scanned, record })
  const adapter = getAdapter(venue.adapter)
  const active = h.monitoring === 'automated'
  const [testing, setTesting] = useState(false)
  const [report, setReport] = useState(null)
  const [testError, setTestError] = useState(null)
  const host = (() => {
    try { return new URL(venue.url).hostname.replace(/^www\./, '') } catch { return venue.url }
  })()

  async function runTest() {
    if (!onTest || testing) return
    setTesting(true)
    setTestError(null)
    try {
      setReport(await onTest(venue))
    } catch (err) {
      setTestError(err?.message || 'The test could not run.')
    } finally {
      setTesting(false)
    }
  }

  const chipTone = h.label === 'paused' ? 'paused' : h.tone === 'attention' ? (/rate-limited|blocked|partial|fields/.test(h.label) ? 'warn' : 'stop') : h.tone === 'quiet' ? 'quiet' : 'ok'
  const failed = Boolean(scanned) && scanned.status !== 'ok' && scanned.status !== 'empty'
  const neverChecked = !scanned && !venue.lastChecked && !venue.lastResult

  return (
    <li className={`venue ${active ? '' : 'venue--paused'}`}>
      <div className="venue__main">
        <div className="venue__head">
          <h3 className="venue__name ct-name">{venue.name || 'Untitled venue'}</h3>
          {/* The one-word answer to "is it okay". Taken from the last scan's
              own verdict when this session ran one, else from what Notion
              holds — never by guessing from a quiet week. */}
          <div className="venue__state">
            {!neverChecked || !active
              ? <span className={`chip chip--state chip--${chipTone}`} title={scanned?.detail ?? ''}>{h.label}</span>
              : null}
            {h.generic && (
              <span className="chip chip--warn" title="Read with the generic schema.org reader — not written for this site.">
                generic reader
              </span>
            )}
            {h.streak >= 2 && (
              <span className="chip chip--stop" title="Checks in a row that did not read this venue.">
                {h.streak}× in a row
              </span>
            )}
          </div>
        </div>
        {(venue.address || venue.area) && (
          <p className="venue__where">
            {venue.address}
            {venue.address && venue.area ? ' · ' : ''}
            {venue.area}
          </p>
        )}
        <p className={`venue__scan ${failed ? 'venue__scan--trouble' : ''}`}>
          {neverChecked
            ? 'Never checked'
            : `Last checked ${when(h.lastTried ?? venue.lastChecked) ?? 'at an unknown time'}${h.outcome ? ` · ${h.outcome}` : ''}`}
        </p>
        {/* The stale-programme rule, said out loud. A failed read contributes
            nothing to the programme, so the venue's showings are simply not
            there — never yesterday's dressed as today's. */}
        {active && h.stale && (
          <p className="venue__stale">
            Last worked {when(h.lastWorked)}. Its showings are left off the programme until a check reads it again; nothing of it is reported as cancelled meanwhile.
          </p>
        )}
        {active && !h.lastWorked && h.outcome && !h.stale && h.tone === 'attention' && (
          <p className="venue__stale">No successful read on record.</p>
        )}
        {h.note && <p className="venue__stale">{h.note}</p>}
        {!active && (
          <p className="venue__stale">
            {h.monitoring === 'by-hand'
              ? `Not checked automatically — you last looked at its programme yourself ${when(h.handChecked)}.`
              : 'Paused — not checked automatically. Open its programme above to look by hand.'}
          </p>
        )}
        {venue.notes && <p className="venue__notes">{venue.notes}</p>}
        {/* How it is read, not how it is: folded, unless there is nothing to read it with. */}
        <details className="venue__more" open={!adapter}>
          <summary>How it’s read</summary>
          <p className="venue__meta">
            {adapter ? adapter.label : 'no reader'}
            {adapter ? (h.generic ? ' (generic)' : ' (written for this site)') : ''}
            {venue.config ? ` · ${venue.config}` : ''}
            {venue.category ? ` · saves as ${venue.category}` : ''}
          </p>
          {cacheSummary(cache) && (
            <p className="venue__cache" title="How many of this venue's production pages Marquee read from its saved copy instead of downloading again — fewer downloads is why the venue stops rate-limiting us.">
              Production pages · {cacheSummary(cache)}
            </p>
          )}
        </details>
        <HistoryDetails record={record} />
        {testError && <p className="warn warn--stop" role="alert">{testError}</p>}
        {report && <SourceTestReport report={report} readerLabel={adapter?.label} />}
      </div>
      <div className="venue__actions">
        <a className="venue__url ct-chip" href={venue.url} target="_blank" rel="noreferrer noopener" title={host} aria-label={`Open programme · ${host}`}>
          Programme <span aria-hidden="true">↗</span>
        </a>
        {onTest && venue.url && venue.adapter && (
          <button type="button" className="ct-chip" disabled={busy || testing} onClick={runTest} aria-label={`Test the source for ${venue.name}`}>
            {testing ? 'Testing…' : report ? 'Test again' : 'Test'}
          </button>
        )}
        {!active && onHandCheck && (
          <button type="button" className="ct-chip" disabled={busy} onClick={() => onHandCheck(venue)} title="Record that you looked at its programme yourself today" aria-label={`Checked today: ${venue.name}`}>
            Checked today
          </button>
        )}
        <button type="button" className="ct-chip" disabled={busy} onClick={() => onTogglePause(venue)}
          aria-label={`${active ? 'Pause' : 'Resume'} ${venue.name}`} title={active ? 'Stop reading it on each check' : 'Read it again on each check'}>
          {active ? 'Pause' : 'Resume'}
        </button>
        <button type="button" className="ct-chip" disabled={busy} onClick={() => onEdit(venue)} aria-label={`Edit ${venue.name}`}>
          Edit
        </button>
        <button type="button" className="ct-chip action-danger" disabled={busy} onClick={() => onRemove(venue)} aria-label={`Remove ${venue.name}`}>
          Remove
        </button>
      </div>
    </li>
  )
}

/** The scan result for one venue, from either the full per-venue results or
 *  the older trouble map (status + detail only). */
function scannedFor(venue, scanByVenue, troubleByVenue) {
  const full = scanByVenue?.get?.(venue.name)
  if (full) return full
  const trouble = troubleByVenue?.get?.(venue.name)
  return trouble ? { status: trouble.status, detail: trouble.detail ?? null, kind: trouble.kind ?? null, checkedAt: null, events: [] } : null
}

export default function VenueList({
  venues, search = '', busyId,
  troubleByVenue = new Map(), scanByVenue = null, cacheByVenue = new Map(), healthByUrl = {},
  onTogglePause, onEdit, onRemove, onTest = null, onHandCheck = null,
}) {
  if (!venues.length) {
    // A search that matches nothing is its own answer, and a different one
    // from having no venues at all — the same distinction Programme's
    // `emptyMessage` already draws, worded the same way.
    return (
      <p className="empty">
        {search
          ? `Nothing matches “${search}”.`
          : 'No venues yet. Add the programme page of a place you actually go to — a theatre, a cinema, a concert hall — and Marquee will watch it for new shows and tickets.'}
      </p>
    )
  }
  const rows = venues.map((v) => venueHealth(v, { scanned: scannedFor(v, scanByVenue, troubleByVenue), record: healthByUrl[v.url] ?? null }))
  const sum = healthSummary(rows)
  return (
    <>
      <p className="listcount">
        {sum.total} {sum.total === 1 ? 'venue' : 'venues'}
        {` · ${sum.active} monitored`}
        {sum.paused ? ` · ${sum.paused} paused` : ''}
        {sum.byHand ? ` · ${sum.byHand} checked by hand` : ''}
        {sum.attention
          ? <strong className="listcount__attention">{` · ${sum.attention} need${sum.attention === 1 ? 's' : ''} attention`}</strong>
          : null}
      </p>
      <ul className="venues">
        {venues.map((venue) => (
          <VenueRow
            key={venue.id ?? venue.url}
            venue={venue}
            busy={busyId === venue.id}
            scanned={scannedFor(venue, scanByVenue, troubleByVenue)}
            record={healthByUrl[venue.url] ?? null}
            cache={cacheByVenue.get(venue.name) ?? null}
            onTogglePause={onTogglePause}
            onEdit={onEdit}
            onRemove={onRemove}
            onTest={onTest}
            onHandCheck={onHandCheck}
          />
        ))}
      </ul>
    </>
  )
}
