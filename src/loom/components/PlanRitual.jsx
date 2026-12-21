import { useMemo, useState } from 'react'
import { Modal } from './Modal.jsx'
import { useLexicon } from '../lib/lexiconContext.jsx'
import { rhythmThreadsForWeek, newThreadsForDraftWeek, draftAlreadyLabel, weekDays } from '../lib/model.js'
import { settleRhythmForWeek } from '../lib/rhythm.js'
import { loadDrafts } from '../lib/drafts.js'
import { tap } from '../lib/haptics.js'
import styles from './PlanRitual.module.css'

// The weekly ritual, in one sheet (LOOM_AUDIT.md §9, "the Monday ritual"). It
// gathers what used to be four separate doors — Re-warp, the rhythm banner, the
// repeating-draft banners and the Drafts list — into the order a five-minute
// planning pass actually takes: loose ends, routines, templates, backlog.
// Every step only offers what is still missing from the week, so opening it
// twice never doubles anything.
export default function PlanRitual({
  open, onClose, threads, weekStart, weekStartKey, weekLabel, carried, rhythms, fromKey,
  distaffCount, actions, onRewarp, onDrafts,
}) {
  const { t } = useLexicon()
  const [done, setDone] = useState({}) // step → message, for this opening
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setDone({})
  }
  const days = useMemo(() => weekDays(weekStart), [weekStart])

  const rhythmCast = useMemo(
    () => rhythmThreadsForWeek(threads, rhythms, days, { fromKey }),
    [threads, rhythms, days, fromKey],
  )
  const drafts = useMemo(() => (open ? loadDrafts() : []), [open])
  const rhythmSkeins = useMemo(() => new Set(rhythms.map(r => r.skeinName)), [rhythms])
  const draftNew = d => newThreadsForDraftWeek(d, weekStart, threads).length

  function castRhythms() {
    actions.castRhythm(weekStart)
    settleRhythmForWeek(weekStartKey)
    setDone(s => ({ ...s, rhythm: `Added ${rhythmCast.length}.` }))
    tap(10)
  }
  function castDraft(d) {
    const n = draftNew(d)
    actions.castDraft(d, weekStart)
    setDone(s => ({ ...s, [d.id]: `Added ${n}.` }))
    tap(10)
  }
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`

  return (
    <Modal open={open} onClose={onClose} title={t('planTitle')}>
      <div className={styles.body}>
        <p className={styles.week}>{weekLabel}</p>
        <p className={styles.lede}>{t('planLede')}</p>

        <ol className={styles.steps}>
          <li className={styles.step}>
            <span className={styles.num} aria-hidden="true">1</span>
            <div className={styles.text}>
              <h3 className={styles.title}>Loose ends</h3>
              <p className={styles.detail}>
                {carried.length > 0
                  ? `${n(carried.length, t('thread'), t('threads'))} left unfinished from past weeks.`
                  : 'Nothing left hanging from past weeks.'}
              </p>
            </div>
            {carried.length > 0 && (
              <button type="button" className={styles.act} onClick={() => { onClose(); onRewarp() }}>Sort them</button>
            )}
          </li>

          <li className={styles.step}>
            <span className={styles.num} aria-hidden="true">2</span>
            <div className={styles.text}>
              <h3 className={styles.title}>{t('Rhythms')}</h3>
              <p className={styles.detail}>
                {rhythms.length === 0
                  ? `None yet. In Skeins, mark a skein as a ${t('rhythm')} to repeat its ${t('threads')} on set days.`
                  : done.rhythm || (rhythmCast.length > 0
                    ? `${n(rhythmCast.length, t('thread'), t('threads'))} to add across the week.`
                    : 'Already on the week.')}
              </p>
            </div>
            {rhythms.length > 0 && rhythmCast.length > 0 && !done.rhythm && (
              <button type="button" className={styles.act} onClick={castRhythms}>Add {n(rhythmCast.length, t('thread'), t('threads'))}</button>
            )}
          </li>

          <li className={styles.step}>
            <span className={styles.num} aria-hidden="true">3</span>
            <div className={styles.text}>
              <h3 className={styles.title}>{t('Drafts')}</h3>
              {drafts.length === 0 ? (
                <p className={styles.detail}>None saved. Shape a week once, then save it as a {t('draft')} to lay it down again.</p>
              ) : (
                <ul className={styles.drafts}>
                  {drafts.map(d => {
                    const k = draftNew(d)
                    return (
                      <li key={d.id} className={styles.draft}>
                        <span className={styles.draftName}>
                          {d.name}{d.repeat ? <span className={styles.repeat} title={t('repeatWeekly')}> ⟳<span className={styles.srOnly}> (repeats weekly)</span></span> : null}
                        </span>
                        <span className={styles.detail}>{done[d.id] || (k > 0 ? `${k} new` : draftAlreadyLabel(d, threads, rhythmSkeins, { distaff: t('distaff'), rhythms: t('rhythms'), woven: t('woven') }))}</span>
                        {k > 0 && !done[d.id] && (
                          <button type="button" className={styles.actSmall} onClick={() => castDraft(d)} aria-label={`Add ${n(k, t('thread'), t('threads'))} from “${d.name}”`}>Add {k}</button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
              <button type="button" className={styles.link} onClick={() => { onClose(); onDrafts() }}>Save or edit {t('drafts')}…</button>
            </div>
          </li>

          <li className={styles.step}>
            <span className={styles.num} aria-hidden="true">4</span>
            <div className={styles.text}>
              <h3 className={styles.title}>{t('Distaff')}</h3>
              <p className={styles.detail}>
                {distaffCount > 0
                  ? `${n(distaffCount, t('thread'), t('threads'))} waiting without a day. Drag what this week needs onto it.`
                  : 'Empty.'}
              </p>
            </div>
          </li>
        </ol>

        <button type="button" className={styles.done} onClick={onClose}>Done</button>
      </div>
    </Modal>
  )
}
