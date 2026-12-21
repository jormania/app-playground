import { useLexicon } from '../lib/lexiconContext.jsx'
import styles from './VerbBar.module.css'

// The bottom navigation — a nod to the SCUMM verb interface, slimmed to one row:
// the three views, the Guild, and a plain-words status of where your threads
// live and whether every change has landed.
function statusOf({ mode, offline, queued, saving }) {
  if (mode !== 'live') return { cls: '', text: 'Demo', title: 'Demo — threads live on this device' }
  if (offline || queued > 0) {
    return { cls: styles.offline, text: queued > 0 ? `Offline · waiting` : 'Offline', title: 'Changes are kept here and sync when Notion is reachable' }
  }
  if (saving > 0) return { cls: styles.saving, text: 'Saving…', title: 'Sending changes to Notion' }
  return { cls: styles.live, text: 'Notion', title: 'Every change is in Notion' }
}

export default function VerbBar({ view, onView, mode, offline = false, queued = 0, saving = 0, onOpenSettings }) {
  const { t } = useLexicon()
  const views = [
    { id: 'skeins', label: t('skeinView') },
    { id: 'loom', label: t('weekView') },
    { id: 'tapestry', label: t('tapestryView') },
  ]
  const st = statusOf({ mode, offline, queued, saving })

  return (
    <nav className={`${styles.bar} ${styles.rowBar}`} aria-label="Loom navigation">
      <div className={styles.rowInner}>
        <div className={styles.seg} role="tablist" aria-label="View">
          {views.map(v => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={view === v.id}
              className={`${styles.segBtn} ${view === v.id ? styles.segOn : ''}`}
              onClick={() => {
                // Tapping the view you're on takes you back to its top.
                if (view === v.id) window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
                else onView(v.id)
              }}
            >{v.label}</button>
          ))}
        </div>
        <div className={styles.rowRight}>
          <button type="button" className={`${styles.status} ${st.cls}`} title={st.title} aria-label={`${st.text}: ${st.title}. Open settings`} onClick={onOpenSettings}>
            <span className={styles.dot} aria-hidden="true" />
            <span className={styles.statusText}>{st.text}</span>
            {queued > 0 && <span className={styles.count} aria-hidden="true">{queued}</span>}
          </button>
          <button type="button" className={styles.gear} onClick={onOpenSettings} aria-label={t('Guild') === 'Settings' ? 'Settings' : `Settings (${t('Guild')})`} title={t('Guild') === 'Settings' ? 'Settings' : `${t('Guild')}: settings`}>⚙</button>
        </div>
      </div>
    </nav>
  )
}
