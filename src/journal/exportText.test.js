import { describe, it, expect } from 'vitest'
import { buildMarkdown, buildJson, escapeMarkdownLine } from './exportText.js'

const J = [
  { id: 'p1', date: '2025-03-04', title: 'the swifts *again*', entry: 'Swifts at dusk.\n\n# not a heading\n- not a list\n1. not a number\n> not a quote', tags: ['birds'], people: ['Mara'], wordCount: 12, photo: { url: 'https://s3/x?sig=1', name: 'swifts.jpg' } },
  { id: 'pending-1', date: '2026-01-15', title: 'snow', entry: 'Snow on the bench.', tags: [], people: [], wordCount: 4, pending: true },
  { id: 'p2', date: '2024-11-01', title: '', entry: 'Fog swallowed the tram lines.', tags: [], people: [] },
]
const ON = new Date(2026, 11, 4, 12)

describe('Markdown export', () => {
  const md = buildMarkdown(J, ON)
  it('opens with a title and a count, newest delight first', () => {
    expect(md.startsWith('# Journal of Delights\n\nExported Friday, 4 December 2026 · 3 delights\n')).toBe(true)
    expect(md.indexOf('## snow')).toBeLessThan(md.indexOf('## the swifts'))
    expect(md.indexOf('## the swifts')).toBeLessThan(md.indexOf('## untitled'))
  })
  it('keeps the writing exactly as written, escaping only what Markdown would reinterpret', () => {
    expect(md).toContain('## the swifts \\*again\\*')
    expect(md).toContain('*Tuesday, 4 March 2025*')
    expect(md).toContain('Swifts at dusk.\n\n\\# not a heading\n\\- not a list\n\\1. not a number\n\\> not a quote')
  })
  it('lists people, tags and the photo by name, never its expiring link', () => {
    expect(md).toContain('People: Mara  \nTags: birds  \nPhoto: swifts.jpg (kept in the HTML export)')
    expect(md).not.toContain('s3/x')
    expect(md).toContain('Not yet synced to Notion when exported')
  })
  it('leaves ordinary lines alone', () => {
    for (const line of ['Just a sentence.', '#hashtag in the middle', '-dash with no space', '1999 was a year', '']) {
      expect(escapeMarkdownLine(line)).toBe(line)
    }
  })
})

describe('JSON export', () => {
  const data = JSON.parse(buildJson(J, ON))
  it('carries every field under plain names, newest first', () => {
    expect(data).toMatchObject({ app: 'Journal of Delights', format: 1, count: 3, exportedAt: ON.toISOString() })
    expect(data.entries.map(e => e.date)).toEqual(['2026-01-15', '2025-03-04', '2024-11-01'])
    expect(data.entries[1]).toEqual({
      date: '2025-03-04', title: 'the swifts *again*', entry: J[0].entry, tags: ['birds'], people: ['Mara'],
      wordCount: 12, photo: { name: 'swifts.jpg' }, notionId: 'p1',
    })
  })
  it('marks an unsynced delight and gives it no Notion id', () => {
    expect(data.entries[0]).toMatchObject({ notionId: null, unsynced: true })
    expect(data.entries[2].wordCount).toBeNull()
  })
  it('round-trips the text unchanged', () => {
    expect(data.entries.find(e => e.notionId === 'p1').entry).toBe(J[0].entry)
  })
})
