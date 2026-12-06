import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { APPS, TAGS } from './apps-registry.js'

// The tag list is closed and small on purpose: a tag is only worth a chip in the
// filter row if it has a stated rule and narrows the grid to more than one app.
// The rules for assigning them are in CLAUDE.md, "App tags"; this checks shape,
// not truth.
describe('registry tags', () => {
  const names = Object.keys(TAGS)

  it('keeps the list to 15 or fewer, each with a written rule', () => {
    expect(names.length).toBeLessThanOrEqual(15)
    for (const n of names) {
      expect(n).toBe(n.toLowerCase().trim())
      expect(TAGS[n].length).toBeGreaterThan(20)
    }
  })

  it('tags every app only from the list, without repeats', () => {
    for (const app of APPS) {
      expect(app.tags?.length, `${app.file} has no tags`).toBeGreaterThan(0)
      expect(new Set(app.tags).size, `${app.file} repeats a tag`).toBe(app.tags.length)
      for (const t of app.tags) expect(names, `${app.file}: "${t}" is not in TAGS`).toContain(t)
    }
  })

  it('gives every app one to four tags, in TAGS order, at least one a purpose tag', () => {
    // Purpose tags come before `ai`; ai and notion say how an app works and
    // never stand alone. See CLAUDE.md, "App tags".
    const purpose = names.slice(0, names.indexOf('ai'))
    expect(purpose.length).toBeGreaterThan(0)
    for (const app of APPS) {
      expect(app.tags.length, `${app.file} has ${app.tags.length} tags`).toBeLessThanOrEqual(4)
      expect(app.tags.some((t) => purpose.includes(t)), `${app.file} needs a purpose tag`).toBe(true)
      const sorted = [...app.tags].sort((a, b) => names.indexOf(a) - names.indexOf(b))
      expect(app.tags, `${app.file}: list tags in TAGS order`).toEqual(sorted)
    }
  })

  it('uses every tag on at least two apps', () => {
    for (const n of names) {
      const n_apps = APPS.filter((a) => a.tags.includes(n)).length
      expect(n_apps, `"${n}" fits ${n_apps} app(s)`).toBeGreaterThanOrEqual(2)
    }
  })

  it('keeps implementation out of tags (the tech line says it)', () => {
    for (const app of APPS) {
      expect(app.tags).not.toContain('react')
      expect(app.tags).not.toContain('vite')
    }
  })

  it("keeps README's app table in step with the registry", () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
    const rows = new Map(
      [...readme.matchAll(/^\| \[.+?\]\(https:\/\/coneofcold\.vercel\.app\/([^)]+)\) \| ([^|]*) \|/gm)]
        .map(([, file, tags]) => [file, tags.trim()]),
    )
    for (const app of APPS.filter((a) => a.kind)) {
      expect(rows.get(app.file), `README has no row for ${app.file}`).toBeDefined()
      expect(rows.get(app.file), `README's tags for ${app.file}`).toBe(app.tags.join(' · '))
    }
  })
})
