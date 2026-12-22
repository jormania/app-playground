import { useId, useState, useSyncExternalStore } from 'react'
import { keyEnds, onClaudeKeyChange, savedClaudeKey, saveClaudeKey, testClaudeKey, type KeyCheck } from './claudeKey'
import { panelText } from './panelText'
import styles from './panels.module.css'

/**
 * The one place the Claude key is added, tested, replaced or removed: the Cabinet's
 * "All my apps". The apps only say whether there is one and lead here (ClaudePanel.tsx).
 * A key is tested as it is saved: one token from the cheapest model, in no app's ledger.
 */
export function ClaudeKeyForm() {
  const t = panelText('en')
  const id = useId()
  const saved = useSyncExternalStore(onClaudeKeyChange, () => savedClaudeKey())
  const [draft, setDraft] = useState('')
  const [mode, setMode] = useState<'rest' | 'replace' | 'remove'>('rest')
  const [check, setCheck] = useState<KeyCheck | 'testing' | 'unsaved' | null>(null)
  const typing = !saved || mode === 'replace'

  async function test(key: string) {
    setCheck('testing')
    setCheck(await testClaudeKey(key))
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
    </section>
  )
}
