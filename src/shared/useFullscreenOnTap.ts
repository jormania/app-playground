import { useEffect } from 'react'
import { fullscreenOnTap, leaveFullscreen } from './fullscreen'

/**
 * The React side of `fullscreenOnTap()` for an app that offers it as a setting:
 * while `on`, each tap that finds the page out of full screen puts it back; when
 * it turns off, the page leaves full screen at once. The tap that flips the
 * setting on happens before this listener exists, so the setting's own handler
 * calls `enterFullscreen()` to use it.
 */
export function useFullscreenOnTap(on: boolean): void {
  useEffect(() => {
    if (!on) {
      leaveFullscreen()
      return undefined
    }
    return fullscreenOnTap()
  }, [on])
}
