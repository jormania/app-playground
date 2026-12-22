import { useEffect, useMemo, useState } from 'react'
import { Button, NumberStepper, SegmentedControl } from '../../ds'
import { loadModeConfig, saveModeConfig } from '../lib/storage'
import { cleanPresetConfig, isDefaultConfig } from '../lib/modes'
import { DurationPill } from './DurationPill'
import { RhythmLine } from './RhythmLine'
import { ModeCues } from './ModeCues'
import { sumSeconds } from '../lib/duration'
import styles from './Setup.module.css'

// One setup screen for every numeric preset (Rounds, Cycles, Sit–Walk, 4-7-8,
// Box). It renders the mode's declared `fields` as NumberSteppers, remembers the
// config per mode, and hands the built segments to the Player. The mode
// registry owns everything mode-specific; this component owns none of it.
export function PresetSetup({ mode, onStart, onBack }) {
  const [config, setConfig] = useState(() => cleanPresetConfig(mode, loadModeConfig(mode.id, null)))

  // Saved as it changes, not only on Begin, so Back never throws edits away.
  useEffect(() => {
    saveModeConfig(mode.id, config)
  }, [mode.id, config])

  // Live total and plan, from the same `build()` Begin will run, so what's
  // shown here always matches what the Player gets.
  const segments = useMemo(() => mode.build(config), [mode, config])
  const totalDurationSeconds = sumSeconds(segments)

  function set(key, value) {
    setConfig((prev) => cleanPresetConfig(mode, { ...prev, [key]: value }))
  }

  function handleSubmit(e) {
    e.preventDefault()
    onStart(segments)
  }

  return (
    <div className={styles.page}>
      <form className={styles.panel} onSubmit={handleSubmit}>
        <div className={styles.header}>
          <h1 className={styles.title}>{mode.name}</h1>
          <DurationPill seconds={totalDurationSeconds} className={styles.headerDuration} />
        </div>

        <div className={styles.session}>
          <RhythmLine segments={segments} className={styles.rhythm} />
          <p className={styles.planText} aria-live="polite">
            {mode.describe(config)}
          </p>
        </div>

        <p className={styles.lede}>{mode.blurb}</p>

        <div className={styles.fieldGrid}>
          {mode.fields
            .filter((f) => !f.options && (!f.showIf || f.showIf(config)))
            .map((f) => (
              <NumberStepper
                key={f.key}
                label={f.label}
                min={f.min}
                max={f.max}
                value={config[f.key]}
                onChange={(v) => set(f.key, v)}
              />
            ))}
        </div>

        {mode.fields
          .filter((f) => f.options)
          .map((f) => (
            <div key={f.key} className={styles.choice}>
              <p className={styles.choiceLabel}>{f.label}</p>
              <SegmentedControl
                size="sm"
                label={f.label}
                options={f.options.map((o) => ({ value: String(o.value), label: o.label }))}
                value={String(config[f.key])}
                onChange={(v) => set(f.key, Number(v))}
              />
            </div>
          ))}

        <ModeCues modeId={mode.id} />

        {!isDefaultConfig(mode, config) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={styles.reset}
            onClick={() => setConfig(cleanPresetConfig(mode, mode.defaults))}
          >
            Reset to defaults
          </Button>
        )}

        <div className={styles.actions}>
          <Button type="button" variant="ghost" className={styles.back} onClick={onBack}>
            Back
          </Button>
          <Button type="submit" className={styles.submit}>
            Begin
          </Button>
        </div>
      </form>
    </div>
  )
}
