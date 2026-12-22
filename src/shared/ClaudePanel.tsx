import { useSyncExternalStore, type ReactNode } from 'react'
import { ApiSpend } from './ApiSpend'
import type { UsageLedger } from './apiUsage'
import { CLAUDE_KEY_PAGE, claudeIsOn, onClaudeKeyChange, savedClaudeKey, setClaudeOn, type ClaudeApp } from './claudeKey'
import { panelText, type PanelLanguage } from './panelText'
import styles from './panels.module.css'

interface Props {
  app: ClaudeApp
  ledger: UsageLedger
  language?: PanelLanguage
  /** Offer "Use Claude in this app": for an app that asks by itself and has no switch of its own. */
  switchable?: boolean
  /** A ledger's category in the app's language, where that isn't English. */
  labelOf?: (label: string) => string
  /** The app's own: what Claude does here, or a switch for one part of it. Between the key and the spending. */
  children?: ReactNode
}

/**
 * Claude in one app: whether there is a key, the app's own switch, and what it has spent.
 * The key itself is managed once, in the Cabinet (ClaudeKeyForm.tsx); this only leads there,
 * in a new tab, since the Cabinet is outside an installed app's scope. A key added there is
 * noticed here without a reload.
 */
export function ClaudePanel({ app, ledger, language = 'en', switchable = false, labelOf, children }: Props) {
  const t = panelText(language)
  const saved = useSyncExternalStore(onClaudeKeyChange, () => savedClaudeKey(app))
  const on = useSyncExternalStore(onClaudeKeyChange, () => claudeIsOn(app))
  const link = { href: CLAUDE_KEY_PAGE, target: '_blank', rel: 'noopener' }

  return (
    <div className={styles.stack}>
      <section className={styles.panel} aria-label={t.keyTitle}>
        {saved
          ? <p className={styles.quiet}>{t.keyHere} <a {...link}>{t.keyManage}</a></p>
          : <>
              <p>{t.keyMissing}</p>
              <div className={styles.actions}><a className={`${styles.button} ${styles.main} ${styles.linkButton}`} {...link}>{t.keyAdd}</a></div>
            </>}
        {switchable && saved && (
          <label className={styles.switch}>
            <span>{t.keyOn}<small>{on ? t.keyOnHint : t.keyOffHint}</small></span>
            <input type="checkbox" role="switch" checked={on} onChange={(e) => setClaudeOn(app, e.target.checked)} />
          </label>
        )}
        {children}
      </section>
      <ApiSpend ledger={ledger} hasKey={!!saved} language={language} labelOf={labelOf} />
    </div>
  )
}
