import { useState } from 'react'
import { Button, Card, IconButton } from '../../ds'
import { MODES, DEFAULT_ORDER, reconcileOrder, cleanPresetConfig } from '../lib/modes'
import { sanitizeCustomRows } from '../lib/validate'
import { formatDuration, sumSeconds } from '../lib/duration'
import { loadModeConfig, loadOrder, saveOrder, loadLastOpened, recordOpened } from '../lib/storage'
import { formatRelativeTime } from '../lib/relativeTime'
import { useTheme } from '../lib/themeContext'
import { usePreferences } from '../lib/preferencesContext'
import { SettingsModal } from './SettingsModal'
import { TempoMark, IconReorder, IconArrowUp, IconArrowDown, IconGuide, IconSettings } from './icons'
import styles from './ModePicker.module.css'

export function ModePicker({ onSelect }) {
  const { resolved, cycle } = useTheme()
  const themeLabel = resolved === 'dark' ? 'Dark' : 'Light'
  const { preferences, updatePreferences } = usePreferences()
  const [order, setOrder] = useState(() => reconcileOrder(loadOrder(DEFAULT_ORDER)))
  const [editing, setEditing] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [lastOpened] = useState(() => loadLastOpened())

  function handleSelect(id) {
    recordOpened(id)
    onSelect(id)
  }

  function move(index, dir) {
    setOrder((prev) => {
      const target = index + dir
      if (target < 0 || target >= prev.length) return prev
      const next = [...prev]
      ;[next[index], next[target]] = [next[target], next[index]]
      saveOrder(next)
      return next
    })
  }

  // What Begin will run, with its total length first. Presets never opened
  // show their defaults, since that is exactly what their setup screen starts
  // from; Custom with no steps shows nothing.
  function summaryFor(mode) {
    if (mode.isCustom) {
      const steps = sanitizeCustomRows(loadModeConfig(mode.id, null), () => 'x')
      if (!steps.length) return null
      return `${formatDuration(sumSeconds(steps))} · ${mode.summarize(steps)}`
    }
    const config = cleanPresetConfig(mode, loadModeConfig(mode.id, null))
    return `${formatDuration(sumSeconds(mode.build(config)))} · ${mode.summarize(config)}`
  }

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <div className={styles.topActions}>
          <IconButton aria-label="Settings" title="Settings" onClick={() => setSettingsOpen(true)}>
            <IconSettings />
          </IconButton>
          <IconButton
            aria-label="Open the guide"
            title="Guide"
            onClick={() => {
              // Plain new-tab open (no window-features string): passing 'noopener'
              // as features makes desktop browsers treat this as a *popup* and
              // silently block it, so the guide never opened from the app on
              // desktop (mobile/PWA were unaffected). Sever opener ourselves
              // instead — same security intent, opens as a real tab.
              const w = window.open('/tempo-guide.html', '_blank')
              if (w) w.opener = null
            }}
          >
            <IconGuide />
          </IconButton>
          <IconButton
            selected={editing}
            aria-label={editing ? 'Done reordering' : 'Reorder timers'}
            title="Reorder"
            onClick={() => setEditing((e) => !e)}
          >
            <IconReorder />
          </IconButton>
          <IconButton
            aria-label={`Theme: ${themeLabel} (tap to switch)`}
            title={`Theme: ${themeLabel}`}
            onClick={cycle}
          >
            {resolved === 'dark' ? '☾' : '☀'}
          </IconButton>
        </div>
      </header>

      <div className={styles.heading}>
        <div className={styles.brand}>
          <TempoMark className={styles.mark} />
          <h1 className={styles.title}>Tempo</h1>
        </div>
        <p className={styles.subtitle}>Gentle timers for movement, focus, and breath.</p>
      </div>

      {editing && (
        <div className={styles.reorderBar}>
          <p className={styles.reorderHint}>Use the arrows to put your usual practice first.</p>
          <Button size="sm" onClick={() => setEditing(false)}>
            Done
          </Button>
        </div>
      )}

      <div className={styles.grid}>
        {order.map((id, index) => {
          const mode = MODES[id]
          if (!mode) return null
          const Icon = mode.Icon
          const Icon2 = mode.Icon2
          const summary = summaryFor(mode)
          const opened = lastOpened[id]
          const content = (
            <>
              <span className={styles.cardHead}>
                <span className={styles.iconWrap} data-mode={mode.id} aria-hidden>
                  <Icon />
                  {Icon2 && (
                    <>
                      <span className={styles.iconArrow}>→</span>
                      <Icon2 />
                    </>
                  )}
                </span>
                <span className={styles.cardTitle}>{mode.name}</span>
                {opened?.last && !editing && (
                  <span className={styles.lastOpened}>
                    <span className={styles.srOnly}>last opened </span>
                    {formatRelativeTime(opened.last)}
                  </span>
                )}
              </span>
              <span className={styles.cardBlurb}>{mode.tagline}</span>
              {summary && <span className={styles.lastUsed}>{summary}</span>}
            </>
          )

          if (editing) {
            return (
              <div key={id} className={styles.cardStatic}>
                {content}
                <div className={styles.reorder}>
                  <IconButton
                    size="sm"
                    aria-label={`Move ${mode.name} up`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <IconArrowUp />
                  </IconButton>
                  <IconButton
                    size="sm"
                    aria-label={`Move ${mode.name} down`}
                    disabled={index === order.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <IconArrowDown />
                  </IconButton>
                </div>
              </div>
            )
          }

          return (
            <Card key={id} className={styles.card} onClick={() => handleSelect(id)}>
              {content}
            </Card>
          )
        })}
      </div>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        preferences={preferences}
        onChange={updatePreferences}
      />
    </div>
  )
}
