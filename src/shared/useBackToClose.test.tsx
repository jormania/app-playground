// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import { useState } from 'react'
import { act, cleanup, render, screen, fireEvent } from '@testing-library/react'
import { useBackToClose, __resetBackToClose } from './useBackToClose'

beforeEach(() => {
  __resetBackToClose()
  window.history.replaceState(null, '')
})
afterEach(cleanup)

const settle = () => act(() => new Promise((r) => setTimeout(r, 20)))
async function back() {
  await act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 20)) })
}

function Layer({ name, open, onClose }: { name: string; open: boolean; onClose: () => boolean | void }) {
  useBackToClose(open, onClose)
  return open ? <div data-testid={name} /> : null
}

function Harness({ refuse = false }: { refuse?: boolean }) {
  const [a, setA] = useState(false)
  const [b, setB] = useState(false)
  return (
    <>
      <button onClick={() => setA(true)}>openA</button>
      <button onClick={() => setB(true)}>openB</button>
      <button onClick={() => setA(false)}>closeA</button>
      <button onClick={() => { setA(false); setB(false) }}>closeBoth</button>
      <button onClick={() => { setA(false); setB(true) }}>swap</button>
      <Layer name="a" open={a} onClose={() => { if (refuse) return false; setA(false) }} />
      <Layer name="b" open={b} onClose={() => setB(false)} />
    </>
  )
}

const isOpen = (n: string) => screen.queryByTestId(n) !== null
const click = (n: string) => fireEvent.click(screen.getByText(n))

describe('useBackToClose', () => {
  it('Back closes the open layer instead of leaving the page', async () => {
    render(<Harness />)
    const start = window.history.length
    click('openA')
    expect(window.history.length).toBe(start + 1)
    await back()
    expect(isOpen('a')).toBe(false)
  })

  it('closing in-page takes the entry back off, so the next Back is a real Back', async () => {
    render(<Harness />)
    click('openA')
    click('closeA')
    await settle()
    expect(window.history.state?.__layerDepth ?? 0).toBe(0)
  })

  it('stacked layers close top first', async () => {
    render(<Harness />)
    click('openA')
    click('openB')
    await back()
    expect(isOpen('b')).toBe(false)
    expect(isOpen('a')).toBe(true)
    await back()
    expect(isOpen('a')).toBe(false)
  })

  it('two layers closing in one commit leave no dead entries', async () => {
    render(<Harness />)
    click('openA')
    click('openB')
    click('closeBoth')
    await settle()
    expect(window.history.state?.__layerDepth ?? 0).toBe(0)
  })

  it('one layer closing as another opens keeps the new one open', async () => {
    render(<Harness />)
    click('openA')
    click('swap')
    await settle()
    expect(isOpen('b')).toBe(true)
    expect(window.history.state?.__layerDepth).toBe(1)
    await back()
    expect(isOpen('b')).toBe(false)
  })

  it('a refusing onClose keeps the layer and its entry', async () => {
    render(<Harness refuse />)
    click('openA')
    await back()
    expect(isOpen('a')).toBe(true)
    expect(window.history.state?.__layerDepth).toBe(1)
  })

  it('keeps a navigation made as the layer closes, and works again on the entry left behind', async () => {
    render(<Harness />)
    click('openA')
    await act(async () => { window.history.pushState(null, '', '#/elsewhere'); fireEvent.click(screen.getByText('closeA')) })
    await settle()
    expect(window.location.hash).toBe('#/elsewhere')
    await back()
    click('openB')
    await back()
    expect(isOpen('b')).toBe(false)
  })
})
