// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Donut } from './Donut'

afterEach(cleanup)

// A phone sends "pointer enter" just before a tap: it used to select the slice, and the tap then let it go.
it('a tap on a slice reads it out, and a second tap lets it go', () => {
  const { container } = render(<Donut label="Income by client" caption="this month" parts={[{ id: 'a', name: 'Ana', value: 75 }, { id: 'b', name: 'Bia', value: 25 }]} />)
  const slice = container.querySelectorAll('svg g circle')[0]
  const centre = () => container.querySelector('[aria-live]')!.textContent
  fireEvent.pointerEnter(slice, { pointerType: 'touch' })
  fireEvent.click(slice)
  expect(centre()).toContain('75%')
  fireEvent.click(slice)
  expect(centre()).toContain('this month')
  expect(screen.getByText('Ana')).toBeTruthy()
})
