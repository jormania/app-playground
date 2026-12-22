import { useState } from 'react'
import { useAnythingBusy } from './busy'
import { reloadFresh, useNewVersion } from './freshness'
import { panelText } from './panelText'
import styles from './panels.module.css'

/**
 * "A newer version is ready", with Reload: one small line that floats at the top of any app,
 * moves nothing under it, and can be put away until the app is next opened. It never reloads by
 * itself, and keeps quiet while a timer, a game or a night's sound is running (busy.ts).
 * CrashScreen draws it around every app, so no app adds its own.
 */
export function UpdateNotice({ enabled }: { enabled?: boolean }) {
  const newer = useNewVersion({ enabled })
  const busy = useAnythingBusy()
  const [away, setAway] = useState(false)
  const [loading, setLoading] = useState(false)
  if (!newer || busy || away) return null
  const t = panelText(document.documentElement.lang.startsWith('ro') ? 'ro' : 'en')
  return (
    <div className={styles.update} role="status">
      <span>{t.newer}</span>
      <button type="button" disabled={loading} onClick={() => { setLoading(true); void reloadFresh() }}>{loading ? t.reloading : t.reload}</button>
      <button type="button" aria-label={t.notNow} title={t.notNow} onClick={() => setAway(true)}>×</button>
    </div>
  )
}
