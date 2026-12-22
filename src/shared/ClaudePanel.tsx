import { useId, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ApiSpend } from './ApiSpend'
import type { UsageLedger } from './apiUsage'
import { claudeIsOn, keyEnds, onClaudeKeyChange, savedClaudeKey, saveClaudeKey, setClaudeOn, testClaudeKey, type ClaudeApp, type KeyCheck } from './claudeKey'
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
  /** The app's own: what Claude does here, or a switch for one part of it. Between the key and the cost. */
  children?: ReactNode
}

/**
 * The Claude key and what it has cost, the same in every app that asks Claude. One key
 * serves them all (claudeKey.ts), so most apps open on "a key is saved" and there is
 * nothing to do. A key is tested as it is saved.
 */
export function ClaudePanel({ app, ledger, language = 'en', switchable = false, labelOf, children }: Props) {
  const t = panelText(language)
  const id = useId()
  const saved = useSyncExternalStore(onClaudeKeyChange, () => savedClaudeKey(app))
  const on = useSyncExternalStore(onClaudeKeyChange, () => claudeIsOn(app))
  const [draft, setDraft] = useState('')
  const [mode, setMode] = useState<'rest' | 'replace' | 'remove'>('rest')
  const [check, setCheck] = useState<KeyCheck | 'testing' | 'unsaved' | null>(null)
  const typing = !saved || mode === 'replace'

  async function test(key: string) {
    setCheck('testing')
    setCheck(await testClaudeKey(key, ledger))
  }
  function save() {
    const key = draft.trim()
    if (!key) return
    if (!saveClaudeKey(key)) return setCheck('unsaved')
    setDraft('')
    setMode('rest')
    void test(key)
  }
  const plain = styles.button
  const main = `${styles.button} ${styles.main}`

  return (
    <div className={styles.stack}>
      <section className={styles.panel} aria-label={t.keyTitle}>
        <h3 className={styles.title}>{t.keyTitle}</h3>
        {saved && <p>{t.keySaved} <span className={styles.code}>{keyEnds(saved)}</span></p>}
        {typing ? (
          <form className={styles.form} onSubmit={(e) => { e.preventDefault(); save() }}>
            <label htmlFor={id}>{saved ? t.keyNew : t.keyLabel}</label>
            <input
              id={id} type="password" className={styles.input} value={draft} placeholder="sk-ant-…"
              autoComplete="off" autoCapitalize="off" spellCheck={false} aria-describedby={`${id}-hint`}
              onChange={(e) => { setDraft(e.target.value); setCheck(null) }}
            />
            <p id={`${id}-hint`} className={styles.quiet}>
              {t.keyHint} <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener noreferrer">console.anthropic.com</a>
            </p>
            <div className={styles.actions}>
              <button type="submit" className={main} disabled={!draft.trim()}>{t.keySave}</button>
              {saved && <button type="button" className={plain} onClick={() => { setMode('rest'); setDraft('') }}>{t.cancel}</button>}
            </div>
          </form>
        ) : mode === 'remove' ? (
          <div role="alertdialog" aria-label={t.keyRemoveAsk} className={styles.form}>
            <p><strong>{t.keyRemoveAsk}</strong></p>
            <div className={styles.actions}>
              <button type="button" className={main} onClick={() => { saveClaudeKey(''); setMode('rest'); setCheck(null) }}>{t.keyRemove}</button>
              <button type="button" className={plain} onClick={() => setMode('rest')}>{t.cancel}</button>
            </div>
          </div>
        ) : (
          <div className={styles.actions}>
            <button type="button" className={main} disabled={check === 'testing'} onClick={() => void test(saved)}>{t.keyTest}</button>
            <button type="button" className={plain} onClick={() => { setMode('replace'); setCheck(null) }}>{t.keyReplace}</button>
            <button type="button" className={plain} onClick={() => { setMode('remove'); setCheck(null) }}>{t.keyRemove}</button>
          </div>
        )}
        <p role="status" className={styles.quiet} data-tone={check === 'ok' ? 'good' : check && check !== 'testing' ? 'bad' : undefined}>
          {check ? t.keyCheck[check] : ''}
        </p>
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
