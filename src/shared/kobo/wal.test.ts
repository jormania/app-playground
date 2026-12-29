import { describe, expect, it } from 'vitest'
import { openKobo, rowsOf } from './sqlite'
import { withWal } from './wal'

/** Two versions of one database, and the log that leads from the first to the second, as SQLite writes it. */
async function pair(): Promise<{ before: Uint8Array; after: Uint8Array }> {
  const db = await openKobo((await empty()))
  db.run('CREATE TABLE t (n); INSERT INTO t VALUES (1)')
  const before = db.export()
  db.run('INSERT INTO t VALUES (2)')
  const after = db.export()
  db.close()
  before[18] = before[19] = after[18] = after[19] = 2
  return { before, after }
}
async function empty() { const { loadSqlJs } = await import('./sqlite'); const db = new (await loadSqlJs()).Database(); db.run('CREATE TABLE x (a)'); const b = db.export(); db.close(); return b }
function logOf(after: Uint8Array, { commit = true, spoil = false } = {}): Uint8Array {
  const size = (after[16] << 8) | after[17]
  const pages = after.length / size
  const out = new Uint8Array(32 + pages * (24 + size))
  const v = new DataView(out.buffer)
  let [a, b] = [0, 0]
  const sum = (from: number, n: number) => { for (let i = from; i < from + n; i += 8) { a = (a + v.getUint32(i) + b) >>> 0; b = (b + v.getUint32(i + 4) + a) >>> 0 } }
  v.setUint32(0, 0x377f0683); v.setUint32(4, 3007000); v.setUint32(8, size); v.setUint32(16, 11); v.setUint32(20, 22)
  sum(0, 24); v.setUint32(24, a); v.setUint32(28, b)
  for (let p = 0; p < pages; p++) {
    const at = 32 + p * (24 + size)
    v.setUint32(at, p + 1); v.setUint32(at + 4, commit && p === pages - 1 ? pages : 0); v.setUint32(at + 8, 11); v.setUint32(at + 12, 22)
    out.set(after.subarray(p * size, (p + 1) * size), at + 24)
    sum(at, 8); sum(at + 24, size); v.setUint32(at + 16, a); v.setUint32(at + 20, b)
  }
  if (spoil) out[out.length - 1] ^= 1
  return out
}
const count = async (db: Uint8Array, wal?: Uint8Array) => { const d = await openKobo(db, wal); const n = rowsOf(d, 'SELECT n FROM t').length; d.close(); return n }

describe('the write-ahead log', () => {
  it('brings in what the main file doesn’t have yet', async () => {
    const { before, after } = await pair()
    expect(await count(before)).toBe(1)
    expect(await count(before, logOf(after))).toBe(2)
  })
  it('leaves out what was never finished, or came out wrong', async () => {
    const { before, after } = await pair()
    expect(await count(before, logOf(after, { commit: false }))).toBe(1)
    expect(await count(before, logOf(after, { spoil: true }))).toBe(1)
    expect(withWal(before, new Uint8Array(4000))).toBe(before)
    expect(withWal(before, new Uint8Array(0))).toBe(before)
  })
})
