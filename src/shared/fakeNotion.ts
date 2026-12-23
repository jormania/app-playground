import type { Call, Files, NotionCall } from './notionFiles'

/** For tests: a Notion that remembers. Pages, databases, blocks and files, as The Long Listen's notebook and the copies (notionCopy.ts) use them. */
export function fakeNotion() {
  let n = 0
  let clock = Date.parse('2026-12-23T10:00:00Z')
  const blocks = new Map<string, Record<string, any>[]>([['NB', []]])
  const rows = new Map<string, { id: string; edited: string }[]>()
  const uploads = new Map<string, ArrayBuffer>()
  const writes: Call[] = []
  const now = () => new Date(clock).toISOString()
  const drop = (id: string) => { for (const [k, list] of blocks) blocks.set(k, list.filter((b) => b.id !== id)); for (const [k, list] of rows) rows.set(k, list.filter((r) => r.id !== id)) }
  const add = (parent: string, children: any[]) => children.map((c) => {
    const b = { ...c, id: `b${++n}`, created_time: now() }
    if (c.type === 'file') b.file = { type: 'file', caption: c.file.caption, file: { url: `https://files/${c.file.file_upload.id}` } }
    blocks.set(parent, [...(blocks.get(parent) ?? []), b])
    return b
  })
  const call = (async (c: Call) => {
    const [kind, id = '', rest] = c.path.split('?')[0]!.split('/')
    const body = c.body as any
    if (c.method === 'GET') return rest === 'children' ? { results: blocks.get(id) ?? [] } : { id, last_edited_time: now() }
    if (rest === 'query') {
      const after = body?.filter?.last_edited_time?.after
      return { results: (rows.get(id) ?? []).filter((r) => !after || r.edited > after) }
    }
    writes.push(c)
    if (kind === 'databases') { const nid = `d${++n}`; add(body.parent.page_id, [{ type: 'child_database', child_database: { title: body.title[0].text.content } }]).forEach((b) => { b.id = nid }); rows.set(nid, []); return { id: nid } }
    if (c.method === 'POST') {
      const nid = `p${++n}`
      if (body.parent.database_id) rows.get(body.parent.database_id)!.push({ id: nid, edited: now() })
      else { add(body.parent.page_id, [{ type: 'child_page', child_page: { title: body.properties.title.title[0].text.content } }]).forEach((b) => { b.id = nid }) }
      blocks.set(nid, []); if (body.children) add(nid, body.children)
      return { id: nid }
    }
    if (rest === 'children') return { results: add(id, body.children) }
    if (body?.archived) { drop(id); return { id } }
    for (const list of rows.values()) for (const r of list) if (r.id === id) r.edited = now()
    return { id }
  }) as unknown as NotionCall
  const files: Files = {
    send: async (blob) => { const id = `u${++n}`; uploads.set(id, await blob.arrayBuffer()); return id },
    append: async (page, children) => add(page, children).at(-1) as any,
    read: async (url) => uploads.get(url.replace('https://files/', ''))!,
  }
  return {
    call, files, writes, uploads, blocks, rows,
    tick: (minutes = 5) => { clock += minutes * 60_000 },
    copies: (notebook = 'NB') => (blocks.get(blocks.get(notebook)?.find((b) => b.child_page?.title === 'Backup')?.id) ?? []).filter((b) => b.type === 'file'),
    rowCount: () => [...rows.values()].reduce((a, r) => a + r.length, 0),
    drop,
  }
}
