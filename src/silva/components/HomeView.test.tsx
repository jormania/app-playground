// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HomeView, type HomeViewProps } from './HomeView'
import type { Thing } from '../lib/notion'
import { thing } from './testThings'

vi.mock('./useLinkPreview', () => ({ useLinkPreview: () => null }))
beforeEach(() => localStorage.clear())
afterEach(cleanup)

function renderHome(things: Thing[], over: Partial<HomeViewProps> = {}) {
  const props: HomeViewProps = {
    things, sources: [], seen: {}, opened: {}, previews: new Map(), vectorsById: new Map(),
    showWalk: false, nurseryCount: 0, renderPlate: (t) => <p>{t.body}</p>,
    onCapture: vi.fn(), onOpen: vi.fn(), onVisit: vi.fn(), onGo: vi.fn(), onBrowseDomain: vi.fn(), onBrowseUnopened: vi.fn(),
    ...over,
  }
  render(<HomeView {...props} />)
  return props
}

const links = [
  thing('a', { kind: 'Link', body: 'One', link: 'https://nesslabs.com/one', kept: '2026-08-01' }),
  thing('b', { kind: 'Link', body: 'Two', link: 'https://nesslabs.com/two', kept: '2026-08-02' }),
  thing('c', { kind: 'Passage', body: 'Three', kept: '2026-08-03' }),
  thing('d', { kind: 'Link', body: 'Four', link: 'https://colossal.com/four', kept: '2026-08-04' }),
  thing('e', { kind: 'Link', body: 'Five', link: 'https://colossal.com/five', kept: '2026-08-05' }),
  thing('f', { kind: 'Link', body: 'Six', link: 'https://example.org/six', kept: '2026-08-06' }),
]

describe('HomeView', () => {
  it('plants a quick capture and clears the field', async () => {
    const user = userEvent.setup()
    const props = renderHome([])
    await user.type(screen.getByLabelText('Plant something'), 'a line worth keeping')
    await user.click(screen.getByRole('button', { name: 'Plant' }))
    expect(props.onCapture).toHaveBeenCalledWith('a line worth keeping')
    expect((screen.getByLabelText('Plant something') as HTMLInputElement).value).toBe('')
  })

  it('shows the guide until it is dismissed, and remembers', async () => {
    const user = userEvent.setup()
    renderHome([])
    await user.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.queryByText('How Silva works')).toBeNull()
    cleanup()
    renderHome([])
    expect(screen.queryByText('How Silva works')).toBeNull()
  })

  it('offers the newest kept things, links not yet opened, and sites returned to', async () => {
    const user = userEvent.setup()
    const props = renderHome(links, { opened: { a: '2026-09-01' } })
    const recent = screen.getByRole('region', { name: 'Kept lately' })
    expect(recent.textContent).toContain('Six')
    expect(recent.textContent).not.toContain('One')
    // Not yet opened leaves out what "Kept lately" already shows, and what was opened.
    const unopened = screen.getByRole('region', { name: 'Kept, not yet opened' })
    expect(unopened.textContent).toContain('Two')
    expect(unopened.textContent).not.toContain('One')
    await user.click(screen.getByRole('button', { name: /nesslabs\.com/ }))
    expect(props.onBrowseDomain).toHaveBeenCalledWith('nesslabs.com')
    expect(screen.getByText(/6 kept — 5 links, 1 passage/)).toBeTruthy()
  })

  it('points to the nursery when something is waiting there', async () => {
    const user = userEvent.setup()
    const props = renderHome(links, { nurseryCount: 2 })
    await user.click(screen.getByRole('button', { name: '2 things are waiting there' }))
    expect(props.onGo).toHaveBeenCalledWith('nursery')
  })

  it('has a gentle empty state', () => {
    renderHome([])
    expect(screen.getByText('The forest is empty so far.')).toBeTruthy()
  })
})

describe('From further back', () => {
  // The provocation at the top of Today and this section once offered the
  // same thing, one under the other.
  it('never repeats what the provocation is already showing', () => {
    const pickedIn = () => {
      const region = screen.getByRole('region', { name: 'From further back' })
      return links.filter((t) => within(region).queryByText(t.body, { exact: true }))
    }
    renderHome(links)
    const [shown] = pickedIn()
    expect(shown).toBeTruthy()
    cleanup()
    renderHome(links, { alsoShown: [shown.id] })
    const again = pickedIn()
    expect(again).toHaveLength(1)
    expect(again[0].id).not.toBe(shown.id)
  })
})

describe('Planting a photo from Today', () => {
  it('hands the chosen picture on, and lets the gallery be chosen (no forced camera)', async () => {
    const user = userEvent.setup()
    const onPhoto = vi.fn()
    renderHome([], { onPhoto })
    const input = screen.getByLabelText('Plant a photo') as HTMLInputElement
    expect(input.hasAttribute('capture')).toBe(false)
    const file = new File(['x'], 'page.jpg', { type: 'image/jpeg' })
    await user.upload(input, file)
    expect(onPhoto).toHaveBeenCalledWith(file)
  })
})
