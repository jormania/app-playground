import { useId, useRef, useState, type ReactNode } from 'react'
import { parseNotionId } from './notionId'
import { NOTION_SETUP_PAGE, useSharedNotionToken } from './notionShared'
import { panelText, type PanelLanguage } from './panelText'
import styles from './panels.module.css'

export interface NotionLink {
  key: string
  /** What it is, without "link" or "ID": "Income database", "Notebook page". */
  label: string
  hint?: string
  /** Can be left empty. */
  optional?: boolean
}
export type NotionValues = Record<string, string> & { token: string }
export interface NotionCheck {
  ok: boolean
  /** One sentence: what was found, or what to do about it. */
  message: string
  /** More to say, such as which columns are missing. */
  details?: ReactNode
}

interface Props {
  /** What is saved now, by link key, with the token under `token`. */
  saved: NotionValues
  links: NotionLink[]
  /** The app is using Notion now, not its demo. */
  connected: boolean
  test: (values: NotionValues) => Promise<NotionCheck>
  /** Keep these. Return a sentence to refuse. */
  onSave: (values: NotionValues) => void | string | Promise<void | string>
  onDisconnect?: () => void
  /** What the app does meanwhile: "Without it you see a sample list." */
  without?: string
  /** A page to duplicate, with the databases ready. */
  template?: string
  guide?: string
  language?: PanelLanguage
  untitled?: boolean
  /** The app's own fields, inside the form (WhereItWent's "Remember me"). */
  extra?: ReactNode
  /** The app's own buttons once connected ("Sync now"). */
  actions?: ReactNode
  children?: ReactNode
}

/**
 * The Notion connection, the same in every app that has one: the token, the links, one
 * button that tests and then saves, and once it works a single line with Test, Change and
 * Disconnect. What is tested and where it is kept are the app's. The Cabinet can fill these in
 * for every app (notionShared.ts); whoever changes them here puts this app on a connection of its own.
 */
export function NotionPanel({
  saved, links, connected, test, onSave, onDisconnect, without, template, guide, language = 'en', untitled = false, extra, actions, children,
}: Props) {
  const t = panelText(language)
  const id = useId()
  const [draft, setDraft] = useState<NotionValues>(saved)
  const [mode, setMode] = useState<'rest' | 'change' | 'disconnect'>('rest')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<NotionCheck | null>(null)
  /** A failed test can be saved past: offline, or a database not shared yet. */
  const [offerSave, setOfferSave] = useState(false)
  const run = useRef(0)
  const shared = useSharedNotionToken()
  const open = !connected || mode === 'change'

  const set = (key: string, value: string) => { setDraft((d) => ({ ...d, [key]: value })); setResult(null); setOfferSave(false) }
  const clean = () => Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, (v ?? '').trim()])) as NotionValues
  const wrong = links.filter((l) => draft[l.key]?.trim() && !parseNotionId(draft[l.key]))
  const missing = !draft.token?.trim() || links.some((l) => !l.optional && !draft[l.key]?.trim())

  async function check(values: NotionValues): Promise<NotionCheck> {
    const mine = ++run.current
    setBusy(true)
    setResult(null)
    let r: NotionCheck
    try {
      r = await test(values)
    } catch (e) {
      r = { ok: false, message: e instanceof Error && e.message ? e.message : t.notionFailed }
    }
    if (mine === run.current) {
      setBusy(false)
      setResult(r)
    }
    return r
  }
  async function keep(values: NotionValues) {
    const refused = await onSave(values)
    if (refused) return setResult({ ok: false, message: refused })
    setMode('rest')
    setOfferSave(false)
  }
  async function connect() {
    const values = clean()
    const r = await check(values)
    if (r.ok) await keep(values)
    else setOfferSave(true)
  }

  const main = `${styles.button} ${styles.main}`
  const field = (key: string, label: string, hint?: string, type = 'text', placeholder = '') => (
    <div className={styles.form} key={key}>
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input
        id={`${id}-${key}`} type={type} className={styles.input} value={draft[key] ?? ''} placeholder={placeholder}
        autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => set(key, e.target.value)}
        aria-describedby={hint ? `${id}-${key}-hint` : undefined}
      />
      {wrong.some((l) => l.key === key) && <p className={styles.quiet} data-tone="bad">{t.notionNotALink}</p>}
      {hint && <p className={styles.quiet} id={`${id}-${key}-hint`}>{hint}</p>}
    </div>
  )

  return (
    <section className={styles.panel} aria-label={t.notionTitle}>
      {!untitled && <h3 className={styles.title}>{t.notionTitle}</h3>}
      <p>{connected ? t.notionConnected : [t.notionNot, without].filter(Boolean).join(' ')}</p>
      {connected
        ? !!shared && saved.token === shared && <p className={styles.quiet}>{t.notionShared}</p>
        : <p className={styles.quiet}>{t.notionShareable} <a href={NOTION_SETUP_PAGE} target="_blank" rel="noopener">{t.notionShareLink}</a>.</p>}
      {open ? (
        <form className={styles.formWide} onSubmit={(e) => { e.preventDefault(); if (!missing && !wrong.length && !busy) void connect() }}>
          {!connected && (template || guide) && (
            <p className={styles.quiet}>
              {template && <><a href={template} target="_blank" rel="noopener noreferrer">{t.notionTemplate}</a> {t.notionTemplateWhy} </>}
              {guide && <><a href={guide} target="_blank" rel="noopener">{t.notionGuide}</a> {t.notionGuideWhy}</>}
            </p>
          )}
          {field('token', t.notionToken, t.notionTokenHint, 'password', 'ntn_…')}
          {links.map((l) => field(l.key, `${l.label}${l.optional ? ` ${t.optional}` : ''}`, l.hint, 'text', t.notionPaste))}
          {extra}
          <div className={styles.actions}>
            <button type="submit" className={main} disabled={busy || missing || wrong.length > 0}>{busy ? t.notionTesting : t.notionConnect}</button>
            {offerSave && <button type="button" className={styles.button} disabled={busy} onClick={() => void keep(clean())}>{t.notionSaveAnyway}</button>}
            {connected && <button type="button" className={styles.button} disabled={busy} onClick={() => { run.current++; setDraft(saved); setMode('rest'); setResult(null) }}>{t.cancel}</button>}
          </div>
        </form>
      ) : mode === 'disconnect' ? (
        <div role="alertdialog" aria-label={t.notionLeaveAsk} className={styles.form}>
          <p><strong>{t.notionLeaveAsk}</strong> {t.notionLeaveDetail}</p>
          <div className={styles.actions}>
            <button type="button" className={main} onClick={() => { setMode('rest'); setResult(null); setDraft({ ...saved, token: '' }); onDisconnect?.() }}>{t.notionLeave}</button>
            <button type="button" className={styles.button} onClick={() => setMode('rest')}>{t.cancel}</button>
          </div>
        </div>
      ) : (
        <div className={styles.actions}>
          <button type="button" className={main} disabled={busy} onClick={() => void check(saved)}>{busy ? t.notionTesting : t.notionTest}</button>
          <button type="button" className={styles.button} onClick={() => { setDraft(saved); setMode('change'); setResult(null) }}>{t.notionChange}</button>
          {onDisconnect && <button type="button" className={styles.button} onClick={() => { setMode('disconnect'); setResult(null) }}>{t.notionLeave}</button>}
          {actions}
        </div>
      )}
      <div role="status" className={styles.result}>
        {result && <p data-tone={result.ok ? 'good' : 'bad'}>{result.message}</p>}
        {result?.details}
      </div>
      {children}
    </section>
  )
}
