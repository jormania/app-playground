import { formatDay } from './format.js'

/** "Test source" (§9.98), as a report a person can decide from.
 *
 *  Leads with the verdict and its reasons, then the evidence: did the site
 *  answer, with what, read by which reader, how many events, a few examples,
 *  which fields came through. The request trace is folded away — it is there
 *  for when the verdict needs explaining, not for every glance. */

const LEVEL = {
  ready: { tone: 'ok', text: 'Readable — fine to monitor' },
  uncertain: { tone: 'warn', text: 'Read, with caveats — check before relying on it' },
  no: { tone: 'stop', text: 'Not readable from here' },
}

function pct(value) {
  return value == null ? '—' : `${value}%`
}

function host(url) {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url }
}

export default function SourceTestReport({ report, readerLabel }) {
  if (!report) return null
  const level = LEVEL[report.trust?.level] ?? LEVEL.no
  const cov = report.quality?.coverage ?? {}
  const ld = report.structured
  return (
    <section className={`srctest ct-note srctest--${level.tone}`} aria-live="polite" aria-label="Source test result">
      <p className="srctest__verdict">{level.text}</p>
      {report.trust?.reasons?.length > 0 && (
        <ul className="srctest__reasons">
          {report.trust.reasons.map((r) => <li key={r}>{r}</li>)}
        </ul>
      )}
      <dl className="srctest__facts">
        <dt>Site</dt>
        <dd>
          {report.http ? `answered HTTP ${report.http}` : 'did not answer'}
          {report.kind && report.status !== 'ok' && report.status !== 'empty' ? ` · ${report.kind.replace(/-/g, ' ')}` : ''}
          {Number.isFinite(report.ms) ? ` · ${(report.ms / 1000).toFixed(1)}s, ${report.requests} request${report.requests === 1 ? '' : 's'}` : ''}
        </dd>
        <dt>Reader</dt>
        <dd>
          {readerLabel ?? report.reader?.id ?? 'none'}
          {report.reader?.generic ? ' — generic schema.org, not written for this site' : ''}
        </dd>
        {ld && (
          <>
            <dt>Structured data</dt>
            <dd>
              {ld.ldBlocks === 0
                ? 'none on the page'
                : `${ld.ldBlocks} schema.org block${ld.ldBlocks === 1 ? '' : 's'}, ${ld.ldEvents} Event${ld.ldEvents === 1 ? '' : 's'}`}
              {report.reader?.generic && ld.ldEvents === 0 ? ' — the generic reader has nothing to read here' : ''}
            </dd>
          </>
        )}
        <dt>Events</dt>
        <dd>
          {report.events} upcoming
          {report.parsed != null && report.parsed !== report.events ? ` (${report.parsed} read in all)` : ''}
          {report.reader?.minItems > 1 ? ` · this reader expects at least ${report.reader.minItems}` : ''}
        </dd>
        {report.events > 0 && (
          <>
            <dt>Fields found</dt>
            <dd>
              times {pct(cov.time)} · posters {pct(cov.image)} · prices {pct(cov.price)} · ticket links {pct(cov.link)}
              {report.detailLimited ? ' — a test reads only a few production pages, so posters and prices may be fuller on a real check' : ''}
            </dd>
          </>
        )}
      </dl>
      {report.detail && report.status !== 'ok' && <p className="srctest__detail">{report.detail}</p>}
      {report.samples?.length > 0 && (
        <ul className="srctest__samples" aria-label="Example events">
          {report.samples.map((s) => (
            <li key={`${s.date}-${s.time}-${s.title}`}>
              <span className="srctest__when">{formatDay(s.date, { time: s.time })}{s.time ? ` ${s.time}` : ''}</span>
              {' '}{s.title}
              {s.price != null ? <span className="srctest__aside"> · {s.price} lei</span> : null}
              {s.ticketState === 'sold-out' ? <span className="srctest__aside"> · sold out</span> : null}
            </li>
          ))}
        </ul>
      )}
      {report.trace?.length > 0 && (
        <details className="srctest__trace">
          <summary>Requests made ({report.trace.length})</summary>
          <ol>
            {report.trace.map((t, i) => (
              <li key={`${t.url}-${i}`}>
                {host(t.url)} — {t.status ? `HTTP ${t.status}` : (t.error ?? 'no answer')}
                {t.bytes ? `, ${Math.round(t.bytes / 1024)} KB` : ''}
                {t.contentType ? `, ${t.contentType.split(';')[0]}` : ''}
                {Number.isFinite(t.ms) ? `, ${t.ms} ms` : ''}
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  )
}
