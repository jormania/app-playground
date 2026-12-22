import { readJson, writeJson } from './storage'
import { PRICES, WEB_SEARCH_PRICE } from './models.js'
import { logRequest } from './spendLog'

/**
 * What an app's calls to Claude have cost on this device, from the `usage`
 * Anthropic returns with every response — so "where did the credit go?" has an
 * answer that isn't a guess. Kept per calendar month and model, and by what each
 * request was for, in localStorage under the app's own key. Estimated from the
 * list prices in models.js: the Console's figures are the bill. A request that
 * is cut off before its response arrives can't be counted.
 *
 * Every app that asks Claude has a ledger and shows it with ApiSpend.tsx, right under
 * its API key. Promoted from The Long Listen.
 */
export interface Tally {
  requests: number
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  searches: number
}

type Months = Record<string, Record<string, Tally>>

interface AnthropicUsage {
  input_tokens?: number
  output_tokens?: number
  cache_read_input_tokens?: number
  cache_creation_input_tokens?: number
  server_tool_use?: { web_search_requests?: number }
}

const empty = (): Tally => ({ requests: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, searches: 0 })

export function monthKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

type OpMonths = Record<string, Record<string, { requests: number; dollars: number }>>

/** What an app asks Claude for: a label a person reads, and the jobs under it. */
export interface UsageCategory { label: string; ops: string[] }

const keepTwelve = <T>(all: Record<string, T>) => Object.fromEntries(Object.keys(all).sort().slice(-12).map((k) => [k, all[k]]))

/** Estimated dollars for a tally on a model; null when the model has no price here. */
export function costOf(model: string, t: Tally): number | null {
  const p = (PRICES as Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }>)[model]
  if (!p) return null
  return (t.input * p.input + t.output * p.output + t.cacheRead * p.cacheRead + t.cacheWrite * p.cacheWrite) / 1_000_000
    + t.searches * WEB_SEARCH_PRICE
}

/** A model id as a person reads it: family and version, as in "Sonnet 5.5". */
export function modelLabel(model: string): string {
  const m = /^claude-([a-z]+)-(\d+(?:-\d+)*)/.exec(model)
  if (!m) return model
  return `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2].replace(/-/g, '.')}`
}

export interface MonthSummary {
  month: string
  requests: number
  dollars: number
  byModel: { model: string; requests: number; dollars: number | null }[]
  /** The same month by what it was for, dearest first. */
  byCategory: { label: string; requests: number; dollars: number }[]
  /**
   * What the month spent before requests were filed by job, so the categories and this add up to the total.
   * Null when there is none.
   */
  unsorted: { requests: number; dollars: number } | null
}

/** The calendar month before `month` ('2026-11' → '2026-10'). */
export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

/** '2026-10' → 'October 2026'. */
export function monthName(month: string, locale = 'en-GB'): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

/** One app's ledger. `key` is its localStorage key; jobs are filed beside it, under `${key}:ops`. `since` is the day it began to count (YYYY-MM-DD);
 *  `app` is its file in the registry, without ".html", as the Cabinet's Spending page knows it. */
export function createUsageLedger({ app, key, categories, other = 'Other', since }: { app: string; key: string; categories: UsageCategory[]; other?: string; since: string }) {
  const opsKey = `${key}:ops`

  function categoryOf(op: string): string {
    return categories.find((c) => c.ops.includes(op))?.label ?? other
  }

  /** Add one response's usage, and what it was for. Never throws: accounting must not break a job. */
  function recordUsage(model: string, usage: unknown, now = new Date(), op?: string): void {
    const u = (usage ?? {}) as AnthropicUsage
    const one: Tally = {
      requests: 1,
      input: u.input_tokens ?? 0,
      output: u.output_tokens ?? 0,
      cacheRead: u.cache_read_input_tokens ?? 0,
      cacheWrite: u.cache_creation_input_tokens ?? 0,
      searches: u.server_tool_use?.web_search_requests ?? 0,
    }
    const { requests: _one, ...tokens } = one
    logRequest({ t: now.getTime(), app, job: op ? categoryOf(op) : null, model, ...tokens, dollars: costOf(model, one) })
    const all = readJson<Months>(key, {})
    const month = (all[monthKey(now)] ??= {})
    const t = (month[model] ??= empty())
    for (const k of Object.keys(one) as (keyof Tally)[]) t[k] += one[k]
    // Keep the last twelve months.
    writeJson(key, keepTwelve(all))
    if (!op) return
    const ops = readJson<OpMonths>(opsKey, {})
    const o = ((ops[monthKey(now)] ??= {})[op] ??= { requests: 0, dollars: 0 })
    o.requests += 1
    o.dollars += costOf(model, one) ?? 0
    writeJson(opsKey, keepTwelve(ops))
  }

  /** Count a reply whose body the app has no other use for, such as a key test's. Never throws. */
  async function recordReply(model: string, res: Response, op: string): Promise<void> {
    try {
      recordUsage(model, ((await res.json()) as { usage?: unknown }).usage, new Date(), op)
    } catch { /* no body, nothing to count */ }
  }

  function usageSummary(month = monthKey()): MonthSummary {
    const all = readJson<Months>(key, {})
    const byModel = Object.entries(all[month] ?? {})
      .map(([model, t]) => ({ model, requests: t.requests, dollars: costOf(model, t) }))
      .sort((a, b) => (b.dollars ?? 0) - (a.dollars ?? 0))
    const requests = byModel.reduce((n, m) => n + m.requests, 0)
    const dollars = byModel.reduce((n, m) => n + (m.dollars ?? 0), 0)
    const grouped = new Map<string, { label: string; requests: number; dollars: number }>()
    for (const [op, o] of Object.entries(readJson<OpMonths>(opsKey, {})[month] ?? {})) {
      const label = categoryOf(op)
      const g = grouped.get(label) ?? { label, requests: 0, dollars: 0 }
      g.requests += o.requests
      g.dollars += o.dollars
      grouped.set(label, g)
    }
    const byCategory = [...grouped.values()].sort((a, b) => b.dollars - a.dollars)
    const left = requests - byCategory.reduce((n, c) => n + c.requests, 0)
    const unsorted = left > 0 ? { requests: left, dollars: Math.max(0, dollars - byCategory.reduce((n, c) => n + c.dollars, 0)) } : null
    return { month, requests, dollars, byModel, byCategory, unsorted }
  }

  /** The months with anything in them, newest first. */
  function usageMonths(): string[] {
    return Object.keys(readJson<Months>(key, {})).sort().reverse()
  }

  return { app, since, categoryOf, recordUsage, recordReply, usageSummary, usageMonths }
}

export type UsageLedger = ReturnType<typeof createUsageLedger>
