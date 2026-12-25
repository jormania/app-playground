// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import { marginMark } from './MarginSection'

let look = 'stage'
vi.mock('../app/look', () => ({ useLook: () => look }))
const { MarginSection } = await import('./MarginSection')

describe('the margin mark', () => {
  it('counts each way the record pages ask', () => {
    expect(marginMark('arabic', 12)).toBe('12')
    expect(marginMark('roman', 4)).toBe('IV')
    expect(marginMark('letter', 'B')).toBe('B')
  })
  it('sets the mark in the margin on the stage, and leaves a classic page as it was', () => {
    look = 'stage'
    const a = render(<MarginSection numbering="roman" value={2} classic="plain"><p>body</p></MarginSection>)
    expect(a.container.querySelector('[data-numbering="roman"]')?.textContent).toContain('II')
    a.unmount()
    look = 'classic'
    const b = render(<MarginSection numbering="roman" value={2} classic="plain"><p>body</p></MarginSection>)
    expect(b.container.querySelector('section')?.className).toBe('plain')
    expect(b.container.textContent).toBe('body')
    b.unmount()
    const c = render(<MarginSection numbering="arabic" value={3} word="Week" always><p>body</p></MarginSection>)
    expect(c.container.textContent).toContain('Week3')
  })
})

describe('one margin for every page', () => {
  it('leaves the margin mark to MarginSection alone', async () => {
    const { readdirSync, readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const dirs = ['screens', 'components'].map((d) => join(__dirname, '..', d))
    const drawn = dirs.flatMap((d) => readdirSync(d)
      .filter((f) => f.endsWith('.tsx') && !f.includes('.test.') && f !== 'MarginSection.tsx')
      .filter((f) => /s\.weekMark|s\.weekNum/.test(readFileSync(join(d, f), 'utf8'))))
    expect(drawn).toEqual([])
  })
})
