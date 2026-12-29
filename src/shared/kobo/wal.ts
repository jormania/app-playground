/**
 * SQLite's write-ahead log, put back into the file it belongs to. A reader that is unplugged from its own
 * software in the middle of things leaves its newest pages in `KoboReader.sqlite-wal`, and `sql.js`, which is
 * given one file, would not see them: the last evening's reading would be missing, without a word.
 *
 * Only whole, committed transactions with a sound checksum are taken, as SQLite does.
 * The format: https://www.sqlite.org/fileformat2.html#the_write_ahead_log
 */
const HEADER = 32
const FRAME = 24

export function withWal(db: Uint8Array, wal: Uint8Array): Uint8Array {
  if (wal.length < HEADER + FRAME || db.length < 100) return db
  const v = new DataView(wal.buffer, wal.byteOffset, wal.byteLength)
  const magic = v.getUint32(0)
  if (magic !== 0x377f0682 && magic !== 0x377f0683) return db
  const little = magic === 0x377f0682
  const size = v.getUint32(8)
  const raw = (db[16] << 8) | db[17]
  if (size !== (raw === 1 ? 65536 : raw)) return db

  let [a, b] = [0, 0]
  const sum = (from: number, bytes: number) => {
    for (let i = from; i < from + bytes; i += 8) {
      a = (a + v.getUint32(i, little) + b) >>> 0
      b = (b + v.getUint32(i + 4, little) + a) >>> 0
    }
  }
  sum(0, 24)
  if (a !== v.getUint32(24) || b !== v.getUint32(28)) return db
  const [salt1, salt2] = [v.getUint32(16), v.getUint32(20)]

  const pages = new Map<number, number>()
  let open = new Map<number, number>()
  let count = 0
  for (let at = HEADER; at + FRAME + size <= wal.length; at += FRAME + size) {
    // Frames from before the log was last started over are still in the file, under other salts.
    if (v.getUint32(at + 8) !== salt1 || v.getUint32(at + 12) !== salt2) break
    sum(at, 8)
    sum(at + FRAME, size)
    if (a !== v.getUint32(at + 16) || b !== v.getUint32(at + 20)) break
    open.set(v.getUint32(at), at + FRAME)
    const committed = v.getUint32(at + 4)
    if (committed) { for (const [n, from] of open) pages.set(n, from); open = new Map(); count = committed }
  }
  if (!count) return db
  const out = new Uint8Array(count * size)
  out.set(db.subarray(0, Math.min(db.length, out.length)))
  for (const [n, from] of pages) if (n <= count) out.set(wal.subarray(from, from + size), (n - 1) * size)
  return out
}
