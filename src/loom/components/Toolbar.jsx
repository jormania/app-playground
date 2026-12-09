import { useLexicon } from '../lib/lexiconContext.jsx'
import { RewarpIcon, UnwovenIcon } from './icons.jsx'
import Menu from './Menu.jsx'
import styles from './Toolbar.module.css'

// The top control surface: search, then three labelled controls.
//   View — how woven threads show (shown / folded / hidden).
//   Plan — the weekly ritual: last week's loose ends, rhythms, drafts, in one
//          sheet (PlanRitual). Its badge counts threads left from past weeks.
//   More — Drafts, rhythm history, recently unravelled.
// Every control carries a visible word, so nothing depends on a tooltip that a
// touch screen can't show (LOOM_AUDIT.md §5). Hidden on the Tapestry.
export default function Toolbar({ filters, setFilter, carryCount, onPlan, onDrafts, hasRhythms, onRhythmHistory, onTrash }) {
  const { t } = useLexicon()

  const viewItems = [
    { key: 'woven', label: t('showWoven'), checked: !!filters.showWoven, onSelect: () => setFilter('showWoven', !filters.showWoven) },
    ...(filters.showWoven
      ? [{ key: 'fold', label: t('foldWoven'), hint: t('foldWovenHint'), checked: !!filters.collapseWoven, onSelect: () => setFilter('collapseWoven', !filters.collapseWoven) }]
      : []),
  ]
  const moreItems = [
    { key: 'drafts', label: t('Drafts'), hint: t('draftsLede').split('.')[0], onSelect: onDrafts },
    ...(hasRhythms ? [{ key: 'history', label: t('rhythmHistory'), onSelect: onRhythmHistory }] : []),
    ...(onTrash ? [{ key: 'trash', label: t('trash'), onSelect: onTrash }] : []),
  ]

  return (
    <div className={styles.wrap}>
      <div className={styles.bar}>
        <div className={styles.searchWrap}>
          <span className={styles.glass} aria-hidden="true">⌕</span>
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

        <Menu label={t('viewMenu')} icon={<UnwovenIcon />} items={viewItems} />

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
