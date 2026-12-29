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
const page = (words: number) => `<html><head><title>not counted</title></head><body><p>${'word '.repeat(words)}</p></body></html>`
/** Three chapters of 100, 300 and 600 words. */
export const book = (more: Record<string, string> = {}) => zip({
  mimetype: 'application/epub+zip',
  'META-INF/container.xml': '<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>',
  'OEBPS/content.opf': `<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>Walden</dc:title><dc:subject>Essays</dc:subject><dc:subject>Nature</dc:subject><dc:date>2004-01-01</dc:date><dc:language>en</dc:language><dc:identifier>urn:isbn:9780691096124</dc:identifier><meta name="cover" content="pic"/></metadata>
    <manifest><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="pic" href="cover.png" media-type="image/png"/><item id="a" href="c1.xhtml" media-type="application/xhtml+xml"/><item id="b" href="c2.xhtml" media-type="application/xhtml+xml"/><item id="c" href="c3.xhtml" media-type="application/xhtml+xml"/></manifest>
    <spine toc="ncx"><itemref idref="a"/><itemref idref="b"/><itemref idref="c"/></spine></package>`,
  'OEBPS/toc.ncx': `<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap>${[['Economy', 1], ['Reading', 2], ['Spring', 3]].map(([t, n]) => `<navPoint><navLabel><text>${t}</text></navLabel><content src="c${n}.xhtml#top"/></navPoint>`).join('')}</navMap></ncx>`,
  'OEBPS/cover.png': '\u0089PNG', 'OEBPS/c1.xhtml': page(100), 'OEBPS/c2.xhtml': page(300), 'OEBPS/c3.xhtml': page(600), ...more,
})
