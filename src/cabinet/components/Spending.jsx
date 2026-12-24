import { useCallback, useEffect, useMemo, useState } from 'react'
import { APPS } from '../../apps-registry'
import { SegmentedControl } from '../../ds'
import { modelLabel, monthKey, monthName, previousMonth } from '../../shared/apiUsage'
import { MODEL_HAIKU, PRICES } from '../../shared/models.js'
import { BackupPanel } from '../../shared/BackupPanel'
import { saveFile, dayStamp } from '../../shared/backup'
import {
  CHECKS_APP, anatomy, before, byApp, byHour, byJob, byWeekday, dearest, forecast, groupBy, nextMonth, pieces, price, rowsIn, timeline, toCsv, total, unusualDays,
} from '../lib/spending'
import { GITHUB, fetchChecks, loadBudget, loadSpending, saveBudget, spendingSource } from '../lib/spendingData'
import { iceStyle } from '../lib/cut'
import { IcePlate } from './IcePlate'
import { AppMark } from './marks'
import { Widening } from './Widening'
import { IconArrowLeft } from './icons'
import { SpendBars } from './SpendBars'
import styles from './Spending.module.css'

const PERIODS = [
  { value: 'week', label: '7 days' },
  { value: 'days30', label: '30 days' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
]
const VIEWS = [
  { value: 'overview', label: 'Overview' },
  { value: 'reports', label: 'Reports' },
  { value: 'requests', label: 'Requests' },
]
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const REGISTRY = new Map(APPS.map((a) => [a.file.replace(/\.html$/, ''), a]))
const CHECKS = { title: 'GitHub checks', file: 'github-checks', iconBg: '#5b7390' }

const appOf = (id) => (id === CHECKS_APP ? CHECKS : (REGISTRY.get(id) ?? { title: id, file: id }))
const nameOf = (id) => appOf(id).title
const say = (t, opts) => new Date(t).toLocaleDateString('en-GB', opts)
const dayName = (t) => say(t, { weekday: 'long', day: 'numeric', month: 'long' })
const requests = (n) => `${n.toLocaleString('en-GB')} ${n === 1 ? 'request' : 'requests'}`
const share = (part, all) => (all > 0 ? (part > 0 && part / all < 0.005 ? 'under 1%' : `${Math.round((part / all) * 100)}%`) : '')
const topApp = (rows) => { const [first] = byApp(rows); return first && first.dollars > 0 ? `most of it ${nameOf(first.key)}` : '' }

function Part({ title, children, note }) {
  return (
    <section className={styles.part} aria-label={title}>
      <h3 className={styles.partTitle}>{title}</h3>
      {children}
      {note && <p className={styles.note}>{note}</p>}
    </section>
  )
}

/** A name, a thin bar of its share, and one figure. */
function Row({ name, sub, value, part, children }) {
  return (
    <div className={styles.row}>
      <div className={styles.rowHead}>
        <span className={styles.rowName}>{name}{sub && <small>{sub}</small>}</span>
        <span className={styles.rowValue}>{value}</span>
      </div>
      {part !== undefined && <span className={styles.track}><span style={{ width: `${Math.max(part * 100, part > 0 ? 0.8 : 0)}%` }} /></span>}
      {children}
    </div>
  )
}

/** The sum as one bar of ice: a piece an app, as wide as its share, and what each piece is in words below. */
function Shards({ apps }) {
  const parts = pieces(apps)
  if (parts.length === 0) return null
  const whole = parts.reduce((d, p) => d + p.dollars, 0)
  const look = (p) => (p.keys.length === 1 ? { className: 'ice', style: iceStyle(appOf(p.keys[0])) } : { className: styles.others })
  return (
    <div className={styles.split}>
      <div className={styles.shards} aria-hidden="true">
        {parts.map((p) => (
          <span key={p.keys[0]} className={`${look(p).className} ${styles.shard}`} style={{ ...look(p).style, flexGrow: p.part }}>
            {p.keys.length === 1 && p.part >= 0.1 && <AppMark app={appOf(p.keys[0])} className={styles.shardMark} />}
          </span>
        ))}
      </div>
      {parts.length > 1 && (
        <ul className={styles.key} aria-label="Share of the cost">
          {parts.map((p) => (
            <li key={p.keys[0]}>
              <i aria-hidden="true" className={`${look(p).className} ${styles.swatch}`} style={look(p).style} />
              {p.keys.length === 1 ? nameOf(p.keys[0]) : `${p.keys.length} others`} <b>{share(p.dollars, whole)}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** What you'd like a month to stay under. Only a line to compare with: nothing here can stop an app. */
function Budget({ spent, heading, budget, setBudget }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const over = budget && spent > budget
  if (editing || !budget) {
    return editing ? (
      <form
        className={styles.budgetForm}
        onSubmit={(e) => {
          e.preventDefault()
          const n = Number(draft.replace(',', '.').replace(/[$\s]/g, ''))
          setBudget(Number.isFinite(n) && n > 0 ? n : null)
          setEditing(false)
        }}
      >
        <label>Budget for a month, in dollars <input inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="5" /></label>
        <button type="submit" className={styles.button}>Set</button>
        <button type="button" className={styles.quietButton} onClick={() => setEditing(false)}>Cancel</button>
      </form>
    ) : <button type="button" className={styles.quietButton} onClick={() => { setDraft(''); setEditing(true) }}>Set a monthly budget</button>
  }
  return (
    <div className={styles.budget} data-over={over || undefined}>
      <span className={styles.track} role="img" aria-label={`${share(spent, budget)} of the budget`}><span style={{ width: `${Math.min(100, (spent / budget) * 100)}%` }} /></span>
      <p>
        {over ? <strong>{price(spent - budget)} over your {price(budget)} budget.</strong> : <>{share(spent, budget)} of your {price(budget)} budget{heading && spent <= budget && heading > budget ? <>. <strong>At this pace you’d pass it.</strong></> : '.'}</>}{' '}
        <button type="button" className={styles.link} onClick={() => { setDraft(String(budget)); setEditing(true) }}>Change</button>
      </p>
    </div>
  )
}

export default function Spending({ onClose }) {
  const [data, setData] = useState(null)
  const [checks, setChecks] = useState('asking') // asking | ok | failed
  const [view, setView] = useState('overview')
  const [kind, setKind] = useState('month')
  const [month, setMonth] = useState(monthKey)
  const [device, setDevice] = useState('all')
  const [app, setApp] = useState('all')
  const [shown, setShown] = useState(25)
  const [budget, setBudgetState] = useState(loadBudget)

  const load = useCallback(() => loadSpending().then(setData), [])
  useEffect(() => {
    window.scrollTo(0, 0)
    void load()
    void fetchChecks().then((ok) => { setChecks(ok ? 'ok' : 'failed'); return load() })
    // Coming back from an app that has just asked for something.
    const back = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [load])
  const source = useMemo(() => spendingSource(load), [load])

  const thisMonth = monthKey()
  const period = useMemo(() => ({ kind, month }), [kind, month])
  const all = useMemo(() => (data?.rows ?? []).filter((r) => device === 'all' || r.device === device), [data, device])
  const rows = useMemo(() => rowsIn(all, period), [all, period])
  const sum = total(rows)
  const apps = useMemo(() => byApp(rows), [rows])
  const points = useMemo(() => timeline(rows, period), [rows, period])
  const undated = total(rows.filter((r) => r.t === null))
  const monthNow = total(rowsIn(all, { kind: 'month', month: thisMonth })).dollars
  const heading = forecast(all)
  const was = before(all, period)
  const firstMonth = all.reduce((min, r) => { const m = r.t === null ? r.month : monthKey(new Date(r.t)); return m < min ? m : min }, thisMonth)
  const firstLogged = all.reduce((min, r) => (r.t !== null && r.t < min ? r.t : min), Infinity)
  const current = kind !== 'month' || month === thisMonth

  const title = { week: 'The last 7 days', days30: 'The last 30 days', month: monthName(month), year: 'The last 12 months' }[kind]
  const undatedNote = undated.requests > 0 && `${price(undated.dollars)} of this was counted by the month, before each request was logged, so it has no day or hour.`
  const setBudget = (b) => { saveBudget(b); setBudgetState(b) }

  const head = (
    <header className={styles.head}>
      <button type="button" className={styles.back} onClick={onClose} aria-label="Back to the Cabinet"><IconArrowLeft /></button>
      <h2 className={styles.title}><Widening>Spending</Widening></h2>
      <p className={styles.dek}>what the apps have asked of Claude</p>
    </header>
  )
  if (!data) return <main className={styles.page}>{head}</main>

  return (
    <main className={styles.page}>
      {head}
      <div className={styles.controls}>
        <div className={styles.quiet}><SegmentedControl size="sm" label="Period" options={PERIODS} value={kind} onChange={(k) => { setKind(k); setShown(25) }} /></div>
        {kind === 'month' && (
          <div className={styles.months}>
            <button type="button" aria-label="Earlier month" disabled={month <= firstMonth} onClick={() => setMonth(previousMonth(month))}>‹</button>
            <span aria-live="polite">{monthName(month)}</span>
            <button type="button" aria-label="Later month" disabled={month >= thisMonth} onClick={() => setMonth(nextMonth(month))}>›</button>
          </div>
        )}
        {Object.keys(data.devices).length > 2 && (
          <label className={styles.select}>Device{' '}
            <select value={device} onChange={(e) => setDevice(e.target.value)}>
              <option value="all">All of them</option>
              {Object.entries(data.devices).map(([id, name]) => <option key={id} value={id}>{name}{id === data.me.id ? ' (this one)' : ''}</option>)}
            </select>
          </label>
        )}
      </div>

      <div className={styles.hero}>
        <p className={styles.heroLabel}>{title}</p>
        <p className={styles.heroValue}>{price(sum.dollars)}</p>
        <Shards apps={apps} />
        <p className={styles.heroSub}>
          {sum.requests === 0 ? 'No requests.' : `${requests(sum.requests)}, ${price(sum.dollars / sum.requests)} each on average.`}
          {was && was.dollars > 0 && ` ${sum.dollars === was.dollars ? 'The same as' : `${price(Math.abs(sum.dollars - was.dollars))} ${sum.dollars > was.dollars ? 'more' : 'less'} than`} the ${kind === 'week' ? '7' : '30'} days before.`}
          {kind === 'month' && current && heading && ` At the last ${heading.days} days’ pace, about ${price(heading.dollars)} by ${say(heading.end, { day: 'numeric', month: 'long' })}.`}
        </p>
        {kind === 'month' && current && <Budget spent={monthNow} heading={heading?.dollars} budget={budget} setBudget={setBudget} />}
      </div>

      <div className={styles.quiet}><SegmentedControl size="sm" label="What to show" options={VIEWS} value={view} onChange={setView} /></div>

      {view === 'overview' && <Overview {...{ kind, points, apps, sum, undatedNote, setApp, setView }} />}
      {view === 'reports' && <Reports {...{ rows, sum, undatedNote, devices: data.devices, me: data.me }} />}
      {view === 'requests' && <Requests {...{ rows, app, setApp, shown, setShown, devices: data.devices, source }} />}

      <section className={`${styles.part} ${styles.about}`} aria-label="What is counted">
        <p className={styles.note}>
          Estimates at Anthropic’s list prices, from the usage it returns with every answer. {Number.isFinite(firstLogged) && `Each request is logged from ${say(firstLogged, { day: 'numeric', month: 'long', year: 'numeric' })}; before that there are only monthly totals. `}
          A request cut off before its answer isn’t counted. The bill is in the <a href="https://console.anthropic.com/settings/usage" target="_blank" rel="noopener noreferrer">Anthropic Console</a>.
        </p>
        <p className={styles.note}>
          {checks === 'failed' ? 'The GitHub checks’ spending couldn’t be fetched just now; the last copy is used, if there is one. ' : 'GitHub checks are the live test of every app’s request, which uses the same key. '}
          The nightly refactor runs on your Claude subscription, not on a key, so it isn’t here.
        </p>
      </section>
    </main>
  )
}

function Overview({ kind, points, apps, sum, undatedNote, setApp, setView }) {
  const spent = points.filter((p) => p.dollars > 0)
  const peak = spent.reduce((a, b) => (b.dollars > (a?.dollars ?? 0) ? b : a), null)
  const named = (p) => (kind === 'year' ? monthName(p.month) : dayName(p.t))
  const odd = kind === 'year' ? [] : unusualDays(points)
  const tick = (p, i) => {
    if (kind === 'year') return say(p.t, { month: 'narrow' })
    if (kind === 'week') return say(p.t, { weekday: 'short' })
    return i % 7 === 0 ? String(new Date(p.t).getDate()) : ''
  }
  return (
    <>
      <Part title={kind === 'year' ? 'Month by month' : 'Day by day'} note={kind !== 'year' && undatedNote}>
        {points.some((p) => p.requests > 0) && <SpendBars
          title={kind === 'year' ? 'Cost by month' : 'Cost by day'}
          idle={peak ? `Highest: ${named(peak)}, ${price(peak.dollars)}` : 'Nothing with a date yet'}
          points={points.map((p, i) => ({ key: p.t, name: named(p), tick: tick(p, i), dollars: p.dollars, requests: p.requests, note: topApp(p.rows) }))}
        />}
        {!points.some((p) => p.requests > 0) && !undatedNote && <p className={styles.note}>Nothing yet. A bar appears here for each day an app asks Claude something.</p>}
        {odd.map((d) => <p key={d.t} className={styles.odd}><strong>{dayName(d.t)}</strong> cost {price(d.dollars)}, {Math.round(d.times)} times a usual day{topApp(d.rows) && `, ${topApp(d.rows)}`}.</p>)}
      </Part>

      <Part title="Top apps">
        {apps.length === 0 && <p className={styles.note}>No app has asked Claude anything in this time.</p>}
        {apps.map((a) => (
          <details key={a.key} className={styles.app}>
            <summary>
              <IcePlate app={appOf(a.key)} />
              <Row name={nameOf(a.key)} sub={`${requests(a.requests)}${share(a.dollars, sum.dollars) && ` · ${share(a.dollars, sum.dollars)}`}`} value={price(a.dollars)} part={apps[0].dollars > 0 ? a.dollars / apps[0].dollars : 0} />
            </summary>
            <div className={styles.jobs}>
              {a.jobs.map((j) => <Row key={j.key} name={j.key} sub={`${requests(j.requests)}, ${price(j.dollars / j.requests)} each`} value={price(j.dollars)} />)}
              <p className={styles.actions}>
                <button type="button" className={styles.link} onClick={() => { setApp(a.key); setView('requests') }}>See its requests</button>
                {REGISTRY.has(a.key) && <a className={styles.link} href={`/${REGISTRY.get(a.key).file}`}>Open the app</a>}
              </p>
            </div>
          </details>
        ))}
      </Part>
    </>
  )
}

function Reports({ rows, sum, undatedNote, devices, me }) {
  const jobs = byJob(rows)
  const each = [...jobs].filter((j) => j.requests > 0).sort((a, b) => b.dollars / b.requests - a.dollars / a.requests).slice(0, 5)
  const models = groupBy(rows, (r) => r.model ?? 'unknown')
  const parts = anatomy(rows)
  const inside = parts.read + parts.written + parts.cached + parts.searches
  const hours = byHour(rows)
  const days = byWeekday(rows)
  const top = dearest(rows)
  const where = groupBy(rows, (r) => r.device)
  const max = (list) => list.reduce((m, x) => (x.dollars > (m?.dollars ?? 0) ? x : m), null)
  const hourName = (h) => `${h}:00 to ${(h + 1) % 24}:00`
  // The Sonnet requests again at Haiku's prices: same tokens, which a different model wouldn't match exactly.
  const cheap = PRICES[MODEL_HAIKU]
  const dear = rows.filter((r) => r.t !== null && r.model !== MODEL_HAIKU && PRICES[r.model])
  const atHaiku = dear.reduce((d, r) => d + (r.input * cheap.input + r.output * cheap.output + r.cacheRead * cheap.cacheRead + r.cacheWrite * cheap.cacheWrite) / 1e6, 0)
  const dearModels = total(dear).dollars - dear.reduce((d, r) => d + r.searches * 0.01, 0)
  const tokens = (n) => `${n.toLocaleString('en-GB')} tokens`

  if (rows.length === 0) return <Part title="Reports"><p className={styles.note}>Nothing to report in this time.</p></Part>
  return (
    <>
      <Part title="What the money was for">
        {jobs.slice(0, 10).map((j) => <Row key={j.key} name={j.job} sub={`${nameOf(j.app)} · ${requests(j.requests)}`} value={price(j.dollars)} part={jobs[0].dollars > 0 ? j.dollars / jobs[0].dollars : 0} />)}
      </Part>
      <Part title="Dearest per request" note="On average, each time it is asked.">
        {each.map((j) => <Row key={j.key} name={j.job} sub={nameOf(j.app)} value={price(j.dollars / j.requests)} part={(j.dollars / j.requests) / ((each[0].dollars / each[0].requests) || 1)} />)}
      </Part>
      <Part title="Models" note={atHaiku > 0 && dearModels > atHaiku && `The logged Sonnet requests cost ${price(dearModels)}. The same number of tokens at Haiku’s prices is ${price(atHaiku)}; that says nothing about how good the answers would be.`}>
        {models.map((m) => <Row key={m.key} name={m.key === 'unknown' ? 'Not recorded' : modelLabel(m.key)} sub={`${share(m.requests, sum.requests)} of the requests, ${share(m.dollars, sum.dollars) || 'none'} of the cost`} value={price(m.dollars)} part={sum.dollars > 0 ? m.dollars / sum.dollars : 0} />)}
      </Part>
      {inside > 0 && (
        <Part title="Inside the requests" note={parts.saved > 0.0001 ? `Reading from the cache instead of afresh saved ${price(parts.saved)}.` : undefined}>
          {[
            ['What Claude wrote', parts.written, tokens(parts.tokens.written)],
            ['What it read', parts.read, tokens(parts.tokens.read)],
            ['The cache', parts.cached, tokens(parts.tokens.cached)],
            ['Web searches', parts.searches, `${parts.tokens.searches} at a cent each`],
          ].filter(([, d]) => d > 0).sort((a, b) => b[1] - a[1]).map(([name, d, sub]) => <Row key={name} name={name} sub={sub} value={price(d)} part={d / inside} />)}
        </Part>
      )}
      <Part title="Time of day" note={undatedNote}>
        <SpendBars title="Cost by hour" idle={max(hours) ? `Busiest: ${hourName(max(hours).hour)}` : 'Nothing with an hour yet'} points={hours.map((h) => ({ key: h.hour, name: hourName(h.hour), tick: h.hour % 6 === 0 ? String(h.hour) : '', dollars: h.dollars, requests: h.requests, note: topApp(h.rows) }))} />
      </Part>
      <Part title="Day of the week">
        <SpendBars title="Cost by weekday" idle={max(days) ? `Busiest: ${WEEKDAYS[max(days).weekday]}` : 'Nothing with a day yet'} points={days.map((d) => ({ key: d.weekday, name: WEEKDAYS[d.weekday], tick: WEEKDAYS[d.weekday].slice(0, 3), dollars: d.dollars, requests: d.requests, note: topApp(d.rows) }))} />
      </Part>
      {top.length > 0 && (
        <Part title="The dearest single requests">
          {top.map((r) => <Row key={r.id} name={r.job ?? 'Not sorted'} sub={`${nameOf(r.app)} · ${say(r.t, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`} value={price(r.dollars)} />)}
        </Part>
      )}
      {where.length > 1 && (
        <Part title="Where it was spent">
          {where.map((w) => <Row key={w.key} name={devices[w.key] ?? 'Another device'} sub={`${requests(w.requests)}${w.key === me.id ? ' · this one' : ''}`} value={price(w.dollars)} part={sum.dollars > 0 ? w.dollars / sum.dollars : 0} />)}
        </Part>
      )}
    </>
  )
}

function Requests({ rows, app, setApp, shown, setShown, devices, source }) {
  const [saved, setSaved] = useState(null)
  const names = groupBy(rows, (r) => r.app).map((a) => a.key)
  // A period without the chosen app would otherwise leave the list empty with nothing to undo it.
  const options = app === 'all' || names.includes(app) ? names : [app, ...names]
  const mine = rows.filter((r) => app === 'all' || r.app === app)
  const list = mine.filter((r) => r.t !== null).sort((a, b) => b.t - a.t)
  const deviceOf = (id) => devices[id] ?? 'Another device'
  const csv = async () => {
    const r = await saveFile(`spending-${dayStamp()}.csv`, toCsv([...list, ...mine.filter((x) => x.t === null)], nameOf, deviceOf), 'Spending')
    setSaved({ shared: 'Shared.', downloaded: 'Saved to your downloads.' }[r] ?? null)
  }
  return (
    <>
      <Part title="Every request">
        <label className={styles.select}>App{' '}
          <select value={app} onChange={(e) => { setApp(e.target.value); setShown(25) }}>
            <option value="all">All of them</option>
            {options.map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}
          </select>
        </label>
        {list.length === 0 && <p className={styles.note}>No logged requests here. They appear as the apps ask.</p>}
        {list.slice(0, shown).map((r) => (
          <Row
            key={r.id} name={r.job ?? 'Not sorted'} value={price(r.dollars)}
            sub={`${nameOf(r.app)} · ${say(r.t, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${modelLabel(r.model)} · ${(r.input + r.cacheRead + r.cacheWrite).toLocaleString('en-GB')} read, ${r.output.toLocaleString('en-GB')} written${r.device === GITHUB ? '' : Object.keys(devices).length > 2 ? ` · ${deviceOf(r.device)}` : ''}`}
          />
        ))}
        {list.length > shown && <button type="button" className={styles.quietButton} onClick={() => setShown(shown + 50)}>Show more ({list.length - shown} left)</button>}
        {mine.length > 0 && <button type="button" className={styles.quietButton} onClick={() => void csv()}>Save as a spreadsheet (CSV)</button>}
        {saved && <p className={styles.note} role="status">{saved}</p>}
      </Part>
      <section className={styles.part}>
        <BackupPanel source={source} what="the record of every request" without="your keys, or anything you asked">
          <p className={styles.note}>To see two devices together, save a backup on one and restore it here on the other.</p>
        </BackupPanel>
      </section>
    </>
  )
}
