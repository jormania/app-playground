import { useId, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ApiSpend } from './ApiSpend'
import type { UsageLedger } from './apiUsage'
import { CLAUDE_KEY_PAGE, claudeIsOn, keyEnds, onClaudeKeyChange, ownClaudeKey, saveOwnClaudeKey, savedClaudeKey, setClaudeOn, testClaudeKey, type ClaudeApp, type KeyCheck } from './claudeKey'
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

/** A key for this app alone. Nothing is shown but a button until it is asked for. */
function OwnKey({ app, ledger, language }: Pick<Props, 'app' | 'ledger' | 'language'>) {
  const t = panelText(language)
  const id = useId()
  const own = useSyncExternalStore(onClaudeKeyChange, () => ownClaudeKey(app))
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [check, setCheck] = useState<KeyCheck | 'testing' | 'unsaved' | null>(null)

  async function save() {
    const key = draft.trim()
    if (!key) return
    if (!saveOwnClaudeKey(app, key)) return setCheck('unsaved')
    setDraft('')
    setOpen(false)
    setCheck('testing')
    setCheck(await testClaudeKey(key, ledger))
  }
  return (
    <>
      {own && <p>{t.keyOwn} <span className={styles.code}>{keyEnds(own)}</span></p>}
      {open ? (
        <form className={styles.form} onSubmit={(e) => { e.preventDefault(); void save() }}>
          <label htmlFor={id}>{t.keyLabel}</label>
          <input
            id={id} type="password" className={styles.input} value={draft} placeholder="sk-ant-…"
            autoComplete="off" autoCapitalize="off" spellCheck={false} aria-describedby={`${id}-hint`}
            onChange={(e) => { setDraft(e.target.value); setCheck(null) }}
          />
          <p id={`${id}-hint`} className={styles.quiet}>{t.keyOwnHint}</p>
          <div className={styles.actions}>
            <button type="submit" className={`${styles.button} ${styles.main}`} disabled={!draft.trim()}>{t.keySave}</button>
            <button type="button" className={styles.button} onClick={() => { setOpen(false); setDraft('') }}>{t.cancel}</button>
          </div>
        </form>
      ) : (
        <div className={styles.actions}>
          <button type="button" className={styles.button} onClick={() => { setOpen(true); setCheck(null) }}>{own ? t.keyOwnReplace : t.keyOwnUse}</button>
          {own && <button type="button" className={styles.button} onClick={() => { saveOwnClaudeKey(app, ''); setCheck(null) }}>{t.keyOwnRemove}</button>}
        </div>
      )}
      <p role="status" className={styles.quiet} data-tone={check === 'ok' ? 'good' : check && check !== 'testing' ? 'bad' : undefined}>
        {check ? t.keyCheck[check] : ''}
      </p>
    </>
  )
}

/**
 * Claude in one app: whether there is a key, the app's own switch, and what it has spent.
 * The shared key is managed once, in the Cabinet (ClaudeKeyForm.tsx); this leads there, in a new
 * tab, since the Cabinet is outside an installed app's scope. A key added there is noticed here
 * without a reload. Someone with a key of their own can give it to this app alone.
 */
export function ClaudePanel({ app, ledger, language = 'en', switchable = false, labelOf, children }: Props) {
  const t = panelText(language)
  const saved = useSyncExternalStore(onClaudeKeyChange, () => savedClaudeKey(app))
  const own = useSyncExternalStore(onClaudeKeyChange, () => !!ownClaudeKey(app))
  const on = useSyncExternalStore(onClaudeKeyChange, () => claudeIsOn(app))
  const link = { href: CLAUDE_KEY_PAGE, target: '_blank', rel: 'noopener' }

  return (
    <div className={styles.stack}>
      <section className={styles.panel} aria-label={t.keyTitle}>
        {own ? null : saved
          ? <p className={styles.quiet}>{t.keyHere} <a {...link}>{t.keyManage}</a></p>
          : <>
              <p>{t.keyMissing}</p>
              <div className={styles.actions}><a className={`${styles.button} ${styles.main} ${styles.linkButton}`} {...link}>{t.keyAdd}</a></div>
            </>}
        <OwnKey app={app} ledger={ledger} language={language} />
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
