/**
 * How the app talks: the rules are in MARGINALIA.md, "How it talks". This holds what a test can hold, in every text on
 * the screens and in the guide. Whether a sentence sounds like somebody talking still takes a person reading it aloud.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const ROOT = join(process.cwd(), 'src/marginalia')
/** Column names in Notion and the example's quotations aren't the app talking. */
const NOT_TALK = /\.test\.|fixtures|[\\/]data[\\/]|schema\.ts$|fake/
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]))

interface Said { where: string; words: string }
/** What a file can put on the screen: the text between tags, and strings that read like words rather than code. */
function saidIn(file: string): Said[] {
  const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const out: Said[] = []
  const add = (n: ts.Node, words: string) => { if (/^[A-ZÀ-Þ“…]/.test(words) && /[a-z]{2}/.test(words) && !/^[A-Z]{3,} |=>|[{}]/.test(words)) out.push({ where: `${relative(ROOT, file)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`, words }) }
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n)) return
    if (ts.isJsxText(n)) { const words = n.text.replace(/\s+/g, ' ').trim(); if (/[a-z]{2}/i.test(words)) out.push({ where: `${relative(ROOT, file)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`, words }) }
    else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) add(n, n.text)
    else if (ts.isTemplateExpression(n)) add(n, n.head.text + n.templateSpans.map((s) => `…${s.literal.text}`).join(''))
    ts.forEachChild(n, visit)
  }
  visit(sf)
  return out
}
const guide = (): Said[] => [...readFileSync(join(process.cwd(), 'public/marginalia-guide.html'), 'utf8').replace(/<(head|style|script)[\s\S]*?<\/\1>/g, '').matchAll(/<(p|li|dt|dd|h1|h2|h3)\b[^>]*>([\s\S]*?)<\/\1>/g)]
  .map((m) => ({ where: 'the guide', words: m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim() }))
const app = files(ROOT).filter((f) => /\.tsx?$/.test(f) && !NOT_TALK.test(f)).flatMap(saidIn)
const all = [...app, ...guide()]
const having = (bad: RegExp) => all.filter((x) => bad.test(x.words)).map((x) => `${x.where}  ${x.words}`)

describe('how Marginalia talks', () => {
  it('has something to go through', () => { expect(app.length).toBeGreaterThan(300); expect(guide().length).toBeGreaterThan(40) })
  it('says it as people do: isn’t, can’t, you’ll', () => {
    expect(having(/\b(cannot|can not|do not|does not|did not|is not|are not|was not|were not|will not|has not|have not|could not|you will|you have not)\b/i)).toEqual([])
  })
  it('has no machine talk, and doesn’t shout', () => {
    expect(having(/\b(please|success\w*|invalid|error|failed|oops|unable to|click|retrieve\w*|processing|filed under|in order to)\b/i)).toEqual([])
    expect(having(/!(\s|$)/)).toEqual([])
  })
  it('uses full stops and not semicolons, and typographic quotes and dots', () => {
    expect(having(/;(\s|$)/)).toEqual([])
    expect(having(/[a-z]'[a-z]|\.\.\./i)).toEqual([])
  })
  it('keeps to one name for each thing', () => {
    // On the left what it was once called too: form, your pile, books to find, Edit details, Next, reread.
    expect(having(/\bnext pile\b|\bset it right\b|\bwhat next\b|\bwhen written\b|\bcome across again\b|\bcome back to these\b|\bto find list\b|\btypes? and genres?\b|\brevisit\b/i)).toEqual([])
    // The red pencil is how the design is thought of. On the screen it's a passage, a highlight or a note (the owner, 2026-12-30: "what's the pencil?").
    expect(having(/\bpencils?\b|\bmarks\b/i)).toEqual([])
    expect(app.filter((x) => /^(screens|components)/.test(x.where) && /^types?$/i.test(x.words)).map((x) => x.where)).toEqual([])
  })
  it('keeps a sentence short enough to say in one breath', () => {
    const long = all.flatMap((x) => x.words.split(/(?<=[.?:])\s+/).filter((s) => s.split(/\s+/).length > 30).map((s) => `${x.where}  ${s}`))
    expect(long).toEqual([])
  })
})
