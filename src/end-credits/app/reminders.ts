import { useEffect } from 'react'
import { createIdbKv } from '../../shared/notify/idbKv'
import { registerPeriodicSync, unregisterPeriodicSync } from '../../shared/notify/periodicSync'
import { announced, type Coming } from '../lib/coming'
import { titleHash } from './nav'
import type { Item } from '../lib/view'

/**
 * A notification on the day an episode comes out (NOTIFICATIONS.md). The page writes down what is announced; the worker
 * (public/end-credits-sw.js) only compares days, so it works while the app is closed and asks nobody anything. It knows what was
 * known when the app was last open.
 */
export const REMINDERS = { dbName: 'end-credits-reminders', storeName: 'kv', keys: ['state', 'sent'] }
export const TAG = 'end-credits-upcoming'
const HALF_A_DAY = 12 * 60 * 60 * 1000
export interface ReminderState { on: boolean; soon: { id: string; day: string; title: string; ep: string; at: string }[] }

export const stateOf = (on: boolean, of: Coming[]): ReminderState => ({ on, soon: on ? of.map((c) => ({ id: `${c.t.id} ${c.keys[0]}`, day: c.day, title: c.t.title, ep: c.ep, at: titleHash(c.t.id) })) : [] })
/** Not waited for: where no worker is registered (vite dev) it never settles. */
export const wake = (on: boolean) => void (on ? registerPeriodicSync(TAG, HALF_A_DAY) : unregisterPeriodicSync(TAG))

/** Keeps the worker's copy in step with yours. The demo's episodes are never written there. */
export function useReminders({ items, today, on, mine }: { items: Item[]; today: string; on: boolean; /** Yours is on screen, and read. */ mine: boolean }) {
  useEffect(() => { if (mine) void createIdbKv(REMINDERS.dbName, REMINDERS.storeName).set('state', stateOf(on, announced(items, today))) }, [items, today, on, mine])
}
