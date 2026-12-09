import { useMemo, useState } from 'react'
import { useLexicon } from '../lib/lexiconContext.jsx'
import { tapestryStats, weekReview, weekdayIndex, LOOSE_SKEIN } from '../lib/model.js'
import styles from './Tapestry.module.css'

// 'week' is a distinct mode (the single-week snapshot via weekReview), not
// another entry in the multi-week history range.
const RANGE_OPTIONS = ['week', 4, 8, 12]
const RANGE_KEY = 'loom:tapestry-range'
const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const DOW_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function mondayLabel(monday) {
  return monday.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
function loadRange() {
  try {
    const v = localStorage.getItem(RANGE_KEY)
    if (v === 'week') return 'week'
    const n = Number(v)
    if (RANGE_OPTIONS.includes(n)) return n
  } catch { /* ignore */ }
  return 8
}

// The Tapestry: a description of the weeks you've woven, never a score. No
// rate, no streak, no "best week", nothing red. Routines (rhythm skeins) are
// counted apart from other work, since four daily rhythms make 28 threads a
// week. The cloth is the hero; tap a week, on the cloth or in the bars, to see
// what was woven in it.
export default function Tapestry({ threads, rhythmSkeinNames }) {
  const { t } = useLexicon()
  const [range, setRangeState] = useState(loadRange)
  const [picked, setPicked] = useState(null) // weekStartKey of the open week
  const setRange = r => {
    setRangeState(r)
    setPicked(null)
    try { localStorage.setItem(RANGE_KEY, String(r)) } catch { /* ignore */ }
  }
  const weeks = typeof range === 'number' ? range : 8
  const stats = useMemo(() => tapestryStats(threads, { weeks, routineSkeins: rhythmSkeinNames }), [threads, weeks, rhythmSkeinNames])
  const review = useMemo(() => weekReview(threads, new Date()), [threads])
  const skeinName = sk => (sk === LOOSE_SKEIN ? t('loose') : sk)
  const barMax = Math.max(1, ...stats.rows.map(r => r.woven))
  const pickedRow = stats.rows.find(r => r.weekStartKey === picked) || null
  const hasRoutines = stats.routine.total > 0

  return (
    <div className={styles.view}>
      <div className={styles.head}>
        <h2 className={styles.title}>{t('Tapestry')}</h2>
        <div className={styles.range} role="group" aria-label="Range">
          {RANGE_OPTIONS.map(opt => (
            <button
              key={opt}
              type="button"
              className={`${styles.rangeBtn} ${range === opt ? styles.rangeOn : ''}`}
              aria-pressed={range === opt}
              aria-label={opt === 'week' ? 'This week' : `${opt} weeks`}
              onClick={() => setRange(opt)}
            >{opt === 'week' ? 'Week' : `${opt}w`}</button>
          ))}
        </div>
      </div>

      {range === 'week' ? (
        <>
          <dl className={styles.facts}>
            <Fact value={review.woven} label={t('woven')} />
            <Fact value={review.carried} label={t('stillOpen')} />
            <Fact value={review.hottestSkein ? skeinName(review.hottestSkein) : '—'} label={`busiest ${t('skein')}`} text />
          </dl>
          {review.woven + review.carried === 0 && <p className={styles.empty}>{t('tapestryEmpty')}</p>}
        </>
      ) : (
        <>
          {/* The cloth: one row per week, one cell per day. */}
          <section className={styles.cloth} aria-label={t('clothWoven')}>
            <h3 className={styles.cardTitle}>{t('clothWoven')}</h3>
            <p className={styles.cardHint}>{t('clothWovenHint')}</p>
            <div className={styles.heatmap}>
              <div className={styles.hmHeadRow} aria-hidden="true">
                <span className={styles.hmWeekLabel} />
                {DOW.map((d, i) => <span key={i} className={styles.hmDow}>{d}</span>)}
              </div>
              {stats.rows.map(row => (
                <button
                  key={row.weekStartKey}
                  type="button"
                  className={`${styles.hmRow} ${picked === row.weekStartKey ? styles.hmRowOn : ''}`}
                  aria-pressed={picked === row.weekStartKey}
                  aria-label={`Week of ${mondayLabel(row.monday)}: ${row.woven} ${t('woven')} of ${row.total}`}
                  onClick={() => setPicked(p => (p === row.weekStartKey ? null : row.weekStartKey))}
                >
                  <span className={styles.hmWeekLabel}>{mondayLabel(row.monday)}</span>
                  {row.days.map(cell => {
                    const intensity = stats.maxWoven ? cell.woven / stats.maxWoven : 0
                    const open = cell.total - cell.woven
                    return (
                      <span
                        key={cell.key}
                        className={styles.hmCell}
                        style={{ background: cell.woven ? `color-mix(in srgb, var(--color-accent) ${20 + Math.round(intensity * 70)}%, transparent)` : undefined }}
                        aria-hidden="true"
                      >
                        {cell.woven > 0 && <span className={styles.hmNum}>{cell.woven}</span>}
                        {open > 0 && <span className={styles.hmOpen} />}
                      </span>
                    )
                  })}
                </button>
              ))}
            </div>
            <p className={styles.legend}>
              <span className={styles.legendSwatch} /> {t('woven')} (the number in each day) · <span className={`${styles.legendSwatch} ${styles.legendOpen}`} /> {t('stillOpen')}
            </p>
          </section>

          {pickedRow && <WeekDetail row={pickedRow} rhythmSkeinNames={rhythmSkeinNames} skeinName={skeinName} t={t} />}

          <dl className={styles.facts}>
            <Fact
              value={stats.work.woven}
              label={hasRoutines ? `other ${t('threads')} ${t('woven')}, of ${stats.work.total}` : `${t('threads')} ${t('woven')}, of ${stats.work.total}`}
            />
            {hasRoutines && <Fact value={stats.routine.woven} label={`${t('rhythm')} ${t('threads')} ${t('woven')}, of ${stats.routine.total}`} />}
            <Fact value={stats.hottestSkein ? skeinName(stats.hottestSkein.skein) : '—'} label={`busiest ${t('skein')}`} text />
            <Fact value={stats.busiestWeekday ? DOW_LONG[stats.busiestWeekday.index] : '—'} label="fullest weekday" text />
            <Fact value={stats.unwovenPast} label={t('pastDebt')} />
          </dl>

          {/* Woven per week, with the number on every bar (no hover needed). */}
          <section className={styles.card} aria-label={`${t('threads')} ${t('woven')}, by week`}>
            <h3 className={styles.cardTitle}>{t('threads')} {t('woven')}, by week</h3>
            <div className={styles.bars}>
              {stats.rows.map(row => {
                const work = row.woven - row.routineWoven
                return (
                  <button
                    key={row.weekStartKey}
                    type="button"
                    className={`${styles.barCol} ${picked === row.weekStartKey ? styles.barOn : ''}`}
                    aria-label={`Week of ${mondayLabel(row.monday)}: ${row.woven} ${t('woven')}${hasRoutines ? `, ${row.routineWoven} of them ${t('rhythm')}` : ''}`}
                    onClick={() => setPicked(p => (p === row.weekStartKey ? null : row.weekStartKey))}
                  >
                    <span className={styles.barVal} aria-hidden="true">{row.woven || ''}</span>
                    <span className={styles.barTrack} aria-hidden="true">
                      {row.routineWoven > 0 && <span className={styles.barRoutine} style={{ height: `${(row.routineWoven / barMax) * 100}%` }} />}
                      {work > 0 && <span className={styles.barWork} style={{ height: `${(work / barMax) * 100}%` }} />}
                    </span>
                    <span className={styles.barLabel} aria-hidden="true">{mondayLabel(row.monday)}</span>
                  </button>
                )
              })}
            </div>
            {hasRoutines && (
              <p className={styles.legend}>
                <span className={styles.legendSwatch} /> other work · <span className={`${styles.legendSwatch} ${styles.legendRoutine}`} /> {t('rhythms')}
              </p>
            )}
          </section>

          {stats.total === 0 && <p className={styles.empty}>{t('tapestryEmpty')}</p>}
        </>
      )}
    </div>
  )
}

// What was woven in one week, day by day. Routine threads are counted, not
// listed, so the week's own work stays readable.
function WeekDetail({ row, rhythmSkeinNames, skeinName, t }) {
  const byDay = Array.from({ length: 7 }, () => ({ work: [], routine: 0 }))
  for (const th of row.wovenThreads) {
    const d = byDay[weekdayIndex(th.day)]
    if (rhythmSkeinNames?.has(th.skein)) d.routine++
    else d.work.push(th)
  }
  return (
    <section className={styles.card} aria-label={`Week of ${mondayLabel(row.monday)}`}>
      <h3 className={styles.cardTitle}>Week of {mondayLabel(row.monday)}</h3>
      {row.woven === 0 ? (
        <p className={styles.cardHint}>Nothing {t('woven')} that week.</p>
      ) : (
        <ol className={styles.days}>
          {byDay.map((d, i) => (d.work.length || d.routine ? (
            <li key={i} className={styles.dayItem}>
              <span className={styles.dayName}>{DOW_LONG[i].slice(0, 3)}</span>
              <span className={styles.dayList}>
                {d.work.map(th => (
                  <span key={th.id} className={styles.wovenItem}>
                    {th.title}{th.skein ? <span className={styles.wovenSkein}> · {skeinName(th.skein)}</span> : null}
                  </span>
                ))}
                {d.routine > 0 && <span className={styles.wovenRoutine}>+ {d.routine} {t('rhythm')}</span>}
              </span>
            </li>
          ) : null))}
        </ol>
      )}
    </section>
  )
}

function Fact({ value, label, text }) {
  return (
    <div className={styles.fact}>
      <dt className={styles.factLabel}>{label}</dt>
      <dd className={`${styles.factValue} ${text ? styles.factText : ''}`}>{value}</dd>
    </div>
  )
}
