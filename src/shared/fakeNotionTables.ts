import type { TableLink as Link } from './notionTables'

/** For tests: a Notion of databases on a page, which remembers what it was given and refuses what the real one would. */
export function fakeTables(page = 'page') {
  let n = 0
  const dbs = new Map<string, { title: string; properties: Record<string, any>; description: any[]; rows: any[] }>()
  const covers = new Map<string, Blob>()
  const calls: string[] = []
  /** Rows its index doesn't have yet: a query leaves them out, asked for by id they are there. */
  const behind = new Set<string>()
  let refuse: ((path: string, body: any) => number | null) | null = null
  const link: Link = {
    page,
    attach: async (row, blob) => { covers.set(row, blob); for (const d of dbs.values()) for (const r of d.rows) if (r.id === row) r.properties.Cover = { files: [{ file: { url: `https://f/${row}` } }] } },
    call: (async ({ path, method, body }: any) => {
      calls.push(`${method} ${path.split('?')[0]}`)
      const no = refuse?.(path, body)
      if (no) throw Object.assign(new Error('Notion said no'), { status: no })
      const [kind, id, rest] = path.split('?')[0].split('/')
      if (kind === 'blocks') return { results: [...dbs].map(([i, d]) => ({ id: i, type: 'child_database', child_database: { title: d.title } })) }
      const typed = (p: any) => Object.fromEntries(Object.entries(p).map(([k, v]: any) => [k, { type: Object.keys(v)[0], ...v }]))
      if (kind === 'databases' && method === 'POST' && !rest) { const i = `db${++n}`; dbs.set(i, { title: body.title[0].text.content, properties: typed(body.properties), description: [], rows: [] }); return { id: i } }
      if (kind === 'databases' && method === 'GET') return dbs.get(id)
      if (kind === 'databases' && method === 'PATCH') { const d = dbs.get(id)!; const given: Record<string, any> = { ...body.properties }
        // Only a name: the column keeps what is in it, under that one.
        for (const [k, v] of Object.entries(given)) if (v && Object.keys(v).join() === 'name') { d.properties[v.name] = d.properties[k]; delete d.properties[k]; for (const r of d.rows) if (k in r.properties) { r.properties[v.name] = r.properties[k]; delete r.properties[k] } delete given[k] }
        Object.assign(d.properties, typed(given)); if (body.description) d.description = body.description.map((x: any) => ({ plain_text: x.text.content })); return {} }
      if (rest === 'query') { const from = Number(body.start_cursor ?? 0); const all = dbs.get(id)!.rows.filter((r) => !behind.has(r.id)); return { results: structuredClone(all.slice(from, from + 100)), has_more: all.length > from + 100, next_cursor: String(from + 100) } }
      const known = (d: any, p: any) => { for (const k of Object.keys(p)) if (!d.properties[k]) throw Object.assign(new Error(`${k} is not a property that exists.`), { status: 400 }) }
      if (method === 'POST') { const d = dbs.get(body.parent.database_id)!; known(d, body.properties); const row = { id: `row${++n}`, properties: structuredClone(body.properties) }; d.rows.push(row); return row }
      for (const d of dbs.values()) for (const r of d.rows) if (r.id === id) { if (method === 'GET') return structuredClone(r); if (body.archived) d.rows.splice(d.rows.indexOf(r), 1); else { known(d, body.properties); Object.assign(r.properties, structuredClone(body.properties)) } return r }
      throw Object.assign(new Error('Could not find page'), { status: 404 })
    }) as Link['call'],
  }
  return { link, dbs, covers, calls, behind, refuseWhen: (f: typeof refuse) => { refuse = f }, rows: (w: RegExp) => [...dbs.values()].find((d) => w.test(d.title))!.rows }
}
