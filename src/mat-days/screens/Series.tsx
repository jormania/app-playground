import { useMemo, useState } from 'react'
import { ArrowLeft, Check, ExternalLink, Flag, Link2, Plus, RotateCcw, SkipForward, Trash2, X } from 'lucide-react'
import { Button, ConfirmModal, Field, Modal, SegmentedControl } from '../../ds'
import { hrefOf, navigate } from '../app/router'
import { useMatDays } from '../app/state'
import { PracticeLink, StartPractice } from '../components/StartPractice'
import { Empty, SectionHead, Thumb, YoursTag } from '../components/ui'
import type { SeriesDef, SeriesProgress, Session } from '../domain/types'
import { fold } from '../lib/filter'
import { localDate, newEntry, teaser } from '../lib/practice'
import {
  customSeries, dayTheme, daySearchUrl, doneDays, finishProgress, linkedSessions, nextDay, pace, practisedToday, skipDay, skippedDays, startProgress, toggleDay, inRun, runStart, dayOf, belongsTo } from '../lib/series'
import { cx } from '../../ds/lib/cx'
import { repeatLabel } from '../domain/vocabulary'
import { shortTitle } from '../lib/today'
import { NextDay } from '../components/NextDay'
import { SeriesBand } from '../components/SeriesBand'
import { Mat, MatRoll } from '../components/Cloth'
import cloth from '../components/cloth.module.css'
import { clothOf } from '../lib/weave'
import s from './screens.module.css'

const fmtShort = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
const fmt = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/** Everything a screen needs to know about one series right now. */
export function useSeries(def: SeriesDef) {
  const { sessions, history, seriesProgress } = useMatDays()
  const progress = seriesProgress[def.id] as SeriesProgress | undefined
  return useMemo(() => {
    const linked = linkedSessions(def, sessions, progress)
    const done = doneDays(def, progress, linked, history, sessions)
    const skipped = skippedDays(def, progress, done)
    const next = nextDay(def, done, skipped)
    const today = localDate()
    const p = progress && progress.status === 'active'
      ? pace(def, { ...progress, startedAt: runStart(progress, done) }, done.size + skipped.size, today, practisedToday(def, progress, linked, history, today))
      : null
    const started = progress ? runStart(progress, done) : undefined
    return { progress, linked, done, skipped, next, pace: p, started }
  }, [def, sessions, history, progress])
}

/**
 * Ticking a day. A day with a session in the library is a practice: it goes
 * into My Practice (and the series counts it from there). A day with no session
 * can only be ticked on the series itself.
 */
export function useDayActions(def: SeriesDef) {
  const { saveProgress, savePractice, deletePractices, history, toast, sessions } = useMatDays()
  const { progress, linked, done, skipped } = useSeries(def)
  const mark = (day: number) => {
    if (!progress || progress.status !== 'active') return
    const session = linked.get(day)
    if (session) {
      savePractice(newEntry(session, { date: localDate() }))
    } else {
      saveProgress(toggleDay(progress, day, localDate(), true))
    }
    const left = def.length - done.size - skipped.size - (done.has(day) || skipped.has(day) ? 0 : 1)
    toast(left > 0 ? `${def.unit} ${day} done · ${left} to go${session ? ' · in My Practice too' : ''}` : `Every ${def.unit.toLowerCase()} of ${def.name} done`, 'success')
  }
  const unmark = (day: number) => {
    if (!progress || progress.status !== 'active') return
    if (progress.manualDays[day]) { saveProgress(toggleDay(progress, day, localDate(), false)); return }
    const session = linked.get(day)
    if (!session) return
    // Undo the practices that made this day count in the current run, whichever copy of the day they were.
    const copies = new Set([session.id, ...sessions.filter((x) => dayOf(x) === day && belongsTo(x, def)).map((x) => x.id)])
    const ids = history.filter((e) => copies.has(e.sessionId) && inRun(progress, e.date)).map((e) => e.id)
    deletePractices(ids, ids.length > 1 ? `${def.unit} ${day} unticked: ${ids.length} practices removed` : `${def.unit} ${day} unticked`)
  }
  // Skipping is a choice, kept with its date: the series moves on, and My Practice
  // shows the day as skipped rather than missed. Practising it later still counts.
  const skip = (day: number) => {
    if (!progress || progress.status !== 'active') return
    saveProgress(skipDay(progress, day, localDate(), true))
    toast(`${def.unit} ${day} skipped. You can still come back to it.`)
  }
  const unskip = (day: number) => {
    if (!progress || progress.status !== 'active') return
    saveProgress(skipDay(progress, day, localDate(), false))
    toast(`${def.unit} ${day} is open again`)
  }
  return { mark, unmark, skip, unskip }
}

/**
 * The quiet Skip tag for a series' next day on the practice's own page (Today
 * leaves it out: there it crowded Start and Open series). It shows only while the series is under way
 * and this is the day it is waiting on; elsewhere skipping would mean nothing.
 */
export function SkipNextTag({ def, day, withSeries = false }: { def: SeriesDef; day: number; withSeries?: boolean }) {
  const { progress, next } = useSeries(def)
  const { skip } = useDayActions(def)
  if (progress?.status !== 'active' || next !== day) return null
  const label = `${def.unit} ${day}`
  return (
    <button type="button" className={s.dayTag} aria-label={`Skip ${withSeries ? `${def.name} ` : ''}${label}`}
      title="Move on without it; kept in My Practice as skipped" onClick={() => skip(day)}>
      <SkipForward size={14} strokeWidth={2.2} /> {withSeries ? `Skip ${label}` : 'Skip'}
    </button>
  )
}

/**
 * The closing page of a finished run: when it ran, how much time it held, the
 * days you'd most like to return to and what you wrote along the way.
 */
function JourneySummary({ def }: { def: SeriesDef }) {
  const { history, sessions } = useMatDays()
  const { progress, linked, done, started } = useSeries(def)
  if (!progress || progress.status !== 'completed') return null
  const from = started ?? progress.startedAt
  const to = progress.endedAt ?? localDate()
  // Every copy of a day counts, as it does for ticking the day off.
  const dayOfSession = new Map([...linked].map(([d, x]) => [x.id, d]))
  for (const x of sessions) { const d = dayOf(x); if (d && d <= def.length && !dayOfSession.has(x.id) && belongsTo(x, def)) dayOfSession.set(x.id, d) }
  const entries = history.filter((h) => dayOfSession.has(h.sessionId) && inRun(progress, h.date) && h.date <= to)
  const minutes = entries.reduce((m, h) => m + h.minutes, 0)
  const loved = [...new Map(entries.filter((h) => (h.rating ?? 0) >= 4).map((h) => [h.sessionId, h])).values()]
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 4)
  const notes = entries.filter((h) => h.note).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6)
  const name = (id: string) => {
    const d = dayOfSession.get(id)!
    const x = linked.get(d)
    const theme = x ? dayTheme(x.title, def) : ''
    return theme ? `${def.unit} ${d} · ${theme}` : `${def.unit} ${d}`
  }
  return (
    <section className={s.summary} aria-label={`${def.name} completed`}>
      <Mat def={def} done={done} />
      <span className={s.journeyKicker}>Journey complete</span>
      <h2 className={s.summaryTitle}>{done.size} of {def.length} {def.unit.toLowerCase()}s, {fmt(from)} to {fmt(to)}</h2>
      <p className={s.muted}>{minutes ? `${Math.round(minutes / 6) / 10} hours on the mat across ${entries.length} practices.` : 'Ticked off on the series.'}</p>
      {loved.length > 0 && (
        <div>
          <h3 className={s.summaryHead}>Days you’d return to</h3>
          {loved.map((h) => <p key={h.sessionId} className={s.summaryRow}>{name(h.sessionId)} <span className={s.muted}>· {repeatLabel(h.rating).toLowerCase()}</span></p>)}
        </div>
      )}
      {notes.length > 0 && (
        <div>
          <h3 className={s.summaryHead}>What you wrote</h3>
          {notes.map((h) => <p key={h.id} className={s.summaryNote}>“{h.note}” <span className={s.muted}>· {name(h.sessionId)}</span></p>)}
        </div>
      )}
    </section>
  )
}

function kindLabel(def: SeriesDef) {
  if (def.kind === 'custom') return `${def.length} ${def.unit.toLowerCase()}s`
  return `${def.year ?? ''} · ${def.length} ${def.unit.toLowerCase()}s`.replace(/^ · /, '')
}

/** A series on the shelf: a rolled mat until you start it, then unrolled as far as you've come. */
function SeriesCard({ def }: { def: SeriesDef }) {
  const { progress, done, skipped, linked, next, pace: p } = useSeries(def)
  const status = progress?.status
  const open = status === 'active' || status === 'completed'
  return (
    <a href={hrefOf({ name: 'seriesDetail', id: def.id })} className={cx(s.shelf, status === 'active' && s.shelfActive)}>
      {!open && <MatRoll def={def} />}
      <span className={s.shelfText}>
        <span className={s.shelfHead}>
          <h3>{def.name}</h3>
          <span className={s.muted}>{kindLabel(def)}</span>
          {def.kind === 'custom' && <YoursTag kind="series" />}
        </span>
        {open && <Mat def={def} done={done} skipped={skipped} size={status === 'active' ? 'md' : 'sm'} />}
        {status === 'active' ? (
          <span className={s.muted}>{done.size} of {def.length} done{skipped.size ? ` · ${skipped.size} skipped` : ''}{next ? ` · next: ${def.unit} ${next}` : ''}{p ? ` · ${p.label}` : ''}</span>
        ) : status === 'completed' ? (
          <span className={s.muted}><Check size={14} style={{ verticalAlign: '-2px' }} /> Completed {progress?.endedAt ? fmt(progress.endedAt) : ''}</span>
        ) : status === 'abandoned' ? (
          <span className={s.muted}>Abandoned after {progress?.runs.at(-1)?.daysDone ?? done.size} of {def.length}</span>
        ) : (
          <span className={s.muted}>{def.blurb ?? 'Not started'}</span>
        )}
        {/* Said only when something is missing; a full set needs no line on every row. */}
        {linked.size > 0 && linked.size < def.length && <span className={s.entryMeta}>{linked.size} of {def.length} in your library</span>}
      </span>
    </a>
  )
}

function CreateSeries({ onClose }: { onClose: () => void }) {
  const { saveSeriesDef, preferences } = useMatDays()
  const [name, setName] = useState('')
  const [length, setLength] = useState('7')
  const [unit, setUnit] = useState<'Day' | 'Week'>('Day')
  const n = Number(length)
  const valid = name.trim() && Number.isInteger(n) && n >= 1 && n <= 90
  return (
    <Modal open onClose={onClose} title="Create a series">
      <form className={s.stack} onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        const def = customSeries(name, n, unit, preferences.defaultInstructor || 'Yoga With Adriene')
        saveSeriesDef(def)
        onClose()
        navigate({ name: 'seriesDetail', id: def.id })
      }}>
        <p className={s.muted}>For a programme Mat Days doesn’t list, or a sequence of your own. Adriene’s videos titled with this name and a day number join it on their own, and so does any session whose series field matches.</p>
        <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Yoga for Weight Loss" autoFocus />
        <div className={s.twoCol}>
          <Field label="Number of practices" type="number" inputMode="numeric" min={1} max={90} value={length} onChange={(e) => setLength(e.target.value)} />
          <SegmentedControl label="One per" value={unit} onChange={(v) => setUnit(v as 'Day' | 'Week')} options={[{ value: 'Day', label: 'Day' }, { value: 'Week', label: 'Week' }]} />
        </div>
        <div className={s.row} style={{ justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!valid}>Create</Button>
        </div>
      </form>
    </Modal>
  )
}

export function SeriesList() {
  const { seriesDefs, seriesProgress } = useMatDays()
  const [creating, setCreating] = useState(false)
  const active = seriesDefs.filter((d) => seriesProgress[d.id]?.status === 'active')
  const rest = seriesDefs.filter((d) => seriesProgress[d.id]?.status !== 'active')
  const groups: [string, SeriesDef[]][] = [
    ['January journeys', rest.filter((d) => d.kind === 'journey')],
    ['Shorter series', rest.filter((d) => d.kind === 'short')],
    ['Your series', rest.filter((d) => d.kind === 'custom')],
  ]
  return (
    <>
      <header className={s.pageHead}>
        <div className={s.spread}>
          <div>
            <h1 className={s.pageTitle}>Series</h1>
            <p className={s.lede}>Adriene’s 30-day journeys and shorter series. Start one and Mat Days keeps your place, one day at a time.</p>
          </div>
          <Button variant="outline" onClick={() => setCreating(true)}><Plus size={16} /> Create a series</Button>
        </div>
      </header>

      {active.length > 0 && (
        <>
          <SectionHead title="In progress" />
          <div className={s.shelves}>{active.map((d) => <SeriesCard key={d.id} def={d} />)}</div>
        </>
      )}
      {groups.map(([title, defs]) => defs.length > 0 && (
        <section key={title}>
          <SectionHead title={title} />
          <div className={s.shelves}>{defs.map((d) => <SeriesCard key={d.id} def={d} />)}</div>
        </section>
      ))}
      {creating && <CreateSeries onClose={() => setCreating(false)} />}
    </>
  )
}

function SessionPicker({ onPick, onClose, def, day }: { onPick: (s: Session) => void; onClose: () => void; def: SeriesDef; day: number }) {
  const { sessions } = useMatDays()
  const [q, setQ] = useState(def.name)
  const list = useMemo(() => {
    const t = fold(q.trim())
    return sessions.filter((x) => !t || fold(`${x.title} ${x.series ?? ''}`).includes(t)).sort((a, b) => a.title.localeCompare(b.title)).slice(0, 60)
  }, [sessions, q])
  return (
    <Modal open onClose={onClose} title={`Link ${def.unit} ${day}`}>
      <Field label="Find the session in your library" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <div className={s.picker}>
        {list.map((x) => (
          <button key={x.id} type="button" className={s.pick} onClick={() => onPick(x)}>
            <span>{x.title}</span><span className={s.muted}>{x.durationMinutes} min</span>
          </button>
        ))}
        {list.length === 0 && <p className={s.muted}>Nothing matches. Add the video from Settings first, then link it here.</p>}
      </div>
    </Modal>
  )
}

function DaySheet({ def, day, onClose }: { def: SeriesDef; day: number; onClose: () => void }) {
  const { saveProgress, markLaunched, seriesDefs } = useMatDays()
  const { progress, linked, done, skipped } = useSeries(def)
  const { mark, unmark, skip, unskip } = useDayActions(def)
  const [picking, setPicking] = useState(false)
  const session = linked.get(day)
  const isDone = done.has(day)
  const isSkipped = skipped.has(day)
  const active = progress?.status === 'active'
  const label = `${def.unit} ${day}`

  const setLink = (sessionId: string | null) => {
    const base: SeriesProgress = progress ?? { seriesId: def.id, status: 'idle', startedAt: localDate(), manualDays: {}, links: {}, runs: [] }
    const links = { ...base.links }
    if (sessionId) links[day] = sessionId
    else delete links[day]
    saveProgress({ ...base, links })
  }

  return (
    <Modal open onClose={onClose} title={`${def.name} · ${label}`}>
      <div className={s.stack}>
        {session ? (
          <a className={s.dayIntro} href={hrefOf({ name: 'session', id: session.id })} onClick={onClose}>
            {/* The thumbnail sits at the start and the description wraps around and under it, so
                a few sentences fit without a tall empty column. The theme is already on the
                thumbnail, in the sheet's title and on the day tile. */}
            <Thumb session={session} className={s.dayIntroThumb} />
            {session.styles[0] && <span className={s.entrySource}>{session.styles[0]}</span>}
            <span className={s.dayIntroText}>{teaser(session.description, session.title, 320) || (dayTheme(session.title, def) || shortTitle(session, seriesDefs).title)}</span>
          </a>
        ) : (
          <p className={s.muted}>This {def.unit.toLowerCase()}’s video isn’t in your library yet. Find it on YouTube, or link a session you’ve already added.</p>
        )}
        {/* Start leads; ticking it off is a small tag beside it, not a second big button. */}
        <div className={s.dayActions}>
          {session
            ? <StartPractice session={session} series={{ seriesId: def.id, day }} label={`Start ${label}`} />
            : <PracticeLink url={daySearchUrl(def, day)} search label={`Find ${label} on YouTube`} onLaunch={() => markLaunched({ seriesId: def.id, day })} />}
          {active && (isDone
            ? <button type="button" className={cx(s.dayTag, s.dayTagOn)} aria-label={`Untick ${label}, done ${fmt(done.get(day)!)}`}
                title="Tap to untick" onClick={() => { unmark(day); onClose() }}><Check size={14} strokeWidth={2.4} /> Done {fmtShort(done.get(day)!)}</button>
            : <button type="button" className={s.dayTag} aria-label={`Mark ${label} done`}
                title={session ? 'Also recorded in My Practice, dated today' : 'Ticked on the series only'} onClick={() => { mark(day); onClose() }}><Check size={14} strokeWidth={2.4} /> Mark done</button>)}
          {active && !isDone && (isSkipped
            ? <button type="button" className={cx(s.dayTag, s.dayTagSkipped)} aria-label={`Unskip ${label}, skipped ${fmt(skipped.get(day)!)}`}
                title="Tap to open it again" onClick={() => { unskip(day); onClose() }}><SkipForward size={14} strokeWidth={2.2} /> Skipped {fmtShort(skipped.get(day)!)}</button>
            : <button type="button" className={s.dayTag} aria-label={`Skip ${label}`}
                title="Move on without it; kept in My Practice as skipped" onClick={() => { skip(day); onClose() }}><SkipForward size={14} strokeWidth={2.2} /> Skip</button>)}
        </div>
        {!active && <p className={s.muted}>Start the series to tick {def.unit.toLowerCase()}s off.</p>}
        <div className={s.row} style={{ justifyContent: 'space-between' }}>
          <button type="button" className={s.textLink} onClick={() => setPicking(true)}><Link2 size={14} style={{ verticalAlign: '-2px' }} /> {session ? 'Link a different session' : 'Link a session'}</button>
          {progress?.links[day] && <button type="button" className={s.textLink} onClick={() => setLink(null)}>Unlink</button>}
        </div>
      </div>
      {picking && <SessionPicker def={def} day={day} onClose={() => setPicking(false)} onPick={(x) => { setLink(x.id); setPicking(false) }} />}
    </Modal>
  )
}

export function SeriesDetail({ id }: { id: string }) {
  const { seriesDefs, saveProgress, deleteSeriesDef, toast, ready } = useMatDays()
  const def = seriesDefs.find((d) => d.id === id)
  if (!def) return ready ? <Empty title="Series not found"><a className={s.textLink} href="#/series">All series</a></Empty> : null
  return <SeriesDetailInner def={def} saveProgress={saveProgress} deleteSeriesDef={deleteSeriesDef} toast={toast} />
}

function SeriesDetailInner({ def, saveProgress, deleteSeriesDef, toast }: {
  def: SeriesDef
  saveProgress: (p: SeriesProgress) => void
  deleteSeriesDef: (id: string) => void
  toast: (m: string, t?: 'success' | 'neutral' | 'danger') => void
}) {
  const { progress, linked, done, skipped, next, pace: p, started } = useSeries(def)
  const { mark, skip } = useDayActions(def)
  const [day, setDay] = useState<number | null>(null)
  const [confirm, setConfirm] = useState<null | 'abandon' | 'complete' | 'restart' | 'delete'>(null)
  const today = localDate()
  const status = progress?.status === 'idle' ? undefined : progress?.status
  const unit = def.unit.toLowerCase()
  const nextSession = next ? linked.get(next) : undefined
  // A finished run is described above the days already; Earlier runs lists the ones before it.
  const earlier = progress ? (status === 'completed' || status === 'abandoned' ? progress.runs.slice(0, -1) : progress.runs) : []

  const start = () => {
    // No toast: the panel itself changes to show Day 1.
    saveProgress(startProgress(def, today, progress, done.size))
  }

  return (
    <>
      <a className={s.back} href="#/series"><ArrowLeft size={16} /> Series</a>
      <header className={s.pageHead}>
        <p className={cx(s.kicker, s.titleTag)}>{def.kind === 'custom' && <YoursTag kind="series" />}{kindLabel(def)}</p>
        <h1 className={s.pageTitle}>{def.name}</h1>
        {def.blurb && <p className={s.lede}>{def.blurb}</p>}
        <div className={s.row} style={{ marginTop: 'var(--space-sm)' }}>
          {def.sourceUrl && <a className={s.textLink} href={def.sourceUrl} target="_blank" rel="noopener noreferrer">About this series <ExternalLink size={12} /></a>}
          <span className={s.entryMeta}>{linked.size} of {def.length} {unit}s in your library</span>
        </div>
      </header>

      {status === 'completed' && <JourneySummary def={def} />}

      {status === 'active' ? (
        <section className={s.journey} aria-label="Where you are">
          <SeriesBand def={def} done={done} skipped={skipped} started={started ?? progress!.startedAt} pace={p} />

          {next ? (
            <section className={s.upNext} aria-label={`Up next: ${def.unit} ${next}`}>
              {/* The same block as Today's "Your next practice"; progress and pace are in the header above. */}
              <span className={s.todayKicker}>Up next</span>
              <NextDay def={def} day={next} session={nextSession} withSeries={false} actionsBeside
                secondary={<span className={s.tagRow}>
                  <button type="button" className={s.dayTag} aria-label={`Mark ${def.unit} ${next} done`}
                    title={nextSession ? 'Also recorded in My Practice, dated today' : 'Ticked on the series only'}
                    onClick={() => mark(next)}><Check size={14} strokeWidth={2.4} /> Mark done</button>
                  <button type="button" className={s.dayTag} aria-label={`Skip ${def.unit} ${next}`}
                    title="Move on without it; kept in My Practice as skipped" onClick={() => skip(next)}><SkipForward size={14} strokeWidth={2.2} /> Skip</button>
                </span>} />
            </section>
          ) : (
            <div className={s.upNext}>
              <span className={s.upNextLabel}>Well practised</span>
              <span className={s.upNextMeta}>{skipped.size
                ? `Every ${unit} is done or skipped (${skipped.size} skipped). Complete the series to file it under your finished runs.`
                : `All ${def.length} ${unit}s are done. Complete the series to file it under your finished runs.`}</span>
              <div className={s.upNextActions}><Button onClick={() => setConfirm('complete')}><Flag size={16} /> Complete series</Button></div>
            </div>
          )}

          <div className={s.journeyFoot}>
            {next && <button type="button" className={s.footBtn} onClick={() => setConfirm('complete')}><Flag size={14} /> Complete early</button>}
            <button type="button" className={cx(s.footBtn, s.footQuiet)} onClick={() => setConfirm('abandon')}><X size={14} /> Abandon</button>
          </div>
        </section>
      ) : (
        <section className={s.seq}>
          {status === 'abandoned' && progress!.runs.length > 0 && <p>Abandoned {fmt(progress!.endedAt!)} after {progress!.runs.at(-1)?.daysDone} of {def.length}. Nothing is lost; begin again any time.</p>}
          {!status && <MatRoll def={def} />}
          <div className={s.row}>
            <Button onClick={status ? () => setConfirm('restart') : start}>{status ? <><RotateCcw size={15} /> Start again</> : `Start ${def.name}`}</Button>
            {!status && <span className={s.muted}>Mat Days keeps your place, one {unit} at a time.</span>}
          </div>
        </section>
      )}

      <SectionHead title={`${def.unit}s`} />
      <div className={cx(s.dayGrid, cloth[`dye_${clothOf(def).dye}`])}>
        {Array.from({ length: def.length }, (_, i) => i + 1).map((d) => {
          const linkedSession = linked.get(d)
          return (
            <button key={d} type="button" onClick={() => setDay(d)}
              className={cx(s.dayTile, done.has(d) && s.dayDone, skipped.has(d) && s.daySkipped, status === 'active' && d === next && s.dayNext, !linkedSession && s.dayUnlinked)}
              aria-label={`${def.unit} ${d}${done.has(d) ? ', done' : ''}${skipped.has(d) ? ', skipped' : ''}${d === next && status === 'active' ? ', next' : ''}${linkedSession ? `, ${linkedSession.title}` : ', not in library'}`}>
              <span className={s.dayNum}>{d}</span>
              {linkedSession && <span className={s.dayTheme}>{dayTheme(linkedSession.title, def) || `${linkedSession.durationMinutes} min`}</span>}
              {done.has(d) && <Check size={12} strokeWidth={2.4} />}
              {skipped.has(d) && <SkipForward size={12} strokeWidth={2.2} />}
            </button>
          )
        })}
      </div>
      <p className={s.entryMeta} style={{ marginTop: 'var(--space-sm)' }}>Tap any {unit} to start it, tick it off or skip it. A dashed outline means its video isn’t in your library yet.</p>

      {earlier.length > 0 && (
        <>
          <SectionHead title="Earlier runs" />
          {[...earlier].reverse().map((r, i) => (
            <p key={i} className={s.muted}>{fmt(r.startedAt)} – {fmt(r.endedAt)} · {r.status === 'completed' ? 'completed' : 'abandoned'} · {r.daysDone} of {def.length}</p>
          ))}
        </>
      )}

      {def.kind === 'custom' && (
        <div style={{ marginTop: 'var(--space-xl)' }}>
          <Button variant="ghost" onClick={() => setConfirm('delete')}><Trash2 size={15} /> Delete this series</Button>
        </div>
      )}

      {day != null && <DaySheet def={def} day={day} onClose={() => setDay(null)} />}
      <ConfirmModal isOpen={confirm === 'abandon'} title={`Abandon ${def.name}?`} variant="danger" confirmText="Abandon"
        message={`You’ve done ${done.size} of ${def.length}. The run is kept in Earlier runs, and you can start again whenever you like.`}
        onCancel={() => setConfirm(null)}
        onConfirm={() => { saveProgress(finishProgress(progress!, 'abandoned', today, done.size)); setConfirm(null); toast(`${def.name} abandoned`) }} />
      <ConfirmModal isOpen={confirm === 'complete'} title={`Complete ${def.name}?`} confirmText="Complete"
        message={done.size >= def.length ? `All ${def.length} ${unit}s done. Well practised.` : `${done.size} of ${def.length} ${unit}s are ticked. Finishing now records the series as completed as it stands.`}
        onCancel={() => setConfirm(null)}
        onConfirm={() => { saveProgress(finishProgress(progress!, 'completed', today, done.size)); setConfirm(null); toast(`${def.name} completed`, 'success') }} />
      <ConfirmModal isOpen={confirm === 'restart'} title={`Start ${def.name} again?`} confirmText="Start again"
        message="A fresh run begins today. Your earlier runs stay listed, and practice history isn’t touched."
        onCancel={() => setConfirm(null)} onConfirm={() => { start(); setConfirm(null) }} />
      <ConfirmModal isOpen={confirm === 'delete'} title={`Delete ${def.name}?`} variant="danger" confirmText="Delete"
        message="The series and your progress through it are removed. Sessions and practice history stay."
        onCancel={() => setConfirm(null)} onConfirm={() => { deleteSeriesDef(def.id); setConfirm(null); navigate({ name: 'series' }, { replace: true }) }} />
    </>
  )
}
