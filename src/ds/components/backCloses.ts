import { createContext } from 'react'

/**
 * Inside `<BackCloses.Provider value>`, the phone's Back (and a mouse's back button) closes
 * the dialog on top instead of leaving the app: every `Modal`, and with it `ConfirmModal`,
 * `AlertModal` and `PromptModal`. Wrap an app's root in it once.
 *
 * Off unless asked for: an app that already calls `useBackToClose` for its own dialogs
 * (Silva, the Cabinet, Radar-B) would put two entries in the history for each one.
 */
export const BackCloses = createContext(false)
