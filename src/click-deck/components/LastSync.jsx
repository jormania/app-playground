import React, { useEffect, useState } from 'react'
import './LastSync.css'

// The cron runs nightly; anything older than this means at least one run
// didn't record a summary. A failed run (an error before the end) writes
// nothing, so the panel would otherwise keep showing the last good night.
const LAST_RUN_STALE_HOURS = 30
// Vercel stops the job at 300 s; an attempt still `running` well after that
// was killed before it could record its own outcome.
const ATTEMPT_HUNG_MINUTES = 10

// Last 4 hex digits of a Notion database id, the same fingerprint the
// cron's ?status=1 returns for its own database.
function dbIdFingerprint(id) {
  const hex = String(id || '').replace(/-/g, '').toLowerCase()
  return /^[0-9a-f]{32}$/.test(hex) ? hex.slice(-4) : null
}

const isToday = (d) => d.toDateString() === new Date().toDateString()
/** "today, 04:36" or "20 Dec, 04:36": the date only when it says something. */
function when(iso) {
  const d = new Date(iso)
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return isToday(d) ? `today, ${time}` : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`
}

// What is wrong, if anything. Only the summary is kept from a run that finishes, so a failed or
// killed one has to be told from the attempt record.
function problems({ lastRun, lastAttempt }) {
  const found = []
  if (lastAttempt?.startedAt) {
    const started = new Date(lastAttempt.startedAt).getTime()
    const newer = !lastRun?.ranAt || started > new Date(lastRun.ranAt).getTime()
    const below = lastRun ? ' The figures below are from the last run that finished.' : ''
    if (newer && lastAttempt.status === 'failed') {
      found.push(`The run started ${when(lastAttempt.startedAt)} failed${lastAttempt.error ? `: ${lastAttempt.error}` : ''}.${below}`)
    } else if (newer && lastAttempt.status === 'running' && (Date.now() - started) / 60000 > ATTEMPT_HUNG_MINUTES) {
      found.push(`The run started ${when(lastAttempt.startedAt)} never finished, most likely stopped at its time limit.${below}`)
    }
  }
  if (lastRun && found.length === 0 && (Date.now() - new Date(lastRun.ranAt).getTime()) / 3600000 > LAST_RUN_STALE_HOURS) {
    found.push('No run since then, though there should be one every night. Prices and release dates may be out of date.')
  }
  return found
}

const running = (attempt) => attempt?.status === 'running' && (Date.now() - new Date(attempt.startedAt).getTime()) / 60000 <= ATTEMPT_HUNG_MINUTES

/** One line of the report: what, how many, and which. Nothing done reads quieter than something. */
function Row({ label, value, quiet, note, warn }) {
  return (
    <div className="cd-sync-row">
      <dt>{label}</dt>
      <dd className={quiet ? 'is-quiet' : undefined}>{value}</dd>
      {note && <dd className={`cd-sync-note${warn ? ' is-warn' : ''}`}>{note}</dd>}
    </div>
  )
}
const count = (n) => ({ value: n || 'none', quiet: !n })
const names = (list, total) => (list?.length ? `${list.join(', ')}${total > list.length ? ` and ${total - list.length} more` : ''}` : null)

/** What the nightly job did on its last run, read from ?status=1 without starting another. */
export function LastSync() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/clickdeck-pricing?status=1')
      const body = await res.json()
      if (!res.ok) throw new Error(body.message || 'Could not check sync status.')
      setData(body)
    } catch (err) {
      setError(err.message)
    }
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  const run = data?.lastRun
  const wrong = data ? problems(data) : []
  const db = localStorage.getItem('cd_notion_db')
  const mine = dbIdFingerprint(db)
  const demo = !localStorage.getItem('cd_notion_token') || !db
  const elsewhere = !demo && mine && data?.dbFingerprint && mine !== data.dbFingerprint
  const missed = run ? run.processed - run.checked : 0
  const unwritten = run ? run.checked - run.successfullyPatched : 0

  return (
    <section className="cd-form-group cd-sync" aria-label="Nightly sync">
      <header>
        <h3>NIGHTLY SYNC</h3>
        <button type="button" onClick={load} disabled={loading}>{loading ? 'CHECKING...' : 'REFRESH'}</button>
      </header>

      {error ? <p className="is-warn">⚠ {error}</p>
        : !data ? <p>Checking...</p>
        : <p className={`cd-sync-when${wrong.length ? ' is-warn' : ''}`}>
            {running(data.lastAttempt) ? `Running now, since ${when(data.lastAttempt.startedAt)}.` : run ? `Last ran ${when(run.ranAt)}` : 'No sync recorded yet.'}
          </p>}
      {wrong.map((w) => <p key={w} className="is-warn">⚠ {w}</p>)}
      {data && demo && <p>This browser is in demo mode: the nightly job never touches demo data.</p>}
      {elsewhere && <p className="is-warn">⚠ The nightly job updates a different database (…{data.dbFingerprint}) from the one connected here (…{mine}). Nothing below describes your collection.</p>}

      {run && (
        <dl>
          <Row label="Games checked" value={`${run.checked} of ${run.processed}`} warn
            note={missed > 0 && (names(run.uncheckedGames, missed) ? `Steam gave nothing for ${names(run.uncheckedGames, missed)}` : `Steam gave nothing for ${missed}`)} />
          <Row label="Price changes" {...count(run.priceChanges)} note={names(run.priceChangedGames, run.priceChanges)} />
          <Row label="New releases" {...count(run.releaseFlips)} note={names(run.flippedGames?.map((g) => (g.releaseDate ? `${g.title} (${g.releaseDate})` : g.title)), run.releaseFlips)} />
          <Row label="Steam ratings" value={run.reviewsChecked ? `${run.reviewsChecked} updated` : 'none due'} quiet={!run.reviewsChecked} />
          <Row label="Journals styled" value={run.journalsRead ? `${run.journalsDramatized || 'none'} of ${run.journalsRead}` : run.journalsDramatized || 'none'} quiet={!run.journalsDramatized}
            warn={run.journalsFailed > 0} note={run.journalsFailed > 0 ? `${run.journalsFailed} could not be written; tried again next night` : names(run.styledGames, run.journalsDramatized)} />
          {unwritten > 0 && <Row label="Not saved" value={unwritten} warn note="Notion refused these; they keep their old data until a later run" />}
        </dl>
      )}

      <details>
        <summary>What it does</summary>
        <p>Every night it asks Steam for prices, release dates and, once a week for each game, ratings, then colours the words that carry the mood in your journal entries. It works on one Notion database{!demo && mine && mine === data?.dbFingerprint ? `, the one connected here (…${mine})` : ', set on the server'}.</p>
      </details>
    </section>
  )
}
