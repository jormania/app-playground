/**
 * Venue deals: which arrangements make you the most money.
 *
 * A summary (revenue, paid to venues, kept), then one row per venue with its
 * actual deal and results, best average first, and a small "what if" under
 * each. The actual deal is set by the venue and shown as fact; the what-if
 * is a separate, throwaway set of terms run over the same sessions. Nothing
 * here writes anything.
 */
import { useMemo, useState } from 'react'
import { useInflow } from '../app/state'
import { usePeriodData } from '../app/usePeriod'
import { SegmentedControl } from '../../ds'
import { parseAmount, TextInput } from '../components/fields'
import { breakEvenPeople, dealHistory, dealTotals, describeTerms, refundsWithoutSessions, defaultAlternative, feeCoveredAt, keptPerPerson, sameDayRepeats, scenario, venueDeals, type DealSpan, type Terms, type VenueDeal } from '../lib/deals'
import { lei, percent } from '../lib/money'
import { shortDate } from '../lib/dates'
import { WiderPeriod } from './Insights'
import type { CostPreset } from '../components/CostForm'
import styles from '../styles/ui.module.css'

/** The deal in a few words: "Fixed fee · 600 lei a session", "Revenue share · 30%". */
export const dealTerms = describeTerms

/** `onAddCost`, with costs on: each venue's row offers a cost there, the venue already picked (room hire). */
export function DealsReport({ onAddCost }: { onAddCost?: (preset: CostPreset) => void } = {}) {
  const { books: data } = useInflow()
  const { range } = usePeriodData()
  const deals = useMemo(
    () => venueDeals(data.venues, data.records, range)
      .filter((d) => d.venue.deal !== 'none')
      .sort((a, b) => b.takePerSession - a.takePerSession),
    [data.venues, data.records, range],
  )
  // Money paid back this period on sessions before it: named, never ranked as a deal (D8).
  const earlierRefunds = useMemo(() => refundsWithoutSessions(data.venues, data.records, range), [data.venues, data.records, range])
  const refundNote = earlierRefunds.length > 0 && (
    <p className={styles.hint} data-testid="earlier-refunds">
      Also this period: {earlierRefunds.map((x) => `${lei(x.refunded)} refunded at ${x.venue.name}`).join(', ')}, for sessions in an earlier period. Taken off revenue in Profit; not a session here.
    </p>
  )
  const withoutDeal = data.venues.filter((v) => v.deal === 'none' && data.records.some((r) => r.venueId === v.id && r.status === 'received' && r.date >= range.from && r.date <= range.to)).length

  if (!deals.length) {
    return (
      <section className={styles.panel}>
        {data.venues.some((v) => v.deal !== 'none') ? (
          <>
            <p className={styles.emptyNote}>No sessions at a venue with a deal in this period.</p>
            <div style={{ textAlign: 'center' }}><WiderPeriod what="" /></div>
            {refundNote}
          </>
        ) : (
          <>
            <p className={styles.emptyNote}>No venue has a deal yet.</p>
            <p className={styles.hint} style={{ textAlign: 'center' }}>
              A room you pay a fee or a share for: set its deal and every session there shows what the room cost and what you kept.
              Online work, or at the client's, needs none.{' '}
              <a className={styles.linkButton} href="#/settings">Set a deal on a venue</a>
            </p>
          </>
        )}
      </section>
    )
  }
  const t = dealTotals(deals)
  const best = Math.max(1, ...deals.map((d) => Math.abs(d.takePerSession)))

  return (
    <>
      <section className={styles.panel} aria-label="Venue deals in total">
        <div className={styles.kpis} style={{ borderTop: 0, paddingTop: 0 }}>
          <div><span className={styles.statLabel}>Revenue</span><b>{lei(t.revenue)}</b></div>
          <div><span className={styles.statLabel}>Paid to venues</span><b>{lei(t.venueCost)}</b></div>
          <div><span className={styles.statLabel}>You kept</span><b>{lei(t.retained)}</b></div>
          <div><span className={styles.statLabel}>Sessions</span><b>{t.sessions}</b></div>
        </div>
        <p className={styles.hint} style={{ marginBottom: 0 }}>{deals.length} {deals.length === 1 ? 'venue' : 'venues'} · {range.label}{withoutDeal ? ` · ${withoutDeal} with no venue cost not listed` : ''}</p>
        {refundNote}
      </section>

      <section className={styles.panel} aria-label="Venues">
        <div className={styles.panelHead}>
          <h2 className={styles.panelTitle}>By average kept a session</h2>
        </div>
        <div className={styles.dealList}>
          {deals.map((d) => <VenueRow key={d.venue.id} d={d} best={best} onAddCost={onAddCost} history={dealHistory(data.records.filter((r) => r.status === 'received' && r.date >= range.from && r.date <= range.to), d.venue)} />)}
        </div>
        {onAddCost && <p className={styles.hint}>A cost added here is money actually paid (an invoice, a month's rent): it counts in Profit and Cash flow. This page reads the deals instead, so nothing is counted twice.</p>}
      </section>
    </>
  )
}

function VenueRow({ d, best, onAddCost, history }: { d: VenueDeal; best: number; onAddCost?: (preset: CostPreset) => void; history: DealSpan[] }) {
  const v = d.venue
  const n = d.sessionCount
  const covered = feeCoveredAt(d)
  const repeats = v.deal === 'fixed' ? sameDayRepeats(d) : 0
  return (
    <article className={styles.dealRow} aria-label={v.name}>
      <div className={styles.dealRowHead}>
        <b className={styles.dealName}>{v.name}</b>
        <span className={styles.dealAvg}><b className={d.takePerSession < 0 ? styles.down : undefined}>{lei(d.takePerSession)}</b> a session</span>
      </div>
      <div className={styles.dealTermsLine}>
        <span className={styles.dealTag}>{dealTerms(v)}</span>
        <span>{n} {n === 1 ? 'session' : 'sessions'}</span>
      </div>
      <div className={styles.dealBar} aria-hidden>
        <span className={d.takePerSession < 0 ? styles.moverDown : styles.moverUp} style={{ width: `${(Math.abs(d.takePerSession) / best) * 100}%` }} />
      </div>
      <dl className={styles.dealFigures}>
        <div><dt>Revenue</dt><dd>{lei(d.revenue)}{d.refunded > 0 && <span className={styles.dealRefunded}> after {lei(d.refunded)} refunded</span>}</dd></div>
        <div><dt>To venue</dt><dd>{lei(d.venueCost)}</dd></div>
        <div><dt>You kept</dt><dd className={d.takeHome < 0 ? styles.down : undefined}>{lei(d.takeHome)}</dd></div>
      </dl>
      <p className={styles.dealNote}>
        {covered
          ? <>Fee covered at <b>{lei(covered.revenue)}</b> of session revenue.</>
          : v.deal === 'share'
            ? <>You keep <b>{percent(1 - v.sharePct)}</b> of session revenue.</>
            : null}
        {repeats > 0 && <> {repeats} {repeats === 1 ? 'payment shares' : 'payments share'} a day with another and {repeats === 1 ? 'counts' : 'count'} as a separate session.</>}
      </p>
      {history.length > 1 && (
        <div className={styles.dealHistory}>
          <span className={styles.statLabel}>The deal changed in this period: each payment counts under the deal it was made under.</span>
          <ul>
            {history.map((h) => (
              <li key={h.from}><span className={styles.dealTag}>{describeTerms(h.terms)}</span> {h.from === h.to ? shortDate(h.from) : `${shortDate(h.from)} – ${shortDate(h.to)}`} · {h.payments} {h.payments === 1 ? 'payment' : 'payments'}</li>
            ))}
          </ul>
        </div>
      )}
      <div className={styles.dealActions}>
        {(v.deal === 'fixed' || v.deal === 'share' || v.deal === 'hybrid') && <BreakEven d={d} />}
        <WhatIf d={d} />
        {onAddCost && (
          <button type="button" className={styles.linkButton} aria-label={`+ Add a cost at ${v.name}`} onClick={() => onAddCost({ venueId: v.id, group: 'direct', category: 'venue_hire' })}>
            + Add a cost
          </button>
        )}
      </div>
    </article>
  )
}

/**
 * Break-even at the venue's actual deal: put in a price per person (the
 * recorded one is filled in) and see how many people a session needs before
 * the fee is covered, drawn as seats.
 */
function BreakEven({ d }: { d: VenueDeal }) {
  const v = d.venue
  const [price, setPrice] = useState(d.revenuePerHead ? String(Math.round(d.revenuePerHead)) : '')
  const p = parseAmount(price.replace(/[^\d.,\s-]/g, ''))
  const ok = Number.isFinite(p) && p > 0
  const need = ok ? breakEvenPeople(v, p) : null
  const each = ok ? keptPerPerson(v, p) : 0
  const seats = need ? Math.min(need, 30) : 0
  const extra = need ? Math.max(2, Math.min(4, 30 - seats)) : 0
  return (
    <details className={styles.whatIfBox}>
      <summary><span className={styles.twistyArrow} aria-hidden>▶</span>Break-even</summary>
      <div className={styles.whatIfBody}>
        <TextInput label="Price per person (lei)" value={price} onChange={setPrice} inputMode="decimal"
          hint={d.revenuePerHead ? `${lei(d.revenuePerHead)} on average here, from the sessions with a head count.` : 'No head counts recorded here yet.'} />
        {ok && (v.deal === 'share' ? (
          <p className={styles.breakEvenAnswer}>
            <b>No break-even.</b> The venue's {percent(v.sharePct)} comes out of each payment, so every person leaves you <b>{lei(each)}</b>.
          </p>
        ) : need ? (
          <>
            <div className={styles.seatsLine} role="img" aria-label={`${need} ${need === 1 ? 'person covers' : 'people cover'} the fee; each one after leaves you ${lei(each)}`}>
              {Array.from({ length: seats }, (_, i) => <span key={`f${i}`} className={styles.seatFee} />)}
              <span className={styles.seatDivider} />
              {Array.from({ length: extra }, (_, i) => <span key={`k${i}`} className={styles.seatKept} />)}
            </div>
            <p className={styles.breakEvenAnswer}>
              <b className={styles.breakEvenNumber}>{need}</b> {need === 1 ? 'person covers' : 'people cover'} the {lei(v.feePerSession)} fee.
              {' '}From person {need + 1} on, each one leaves you <b>{lei(each)}</b>.
              {d.avgAttendees !== null && <> Your sessions here averaged {d.avgAttendees}.</>}
            </p>
          </>
        ) : <p className={styles.dealNote}>At this price the fee can't be covered.</p>)}
      </div>
    </details>
  )
}

/** Hypothetical terms over the same sessions. Held in this component only, never saved. */
function WhatIf({ d }: { d: VenueDeal }) {
  const start = defaultAlternative(d)
  const [deal, setDeal] = useState<'fixed' | 'share'>(start.deal === 'share' ? 'share' : 'fixed')
  const [fee, setFee] = useState(String(Math.round(start.deal === 'fixed' ? start.feePerSession : d.venue.feePerSession || 0)))
  const [share, setShare] = useState(String(Math.round((start.deal === 'share' ? start.sharePct : d.venue.sharePct || 0.3) * 100)))
  // "30%", "450 lei" and "1.500" all read as people mean them.
  const num = (s: string) => { const x = parseAmount(s.replace(/[^\d.,\s-]/g, '')); return Number.isFinite(x) && x >= 0 ? x : 0 }
  const alt: Terms = deal === 'fixed'
    ? { deal: 'fixed', feePerSession: num(fee), sharePct: 0, monthlyFee: 0 }
    : { deal: 'share', feePerSession: 0, sharePct: Math.min(100, num(share)) / 100, monthlyFee: 0 }
  const s = scenario(d, alt)
  const sign = s.difference > 0 ? '+' : s.difference < 0 ? '−' : ''
  return (
    <details className={styles.whatIfBox}>
      <summary><span className={styles.twistyArrow} aria-hidden>▶</span>What if…</summary>
      <div className={styles.whatIfBody}>
        <div className={styles.whatIfInputs}>
          <SegmentedControl size="sm" label="Hypothetical deal" value={deal} onChange={(x) => setDeal(x as 'fixed' | 'share')}
            options={[{ value: 'fixed', label: 'Fixed fee' }, { value: 'share', label: 'Revenue share' }]} />
          {deal === 'fixed'
            ? <TextInput label="Fee a session (lei)" value={fee} onChange={setFee} inputMode="decimal" />
            : <TextInput label="Venue's share (%)" value={share} onChange={setShare} inputMode="decimal" />}
        </div>
        <dl className={styles.dealFigures}>
          <div><dt>Actual</dt><dd>{lei(s.current)}</dd></div>
          <div><dt>Hypothetical</dt><dd>{lei(s.hypothetical)}</dd></div>
          <div><dt>Difference</dt><dd className={s.difference > 0 ? styles.up : s.difference < 0 ? styles.down : undefined}>
            {sign}{lei(Math.abs(s.difference))}{s.differencePct !== null && s.difference !== 0 ? ` (${sign}${percent(Math.abs(s.differencePct), 1)})` : ''}
          </dd></div>
        </dl>
        <p className={styles.dealNote}>Same {d.sessionCount} {d.sessionCount === 1 ? 'session' : 'sessions'} and revenue. Hypothetical only; the venue's deal is unchanged.</p>
      </div>
    </details>
  )
}
