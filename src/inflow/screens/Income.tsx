/**
 * Every payment, newest first, grouped by month. Search reads description,
 * notes and the client, source and venue names; the filters are the same ones
 * a report row drills down into.
 */
import { useMemo, useState } from 'react'
import { AlertTriangle, Download, PieChart, Repeat } from 'lucide-react'
import { Button } from '../../ds'
import { useInflow, EMPTY_FILTER, DIM_FILTER, type IncomeFilter } from '../app/state'
import { usePeriodData } from '../app/usePeriod'
import { parseAmount } from '../components/fields'
import type { IncomeRecord, InflowData } from '../domain/types'
import { ACTIVITY, TAX_HANDLING, TAXABILITY, VAT_SHORT, options } from '../domain/vocabulary'
import { breakdown, DIMENSION_NOUN, earned, largeRecordIds, NO_ENTITY, recovered, sum, type Dimension } from '../lib/analytics'
import { Donut } from '../components/Donut'
import { ListEnd } from '../components/ListEnd'
import { BackBar } from '../components/BackBar'
import { FilterBar } from '../../shared/FilterBar'
import { Finding, Found } from '../../shared/Found'
import { readJson, writeJson } from '../../shared/storage'
import { monthLabel, monthShort, parseDate, weekdayShort } from '../lib/dates'
import { lei, money } from '../lib/money'
import { inRange, inWords } from '../lib/period'
import { refundState, type RefundState } from '../lib/refunds'
import { download, recordsCsv } from '../store/backup'
import { ClientPicker } from '../components/ClientPicker'
import { ReceiveActions } from '../components/ReceiveActions'
import styles from '../styles/ui.module.css'

/** Rows drawn at a time in a long list. */
const PAGE = 200

export function applyFilter(data: InflowData, f: IncomeFilter, range: { from: string; to: string }): IncomeRecord[] {
  const q = f.query.trim().toLowerCase()
  // A number in the search finds payments of that amount, in its currency or in lei: "450", "1.500".
  const amountQ = /^[\d\s.,]+$/.test(q) && Number.isFinite(parseAmount(q)) && parseAmount(q) > 0 ? Math.round(parseAmount(q)) : null
  const name = (list: { id: string; name: string }[], id: string | null) => list.find((x) => x.id === id)?.name ?? ''
  const match = (field: string | null, want: string) => !want || (want === NO_ENTITY ? !field : field === want)
  return data.records
    // The selected period is the list's range; expected payments show whenever they fall due.
    .filter((r) => inRange(r.date, range) || r.status === 'expected')
    .filter((r) => match(r.clientId, f.clientId) && match(r.sourceId, f.sourceId) && match(r.venueId, f.venueId) && match(r.category, f.activity))
    .filter((r) => !f.taxability || r.taxability === f.taxability)
    .filter((r) => !f.status || (f.status === 'suggested' ? r.classification === 'suggested' : r.status === f.status))
    .filter((r) => !q || [r.description, r.notes, name(data.clients, r.clientId), name(data.sources, r.sourceId), name(data.venues, r.venueId), r.currency]
      .some((s) => s.toLowerCase().includes(q)) || (amountQ !== null && (Math.round(r.amount) === amountQ || Math.round(r.amountRon) === amountQ)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.amountRon - a.amountRon)
}

export function Income({ onOpen }: { onOpen: (id: string) => void }) {
  const { data, books, filter, setFilter, settings, today, on, setPeriod } = useInflow()
  const { range } = usePeriodData()
  // Expected payments switched off: they leave the list too, not just the label.
  const showExpected = on('expected')
  // Refunds are listed in the month the money went back, under the payment's own filters (from `books`).
  const list = useMemo(() => applyFilter(books, filter, range).filter((r) => showExpected || r.status !== 'expected'), [books, filter, range, showExpected])
  const payments = list.filter((r) => !r.refundOf)
  const refundTag = useMemo(() => new Map(data.records.map((r) => [r.id, refundState(r, data.refunds)])), [data.records, data.refunds])
  const showUnusual = settings.largeMultiple > 0
  const large = useMemo(() => (showUnusual ? largeRecordIds(data.records, settings.largeMultiple) : new Set<string>()), [showUnusual, data.records, settings.largeMultiple])
  const set = (patch: Partial<IncomeFilter>) => setFilter({ ...filter, ...patch })

  // Expected payments get their own group on top; the months hold what was received.
  const groups = useMemo(() => {
    const m = new Map<string, IncomeRecord[]>()
    const expected = list.filter((r) => r.status === 'expected').sort((a, b) => a.date.localeCompare(b.date))
    for (const r of list) {
      if (r.status !== 'received') continue
      const k = r.date.slice(0, 7)
      const g = m.get(k)
      if (g) g.push(r)
      else m.set(k, [r])
    }
    return [...(expected.length ? [['expected', expected] as [string, IncomeRecord[]]] : []), ...m.entries()]
  }, [list])
  // A long list (years of payments) is drawn a page at a time; totals always cover all of it (audit G-04).
  const [shownRows, setShownRows] = useState(PAGE)
  const [listKey, setListKey] = useState(list)
  if (listKey !== list) { setListKey(list); setShownRows(PAGE) }
  const visible = useMemo(() => {
    const out: [string, IncomeRecord[], boolean][] = []
    let left = shownRows
    for (const [k, rs] of groups) {
      if (left <= 0) break
      out.push([k, rs.slice(0, left), rs.length > left])
      left -= rs.length
    }
    return out
  }, [groups, shownRows])
  const hidden = list.length - Math.min(list.length, shownRows)

  const name = (l: { id: string; name: string }[], id: string | null) => l.find((x) => x.id === id)?.name
  const narrowed = Object.values(filter).some(Boolean)

  // Earnings and cost recovery apart, as everywhere (audit B-01).
  const receivedList = list.filter((r) => r.status === 'received')
  const receivedTotal = sum(earned(receivedList))
  const recoveryTotal = sum(recovered(receivedList))

  return (
    <>
      <BackBar />
      <FilterBar
        className={styles.filters}
        search={{ value: filter.query, set: (query) => set({ query }), label: 'Search income', placeholder: 'Search payments' }}
        fields={[
          { key: 'clientId', label: 'Client', value: filter.clientId, said: filter.clientId === NO_ENTITY ? 'No client' : name(data.clients, filter.clientId) ?? 'Client', set: (v) => set({ clientId: v }),
            draw: <ClientPicker clients={data.clients} records={data.records} today={today} value={filter.clientId} onPick={(v) => set({ clientId: v })} empty="Any client" extras={[{ value: NO_ENTITY, label: 'No client' }]} includeArchived /> },
          { key: 'sourceId', label: 'Source', value: filter.sourceId, set: (v) => set({ sourceId: v }), options: [...data.sources.map((s) => ({ value: s.id, label: s.name })), { value: NO_ENTITY, label: 'No source' }] },
          { key: 'venueId', label: 'Venue', value: filter.venueId, set: (v) => set({ venueId: v }), options: [...data.venues.map((v) => ({ value: v.id, label: v.name })), { value: NO_ENTITY, label: 'No venue' }] },
          { key: 'activity', label: 'Activity', value: filter.activity, set: (v) => set({ activity: v }), options: [...options(ACTIVITY), { value: NO_ENTITY, label: 'No activity' }] },
          ...(settings.features.tax ? [{ key: 'taxability', label: 'Tax', value: filter.taxability, set: (v: string) => set({ taxability: v }), options: [{ value: 'taxable', label: 'Taxable' }, { value: 'non_taxable', label: 'Non-taxable' }, { value: 'review', label: 'Needs review' }] }] : []),
          { key: 'status', label: 'Status', value: filter.status, set: (v) => set({ status: v }), options: [{ value: 'received', label: 'Received' }, ...(showExpected ? [{ value: 'expected', label: 'Expected' }] : []), ...(settings.features.tax ? [{ value: 'suggested', label: 'Tax not yet confirmed' }] : [])] },
        ]}
        found={`${payments.length} ${payments.length === 1 ? 'payment' : 'payments'} · ${lei(receivedTotal)} earned${recoveryTotal > 0 ? ` · ${lei(recoveryTotal)} cost recovery` : ''}`}
        tools={on('import') && <a href="#/import" className={styles.linkButton} title="Experimental">Import from Revolut</a>}
        side={list.length > 0 && <button type="button" className={styles.linkButton} onClick={() => download(`inflow-income-${today}.csv`, recordsCsv(list, data), 'text/csv')}><Download size={12} aria-hidden /> CSV</button>}
        clear={() => setFilter(EMPTY_FILTER)}
      />

      {data.records.some((r) => r.status === 'received') && <WhereFrom list={earned(receivedList)} data={data} onPick={(patch) => set(patch)} empty={inWords(range.label)} onWiden={() => setPeriod({ preset: 'year' })} />}

      <Finding query={filter.query}>{list.length === 0 ? (
        <div className={styles.empty}>
          {data.records.length === 0 ? 'No income yet. Tap “Add income” to record your first payment.' : narrowed ? 'Nothing matches these filters.' : `Nothing in this period: ${inWords(range.label)}.`}
        </div>
      ) : visible.map(([month, rs, cut]) => (
        <div key={month} className={styles.group}>
          <div className={styles.groupHead}>
            <span>{month === 'expected' ? 'Expected' : monthLabel(`${month}-01`)}</span>
            <span className="num">{(() => { const all = cut ? groups.find(([k]) => k === month)![1] : rs; return month === 'expected' ? `${lei(sum(all))} to come` : `${lei(sum(earned(all)))}${sum(recovered(all)) ? ` + ${lei(sum(recovered(all)))} cost recovery` : ''}` })()}</span>
          </div>
          {rs.map((r) => r.status === 'expected' ? (
            // Every expected payment can be marked received here, in full or in part (audit E-01).
            <div key={r.id} className={styles.expectedEntry}>
              <EntryRow r={r} data={data} large={large.has(r.id)} today={today} onOpen={onOpen} tax={settings.features.tax} currencies={on('currencies')} refund={refundTag.get(r.id)} />
              <div className={styles.expectedActions}><ReceiveActions r={r} /></div>
            </div>
          ) : <EntryRow key={r.id} r={r} data={data} large={large.has(r.id)} today={today} onOpen={onOpen} tax={settings.features.tax} currencies={on('currencies')} refund={refundTag.get(r.id)} />)}
        </div>
      ))}</Finding>
      {hidden > 0 && (
        <div className={styles.moreRow}>
          <Button variant="secondary" onClick={() => setShownRows((n) => n + PAGE)}>Show {Math.min(PAGE, hidden)} more of {hidden}</Button>
        </div>
      )}
      {hidden === 0 && list.length > 4 && <ListEnd>That's everything: {payments.length} payments, {lei(receivedTotal)} earned{recoveryTotal > 0 ? ` and ${lei(recoveryTotal)} cost recovery` : ''}.</ListEnd>}
    </>
  )
}

/** Where the income in this list came from: one bar, its largest parts, tap one to narrow the list. */
function WhereFrom({ list, data, onPick, empty, onWiden }: { list: IncomeRecord[]; data: InflowData; onPick: (patch: Partial<IncomeFilter>) => void; empty: string | null; onWiden: () => void }) {
  const [dim, setDim] = useState<Dimension>(() => readJson<Dimension>('inflow:income-split', 'source'))
  const parts = useMemo(() => breakdown(data, list, [], dim).map((r) => ({ id: r.id, name: r.name, value: r.total })), [data, list, dim])
  return (
    <section className={styles.panel} aria-label="Where it came from">
      <div className={styles.panelHead}>
        <h2 className={styles.panelTitle}><PieChart size={14} aria-hidden /> Where it came from</h2>
        <select className={styles.inlineSelect} value={dim} aria-label="Split by"
          onChange={(e) => { const v = e.target.value as Dimension; setDim(v); writeJson('inflow:income-split', v) }}>
          {(['source', 'client', 'venue', 'activity'] as Dimension[]).map((x) => <option key={x} value={x}>by {DIMENSION_NOUN[x].toLowerCase()}</option>)}
        </select>
      </div>
      {parts.length === 0 ? (
        <p className={styles.emptyNote}>
          Nothing received {empty ?? 'for these filters'} yet.{' '}
          {empty && <button type="button" className={styles.linkButton} onClick={onWiden}>See the whole year</button>}
        </p>
      ) : <Donut key={dim} parts={parts} caption="received" label={`Income by ${DIMENSION_NOUN[dim].toLowerCase()}`}
        onSelect={(id) => onPick({ [DIM_FILTER[dim]]: id })} />}
    </section>
  )
}

function EntryRow({ r, data, large, today, onOpen, tax, currencies, refund }: { r: IncomeRecord; data: InflowData; large: boolean; today: string; onOpen: (id: string) => void; tax: boolean; currencies: boolean; refund?: RefundState }) {
  if (r.refundOf) return <RefundRow r={r} onOpen={onOpen} currencies={currencies} />
  const client = data.clients.find((c) => c.id === r.clientId)?.name
  const venue = data.venues.find((v) => v.id === r.venueId)?.name
  const activity = r.category ? ACTIVITY[r.category] : null
  const taxClass = r.taxability === 'review' ? styles.tagReview : ''
  return (
    <button type="button" className={styles.entry} onClick={() => onOpen(r.id)} aria-label={`${r.description}, ${money(r.amount, r.currency)}, ${r.date}`}>
      <span className={styles.entryDate}>
        <span className={styles.entryDay}>{parseDate(r.date).getDate()}</span>
        <span className={styles.entryDow}>{r.status === 'expected' ? monthShort(r.date) : weekdayShort(r.date)}</span>
      </span>
      <span className={styles.entryBody}>
        <span className={styles.entryTitle} style={{ display: 'block' }}><Found>{r.description}</Found></span>
        <span className={styles.entrySub} style={{ display: 'block' }}><Found>{[client, venue, activity].filter(Boolean).join(' · ') || '—'}</Found></span>
        <span className={styles.tags}>
          {r.status === 'expected' && (
            <span className={`${styles.tag} ${styles.tagAlert}`}>{r.date < today ? 'Overdue' : 'Expected'}</span>
          )}
          {tax && <>
          <span className={`${styles.tag} ${taxClass} ${r.classification === 'suggested' ? styles.tagSuggested : ''}`}
            title={r.classification === 'suggested' ? 'Suggested, not yet confirmed' : 'Confirmed'}>
            {TAXABILITY[r.taxability]}{r.taxability === 'taxable' ? `, ${TAX_HANDLING[r.taxHandling].toLowerCase()}` : ''}{r.classification === 'suggested' ? ' ?' : ''}
          </span>
          <span className={styles.tag}>{VAT_SHORT[r.vat]}</span>
          {r.taxReserve !== null && r.taxReserve > 0 && <span className={styles.tag}>set aside {lei(r.taxReserve)}</span>}
          </>}
          {refund === 'full' && <span className={`${styles.tag} ${styles.tagAlert}`}>Refunded</span>}
          {refund === 'partial' && <span className={`${styles.tag} ${styles.tagAlert}`}>Partly refunded</span>}
          {r.sessions > 1 && <span className={styles.tag}>{r.sessions} sessions</span>}
          {r.recurring && <span className={styles.tag}><Repeat size={10} aria-hidden /> recurring</span>}
          {large && <span className={`${styles.tag} ${styles.tagAlert}`}><AlertTriangle size={10} aria-hidden /> unusually large</span>}
        </span>
      </span>
      <span className={styles.entryAmount}>
        <span className={styles.entryAmountMain} style={{ display: 'block' }}>{currencies ? money(r.amount, r.currency) : lei(r.amountRon)}</span>
        {currencies && r.currency !== 'RON' && <span className={styles.entryAmountSub} style={{ display: 'block' }}>{lei(r.amountRon)}</span>}
      </span>
    </button>
  )
}

/** A refund, in the month the money went back. Opens the payment it belongs to, where its history is. */
function RefundRow({ r, onOpen, currencies }: { r: IncomeRecord; onOpen: (id: string) => void; currencies: boolean }) {
  return (
    <button type="button" className={styles.entry} onClick={() => onOpen(r.refundOf!)} aria-label={`${r.description}, minus ${money(-r.amount, r.currency)}, ${r.date}`}>
      <span className={styles.entryDate}>
        <span className={styles.entryDay}>{parseDate(r.date).getDate()}</span>
        <span className={styles.entryDow}>{weekdayShort(r.date)}</span>
      </span>
      <span className={styles.entryBody}>
        <span className={styles.entryTitle} style={{ display: 'block' }}>{r.description}</span>
        <span className={styles.tags}><span className={`${styles.tag} ${styles.tagAlert}`}>Refund</span></span>
      </span>
      <span className={styles.entryAmount}>
        <span className={styles.entryAmountMain} style={{ display: 'block' }}>−{currencies ? money(-r.amount, r.currency) : lei(-r.amountRon)}</span>
        {currencies && r.currency !== 'RON' && <span className={styles.entryAmountSub} style={{ display: 'block' }}>−{lei(-r.amountRon)}</span>}
      </span>
    </button>
  )
}
