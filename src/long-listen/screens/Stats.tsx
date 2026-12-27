import { screenListeningOf } from '../curation/ownListening'
import { SectionLink } from '../components/SectionLink'
import { useMemo, useState, type ReactNode } from 'react'
import { ChoiceChips } from '../../ds'
import { shareNative } from '../../shared/share'
import { keepFor, useKept } from '../app/kept'
import { href, workAnchor } from '../app/router'
import { useLoad, useServices } from '../app/services'
import { useTitle } from '../app/title'
import { Empty, Problem, Waiting, messageOf } from '../components/common'
import { ConcertEntry, concertDate } from '../components/ConcertEntry'
import { PerformerName, performerLine } from '../components/Credits'
import { MOOD_WORD } from '../components/OpenPaths'
import { FeedbackPanel, quickPhrasesIn, workTargets } from '../components/FeedbackPanel'
import { Twisty } from '../components/Twisty'
import { listeningHabits } from '../domain/habits'
import { displaySurname } from '../domain/identity'
import { reactionLabel } from '../domain/listening'
import { curly } from '../domain/programmeStyle'
import type { Waiting as Left } from '../domain/backlog'
import type { Skip } from '../domain/passedOver'
import { skipWords } from '../domain/skips'
import { PERIODS, hoursWords, periodStart, stats, type Bucket, type ConcertStats, type Landing, type Period, type ProgrammeKind, type Side, type Stats, type WorkStat } from '../domain/stats'
import type { Feedback, ISODate } from '../domain/types'
import { isoDateIn, weekFromKey } from '../domain/week'
import { venueTitle } from '../live/live'
import { ComposerLink } from './Composer'
import s from '../styles/editorial.module.css'
import t from '../styles/stats.module.css'

type View = 'overview' | 'listening' | 'taste' | 'missed' | 'concerts'
const VIEWS: { value: View; label: string }[] = [
  { value: 'overview', label: 'Overview' }, { value: 'listening', label: 'Listening' }, { value: 'taste', label: 'Taste' }, { value: 'missed', label: 'Missed' }, { value: 'concerts', label: 'Concerts' },
]

/**
 * The room's listening, looked back over (24 December 2026, the owner's ask): opened from the Journal and
 * the Notebook, a page to each room, concerts in the main hall's only. The one page with hours and counts
 * (LONG_LISTEN.md §1), so they are kept to what helps: which works to keep, what still wants a word, what
 * the listener leans towards. No target, streak, score or percentage. Worked out on the device
 * (domain/stats.ts); no call to the curator, and nothing here is sent to it.
 */
export function StatsScreen() {
  const { repo, settings, room, week } = useServices()
  useTitle('Stats')
  const [kept, setKept] = useKept('stats-period', 'tab')
  const [viewKept, setViewKept] = useKept('stats-view', 'tab')
  const { data, error, retry } = useLoad(async () => {
    const [works, recordings, programmes, comparisons, events, feedback, concerts, weeks, explorations, explanations, options] = await Promise.all([
      repo.works.all(), repo.recordings.all(), repo.programmes.all(), repo.comparisons.all(), screenListeningOf(repo), repo.feedback.all(),
      repo.concerts.all(), repo.weeks.all(), repo.explorations.all(), repo.explanations.all(), repo.options.all(),
    ])
    return { works, recordings, programmes, comparisons, events, feedback, concerts, weeks, explorations, explanations, options }
  }, [])

  const today = isoDateIn(new Date(), settings.timeZone)
  const over = useMemo(() => {
    if (!data) return undefined
    const done = new Map<Period, Stats>()
    return (period: Period): Stats => {
      const x = done.get(period) ?? stats(data, { period, room, timeZone: settings.timeZone, today, week: week.key, phrases: quickPhrasesIn(room) })
      done.set(period, x)
      return x
    }
  }, [data, room, settings.timeZone, today, week.key])

  if (error) return <Problem error={error} onRetry={retry} />
  if (!data || !over) return <Waiting>Looking back over your listening…</Waiting>

  const all = over('all')
  const earliest = [all.since, ...data.concerts.map((c) => c.date)].filter((d): d is ISODate => Boolean(d)).sort()[0]
  // A period is offered only when it leaves something out: a month in, there is nothing to choose.
  const periods = PERIODS.filter((p) => p.value === 'all' || (earliest !== undefined && earliest < periodStart(p.value, week.key, today)))
  const period = periods.find((p) => p.value === kept)?.value ?? 'all'
  const x = period === 'all' ? all : over(period)
  const views = room === 'journal' ? VIEWS : VIEWS.filter((v) => v.value !== 'concerts')
  const view = views.find((v) => v.value === viewKept)?.value ?? 'overview'
  const habits = listeningHabits(data.events, data.recordings, settings.timeZone)?.lines ?? []

  return (
    <article>
      {/* One line in the display type saying what the page is for (26 December 2026, the owner's ask): never the tab's own name, no eyebrow over it, no explanation under it. */}
      <h1 className={s.pageTitle}>Your listening, looked back on</h1>
      {!all.begun
        ? <Empty link={{ href: href({ name: 'week' }), label: 'This week' }}>Nothing heard in this room yet. Once you’ve listened to a work or two, this page fills in.</Empty>
        : (
          <>
            <nav className={t.views} aria-label="Parts of the stats">
              {views.map((v) => <button key={v.value} type="button" className={t.view} aria-current={v.value === view ? 'page' : undefined} onClick={() => setViewKept(v.value)}>{v.label}</button>)}
            </nav>
            {periods.length > 1 && (
              <ChoiceChips className={`${s.mtMd} ${t.periods}`} mode="one" label="Over" options={periods} value={period} onChange={(v) => setKept(String(v))} />
            )}
            {view === 'overview' && (
              <>
                {x.standsOut.length > 0 && (
                  <Part title="What stands out">
                    <ul className={t.outstanding}>{x.standsOut.map((line) => <li key={line}>{curly(line)}</li>)}</ul>
                  </Part>
                )}
                <Keepers works={x.keepers} />
                <Unsaid works={x.unsaid} feedback={data.feedback} />
                <Return x={x} />
                {!x.standsOut.length && !x.keepers.length && !x.unsaid.length && !x.again.length && !x.another.length && !x.partway.length && <Nothing />}
              </>
            )}
            {view === 'listening' && <><Time x={x} habits={habits} /><Programmes x={x} /></>}
            {view === 'taste' && (
              <>
                <Leanings x={x} />
                <Landed x={x} />
                <FamiliarPart x={x} />
                <Questions x={x} />
                {!x.composers.length && !x.familiar.presented && !x.questions.length && <Nothing />}
              </>
            )}
            {view === 'missed' && (
              <>
                <BacklogPart x={x} usual={all.time.usualWeek} />
                <PassedOverPart x={x} feedback={data.feedback} />
                {!x.backlog.offered && !passedAny(x) && <Nothing />}
              </>
            )}
            {view === 'concerts' && <Concerts c={x.concerts} period={period} />}
            <p className={`${s.faint} ${s.mtXl}`}>Worked out on this device. The curator isn’t given these figures.</p>
          </>
        )}
    </article>
  )
}

const Nothing = () => <p className={`${s.quiet} ${s.mtLg}`}>Nothing to tell from this yet.</p>
const passedAny = ({ passed: p }: Stats) => p.skips.length > 0 || p.disliked.length > 0 || p.setAside.length > 0

function Part({ title, guide, children }: { title: string; guide?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className={s.sectionHead}>{title}</h2>
      {guide && <p className={s.sectionGuide}>{guide}</p>}
      {children}
    </section>
  )
}

/** The first few in view, the rest one tap away. */
function Some<T>({ of, show, more, draw, className }: { of: T[]; show: number; more: string; draw: (x: T) => ReactNode; className?: string }) {
  // One left over is shown rather than folded away by itself.
  const n = of.length === show + 1 ? show + 1 : show
  return (
    <>
      <ul className={className ?? t.works}>{of.slice(0, n).map(draw)}</ul>
      {of.length > n && <Twisty label={more} value={`${of.length - n} more`}><ul className={className ?? t.works}>{of.slice(n).map(draw)}</ul></Twisty>}
    </>
  )
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const day = (d: ISODate) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`))

/** Who played, unless it is the composer alone: most of the side room would say its name twice. */
const playersOf = (w: Pick<WorkStat, 'composer' | 'played'>, sep?: string) => performerLine(w.played, sep, w.composer)

/** A work as this page lists it: whose, what, who played, and the line that says why it is here. */
function WorkRow({ w, why, children }: { w: Pick<WorkStat, 'composer' | 'title' | 'played' | 'programmeId' | 'itemId'>; why?: ReactNode; children?: ReactNode }) {
  const players = playersOf(w)
  return (
    <li>
      <p className={t.workLine}><ComposerLink name={w.composer} /> <a className={t.workTitle} href={href({ name: 'listen', programmeId: w.programmeId, itemId: w.itemId })}>{curly(w.title)}</a></p>
      {players && <p className={t.players}>{players}</p>}
      {why && <p className={t.why}>{why}</p>}
      {children}
    </li>
  )
}

const metIn = (w: Pick<WorkStat, 'evening' | 'programmeId' | 'programmeTitle' | 'itemId'>) => <>{w.evening ? 'on the evening' : 'in the week'} <SectionLink className={s.quietLink} to={href({ name: 'programme', id: w.programmeId })} anchor={workAnchor(w.itemId)}>{curly(w.programmeTitle)}</SectionLink></>

function Keepers({ works }: { works: WorkStat[] }) {
  const { say } = useServices()
  if (!works.length) return null
  async function share() {
    const lines = works.map((w) => { const by = playersOf(w, ', '); return `${displaySurname(w.composer)}, ${w.title}${by ? ` (${by})` : ''}` })
    try {
      const r = await shareNative({ name: 'Works worth keeping', description: lines.join('\n') }, 'The Long Listen')
      if (r.copied) say('The list is copied.', 'success')
      else if (!r.ok && !r.cancelled) say('The list couldn’t be shared or copied just now.', 'danger')
    } catch (e) {
      say(messageOf(e), 'danger')
    }
  }
  return (
    <Part title="Works worth keeping" guide="New to you, met here, and loved or liked. The ones you loved come first.">
      <Some of={works} show={6} more="The rest" draw={(w) => (
        <WorkRow key={w.workId} w={w} why={<>{reactionLabel(w.reaction)} · {metIn(w)}{w.hearings > 1 && <> · heard {w.hearings} times</>}</>}>
          {w.note && <p className={s.said}><q>{w.note}</q></p>}
        </WorkRow>
      )} />
      <p className={s.flush}><button className={s.textButton} onClick={() => void share()}>Share or copy this list</button></p>
    </Part>
  )
}

function Unsaid({ works, feedback }: { works: WorkStat[]; feedback: Feedback[] }) {
  const { say } = useServices()
  if (!works.length) return null
  return (
    <Part title="Heard, and nothing said yet" guide="A word now is what the rest of this page is made of, and what the curator reads. The latest come first.">
      <Some of={works} show={3} more="Earlier ones" draw={(w) => (
        <WorkRow key={w.workId} w={w} why={<>Heard {day(w.last)}</>}>
          <FeedbackPanel place="stats" targets={workTargets(w.item, w.recordingId)} programmeId={w.programmeId} feedback={feedback} onClose={(saved) => { if (saved) say('Kept with your notes.', 'success') }} />
        </WorkRow>
      )} />
    </Part>
  )
}

interface Column { key: string; label: string; full: string; parts: [weeks: number, evenings: number]; tick?: boolean }

/**
 * Columns through time, and beneath them the one looked at, in words: the last with anything in it until
 * another is pointed at, tapped or reached by keyboard. Weeks are solid and evenings outlined, so the two
 * are told apart without colour.
 */
function Columns({ label, of, split, say, none }: { label: string; of: Column[]; split: boolean; say: (n: number) => string; none: string }) {
  const [at, setAt] = useState<string>()
  const total = (c: Column) => c.parts[0] + c.parts[1]
  const top = Math.max(...of.map(total), 1)
  const shown = of.find((c) => c.key === at) ?? [...of].reverse().find((c) => total(c) > 0) ?? of[of.length - 1]
  const words = (c: Column) => `${c.full}: ${total(c) ? say(total(c)) : none}${split && c.parts[0] && c.parts[1] ? `, ${say(c.parts[1])} of it on evenings` : ''}`
  return (
    <div className={t.chart} role="group" aria-label={label}>
      <div className={t.columns}>
        {of.map((c) => (
          <button key={c.key} type="button" className={t.column} aria-label={words(c)} aria-pressed={c.key === shown.key} onClick={() => setAt(c.key)} onFocus={() => setAt(c.key)} onPointerEnter={() => setAt(c.key)}>
            <span className={t.stack}>
              {c.parts[1] > 0 && <span className={`${t.fill} ${t.evening}`} style={{ height: `${(c.parts[1] / top) * 100}%` }} />}
              {c.parts[0] > 0 && <span className={t.fill} style={{ height: `${(c.parts[0] / top) * 100}%` }} />}
            </span>
            <span className={t.tick}>{c.tick === false ? '' : c.label}</span>
          </button>
        ))}
      </div>
      <p className={t.readout} aria-hidden="true">{words(shown)}</p>
    </div>
  )
}

function Time({ x, habits }: { x: Stats; habits: string[] }) {
  const { time } = x
  if (!time.days) return <Part title="Your listening"><p className={s.quiet}>Nothing heard in this time.</p></Part>
  return <TimePart x={x} habits={habits} />
}

function TimePart({ x: { time }, habits }: { x: Stats; habits: string[] }) {
  const [grain, setGrain] = useKept('stats-grain', 'tab')
  // Weeks to begin with; months once there are more weeks than fit.
  const by = time.byMonth.length < 2 ? 'week' : grain === 'week' || grain === 'month' ? grain : time.weeksCut ? 'month' : 'week'
  const slots = by === 'week' ? time.byWeek : time.byMonth
  const both = slots.some((b) => b.weeks) && slots.some((b) => b.evenings)
  // A date under every few columns: sixteen of them don't fit side by side on a phone.
  const every = Math.ceil(slots.length / (by === 'week' ? 5 : 12))
  const n = slots.length
  return (
    <Part title="Your listening">
      <dl className={t.figures}>
        <div><dt>of music</dt><dd>{hoursWords(time.ms)}</dd></div>
        <div><dt>{time.works === 1 ? 'work' : 'works'} heard through</dt><dd>{time.works}</dd></div>
        <div><dt>{time.days === 1 ? 'day' : 'days'} with music</dt><dd>{time.days}</dd></div>
        {time.usualWeek !== undefined && time.usualWeek > 0 && <div><dt>in a usual week</dt><dd>{hoursWords(time.usualWeek)}</dd></div>}
        {time.usualMonth !== undefined && time.usualMonth > 0 && <div><dt>in a usual month</dt><dd>{hoursWords(time.usualMonth)}</dd></div>}
      </dl>
      {n > 1 && time.ms > 0 && (
        <>
          <h3 className={t.head}>{by === 'week' ? 'Week by week' : 'Month by month'}{by === 'week' && time.weeksCut ? ', the last sixteen' : ''}</h3>
          {time.byMonth.length > 1 && <ChoiceChips className={`${s.chipsGap} ${t.periods}`} mode="one" label="Show listening by" options={[{ value: 'week', label: 'Weeks' }, { value: 'month', label: 'Months' }]} value={by} onChange={(v) => setGrain(String(v))} />}
          {both && <p className={t.legend}><span><i className={t.key} aria-hidden="true" /> the week’s programme</span><span><i className={`${t.key} ${t.evening}`} aria-hidden="true" /> evenings</span></p>}
          <Columns key={by} label={by === 'week' ? 'Listening week by week' : 'Listening month by month'} split={both} say={hoursWords} none="nothing timed" of={slots.map((b, i) => ({
            key: b.key, label: b.label, tick: (n - 1 - i) % every === 0, parts: [b.weeks, b.evenings],
            full: b.now ? (by === 'week' ? 'This week so far' : 'This month so far') : by === 'week' ? `Week of ${b.label}` : `${b.label} ${b.key.slice(0, 4)}`,
          }))} />
        </>
      )}
      {time.days >= 4 && time.ms > 0 && (
        <>
          <h3 className={t.head}>Through the week</h3>
          <Columns label="Listening by day of the week" split={false} say={hoursWords} none="nothing timed" of={time.weekdays.map((d) => ({ key: d.label, label: d.label, full: `${FULL_DAY[d.label]}s`, parts: [d.ms, 0] }))} />
        </>
      )}
      {habits.length > 0 && <ul className={s.bullets}>{habits.map((h) => <li key={h}>{h}</li>)}</ul>}
      <p className={`${s.faint} ${s.mtSm}`}>
        Lengths are about right, not exact: Spotify’s for the recording, or the work’s usual length where Spotify has none.
        {time.untimed > 0 && ` ${time.untimed === 1 ? 'One sitting has' : `${time.untimed} sittings have`} no known length and ${time.untimed === 1 ? 'isn’t' : 'aren’t'} in the hours.`}
      </p>
    </Part>
  )
}
const FULL_DAY: Record<string, string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' }

/** Works, a bar to each kind, and of those spoken of how many landed. */
function Bars({ of, label, time = false }: { of: Bucket[]; label?: (b: Bucket) => ReactNode; /** Drawn by hours, not by works. */ time?: boolean }) {
  const size = (b: Bucket) => (time ? b.ms : b.works)
  const top = Math.max(...of.map(size), 1)
  return (
    <ul className={t.bars}>
      {of.map((b) => (
        <li key={b.key}>
          <span className={t.barLabel}>{label ? label(b) : b.label}</span>
          <span className={t.track} aria-hidden="true">{size(b) > 0 && <span className={t.bar} style={{ width: `${(size(b) / top) * 100}%` }} />}</span>
          <span className={t.barValue}>{time ? hoursWords(b.ms) : count(b.works, 'work')}</span>
          <span className={t.barNote}>{[time && count(b.works, 'work'), b.said > 0 && `${b.warm} of ${b.said} landed`].filter(Boolean).join(', ')}</span>
        </li>
      ))}
    </ul>
  )
}

function Leanings({ x }: { x: Stats }) {
  const { room } = useServices()
  const eras = x.eras.filter((e) => e.works > 0)
  const timed = x.composers.filter((c) => c.ms > 0)
  if (!x.composers.length) return null
  return (
    <Part title="What you’re drawn to" guide="Landed means loved or liked, out of the works you said something about.">
      {eras.length > 0 && (
        <>
          <h3 className={t.head}>When it was written</h3>
          <Bars of={x.eras.filter((_, i, l) => l.slice(0, i + 1).some((o) => o.works) && l.slice(i).some((o) => o.works))} />
        </>
      )}
      {x.forms.length > 0 && <><h3 className={t.head}>What kind of work</h3><Bars of={x.forms.slice(0, 7)} /></>}
      {timed.length > 0 && <h3 className={t.head}>{room !== 'journal' ? 'Who you spend longest with' : 'Composers you spend longest with'}</h3>}
      <Bars time of={timed.slice(0, 6)} label={(b) => <ComposerLink name={b.label} />} />
      {x.performers.length > 0 && (
        <>
          <h3 className={t.head}>Performers you keep meeting</h3>
          <ul className={t.lines}>{x.performers.slice(0, 6).map((p) => <li key={p.key}><PerformerName name={p.label} /> <span className={s.faint}>{p.role === 'orchestra' || p.role === 'ensemble' ? '' : `${p.role} · `}{count(p.works, 'work')}{p.said > 0 && `, ${p.warm} of ${p.said} landed`}</span></li>)}</ul>
        </>
      )}
      {x.character.length > 0 && <><h3 className={t.head}>{room === 'back' ? 'The sound that suits you' : 'The playing that suits you'}</h3><p className={t.words}>{x.character.map((c) => c.word).join(' · ')}</p><p className={s.faint}>The curator’s words for recordings you loved or liked, the most frequent first.</p></>}
      {x.noticing.length > 0 && <><h3 className={t.head}>What you keep noticing</h3><p className={t.words}>{x.noticing.map((c) => `${c.word} (${c.count})`).join(' · ')}</p><p className={s.faint}>From your own notes.</p></>}
    </Part>
  )
}

const KIND: Record<ProgrammeKind, string> = { week: 'a week', more: 'more of a week’s theme', evening: 'an evening' }

/** The programmes themselves: how many were the week's and how many evenings asked for, and what each came to. */
function Programmes({ x }: { x: Stats }) {
  if (!x.each.length) return null
  const sides: [string, Side][] = [['The weeks', x.weekSide], ['Evenings', x.eveningSide]]
  const shown = sides.filter(([, d]) => d.programmes > 0)
  const of = (k: ProgrammeKind) => x.each.filter((p) => p.kind === k).length
  const [weeks, more, evenings] = [of('week'), of('more'), of('evening')]
  return (
    <Part title="Programmes">
      <dl className={t.figures}>
        <div><dt>{weeks === 1 ? 'weekly programme' : 'weekly programmes'}</dt><dd>{weeks}</dd></div>
        <div><dt>{evenings === 1 ? 'evening' : 'evenings'} you asked for</dt><dd>{evenings}</dd></div>
        {more > 0 && <div><dt>more of a week’s theme</dt><dd>{more}</dd></div>}
      </dl>
      {shown.length > 0 && (
        <>
          <h3 className={t.head}>Of those now over</h3>
          <ul className={t.lines}>
            {shown.map(([name, d]) => (
              <li key={name}>{name}: <span className={s.quiet}>{count(d.programmes, 'programme')}, {d.heard} of {count(d.offered, 'work')} heard through{d.said > 0 && `, ${d.warm} of the ${d.said} you spoke of landed`}{d.each > 0 && `, about ${hoursWords(d.each)} of listening each`}.</span></li>
            ))}
          </ul>
        </>
      )}
      {x.programmes.length > 0 && (
        <>
          <h3 className={t.head}>Programmes that landed best</h3>
          <ul className={t.lines}>
            {x.programmes.slice(0, 5).map(({ programme: p, said: n, warm }) => (
              <li key={p.id}><a className={s.quietLink} href={href({ name: 'programme', id: p.id })}>{curly(p.title)}</a> <span className={s.faint}>{p.sitting ? 'an evening' : 'a week'} · {warm} of {n} landed</span></li>
            ))}
          </ul>
        </>
      )}
      <h3 className={t.head}>One by one</h3>
      <Some of={x.each} show={5} more="Earlier programmes" className={t.lines} draw={({ programme: p, kind, heard, offered, ms }) => (
        <li key={p.id}><a className={s.quietLink} href={href({ name: 'programme', id: p.id })}>{curly(p.title)}</a> <span className={s.faint}>{KIND[kind]} · {heard} of {offered} heard{ms > 0 && ` · ${hoursWords(ms)}`}</span></li>
      )} />
    </Part>
  )
}

/** What of the works presented was familiar, and whether the new lands as well as the known. */
function FamiliarPart({ x: { familiar: f } }: { x: Stats }) {
  if (!f.presented) return null
  const n = f.known.length
  const lands = (l: Landing) => `${l.warm} of ${l.said}`
  return (
    <Part title="New to you, and not" guide={n ? undefined : <>When you knew a work already, say so on its programme page, and it is counted here.</>}>
      <dl className={t.figures}>
        <div><dt>{f.presented === 1 ? 'work' : 'works'} presented</dt><dd>{f.presented}</dd></div>
        <div><dt>you knew already</dt><dd>{n}</dd></div>
        <div><dt>new to you</dt><dd>{f.presented - n}</dd></div>
      </dl>
      {f.heardKnown.said >= 3 && f.heardNew.said >= 3 && <p className={s.flush}>Of the works you spoke of, {lands(f.heardNew)} new ones landed, and {lands(f.heardKnown)} you knew.</p>}
      {f.tendencies.length > 0 && (
        <>
          <h3 className={t.head}>Your most familiar ground</h3>
          <ul className={t.lines}>{f.tendencies.map((k) => <li key={k.key}>{k.label} <span className={s.faint}>{k.over} of the {k.met} presented</span></li>)}</ul>
        </>
      )}
      {n > 0 && <Twisty label="The ones you knew" value={count(n, 'work')}><ul className={t.works}>{f.known.map((w) => <WorkRow key={w.workId} w={{ ...w, played: w.proposed }} />)}</ul></Twisty>}
    </Part>
  )
}

function Landed({ x }: { x: Stats }) {
  const said = x.reactions.reduce((n, r) => n + r.count, 0)
  if (!said) return null
  const top = Math.max(...x.reactions.map((r) => r.count), 1)
  return (
    <Part title="How it lands">
      <ul className={t.bars}>
        {x.reactions.map((r) => (
          <li key={r.reaction}>
            <span className={t.barLabel}>{reactionLabel(r.reaction)}</span>
            <span className={t.track} aria-hidden="true"><span className={t.bar} style={{ width: `${(r.count / top) * 100}%` }} /></span>
            <span className={t.barValue}>{count(r.count, 'work')}</span>
          </li>
        ))}
      </ul>
    </Part>
  )
}

/** What the past weeks left unheard: how much, which way it is going, what tends to be left, and a short one to begin with. */
function BacklogPart({ x: { backlog: b }, usual }: { x: Stats; usual?: number }) {
  if (!b.offered) return null
  const n = b.waiting.length
  const weeks = usual && b.ms ? Math.max(1, Math.round(b.ms / usual)) : undefined
  const { lately, left } = b
  const change = lately ? lately.joined - lately.left : 0
  const oldest = b.waiting[n - 1]
  return (
    <Part title="Still to hear" guide="Works offered in weeks now past that you never began. This week’s aren’t counted. As it stands today.">
      {n === 0
        ? <p className={s.quiet}>Nothing waiting: you’ve begun or settled every one of the {b.offered} works the past weeks offered.</p>
        : (
          <dl className={t.figures}>
            <div><dt>waiting, of {b.offered} offered</dt><dd>{count(n, 'work')}</dd></div>
            {b.ms > 0 && <div><dt>of music</dt><dd>{hoursWords(b.ms)}</dd></div>}
            {weeks !== undefined && weeks > 1 && <div><dt>at your usual pace</dt><dd>{count(weeks, 'week')}</dd></div>}
          </dl>
        )}
      {b.over.length > 2 && b.over.some((o) => o.count > 2) && (
        <>
          <h3 className={t.head}>{change > 0 ? 'Growing' : change < 0 ? 'Getting shorter' : 'How it has gone'}</h3>
          <Columns label="Works waiting over time" split={false} say={(k) => `${count(k, 'work')} waiting`} none="nothing waiting" of={b.over.map((o, i) => ({
            key: o.key, label: o.label, tick: (b.over.length - 1 - i) % Math.ceil(b.over.length / (b.by === 'week' ? 5 : 12)) === 0, parts: [o.count, 0],
            full: o.now ? 'Now' : b.by === 'week' ? `Week of ${o.label}` : `End of ${o.label} ${o.key.slice(0, 4)}`,
          }))} />
        </>
      )}
      <ul className={s.bullets}>
        {lately && (lately.joined > 0 || lately.left > 0) && <li>In the last four weeks {count(lately.joined, 'work')} joined it and {lately.left} left it{change === 0 ? ', so it stands where it did' : `, so it is ${Math.abs(change)} ${change > 0 ? 'longer' : 'shorter'}`}.</li>}
        {left.works >= 4 && <li>Of the {left.works} works left when their week ended, you’ve since gone back to {left.returned || 'none'}{left.skipped > 0 && ` and skipped ${left.skipped}`}{left.usually !== undefined && `, usually within ${left.usually === 1 ? 'a week' : `${left.usually} weeks`}`}.</li>}
        {n > 1 && <li>The oldest is {displaySurname(oldest.composer)}’s {curly(oldest.title)}, from the week of {weekFromKey(oldest.weekKey).label}.</li>}
        {b.nowhere > 0 && <li>{b.nowhere === 1 ? 'One more isn’t' : `${b.nowhere} more aren’t`} on Spotify in any recording, so {b.nowhere === 1 ? 'it isn’t' : 'they aren’t'} counted as missed.</li>}
        {b.untimed > 0 && b.ms > 0 && <li>{b.untimed === 1 ? 'One has' : `${b.untimed} have`} no known length and {b.untimed === 1 ? 'isn’t' : 'aren’t'} in the hours.</li>}
      </ul>
      {b.tendencies.length > 0 && (
        <>
          <h3 className={t.head}>What tends to be left</h3>
          <ul className={t.lines}>{b.tendencies.map((k) => <li key={k.key}>{k.label} <span className={s.faint}>{k.over} of the {k.met} offered</span></li>)}</ul>
        </>
      )}
      {b.short.length > 0 && <><h3 className={t.head}>Short ones to begin with</h3><ul className={t.works}>{b.short.slice(0, 3).map((w) => <LeftRow key={w.workId} w={w} />)}</ul></>}
      {b.programmes.length > 0 && (
        <>
          <h3 className={t.head}>Where they come from</h3>
          <Some of={b.programmes} show={4} more="Other programmes" className={t.lines} draw={({ programme: p, waiting, offered }) => (
            <li key={p.id}><a className={s.quietLink} href={href({ name: 'programme', id: p.id })}>{curly(p.title)}</a> <span className={s.faint}>{p.sitting ? 'an evening' : 'a week'} · {waiting} of {offered} waiting</span></li>
          )} />
        </>
      )}
      {n > 0 && <p className={s.flush}><a href={href({ name: 'library' })} onClick={() => { keepFor('library-view', 'tab', 'tohear'); keepFor('library-search', 'tab', '') }}>See them all in the Library</a></p>}
    </Part>
  )
}

const LeftRow = ({ w }: { w: Left }) => <WorkRow w={{ ...w, played: w.proposed }} why={<>{w.ms ? `${hoursWords(w.ms)} · ` : ''}{metIn(w)}</>} />

/** What was skipped, when and out of what, what was heard and not liked, and what they share. A word can be left on each: it is the reason the figures lack. */
function PassedOverPart({ x, feedback }: { x: Stats; feedback: Feedback[] }) {
  const { passed: p } = x
  if (!passedAny(x)) return null
  const skips = p.skips.filter((k) => !k.marathon)
  const marathons = p.skips.filter((k) => k.marathon)
  const known = skips.filter((k) => k.known).length
  const tonight = skips.filter((k) => !k.known && k.why === 'not-tonight').length
  return (
    <Part title="What you passed over" guide="Skipped, set aside, or heard and not for you. A reason, where you have one, tells the curator more than the skip does.">
      {(p.patterns.length > 0 || known > 0 || tonight > 0) && (
        <ul className={s.bullets}>
          {p.patterns.map((l) => <li key={l}>{l}</li>)}
          {known > 0 && <li>{known === skips.length ? (known === 1 ? 'The one you skipped, you knew already.' : 'You knew all of the works you skipped already.') : `${known} of the ${skips.length} skipped you knew already, so ${known === 1 ? 'it isn’t' : 'they aren’t'} counted against anything here.`}</li>}
          {tonight > 0 && <li>{tonight} of the {skips.length} skipped {tonight === 1 ? 'wasn’t' : 'weren’t'} for that evening, you said, so {tonight === 1 ? 'it isn’t' : 'they aren’t'} counted against the music.</li>}
        </ul>
      )}
      {p.tendencies.length > 0 && (
        <>
          <h3 className={t.head}>Where it happens most</h3>
          <ul className={t.lines}>{p.tendencies.map((k) => <li key={k.key}>{k.label} <span className={s.faint}>{k.over} of the {k.met} you met</span></li>)}</ul>
        </>
      )}
      {p.character.length > 0 && <><h3 className={t.head}>Playing that suits you less</h3><p className={t.words}>{p.character.join(' · ')}</p></>}
      {skips.length > 0 && <><h3 className={t.head}>Skipped</h3><Some of={skips} show={4} more="Earlier skips" draw={(k) => <SkipRow key={k.workId} k={k} feedback={feedback} />} /></>}
      {marathons.map((k) => (
        <p key={k.workId} className={s.faint}>{displaySurname(k.composer)}’s {curly(k.title)}, skipped {day(k.day)}, runs longer than any sitting. It’s left out of every figure here.</p>
      ))}
      {p.disliked.length > 0 && (
        <>
          <h3 className={t.head}>Heard, and not for you</h3>
          <Some of={p.disliked} show={4} more="Earlier ones" draw={(w) => (
            <WorkRow key={w.workId} w={w} why={<>{w.reaction === 'not-for-me' || w.reaction === 'too-difficult' ? reactionLabel(w.reaction) : 'No more of this'} · heard {day(w.last)}, {metIn(w)}</>}>
              {w.note && <p className={s.said}><q>{w.note}</q></p>}
            </WorkRow>
          )} />
        </>
      )}
      {p.programmes.length > 0 && (
        <>
          <h3 className={t.head}>Programmes you skipped most of</h3>
          <ul className={t.lines}>{p.programmes.slice(0, 5).map(({ programme: g, skipped, offered }) => (
            <li key={g.id}><a className={s.quietLink} href={href({ name: 'programme', id: g.id })}>{curly(g.title)}</a> <span className={s.faint}>{g.sitting ? 'an evening' : 'a week'} · {skipped} of {offered} skipped</span></li>
          ))}</ul>
        </>
      )}
      {p.setAside.length > 0 && (
        <>
          <h3 className={t.head}>Programmes you set aside</h3>
          <ul className={t.lines}>{p.setAside.slice(0, 5).map((g) => <li key={g.id}><a className={s.quietLink} href={href({ name: 'programme', id: g.id })}>{curly(g.title)}</a></li>)}</ul>
        </>
      )}
      {p.moods.length > 0 && (
        <>
          <h3 className={t.head}>Directions you take</h3>
          <ul className={t.lines}>{p.moods.map((m) => <li key={m.mood}>{MOOD_WORD[m.mood]} <span className={s.faint}>taken {m.taken} of the {count(m.offered, 'time')} offered</span></li>)}</ul>
        </>
      )}
    </Part>
  )
}

function SkipRow({ k, feedback }: { k: Skip; feedback: Feedback[] }) {
  const { journey, bump, say } = useServices()
  async function knewIt() {
    try {
      await journey.markKnown(k.workId, true, k.programmeId)
      say('Noted: you knew it already.', 'success')
      bump()
    } catch (e) {
      say(messageOf(e), 'danger')
    }
  }
  async function notThen() {
    try {
      await journey.saySkipped(k.workId, 'not-tonight', k.programmeId)
      say('Noted: it wasn’t the evening for it.', 'success')
      bump()
    } catch (e) {
      say(messageOf(e), 'danger')
    }
  }
  return (
    <WorkRow w={{ ...k, played: k.proposed }} why={<>Skipped {day(k.day)}, {metIn(k)}{k.known ? ' · you knew it already' : `${k.begun ? ' · after a start' : ''}${k.why ? ` · ${skipWords(k.why)}` : ''}`}</>}>
      {/* About the work, never the recording: a word on a recording reads as having heard it (curation/ownListening.ts). */}
      {!k.known && (
        <div className={t.asks}>
          <FeedbackPanel place="skipped" prompt="What put you off?" ask="What was it?" offer={['interesting', 'not-for-me', 'too-difficult']} onClose={(saved) => { if (saved) say('Kept with your notes.', 'success') }} targets={[{ type: 'work', id: k.workId, label: 'The work itself' }]} programmeId={k.programmeId} feedback={feedback} />
          {!k.reaction && !k.why && <button className={s.textButton} onClick={() => void notThen()}>Not tonight</button>}
          {!k.reaction && <button className={s.textButton} onClick={() => void knewIt()}>I knew it already</button>}
        </div>
      )}
    </WorkRow>
  )
}

function Return({ x }: { x: Stats }) {
  if (!x.again.length && !x.another.length && !x.partway.length) return null
  const last = (w: WorkStat) => <>Last heard {day(w.last)}</>
  return (
    <Part title="Worth going back to" guide="From everything you’ve heard here, whatever the time chosen above.">
      {x.partway.length > 0 && <><h3 className={t.head}>Left part-way</h3><Some of={x.partway} show={3} more="Others left part-way" draw={(w) => <WorkRow key={w.workId} w={w} why={last(w)} />} /></>}
      {x.again.length > 0 && <><h3 className={t.head}>Loved or liked, and not heard for a while</h3><Some of={x.again} show={3} more="Others you liked" draw={(w) => <WorkRow key={w.workId} w={w} why={last(w)} />} /></>}
      {x.another.length > 0 && <><h3 className={t.head}>Perhaps another try</h3><Some of={x.another} show={3} more="Others to try again" draw={(w) => <WorkRow key={w.workId} w={w} why={<>{reactionLabel(w.reaction)} · {last(w)}</>} />} /></>}
    </Part>
  )
}

function Questions({ x }: { x: Stats }) {
  if (!x.questions.length) return null
  return (
    <Part title="What you asked" guide="Your questions about the music. Each leads to the work, where the answer is kept.">
      <Some of={x.questions} show={4} more="Earlier questions" className={t.lines} draw={(q) => (
        <li key={q.id}><a className={s.quietLink} href={href({ name: 'listen', programmeId: q.programmeId, itemId: q.itemId })}>{q.question}</a> <span className={s.faint}>{curly(q.about)}</span></li>
      )} />
    </Part>
  )
}

function Concerts({ c, period }: { c: ConcertStats; period: Period }) {
  if (!c.count) {
    return (
      <Part title="Concerts">
        <p className={s.quiet}>{period === 'all' ? 'No concerts kept yet.' : 'No concerts in this time.'} <a href={href({ name: 'concert', id: 'new' })}>Add one you’ve been to</a>.</p>
      </Part>
    )
  }
  // One hall however it was written ("Ateneul Român", "The Romanian Athenaeum"): the name it is shown by (26 December 2026).
  const halls = [...c.halls.reduce((m, h) => { const name = venueTitle(h.name); m.set(name, (m.get(name) ?? 0) + h.count); return m }, new Map<string, number>())]
    .map(([name, n]) => ({ name, count: n })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  return (
    <Part title="Concerts" guide={<><a className={t.guideLink} href={href({ name: 'concerts' })}>All concerts</a><span className={t.guideDot}> · </span><a className={t.guideLink} href={href({ name: 'concert', id: 'new' })}>add one</a></>}>
      <dl className={`${t.figures} ${t.figuresThree}`}>
        <div><dt>{c.count === 1 ? 'evening' : 'evenings'}</dt><dd>{c.count}</dd></div>
        <div><dt>{c.works === 1 ? 'work' : 'works'} heard live</dt><dd>{c.works}</dd></div>
        <div><dt>{halls.length === 1 ? 'hall' : 'halls'}</dt><dd>{halls.length}</dd></div>
      </dl>
      {/* Mapped, not run on (26 December 2026): each kind of fact under its own small head, a name and its count a row. */}
      <h3 className={t.head}>Where</h3>
      <ul className={t.tally}>{halls.map((h) => <li key={h.name}><span>{h.name}</span><span className={t.tallyCount}>{h.count === 1 ? 'once' : `${h.count} times`}</span></li>)}</ul>
      <h3 className={t.head}>Composers</h3>
      <ul className={t.nameChips}>{c.composers.map((h) => <li key={h.name}>{displaySurname(h.name)}{h.count > 1 && <span className={t.tallyCount}> {h.count}</span>}</li>)}</ul>
      {c.performers.length > 0 && (
        <>
          <h3 className={t.head}>Heard more than once</h3>
          <ul className={t.tally}>{c.performers.map((p) => <li key={p.name}><PerformerName name={p.name} /><span className={t.tallyCount}>{p.count} times</span></li>)}</ul>
        </>
      )}
      {(c.prepared > 0 || c.followed > 0) && (
        <>
          <h3 className={t.head}>At home and in the hall</h3>
          <ul className={t.lines}>
            {c.prepared > 0 && <li>{count(c.prepared, 'work')} you had already heard at home.</li>}
            {c.followed > 0 && <li>{count(c.followed, 'work')} you went home to and heard again.</li>}
          </ul>
        </>
      )}
      {c.onlyLive.length > 0 && (
        <>
          <h3 className={t.head}>Heard live, not yet at home</h3>
          <Some of={c.onlyLive} show={5} more="Others heard live" className={t.lines} draw={(w) => (
            <li key={w.workId} className={t.liveWork}><span className={t.liveComposer}><ComposerLink name={w.composer} /></span><a className={s.quietLink} href={href({ name: 'concert', id: w.concertId })}>{curly(w.title)}</a></li>
          )} />
        </>
      )}
      {c.unsaid.length > 0 && (
        <>
          <h3 className={t.head}>Evenings with nothing said yet</h3>
          <Some of={c.unsaid} show={3} more="Earlier evenings" className={t.lines} draw={(x) => (
            <li key={x.id}><a href={href({ name: 'concert', id: x.id })}>Say how it was</a> <span className={s.faint}>{venueTitle(x.venue)}, {concertDate(x.date)}</span></li>
          )} />
        </>
      )}
      {c.words.length > 0 && <Twisty label="What you said" value={count(c.words.length, 'evening')}>{c.words.map(({ concert }) => <ConcertEntry key={concert.id} concert={concert} />)}</Twisty>}
    </Part>
  )
}
