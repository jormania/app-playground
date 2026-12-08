import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Field, NumberStepper, SegmentedControl } from '../../ds'
import { loadModeConfig, saveModeConfig } from '../lib/storage'
import { sanitizeCustomRows } from '../lib/validate'
import { DurationPill } from './DurationPill'
import { sumSeconds } from '../lib/duration'
import styles from './Setup.module.css'
import rowStyles from './CustomSetup.module.css'

const KIND_OPTIONS = [
  { value: 'prepare', label: 'Prepare' },
  { value: 'active', label: 'Active' },
  { value: 'rest', label: 'Rest' },
  { value: 'inhale', label: 'Breathe' },
]

const UNIT_OPTIONS = [
  { value: 'sec', label: 'sec' },
  { value: 'min', label: 'min' },
]

// Per-unit bounds. `seconds` stays the one stored length either way; `unit`
// (absent = seconds, as every row saved before it existed) only decides how
// the stepper shows and edits it.
const MAX_SECONDS = 3599
const MAX_MINUTES = 180

const UNDO_MS = 6000

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function blankRow() {
  return { id: newId(), label: '', seconds: 30, kind: 'active' }
}

function displayValue(row) {
  return row.unit === 'min' ? Math.max(1, Math.round(row.seconds / 60)) : row.seconds
}

function withUnit(row, unit) {
  if (unit === 'min') {
    const minutes = Math.min(MAX_MINUTES, Math.max(1, Math.round(row.seconds / 60)))
    return { ...row, unit: 'min', seconds: minutes * 60 }
  }
  const { unit: _drop, ...rest } = row
  return { ...rest, seconds: Math.min(MAX_SECONDS, row.seconds) }
}

function stepName(row, index) {
  return row.label.trim() || `Step ${index + 1}`
}

export function CustomSetup({ onStart, onBack }) {
  const [rows, setRows] = useState(() => {
    const saved = sanitizeCustomRows(loadModeConfig('custom', null), newId)
    return saved.length ? saved : [blankRow()]
  })
  // The last removed step, for a few seconds, so a mis-tap on ✕ costs nothing.
  const [removed, setRemoved] = useState(null)
  const undoTimerRef = useRef(null)

  // Saved as it changes, not only on Begin, so Back never throws a sequence away.
  useEffect(() => {
    saveModeConfig('custom', rows)
  }, [rows])

  useEffect(() => () => clearTimeout(undoTimerRef.current), [])

  const totalDurationSeconds = useMemo(() => sumSeconds(rows), [rows])

  function updateRow(id, patch) {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  function setLength(row, value) {
    updateRow(row.id, { seconds: row.unit === 'min' ? value * 60 : value })
  }

  function setUnit(row, unit) {
    setRows((prev) => prev.map((r) => (r.id === row.id ? withUnit(r, unit) : r)))
  }

  function addRow() {
    setRemoved(null)
    setRows((prev) => [...prev, blankRow()])
  }

  function removeRow(index) {
    const row = rows[index]
    setRows((prev) => prev.filter((r) => r.id !== row.id))
    setRemoved({ row, index, name: stepName(row, index) })
    clearTimeout(undoTimerRef.current)
    undoTimerRef.current = setTimeout(() => setRemoved(null), UNDO_MS)
  }

  function undoRemove() {
    if (!removed) return
    clearTimeout(undoTimerRef.current)
    setRows((prev) => {
      const next = [...prev]
      next.splice(Math.min(removed.index, next.length), 0, removed.row)
      return next
    })
    setRemoved(null)
  }

  function moveRow(index, direction) {
    setRows((prev) => {
      const target = index + direction
      if (target < 0 || target >= prev.length) return prev
      const next = [...prev]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (rows.length === 0) return
    const cleaned = rows.map((row, index) => ({
      id: row.id,
      label: stepName(row, index),
      seconds: Math.max(1, Number(row.seconds) || 0),
      kind: row.kind,
    }))
    onStart(cleaned)
  }

  return (
    <div className={styles.page}>
      <form className={styles.panel} onSubmit={handleSubmit}>
        <div className={styles.header}>
          <h1 className={styles.title}>Custom</h1>
          <DurationPill seconds={totalDurationSeconds} className={styles.headerDuration} />
        </div>

        <p className={rowStyles.intro}>
          Your own steps, in order. The type only sets the ring’s colour; every step is timed the same way.
        </p>

        {rows.length === 0 ? (
          <p className={rowStyles.empty}>No steps yet. Add one to begin.</p>
        ) : (
          <ol className={rowStyles.rows}>
            {rows.map((row, index) => {
              const name = stepName(row, index)
              const isMin = row.unit === 'min'
              return (
                <li key={row.id} className={rowStyles.row}>
                  <div className={rowStyles.nameLine}>
                    <div className={rowStyles.labelField}>
                      <Field
                        label={`Step ${index + 1}`}
                        placeholder="Name (optional)"
                        value={row.label}
                        onChange={(e) => updateRow(row.id, { label: e.target.value })}
                      />
                    </div>
                    <div className={rowStyles.rowActions}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Move ${name} up`}
                        disabled={index === 0}
                        onClick={() => moveRow(index, -1)}
                      >
                        ↑
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Move ${name} down`}
                        disabled={index === rows.length - 1}
                        onClick={() => moveRow(index, 1)}
                      >
                        ↓
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${name}`}
                        onClick={() => removeRow(index)}
                      >
                        ✕
                      </Button>
                    </div>
                  </div>
                  <div className={rowStyles.lengthLine}>
                    <NumberStepper
                      label={isMin ? 'Minutes' : 'Seconds'}
                      min={1}
                      max={isMin ? MAX_MINUTES : MAX_SECONDS}
                      value={displayValue(row)}
                      onChange={(v) => setLength(row, v)}
                    />
                    <SegmentedControl
                      size="sm"
                      className={rowStyles.unit}
                      label={`Unit for ${name}`}
                      options={UNIT_OPTIONS}
                      value={isMin ? 'min' : 'sec'}
                      onChange={(u) => setUnit(row, u)}
                    />
                  </div>
                  <SegmentedControl
                    size="sm"
                    wrap
                    label={`Type of ${name}`}
                    options={KIND_OPTIONS}
                    value={row.kind}
                    onChange={(kind) => updateRow(row.id, { kind })}
                  />
                </li>
              )
            })}
          </ol>
        )}

        {removed && (
          <div className={rowStyles.undo} role="status">
            <span className={rowStyles.undoText}>Removed “{removed.name}”.</span>
            <Button type="button" variant="ghost" size="sm" onClick={undoRemove}>
              Undo
            </Button>
          </div>
        )}

        <Button type="button" variant="secondary" className={styles.addStep} onClick={addRow}>
          + Add step
        </Button>

        <div className={styles.actions}>
          <Button type="button" variant="secondary" className={styles.back} onClick={onBack}>
            Back
          </Button>
          <Button type="submit" className={styles.submit} disabled={rows.length === 0}>
            Begin
          </Button>
        </div>
      </form>
    </div>
  )
}
