import { useMemo } from 'react'
import { undecided, weigh, type Weighed } from '../lib/arrivals'
import { room } from '../lib/room'
import { useNotes } from './state'

const NONE: string[] = []
/** What is in the music folder, against the player and the list as they are now. `dull`: found out by the sound test. */
export function useWeighed(dull: string[] = NONE): { rows: Weighed[]; free: number; open: Weighed[] } {
  const { newFiles, lib, settings } = useNotes()
  return useMemo(() => {
    const { rows, free } = weigh(newFiles?.arrivals ?? [], lib, room(lib, settings.cardGb).free, dull)
    return { rows, free, open: rows.filter(undecided) }
  }, [newFiles?.arrivals, lib, settings.cardGb, dull])
}
