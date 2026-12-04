// @vitest-environment happy-dom
import { afterEach, describe, it, expect } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { AppMark, hasMark } from './marks'

afterEach(cleanup)

// Marks are presentation, keyed by file: an app added to the registry without
// one must still render — as a monogram on the same plate — so drawing a mark
// never becomes a step in adding an app.
describe('AppMark', () => {
  it('draws an app\'s own mark as a decorative SVG', () => {
    expect(hasMark('inflow-react.html')).toBe(true)
    const { container } = render(<AppMark app={{ file: 'inflow-react.html', title: 'InFlow' }} />)
    const svg = container.querySelector('svg')
    expect(svg).toBeTruthy()
    expect(svg.getAttribute('aria-hidden')).toBe('true')
  })

  it('falls back to a monogram for an app with no mark, skipping a leading "The"', () => {
    expect(hasMark('brand-new-app.html')).toBe(false)
    const { container } = render(<AppMark app={{ file: 'brand-new-app.html', title: 'The Observatory' }} />)
    expect(container.querySelector('svg')).toBeNull()
    expect(container.textContent).toBe('O')
  })
})
