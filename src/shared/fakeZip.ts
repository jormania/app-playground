import { deflateRawSync } from 'node:zlib'

/** For tests: a zip of these files, packed as a book's is. */
export function zip(files: Record<string, string | Uint8Array>, name = 'book.epub'): File {
  const [parts, dir]: [Buffer[], Buffer[]] = [[], []]
  let at = 0
  for (const [path, body] of Object.entries(files)) {
    const raw = Buffer.from(body as Uint8Array)
    const [stored, n] = [path === 'mimetype', Buffer.from(path)]
    const data = stored ? raw : deflateRawSync(raw)
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(stored ? 0 : 8, 8); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(n.length, 26)
    const c = Buffer.alloc(46)
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(stored ? 0 : 8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42)
    parts.push(head, n, data); dir.push(c, n)
    at += 30 + n.length + data.length
  }
  const list = Buffer.concat(dir)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(at, 16)
  return new File([Buffer.concat([...parts, list, end])], name)
}
