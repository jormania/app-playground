import { describe, expect, it } from 'vitest'
import { APPS, TAGS } from './apps-registry.js'

// The tag list is closed and small on purpose: a tag is only worth a chip in the
// filter row if it has a stated rule and narrows the grid to more than one app.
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
})
