import { describe, expect, it } from 'vitest'
import { APPS } from '../apps-registry.js'
import { appMarkHtml, hasMark, markMarkup, monogram } from './appMarks.js'

describe('appMarks', () => {
  it('every drawn mark is a static <g> group with no script or handlers', () => {
    // An app may ship without a mark (it gets a monogram), so no count is asserted.
    for (const a of APPS.filter((x) => hasMark(x.file))) {
      const m = markMarkup(a.file)
      expect(m).toMatch(/^<g[\s>]/)
      expect(m).not.toMatch(/<script|\son\w+=/i)
    }
  })

  it('returns no markup for an unknown file', () => {
    expect(hasMark('nope.html')).toBe(false)
    expect(markMarkup('nope.html')).toBe('')
  })

  it('monogram skips a leading "The" and upper-cases', () => {
    expect(monogram('The Long Listen')).toBe('L')
    expect(monogram('yoru')).toBe('Y')
    expect(monogram('')).toBe('?')
    expect(monogram(undefined)).toBe('?')
  })

  it('appMarkHtml renders an aria-hidden svg for a drawn mark', () => {
    const app = APPS.find((a) => hasMark(a.file))
    const html = appMarkHtml(app, 'mark')
    expect(html).toMatch(/^<svg class="mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">/)
    expect(html).toContain(markMarkup(app.file))
    expect(html.endsWith('</svg>')).toBe(true)
  })

  it('appMarkHtml falls back to an escaped monogram', () => {
    expect(appMarkHtml({ file: 'x.html', title: '<b>' }, 'm"x')).toBe('<b class="m&quot;x" data-monogram="">&lt;</b>')
    expect(appMarkHtml({ file: 'x.html', title: 'The Zoo' })).toContain('>Z</b>')
  })
})
