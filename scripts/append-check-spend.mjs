// For .github/workflows/ai-models.yml: add this run's requests to checks.json, which
// the Cabinet's Spending page reads. Usage: append-check-spend.mjs <new.json> <checks.json>
//
// Requests are keyed by id, so a retried push never counts one twice. Two years are kept.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const KEEP_MS = 2 * 365 * 86_400_000

export function merge(old, fresh, now = Date.now()) {
  const byId = new Map([...(Array.isArray(old) ? old : []), ...fresh].map((r) => [r.id, r]))
  return [...byId.values()].filter((r) => now - r.t < KEEP_MS).sort((a, b) => a.t - b.t)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [from, to] = process.argv.slice(2)
  const old = existsSync(to) ? JSON.parse(readFileSync(to, 'utf8')) : []
  const all = merge(old, JSON.parse(readFileSync(from, 'utf8')))
  // One request a line, so the branch's history reads as additions.
  writeFileSync(to, `[\n${all.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`)
  console.log(`checks.json: ${all.length} requests`)
}
