import { useMemo, useState } from 'react'
import { Modal } from './Modal.jsx'
import { useLexicon } from '../lib/lexiconContext.jsx'
import { rhythmThreadsForWeek, newThreadsForDraftWeek, draftAlreadyLabel, draftPlacement, weekDays } from '../lib/model.js'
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
  const draftNew = d => newThreadsForDraftWeek(d, weekStart, threads).length
  const rhythmSkeins = useMemo(() => new Set(rhythms.map(r => r.skeinName)), [rhythms])

  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`
  const things = k => n(k, t('thread'), t('threads'))
  // "Body", "Body and Focus", "Body, Focus and Mind".
  const names = list => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`)
  const rhythmNames = names(rhythms.map(r => r.skeinName))
  const words = { distaff: t('distaff'), rhythms: t('rhythms'), woven: t('woven') }

  function castRhythms() {
    const k = rhythmCast.length
    actions.castRhythm(weekStart)
    settleRhythmForWeek(weekStartKey)
    setDone(s => ({ ...s, rhythm: `Done. ${things(k)} added to the week.` }))
    tap(10)
  }
  function castDraft(d) {
    const k = draftNew(d)
    actions.castDraft(d, weekStart)
    setDone(s => ({ ...s, [d.id]: `Done. ${things(k)} added.` }))
    tap(10)
  }
  // What a draft would do this week, said plainly. A draft whose threads are
  // all kept by rhythms is spare now, and saying so is the useful part.
  function draftStatus(d) {
    if (done[d.id]) return done[d.id]
    const k = draftNew(d)
    if (k > 0) return `Would add ${things(k)} not yet on the week.`
    const p = draftPlacement(d, threads, rhythmSkeins)
    if ((d.items || []).length > 0 && p.rhythm === d.items.length) {
      return `Your ${t('rhythms')} already cover all of it, so there’s nothing to add. You can delete it under “Save or edit ${t('drafts')}”.`
    }
    const label = draftAlreadyLabel(d, threads, rhythmSkeins, words)
    if (label.startsWith('Already here: ')) return `All of it is already in place (${label.slice(14)}). Nothing new to add.`
    return `${label}. Nothing new to add.`
  }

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
                  ? `${things(carried.length)} from past weeks didn’t get finished. Give each one a day this week, or let it go.`
                  : 'Nothing left over from past weeks. A clean start.'}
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
                  ? `No ${t('rhythms')} yet. In ${t('Skeins')}, tap ${t('Rhythm')} on a skein and its ${t('threads')} will turn up on the days you choose.`
                  : done.rhythm || (rhythmCast.length > 0
                    ? `${things(rhythmCast.length)} from ${rhythmNames} still to place on this week.`
                    : `${rhythmNames} ${rhythms.length === 1 ? 'is' : 'are'} already on the week. Nothing to do here.`)}
              </p>
            </div>
            {rhythms.length > 0 && rhythmCast.length > 0 && !done.rhythm && (
              <button type="button" className={styles.act} onClick={castRhythms}>Add {things(rhythmCast.length)}</button>
            )}
          </li>

          <li className={styles.step}>
            <span className={styles.num} aria-hidden="true">3</span>
            <div className={styles.text}>
              <h3 className={styles.title}>{t('Drafts')}</h3>
              {drafts.length === 0 ? (
                <p className={styles.detail}>No {t('drafts')} saved yet. When a week turns out well, save it as a {t('draft')} and lay it down again whenever you like.</p>
              ) : (
                <ul className={styles.drafts}>
                  {drafts.map(d => {
                    const k = draftNew(d)
                    return (
                      <li key={d.id} className={styles.draft}>
                        <div className={styles.draftText}>
                          <span className={styles.draftName}>
                            {d.name}{d.repeat ? <span className={styles.repeat} title={t('repeatWeekly')}> ⟳<span className={styles.srOnly}> (repeats weekly)</span></span> : null}
                          </span>
                          <span className={styles.detail}>{draftStatus(d)}</span>
                        </div>
                        {k > 0 && !done[d.id] && (
                          <button type="button" className={styles.actSmall} onClick={() => castDraft(d)} aria-label={`Add ${things(k)} from “${d.name}”`}>Add {k}</button>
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
                  ? `${things(distaffCount)} ${distaffCount === 1 ? 'is' : 'are'} waiting without a day. When you close this, drag the ones this week needs onto a day.`
                  : `Nothing waiting. ${t('Distaff')} is clear.`}
              </p>
            </div>
          </li>
        </ol>

        <button type="button" className={styles.done} onClick={onClose}>Done</button>
      </div>
    </Modal>
  )
}
