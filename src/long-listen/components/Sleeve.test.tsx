// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { Sleeve } from './Sleeve'

describe('the sleeve of a whole album (28 December 2026)', () => {
  it('is marked, so its year and label stay beside the cover while it plays', () => {
    const { container } = render(<Sleeve albumName="NEU!" label="NEU!" corner={null} credits={null} facts="1972 · Brain" albumWork />)
    expect(container.firstElementChild?.className).toMatch(/sleeveWhole/)
    expect(container.textContent).toContain('1972 · Brain')
  })

  it('is not marked for a work in its recording', () => {
    const { container } = render(<Sleeve albumName="La mer" label="The recording" corner={null} credits={null} facts="1992 · DG" />)
    expect(container.firstElementChild?.className).not.toMatch(/sleeveWhole/)
  })
})
