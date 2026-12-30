// @vitest-environment happy-dom
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useFlick } from './flick'

afterEach(cleanup)
function Row({ ids, first = 2 }: { ids: string[]; first?: number }) {
  const { at, settled, to } = useFlick({ ids, first, each: 50, place: () => {} })
  return <button type="button" onClick={() => to(ids.length - 1)}>{ids[at]}{settled ? '' : ' …'}</button>
}
const five = ['a', 'b', 'c', 'd', 'e']
const front = () => document.body.textContent
const toTheEnd = () => act(() => { document.querySelector('button')!.click() })

describe('a row to flick through', () => {
  it('goes where it was sent, also when the list is made anew on the way', async () => {
    const { rerender } = render(<Row ids={five} />)
    toTheEnd()
    rerender(<Row ids={[...five]} />)
    await waitFor(() => expect(front()).toBe('e'))
  })
  it('keeps the same one in front when others come and go', async () => {
    const { rerender } = render(<Row ids={five} />)
    rerender(<Row ids={['new', ...five]} />)
    await waitFor(() => expect(front()).toBe('c'))
    rerender(<Row ids={['b', 'c', 'd']} />)
    await waitFor(() => expect(front()).toBe('c'))
    rerender(<Row ids={['b']} />)
    await waitFor(() => expect(front()).toBe('b'))
  })
  it('gets there too when one came before it on the way', async () => {
    const { rerender } = render(<Row ids={five} />)
    toTheEnd()
    rerender(<Row ids={['new', ...five]} />)
    await waitFor(() => expect(front()).toBe('e'))
  })
})
