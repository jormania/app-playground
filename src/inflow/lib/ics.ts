/**
 * A calendar reminder for an expected payment's due date: one all-day event, as an .ics file the
 * phone or computer's own calendar opens (src/shared/ics.ts). Nothing is sent anywhere; the file is the whole of it.
 */
import { icsDays } from '../../shared/ics'
import type { IncomeRecord } from '../domain/types'
import { money } from './money'

export function reminderIcs(r: Pick<IncomeRecord, 'id' | 'description' | 'amount' | 'currency' | 'date' | 'notes'>, from: string | null, now = new Date()): string {
  const what = `${money(r.amount, r.currency)} due${from ? ` from ${from}` : ''}`
  return icsDays('//InFlow//Expected payment//EN', [{
    uid: `inflow-${r.id || 'new'}-${r.date.replace(/-/g, '')}@inflow`, day: r.date, title: `${what}: ${r.description}`,
    about: `Expected payment in InFlow. Mark it received when it arrives.${r.notes ? `\n${r.notes}` : ''}`, alert: what,
  }], now)
}
