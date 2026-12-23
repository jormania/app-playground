import { useBackToClose } from '../../shared/useBackToClose'

// One step of the browser's Back, for something that is on screen only while this
// is mounted. Returning false from onBack keeps it open.
export function BackLayer({ onBack }) {
  useBackToClose(true, onBack)
  return null
}
