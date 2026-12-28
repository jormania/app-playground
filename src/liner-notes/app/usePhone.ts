import { useSyncExternalStore } from 'react'

/** A phone: a narrow screen under a finger. The player isn't plugged into it, so what it is for there is looking things up. */
const query = () => (typeof matchMedia === 'function' ? matchMedia('(pointer: coarse) and (max-width: 640px)') : null)
export const usePhone = (): boolean => useSyncExternalStore(
  (on) => { const q = query(); q?.addEventListener?.('change', on); return () => q?.removeEventListener?.('change', on) },
  () => !!query()?.matches,
  () => false,
)
