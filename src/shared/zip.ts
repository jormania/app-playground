/**
 * Reading a zip in the browser, with nothing to download for it. A zip says at its end where everything is, so only the
 * pieces that are asked for are read. Marginalia opens its books with it, and End Credits the export from Trakt.
 */
export interface Entry { name: string; method: number; packed: number; size: number; at: number }

/** What is in a zip, by name: as it is written, or else without its capitals and with its accents in one form. A zip made on another system can spell a name its own way. */
class Names extends Map<string, Entry> {
  private plain = new Map<string, string>()
  private static of = (n: string) => n.normalize('NFC').toLowerCase()
  set(name: string, e: Entry) { this.plain.set(Names.of(name), name); return super.set(name, e) }
  get(name: string) { return super.get(name) ?? super.get(this.plain.get(Names.of(name)) ?? '') }
  has(name: string) { return super.has(name) || this.plain.has(Names.of(name)) }
}
const bytesOf = async (f: Blob, from: number, to: number) => new Uint8Array(await f.slice(from, to).arrayBuffer())
/** The list at the end of a zip. Null where it isn't one, or is of the kind over 4 GB. */
export async function zipOf(file: Blob): Promise<Map<string, Entry> | null> {
  const tail = await bytesOf(file, Math.max(0, file.size - 65_558), file.size)
  let e = -1
  for (let i = tail.length - 22; i >= 0; i--) if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 5 && tail[i + 3] === 6) { e = i; break }
  if (e < 0) return null
  const v = new DataView(tail.buffer)
  const [size, at] = [v.getUint32(e + 12, true), v.getUint32(e + 16, true)]
  if (at === 0xffffffff || at + size > file.size || size > 40_000_000) return null
  const dir = await bytesOf(file, at, at + size)
  const d = new DataView(dir.buffer)
  const out = new Names()
  for (let i = 0; i + 46 <= dir.length && d.getUint32(i, true) === 0x02014b50;) {
    const [n, x, c] = [d.getUint16(i + 28, true), d.getUint16(i + 30, true), d.getUint16(i + 32, true)]
    const name = new TextDecoder().decode(dir.subarray(i + 46, i + 46 + n))
    if (!name.endsWith('/')) out.set(name, { name, method: d.getUint16(i + 10, true), packed: d.getUint32(i + 20, true), size: d.getUint32(i + 24, true), at: d.getUint32(i + 42, true) })
    i += 46 + n + x + c
  }
  return out
}
/** One file out of it, unpacked. Null where it can't be. */
export async function unzip(file: Blob, e: Entry): Promise<Uint8Array | null> {
  const head = new DataView((await bytesOf(file, e.at, e.at + 30)).buffer)
  if (head.byteLength < 30 || head.getUint32(0, true) !== 0x04034b50) return null
  const from = e.at + 30 + head.getUint16(26, true) + head.getUint16(28, true)
  const raw = file.slice(from, from + e.packed)
  if (e.method === 0) return new Uint8Array(await raw.arrayBuffer())
  if (e.method !== 8) return null
  try { return new Uint8Array(await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) } catch { return null }
}
