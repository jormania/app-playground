import { useMemo, useState } from 'react'
import { useLexicon } from '../lib/lexiconContext.jsx'
import { tapestryStats, weekdayIndex, LOOSE_SKEIN } from '../lib/model.js'
import styles from './Tapestry.module.css'

// Week is one week of the same picture, not a different mode.
const RANGE_OPTIONS = [1, 4, 8, 12]
const RANGE_KEY = 'loom:tapestry-range'
const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const DOW_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function dayLabel(date) {
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
function loadRange() {
  try {
    const v = localStorage.getItem(RANGE_KEY)
    if (v === 'week') return 1 // the old name for one week
    const n = Number(v)
    if (RANGE_OPTIONS.includes(n)) return n
  } catch { /* ignore */ }
  return 4
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
// "Body 5 · Focus 3"
const bySkeinLine = list => list.map(r => `${r.skein} ${r.woven}`).join(' · ')

// The Tapestry: a description of the weeks you've woven, never a score. No
// rate, no streak, no "best week", nothing red. Read top to bottom: a summary
// in words, then the cloth (one row per week, one cell per day). Routines
// (rhythm skeins) are told apart from other work, since a few daily rhythms
// make dozens of threads a week. Only days that have come count: an upcoming
// Thursday is not behind on anything. Restyled 2026-12-21 (LOOM.md).
export default function Tapestry({ threads, rhythmSkeinNames }) {
  const { t } = useLexicon()
  const [range, setRangeState] = useState(loadRange)
  const [picked, setPicked] = useState(null) // weekStartKey of the open week
  const setRange = r => {
    setRangeState(r)
    setPicked(null)
    try { localStorage.setItem(RANGE_KEY, String(r)) } catch { /* ignore */ }
  }
  const stats = useMemo(
    () => tapestryStats(threads, { weeks: range, routineSkeins: rhythmSkeinNames }),
    [threads, range, rhythmSkeinNames],
  )
  const skeinName = sk => (sk === LOOSE_SKEIN ? t('loose') : sk)
  // Weeks before Loom was in use are left out, not shown as empty cloth.
  const rows = stats.rows.slice(stats.firstUsedRow)
  const shownRow = range === 1 ? rows[0] : rows.find(r => r.weekStartKey === picked) || null
  const first = rows[0]?.monday
  const last = stats.rows[stats.rows.length - 1]?.days[6]
  const span = first && last ? `${dayLabel(first)} – ${dayLabel(new Date(`${last.key}T12:00:00`))}` : ''
  const cellMax = Math.max(1, stats.maxWoven)

  return (
    <div className={styles.view}>
      <header className={styles.head}>
        <h2 className={styles.title}>{t('Tapestry')}</h2>
        {span && <p className={styles.span}>{span}</p>}
      </header>

      <div className={styles.range} role="group" aria-label="How far back">
        {RANGE_OPTIONS.map(opt => (
          <button
            key={opt}
            type="button"
            className={`${styles.rangeBtn} ${range === opt ? styles.rangeOn : ''}`}
            aria-pressed={range === opt}
            onClick={() => setRange(opt)}
          >{opt === 1 ? 'This week' : `${opt} weeks`}</button>
        ))}
      </div>

      <Summary stats={stats} skeinName={skeinName} t={t} />

      <section className={styles.card} aria-label={t('clothWoven')}>
        <h3 className={styles.cardTitle}>{t('clothWoven')}</h3>
        <div className={styles.cloth}>
          <div className={styles.clothHead} aria-hidden="true">
            <span />
            {DOW.map((d, i) => <span key={i}>{d}</span>)}
            <span />
          </div>
          {rows.map(row => {
            const on = shownRow === row
            return (
              <button
                key={row.weekStartKey}
                type="button"
                className={`${styles.week} ${on ? styles.weekOn : ''}`}
                aria-pressed={range === 1 ? undefined : on}
                aria-label={`Week of ${dayLabel(row.monday)}: ${plural(row.woven, t('thread'), t('threads'))} ${t('woven')}`}
                onClick={() => range !== 1 && setPicked(p => (p === row.weekStartKey ? null : row.weekStartKey))}
              >
                <span className={styles.weekLabel}>{dayLabel(row.monday)}</span>
                {row.days.map(cell => {
                  const open = cell.total - cell.woven
                  const depth = cell.woven ? 22 + Math.round((cell.woven / cellMax) * 68) : 0
                  return (
                    <span
                      key={cell.key}
                      className={`${styles.cell} ${cell.future && !cell.woven ? styles.future : ''} ${cell.today ? styles.today : ''} ${depth > 60 ? styles.deep : ''}`}
                      style={depth ? { '--depth': `${depth}%` } : undefined}
                      aria-hidden="true"
                    >
                      {cell.woven > 0 && <span className={styles.num}>{cell.woven}</span>}
                      {open > 0 && !cell.future && <span className={styles.open} />}
                    </span>
                  )
                })}
                <span className={styles.weekTotal} aria-hidden="true">{row.woven || ''}</span>
              </button>
            )
          })}
        </div>
        <p className={styles.legend}>
          <span className={styles.key}><span className={`${styles.keyCell} ${styles.keyWoven}`}>3</span> {t('woven')} that day</span>
          <span className={styles.key}><span className={styles.keyCell}><span className={styles.open} /></span> {t('stillOpen')}</span>
          <span className={styles.key}><span className={`${styles.keyCell} ${styles.future}`} /> to come</span>
        </p>
        {range !== 1 && rows.length > 0 && !shownRow && <p className={styles.tip}>Tap a week to see what you wove.</p>}
      </section>

      {shownRow && <WeekDetail row={shownRow} rhythmSkeinNames={rhythmSkeinNames} skeinName={skeinName} t={t} />}
    </div>
  )
}

// The headline, in words, then three plain figures.
function Summary({ stats, skeinName, t }) {
  const { soFar } = stats
  if (soFar.woven === 0 && soFar.open === 0) {
    return <section className={`${styles.card} ${styles.summary}`}><p className={styles.lede}>{t('tapestryEmpty')}</p></section>
  }
  const rhythmsLine = stats.routineBySkein.length ? bySkeinLine(stats.routineBySkein.map(r => ({ ...r, skein: skeinName(r.skein) }))) : ''
  let detail = ''
  if (soFar.routine && soFar.work) detail = `${plural(soFar.work, `other ${t('thread')}`, `other ${t('threads')}`)}, and ${soFar.routine} from your ${t('rhythms')}: ${rhythmsLine}.`
  else if (soFar.routine) detail = `All from your ${t('rhythms')}: ${rhythmsLine}.`
  return (
    <section className={`${styles.card} ${styles.summary}`}>
      <p className={styles.big}>
        <span className={styles.bigNum}>{soFar.woven}</span> {soFar.woven === 1 ? t('thread') : t('threads')} {t('woven')}
      </p>
      {detail && <p className={styles.lede}>{detail}</p>}
      <dl className={styles.figures}>
        <Figure value={soFar.open} label={`${t('stillOpen')}, today and before`} />
        <Figure value={stats.hottestSkein ? skeinName(stats.hottestSkein.skein) : '—'} label={`busiest ${t('skein')}`} text />
        <Figure value={stats.busiestWeekday ? DOW_LONG[stats.busiestWeekday.index] : '—'} label="best day" text />
      </dl>
      {stats.unwovenPast > 0 && (
        <p className={styles.note}>{plural(stats.unwovenPast, t('thread'), t('threads'))} from past weeks still waiting. Plan’s first step can sort them.</p>
      )}
    </section>
  )
}

function Figure({ value, label, text }) {
  return (
    <div className={styles.figure}>
      <dt className={styles.figLabel}>{label}</dt>
      <dd className={`${styles.figValue} ${text ? styles.figText : ''}`}>{value}</dd>
    </div>
  )
}

// What was woven in one week, day by day. Other work is listed by name;
// rhythm threads are counted per skein ("Body 5 · Focus 3"), so a week of
// routines stays one readable line a day.
function WeekDetail({ row, rhythmSkeinNames, skeinName, t }) {
  const byDay = Array.from({ length: 7 }, () => ({ work: [], routine: new Map() }))
  for (const th of row.wovenThreads) {
    const d = byDay[weekdayIndex(th.day)]
    if (rhythmSkeinNames?.has(th.skein)) d.routine.set(th.skein, (d.routine.get(th.skein) || 0) + 1)
    else d.work.push(th)
  }
  return (
    <section className={styles.card} aria-label={`Week of ${dayLabel(row.monday)}`}>
      <h3 className={styles.cardTitle}>
        Week of {dayLabel(row.monday)}
        <span className={styles.cardCount}>{plural(row.woven, t('thread'), t('threads'))} {t('woven')}</span>
      </h3>
      {row.woven === 0 ? (
        <p className={styles.lede}>Nothing {t('woven')} that week yet.</p>
      ) : (
        <ol className={styles.days}>
          {byDay.map((d, i) => (d.work.length || d.routine.size ? (
            <li key={i} className={styles.day}>
              <span className={styles.dayName}>{DOW_LONG[i].slice(0, 3)}</span>
              <span className={styles.dayList}>
                {d.work.map(th => (
                  <span key={th.id} className={styles.item}>
                    {th.title}{th.skein ? <span className={styles.itemSkein}> · {skeinName(th.skein)}</span> : null}
                  </span>
                ))}
                {d.routine.size > 0 && (
                  <span className={styles.itemRhythm}>
                    {bySkeinLine([...d.routine.entries()].map(([skein, woven]) => ({ skein: skeinName(skein), woven })))}
                  </span>
                )}
              </span>
            </li>
          ) : null))}
        </ol>
      )}
    </section>
  )
}
