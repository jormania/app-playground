import { panelText, type PanelLanguage } from './panelText'
import styles from './panels.module.css'

/**
 * The last thing in every app's Settings: its guide, and the way back to the Cabinet, where
 * the other apps are. Same place, same words. `guide` may be left out where there is none; `rule={false}`
 * where the part above already ends in a line.
 */
export function AppLinks({ guide, language = 'en', rule = true }: { guide?: string; language?: PanelLanguage; rule?: boolean }) {
  const t = panelText(language)
  const own = guide?.startsWith('#')
  return (
    <nav className={rule ? styles.links : `${styles.links} ${styles.noRule}`} aria-label={t.linksTitle}>
      {guide && <a href={guide} {...(own ? {} : { target: '_blank', rel: 'noopener' })}>{t.guide}</a>}
      <a href="/cabinet.html">{t.cabinet}</a>
    </nav>
  )
}
