import { useEffect, useState } from 'react'
import { panelText, type PanelLanguage } from './panelText'
import styles from './panels.module.css'

/**
 * Whether the browser has promised to keep this site's data when space runs short, and
 * the way to ask. One answer covers every app, since they share one site, so
 * it is shown once, in the Cabinet's "All my apps"; nothing where the browser can't say.
 */
export function KeepData({ language = 'en' }: { language?: PanelLanguage }) {
  const t = panelText(language)
  const [kept, setKept] = useState<boolean | null>(null)
  const [refused, setRefused] = useState(false)
  useEffect(() => {
    let here = true
    void (async () => {
      try {
        const answer = await navigator.storage?.persisted?.()
        if (here && typeof answer === 'boolean') setKept(answer)
      } catch { /* it can't say */ }
    })()
    return () => { here = false }
  }, [])
  if (kept === null) return null
  if (kept) return <p className={styles.quiet}>{t.kept}</p>
  const ask = async () => {
    const yes = await navigator.storage.persist().catch(() => false)
    setKept(yes)
    setRefused(!yes)
  }
  return (
    <p className={styles.quiet}>
      {refused ? t.keepRefused : <>{t.notKept} <button type="button" className={styles.inline} onClick={() => void ask()}>{t.keepAsk}</button></>}
    </p>
  )
}
