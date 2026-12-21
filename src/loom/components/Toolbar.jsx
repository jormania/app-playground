import { useEffect, useRef, useState } from 'react'
import { useLexicon } from '../lib/lexiconContext.jsx'
import { nextBarHidden } from '../lib/headroom.js'
import { RewarpIcon } from './icons.jsx'
import Menu from './Menu.jsx'
import styles from './Toolbar.module.css'

// The top control surface: search, then two labelled controls.
//   Plan — the weekly ritual: last week's loose ends, rhythms, drafts, in one
//          sheet (PlanRitual). Its badge counts threads left from past weeks.
//   More — one menu in three small groups: Show (woven threads shown or
//          folded), Plan ahead (Drafts, rhythm history), Recover (recently
//          unravelled), then Help (the guide).
// Every control carries a visible word, so nothing depends on a tooltip that a
// touch screen can't show (LOOM_AUDIT.md §5). Hidden on the Tapestry.
//
// Phones: the bar is sticky and gets out of the way while you scroll down into
// a day, and slides back on any scroll up or at the top (lib/headroom.js). It
// publishes its visible height as --loom-bar-h so the sticky day strip sits
// under it. It never hides while focus is inside it or a search is typed.
const PHONE = '(max-width: 599px)'
export default function Toolbar({ filters, setFilter, carryCount, onPlan, onDrafts, hasRhythms, onRhythmHistory, onTrash }) {
  const { t } = useLexicon()
  const wrapRef = useRef(null)
  const [hidden, setHidden] = useState(false)
  const [focused, setFocused] = useState(false)
  const pinned = focused || !!filters.query
  const pinnedRef = useRef(pinned)
  pinnedRef.current = pinned

  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap || typeof window === 'undefined' || !window.matchMedia) return undefined
    const mq = window.matchMedia(PHONE)
    const root = document.documentElement
    let lastY = window.scrollY
    let isHidden = false
    let frame = 0
    let naturalTop = 0
    const measure = () => {
      // The bar's place in the page when it is not stuck: its parent's top.
      const parent = wrap.parentElement
      naturalTop = parent ? parent.getBoundingClientRect().top + window.scrollY : 0
    }
    const publish = () => {
      const h = mq.matches && !isHidden ? wrap.offsetHeight : 0
      root.style.setProperty('--loom-bar-h', `${h}px`)
    }
    const decide = () => {
      frame = 0
      const y = window.scrollY
      const next = mq.matches
        ? nextBarHidden({ y, lastY, naturalTop, hidden: isHidden, pinned: pinnedRef.current })
        : false
      lastY = y
      if (next !== isHidden) {
        isHidden = next
        setHidden(next)
        publish()
      }
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(decide) }
    const onChange = () => { measure(); decide(); publish() }
    measure()
    publish()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onChange)
    mq.addEventListener?.('change', onChange)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onChange)
      mq.removeEventListener?.('change', onChange)
      root.style.removeProperty('--loom-bar-h')
    }
  }, [])

  // In use → back in view at once.
  useEffect(() => {
    if (pinned && hidden) {
      setHidden(false)
      const wrap = wrapRef.current
      if (wrap && window.matchMedia?.(PHONE).matches) {
        document.documentElement.style.setProperty('--loom-bar-h', `${wrap.offsetHeight}px`)
      }
    }
  }, [pinned, hidden])

  const moreItems = [
    { key: 'h-show', heading: 'Show' },
    { key: 'woven', label: t('showWoven'), checked: !!filters.showWoven, onSelect: () => setFilter('showWoven', !filters.showWoven) },
    ...(filters.showWoven
      ? [{ key: 'fold', label: t('foldWoven'), hint: t('foldWovenHint'), checked: !!filters.collapseWoven, onSelect: () => setFilter('collapseWoven', !filters.collapseWoven) }]
      : []),
    { key: 'h-plan', heading: 'Plan ahead' },
    { key: 'drafts', label: t('Drafts'), hint: t('draftsLede').split('.')[0], onSelect: onDrafts },
    ...(hasRhythms ? [{ key: 'history', label: t('rhythmHistory'), hint: 'The last seven days', onSelect: onRhythmHistory }] : []),
    ...(onTrash ? [
      { key: 'h-recover', heading: 'Recover' },
      { key: 'trash', label: t('trash'), hint: 'Kept for 30 days', onSelect: onTrash },
    ] : []),
    { key: 'h-help', heading: 'Help' },
    { key: 'guide', label: 'How Loom works', hint: 'The short guide', href: '/loom-guide.html', target: '_blank' },
  ]

  return (
    <div
      ref={wrapRef}
      className={`${styles.wrap} ${hidden ? styles.tucked : ''}`}
      onFocus={() => setFocused(true)}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false) }}
    >
      <div className={styles.bar}>
        <div className={styles.searchWrap}>
          <svg className={styles.glass} viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="7" cy="7" r="4.8" /><path d="M10.6 10.6 14 14" /></svg>
          <input
            className={styles.search}
            type="search"
            value={filters.query}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchLabel')}
            onChange={e => setFilter('query', e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape' && filters.query) { e.preventDefault(); setFilter('query', '') } }}
          />
          {filters.query && (
            <button type="button" className={styles.clear} aria-label="Clear search" onClick={() => setFilter('query', '')}>✕</button>
          )}
        </div>

        <button type="button" className={styles.plan} onClick={onPlan}>
          <RewarpIcon />
          <span className={styles.planLabel}>{t('planWeek')}</span>
          {carryCount > 0 && <span className={styles.badge} aria-label={`${carryCount} left from past weeks`}>{carryCount}</span>}
        </button>

        <Menu label={t('moreMenu')} icon={<span aria-hidden="true">⋯</span>} items={moreItems} />
      </div>
    </div>
  )
}
