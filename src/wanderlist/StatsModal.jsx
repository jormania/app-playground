import { useMemo } from 'react'
import { computeAhead, computeBeen, computeStats, moneyForMonth, perOuting } from './stats.js'
import { todayKey } from './dates.js'
import Modal from './Modal.jsx'
import { categoryGlyph } from './categoryIcons.js'

// A forward-looking portrait of the backlog — what's coming up, what needs attention,
// what's still someday — and, under it, where you've been and what you paid. The two
// are counted apart: nothing attended weighs on the backlog's figures.
//
// Layout note: the six count cards below fill two complete 3-column rows before any
// full-width ("span") card appears — a span card mid-grid forces a line break and leaves
// a dangling empty cell in whichever row it interrupts, so "next up" and the heat cards
// all sit after the counts, not between them.
function Stat({ value, label }) {
  return (
    <div className="stat-card">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  )
}

function NextUp({ nextUp }) {
  if (!nextUp) return null
  const when = nextUp.days === 0 ? 'today' : nextUp.days === 1 ? 'tomorrow' : `in ${nextUp.days} days`
  return (
    <div className="stat-card span">
      <div className="stat-value">{nextUp.name}</div>
      <div className="stat-label">next up · expires {when}</div>
    </div>
  )
}

// One chip button, coloured/iconed by kind, sized by --heat within its own group (so
// Category's busiest value and Tag's busiest value are each fully saturated, rather than
// competing against each other's raw counts).
function HeatChip({ it, max, kind, scope, onChip }) {
  return (
    <button
      type="button"
      className="ct-chip"
      style={{ '--heat': max > 1 ? (it.count - 1) / (max - 1) : 0 }}
      title={`Search ${it.name} — ${it.count} ${it.count === 1 ? 'thing' : 'things'}`}
      onClick={() => onChip(scope, it.name)}
    >
      {kind === 'category' && categoryGlyph(it.name)}{it.name} · {it.count}
    </button>
  )
}

// A frequency heatmap card over one or more chip groups: every value shown as a chip
// shaded by how often it turns up in the active backlog. Tapping a chip searches by it —
// the same gesture, and the same chip system, as Journal of Delights' Stats screen. Two
// groups (Category + Tags) share one card, merged onto one row in that order — the same
// pairing Facts uses on an entry itself; Place gets its own card, same as it gets its
// own row there too.
function HeatCard({ groups, label, onChip }) {
  const visible = groups.filter(g => g.items.length > 0)
  if (!visible.length) return null
  return (
    <div className="stat-card span">
      <div className="stat-label bare">{label}</div>
      <div className="stat-chips heat">
        {visible.flatMap(g => {
          const max = g.items[0].count
          return g.items.map(it => (
            <HeatChip key={`${g.kind}-${it.name}`} it={it} max={max} kind={g.kind} scope={g.scope} onChip={onChip} />
          ))
        })}
      </div>
    </div>
  )
}

const lei = (n) => `${Math.round(n).toLocaleString('en-GB')} lei`
const monthLong = (key) => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long' }) }
const monthName = (key) => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }) }

/** One line a month or a kind: its name, a bar for what was spent, and both figures in words. `of` is what the
 *  bar and the figure show (`spent`, or `average` for what one outing costs); `unit` names what is counted. */
function Spent({ label, rows, onPick, of = 'spent', unit = ['time', 'times'], note }) {
  const max = Math.max(...rows.map(r => r[of]), 1)
  return (
    <div className="stat-card span">
      <div className="stat-label bare">{label}</div>
      <ul className="spent">
        {rows.map(r => (
          <li key={r.key}>
            {onPick ? <button type="button" onClick={() => onPick(r.name)}>{r.name}</button> : <span>{r.name}</span>}
            <i aria-hidden="true"><b style={{ width: `${(r[of] / max) * 100}%` }} /></i>
            <span className="spent__sum">{r[of] ? lei(r[of]) : '–'}</span>
            <small>{r.count ? `${r.count} ${r.count === 1 ? unit[0] : unit[1]}` : 'none'}</small>
          </li>
        ))}
      </ul>
      {note && <p className="stat-note">{note}</p>}
    </div>
  )
}

function Been({ b, now, ahead, outing, onChip, onReview }) {
  const apart = [
    b.missed.count > 0 && `${lei(b.missed.lei)} of it went on ${b.missed.count === 1 ? 'something' : `${b.missed.count} things`} you skipped.`,
    b.ahead.count > 0 && `Not in it: ${lei(b.ahead.lei)} already paid for ${b.ahead.count === 1 ? 'something' : `${b.ahead.count} things`} still open.`,
  ].filter(Boolean)
  return (
    <>
      <h4 className="ct-section">Where you’ve been</h4>
      <div className="stats-grid">
        <Stat value={b.count} label="things attended" />
        <Stat value={lei(b.spent)} label="paid in all" />
        {apart.length > 0 && <p className="stat-note">{apart.join(' ')}</p>}
        {b.unnoted > 0 && (
          <p className="stat-note">
            {b.unnoted === 1 ? '1 has no amount noted, so it isn’t in the sum.' : `${b.unnoted} have no amount noted, so they aren’t in the sum.`}{' '}
            <button type="button" className="linklike" onClick={onReview}>Go through {b.unnoted === 1 ? 'it' : 'them'}</button>
          </p>
        )}
        {(now.spent > 0 || now.booked > 0) && (
          <p className="stat-note">
            {monthLong(now.key)}: {[now.spent > 0 && `${lei(now.spent)} spent`, now.booked > 0 && `${lei(now.booked)} booked for the rest of it`].filter(Boolean).join(', ')}.
          </p>
        )}
        {b.months.length > 0 && <Spent label="by month" rows={b.months.map(m => ({ ...m, name: monthName(m.key) }))} />}
        {b.months.length > 0 && b.undated > 0 && <p className="stat-note">{b.undated === 1 ? '1 has no planned day, so it is in no month.' : `${b.undated} have no planned day, so they are in no month.`}</p>}
        {b.kinds.length > 0 && <Spent label="by category" rows={b.kinds} onPick={(name) => onChip('category', name)} />}
        {outing.length > 0 && <Spent label="one outing, on average" rows={outing} of="average" onPick={(name) => onChip('category', name)} note="What you paid, whoever it was for; free ones count at 0." />}
        <HeatCard label="more than once" onChip={onChip} groups={[{ items: b.places, kind: 'place', scope: 'place' }]} />
        {ahead.months.length > 0 && (
          <Spent label="already paid for, ahead" rows={ahead.months.map(m => ({ ...m, name: monthName(m.key) }))} unit={['thing', 'things']}
            note={ahead.undated > 0 ? `${ahead.undated === 1 ? '1 more has' : `${ahead.undated} more have`} no planned day yet.` : undefined} />
        )}
      </div>
    </>
  )
}

export default function StatsModal({ entries, onClose, onChip, onReview }) {
  const s = useMemo(() => computeStats(entries), [entries])
  const b = useMemo(() => computeBeen(entries), [entries])
  const today = todayKey()
  const now = useMemo(() => ({ key: today.slice(0, 7), ...moneyForMonth(entries, today.slice(0, 7), today) }), [entries, today])
  const ahead = useMemo(() => computeAhead(entries, today), [entries, today])
  const outing = useMemo(() => perOuting(entries), [entries])

  const been = b.count > 0 || b.spent > 0 || b.ahead.count > 0

  function chip(scope, value) { onChip(scope, value); onClose() }
  function beenChip(scope, value) { onChip(scope, value, 'attended'); onClose() }

  return (
    <Modal title="Stats" onClose={onClose}>
      {been && <h4 className="ct-section">Still to see</h4>}
      {s.total === 0 ? (
        <p>Nothing open on your backlog yet — add a few things and their shape will show up here.</p>
      ) : (
        <div className="stats-grid">
          <Stat value={s.total} label="curiosities to explore" />
          <Stat value={s.expiringSoon} label="expiring within 7 days" />
          <Stat value={s.needsAttention} label="past due, still open" />
          <Stat value={s.plannedSoon} label="planned within 7 days" />
          <Stat value={s.noDeadline} label="no deadline — someday" />
          <Stat value={s.withTickets} label="with tickets on file" />
          <NextUp nextUp={s.nextUp} />
          <HeatCard
            label="by category & tag"
            onChip={chip}
            groups={[
              { items: s.topCategories, kind: 'category', scope: 'category' },
              { items: s.topTags, kind: 'tag', scope: 'tags' },
            ]}
          />
          <HeatCard label="where" onChip={chip} groups={[{ items: s.topPlaces, kind: 'place', scope: 'place' }]} />
        </div>
      )}
      {been && <Been b={b} now={now} ahead={ahead} outing={outing} onChip={beenChip} onReview={() => { onClose(); onReview() }} />}
    </Modal>
  )
}
