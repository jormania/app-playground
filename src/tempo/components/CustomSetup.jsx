import { useEffect, useRef, useState } from 'react'
import { Button, ConfirmModal, Field, NumberStepper, SegmentedControl } from '../../ds'
import {
  MAX_NAME,
  MAX_REPEAT,
  activeRoutineOf,
  blankStep,
  loadActiveRoutine,
  loadRoutines,
  newRoutine,
  persistRoutines,
  playableSteps,
  routinesLink,
} from '../lib/routines'
import { buildCustomSegments } from '../lib/segments'
import { shareLink, SHARE_MESSAGES } from '../lib/shareLink'
import { DurationPill } from './DurationPill'
import { RhythmLine } from './RhythmLine'
import { ModeCues } from './ModeCues'
import { sumSeconds } from '../lib/duration'
import { NOTICE_MS } from '../../shared/notice'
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

function routineName(r) {
  return r.name.trim() || 'Untitled'
}

function freshName(routines) {
  const names = new Set(routines.map((r) => r.name))
  let n = routines.length + 1
  while (names.has(`Routine ${n}`)) n += 1
  return `Routine ${n}`
}

function initialState() {
  const routines = loadRoutines()
  if (routines.length === 0) {
    const first = newRoutine('My routine')
    return { routines: [first], activeId: first.id }
  }
  return { routines, activeId: (loadActiveRoutine() ?? routines[0]).id }
}

export function CustomSetup({ onStart, onBack }) {
  const [{ routines, activeId }, setState] = useState(initialState)
  const routine = activeRoutineOf(routines, activeId)
  const rows = routine.steps
  // The last removed step, for a few seconds, so a mis-tap on ✕ costs nothing.
  const [removed, setRemoved] = useState(null)
  const undoTimerRef = useRef(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [shareNote, setShareNote] = useState(null)

  // Saved as it changes, not only on Begin, so Back never throws a routine away.
  useEffect(() => {
    persistRoutines(routines, activeId)
  }, [routines, activeId])

  useEffect(() => () => clearTimeout(undoTimerRef.current), [])

  const segments = buildCustomSegments({ steps: playableSteps(routine), repeat: routine.repeat })
  const totalDurationSeconds = sumSeconds(segments)

  function updateRoutine(patch) {
    setState((prev) => ({
      ...prev,
      routines: prev.routines.map((r) => (r.id === prev.activeId ? { ...r, ...patch } : r)),
    }))
  }

  function setRows(update) {
    setState((prev) => ({
      ...prev,
      routines: prev.routines.map((r) => (r.id === prev.activeId ? { ...r, steps: update(r.steps) } : r)),
    }))
  }

  function clearTransient() {
    clearTimeout(undoTimerRef.current)
    setRemoved(null)
    setShareNote(null)
  }

  function openRoutine(id) {
    clearTransient()
    setState((prev) => ({ ...prev, activeId: id }))
  }

  function addRoutine() {
    clearTransient()
    setState((prev) => {
      const r = newRoutine(freshName(prev.routines))
      return { routines: [...prev.routines, r], activeId: r.id }
    })
  }

  function deleteRoutine() {
    setConfirmDelete(false)
    clearTransient()
    setState((prev) => {
      const index = prev.routines.findIndex((r) => r.id === prev.activeId)
      const rest = prev.routines.filter((r) => r.id !== prev.activeId)
      if (rest.length === 0) {
        const fresh = newRoutine('My routine')
        return { routines: [fresh], activeId: fresh.id }
      }
      return { routines: rest, activeId: rest[Math.max(0, index - 1)].id }
    })
  }

  async function share() {
    const result = await shareLink(routinesLink([routine]), `Tempo · ${routineName(routine)}`)
    setShareNote(SHARE_MESSAGES[result])
  }

  function updateRow(id, patch) {
    setRows((steps) => steps.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  function setLength(row, value) {
    updateRow(row.id, { seconds: row.unit === 'min' ? value * 60 : value })
  }

  function setUnit(row, unit) {
    setRows((steps) => steps.map((r) => (r.id === row.id ? withUnit(r, unit) : r)))
  }

  function addRow() {
    setRemoved(null)
    setRows((steps) => [...steps, blankStep()])
  }

  function removeRow(index) {
    const row = rows[index]
    setRows((steps) => steps.filter((r) => r.id !== row.id))
    setRemoved({ row, index, name: stepName(row, index), routineId: routine.id })
    clearTimeout(undoTimerRef.current)
    undoTimerRef.current = setTimeout(() => setRemoved(null), NOTICE_MS.undo)
  }

  function undoRemove() {
    if (!removed || removed.routineId !== routine.id) return
    clearTimeout(undoTimerRef.current)
    setRows((steps) => {
      const next = [...steps]
      next.splice(Math.min(removed.index, next.length), 0, removed.row)
      return next
    })
    setRemoved(null)
  }

  function moveRow(index, direction) {
    setRows((steps) => {
      const target = index + direction
      if (target < 0 || target >= steps.length) return steps
      const next = [...steps]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  // Return on a phone keyboard, in a name field, means "done typing", not
  // "start the session": close the keyboard instead of submitting.
  function handleKeyDown(e) {
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type === 'text') {
      e.preventDefault()
      e.target.blur()
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (rows.length === 0) return
    onStart(segments)
  }

  return (
    <div className={styles.page}>
      <form className={styles.panel} onSubmit={handleSubmit} onKeyDown={handleKeyDown}>
        <div className={styles.header}>
          <h1 className={styles.title}>Custom</h1>
          <DurationPill seconds={totalDurationSeconds} className={styles.headerDuration} />
        </div>

        {segments.length > 0 && <RhythmLine segments={segments} className={styles.rhythm} />}

        <div className={rowStyles.routines} role="group" aria-label="Your routines">
          {routines.map((r) => (
            <button
              key={r.id}
              type="button"
              className={rowStyles.chip}
              aria-pressed={r.id === routine.id}
              onClick={() => openRoutine(r.id)}
            >
              {routineName(r)}
            </button>
          ))}
          <button type="button" className={`${rowStyles.chip} ${rowStyles.chipNew}`} onClick={addRoutine}>
            + New
          </button>
        </div>

        <Field
          label="Routine name"
          value={routine.name}
          maxLength={MAX_NAME}
          onChange={(e) => updateRoutine({ name: e.target.value })}
        />

        <p className={rowStyles.intro}>
          Your own steps, in order. The type only sets how the ring looks; every step is timed the same way.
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

        {removed && removed.routineId === routine.id && (
          <div className={rowStyles.undo} role="status">
            <span className={rowStyles.undoText}>Removed “{removed.name}”.</span>
            <Button type="button" variant="ghost" size="sm" onClick={undoRemove}>
              Undo
            </Button>
          </div>
        )}

        <Button type="button" variant="outline" className={styles.addStep} onClick={addRow}>
          + Add step
        </Button>

        <NumberStepper
          label="Play the whole routine"
          min={1}
          max={MAX_REPEAT}
          value={routine.repeat}
          onChange={(v) => updateRoutine({ repeat: v })}
        />
        <p className={rowStyles.hint}>
          {routine.repeat > 1
            ? `${routine.repeat} times through, back to back.`
            : 'Once through. Raise it to repeat the steps as rounds.'}
        </p>

        <ModeCues modeId="custom" />

        <div className={rowStyles.routineActions}>
          <Button type="button" variant="ghost" size="sm" onClick={share} disabled={rows.length === 0}>
            Share as a link
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}>
            Delete routine
          </Button>
        </div>
        {shareNote && (
          <p className={rowStyles.hint} role="status">
            {shareNote}
          </p>
        )}

        <div className={styles.actions}>
          <Button type="button" variant="ghost" className={styles.back} onClick={onBack}>
            Back
          </Button>
          <Button type="submit" className={styles.submit} disabled={rows.length === 0}>
            Begin
          </Button>
        </div>
      </form>

      <ConfirmModal
        isOpen={confirmDelete}
        title="Delete this routine?"
        message={`“${routineName(routine)}” and its ${rows.length === 1 ? 'step' : `${rows.length} steps`} will be removed from this device.`}
        confirmText="Delete"
        variant="danger"
        onConfirm={deleteRoutine}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  )
}
