// Where the Spending page's rows come from: the shared request log on this device, the
// apps' own monthly ledgers, files brought from other devices, and the GitHub check.
import { putSpend, readSpend, thisDevice } from '../../shared/spendLog'
import { saveFile, dayStamp } from '../../shared/backup'
import { readJson, writeJson } from '../../shared/storage'
import { splitPageUsage } from '../../touch-grass/usage'
import { monthKey } from '../../shared/apiUsage'
import { LEDGERS } from './ledgers'
import { CHECKS_APP, rowsIn, total, undatedRows } from './spending'

/** Written by .github/workflows/ai-models.yml after each run, on a branch of its own so it never deploys. */
export const CHECKS_URL = 'https://raw.githubusercontent.com/jormania/app-playground/spend-log/checks.json'
export const GITHUB = 'github'
export const SPENDING_LAST = 'backup:last:spending'
const BUDGET = 'cabinet:spendingBudget'

const text = (v, max = 120) => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null)
const amount = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0

/** A request as it may be shown and summed, or null: files and the network are not trusted to be right. */
export function cleanRecord(r) {
  if (!r || typeof r !== 'object') return null
  const id = text(r.id), app = text(r.app), model = text(r.model), device = text(r.device)
  if (!id || !app || !model || !device || !amount(r.t) || r.t > 8.64e15) return null
  if (![r.input, r.output, r.cacheRead, r.cacheWrite, r.searches].every(amount)) return null
  if (r.dollars !== null && !amount(r.dollars)) return null
  return { id, t: r.t, app, job: text(r.job), model, input: r.input, output: r.output, cacheRead: r.cacheRead, cacheWrite: r.cacheWrite, searches: r.searches, dollars: r.dollars, device }
}

function cleanUndated(r) {
  if (!r || typeof r !== 'object') return null
  const app = text(r.app), device = text(r.device)
  if (!app || !device || !/^\d{4}-\d{2}$/.test(r.month) || !amount(r.requests) || !amount(r.dollars)) return null
  return { t: null, month: r.month, app, job: text(r.job), model: text(r.model), requests: r.requests, dollars: r.dollars, device }
}

/** Everything known on this device: `{ rows, devices, me }`. */
export async function loadSpending(ledgers = LEDGERS) {
  splitPageUsage()
  const me = thisDevice()
  const devices = { [me.id]: me.name, [GITHUB]: 'GitHub' }
  const records = []
  const others = []
  for (const [key, value] of await readSpend().catch(() => [])) {
    if (key.startsWith('device:')) devices[key.slice(7)] = text(value) ?? 'Another device'
    else if (key.startsWith('undated:')) others.push(...(Array.isArray(value) ? value : []).map(cleanUndated).filter(Boolean))
    else {
      const r = cleanRecord(value)
      if (r) records.push(r)
    }
  }
  return { me, devices, rows: [...records, ...undatedRows(ledgers, records, me.id), ...others.filter((r) => r.device !== me.id)] }
}

/**
 * This month's spending as the page counts it: every device whose record is here and the GitHub
 * check, not only this device's ledgers. The header's coins show it, so they agree with the page.
 */
export async function monthSpent() {
  const { rows } = await loadSpending()
  return total(rowsIn(rows, { kind: 'month', month: monthKey() })).dollars
}

/** Fetch what the GitHub check has spent and keep it. True if there was an answer; offline, the last copy stays. */
export async function fetchChecks(fetchImpl = fetch) {
  try {
    const res = await fetchImpl(CHECKS_URL, { cache: 'no-cache' })
    if (!res.ok) return false
    const list = await res.json()
    if (!Array.isArray(list)) return false
    const clean = list.map((r) => cleanRecord({ ...r, app: CHECKS_APP, device: GITHUB })).filter(Boolean)
    await putSpend(clean.map((r) => [r.id, r]))
    return true
  } catch {
    return false
  }
}

/** Every request of every device but GitHub's, as a backup file, or null when there is none. */
export async function spendingFile() {
  const { me, devices, rows } = await loadSpending()
  const own = rows.filter((r) => r.device !== GITHUB)
  if (own.length === 0) return null
  const { [GITHUB]: _github, ...names } = devices
  const exportedAt = new Date().toISOString()
  return { app: 'spending', version: 1, exportedAt, device: me, devices: names, requests: own.filter((r) => r.t !== null), undated: own.filter((r) => r.t === null) }
}

/** For the shared BackupPanel: a copy to keep, and the way one device's spending reaches another's. */
export function spendingSource(after = () => {}) {
  return {
    adds: true,
    last: () => readJson(SPENDING_LAST, null),
    save: async () => {
      const file = await spendingFile()
      if (!file) return 'empty'
      const r = await saveFile(`spending-backup-${dayStamp()}.json`, JSON.stringify(file), 'Spending backup')
      if (r !== 'cancelled') writeJson(SPENDING_LAST, file.exportedAt)
      return r
    },
    read: (raw) => {
      let file = null
      try { file = JSON.parse(raw) } catch { /* said below */ }
      if (file?.app !== 'spending' || !Array.isArray(file.requests) || !Array.isArray(file.undated)) return { ok: false, error: 'That file isn’t a Spending backup.' }
      if (file.version !== 1) return { ok: false, error: 'That backup was made by a newer Cabinet. Reload, then try again.' }
      const requests = file.requests.map(cleanRecord).filter((r) => r && r.device !== GITHUB)
      const undated = file.undated.map(cleanUndated).filter(Boolean)
      if (requests.length + undated.length < file.requests.length + file.undated.length) return { ok: false, error: 'That backup is damaged, so nothing was changed.' }
      return { ok: true, value: { requests, undated, devices: file.devices ?? {} }, from: text(file.exportedAt), detail: file.device?.id === thisDevice().id ? undefined : `It comes from another device (${text(file.device?.name) ?? 'unnamed'}), and is counted beside this one.` }
    },
    restore: async ({ requests, undated, devices }) => {
      const me = thisDevice().id
      const known = new Set((await readSpend()).map(([k]) => k))
      const pairs = requests.map((r) => [r.id, r])
      for (const [id, name] of Object.entries(devices)) if (id !== me && id !== GITHUB && text(id) && text(name)) pairs.push([`device:${id}`, name])
      // This device's own remainder is worked out from its ledgers; a copy would count it twice.
      const ids = new Set(undated.map((r) => r.device).filter((id) => id !== me))
      for (const id of ids) pairs.push([`undated:${id}`, undated.filter((r) => r.device === id)])
      await putSpend(pairs)
      const added = requests.filter((r) => !known.has(r.id)).length
      after()
      return { ok: true, message: `Added ${added} ${added === 1 ? 'request' : 'requests'}${added < requests.length ? `; ${requests.length - added} were already here` : ''}.` }
    },
  }
}

export function loadBudget() {
  const b = readJson(BUDGET, null)
  return amount(b) && b > 0 ? b : null
}
export const saveBudget = (b) => writeJson(BUDGET, b)
