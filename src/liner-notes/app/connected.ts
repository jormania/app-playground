import type { KeyValueStore } from '../../shared/kvStore'
import { useDrive } from '../../shared/useDrive'
import { isThere } from '../lib/source'

/** Is the player connected? (src/shared/useDrive.ts) */
export const useConnected = (store: KeyValueStore, on: boolean, busy: boolean) => useDrive(store, 'handle:player', isThere, on, busy)
