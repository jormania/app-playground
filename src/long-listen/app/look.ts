import { useServices } from './services'
import type { Look } from './settings'

/**
 * The look the app is drawn in (Settings → Look, 25 December 2026): the stage, or the classic programme.
 * The styles switch on `html[data-look]` (styles/editorial.module.css, "The stage look"); this is for the few
 * pieces only the stage draws at all (components/ScoreMark.tsx, the week's figures on its plate).
 */
export function useLook(): Look {
  return useServices().settings.look
}
