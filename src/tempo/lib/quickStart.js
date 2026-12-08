import { cleanPresetConfig } from './modes'
import { loadModeConfig } from './storage'
import { loadActiveRoutine, playableSteps } from './routines'
import { buildCustomSegments } from './segments'

// What Begin on a practice's setup screen would run right now, from what is
// saved: the preset's last settings (or its defaults), or Custom's open
// routine. Null when there is nothing to run (Custom with no steps). The home
// screen's ▶ and summaries both use it, so they can never disagree.
export function plannedSegments(mode) {
  if (mode.isCustom) {
    const routine = loadActiveRoutine()
    if (!routine || routine.steps.length === 0) return null
    return buildCustomSegments({ steps: playableSteps(routine), repeat: routine.repeat })
  }
  return mode.build(cleanPresetConfig(mode, loadModeConfig(mode.id, null)))
}
