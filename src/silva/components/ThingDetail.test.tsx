// @vitest-environment happy-dom
import { afterEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThingDetail, type ThingDetailProps } from './ThingDetail'
import type { Thing } from '../lib/notion'
import { NO_OPTIONAL_PROPERTIES } from '../lib/notion'
import { thing } from './testThings'

vi.mock('./useLinkPreview', () => ({ useLinkPreview: () => null }))
vi.mock('../lib/linkPreviewCache', () => ({ getLinkPreview: vi.fn(() => new Promise(() => {})) }))
afterEach(cleanup)

const link = thing('l', { kind: 'Link', body: 'Curiosity Attractors', link: 'https://nesslabs.com/curiosity-attractors', tags: ['reading'] })
const sibling = thing('s', { kind: 'Link', body: 'Personal experiments', link: 'https://nesslabs.com/personal-experiments' })

function renderDetail(subject: Thing, over: Partial<ThingDetailProps> = {}) {
  const props: ThingDetailProps = {
    thing: subject, things: [link, sibling], sources: [], loci: [], paths: [], vectorsById: new Map(), previews: new Map(),
    opened: {}, capabilities: NO_OPTIONAL_PROPERTIES, allTags: ['reading', 'recipes'], showGraph: false,
    onClose: vi.fn(), onOpenThing: vi.fn(), onVisit: vi.fn(), onEdit: vi.fn(), onRelease: vi.fn(), onDelete: vi.fn(),
    onCutting: vi.fn(), onSeen: vi.fn(), onMakePath: vi.fn(), onImageExpired: vi.fn(), onBrowseDomain: vi.fn(),
    ...over,
  }
  render(<ThingDetail {...props} />)
  return props
}

describe('ThingDetail', () => {
  it('leads a link with the page, and records a visit when it is opened', async () => {
    const user = userEvent.setup()
    const props = renderDetail(link)
    const open = screen.getByRole('link', { name: /Open the page/ })
    expect(open.getAttribute('href')).toBe('https://nesslabs.com/curiosity-attractors')
    expect(screen.getByText('Not yet opened from Silva')).toBeTruthy()
    open.addEventListener('click', (e) => e.preventDefault())
    await user.click(open)
    expect(props.onVisit).toHaveBeenCalledWith('l')
  })

  it('offers more from the same site, and the whole site in the Forest', async () => {
    const user = userEvent.setup()
    const props = renderDetail(link)
    expect(screen.getByRole('region', { name: 'More from nesslabs.com' }).textContent).toContain('Personal experiments')
    await user.click(screen.getByRole('button', { name: 'Everything from this site' }))
    expect(props.onBrowseDomain).toHaveBeenCalledWith('nesslabs.com')
  })

  it('hides tags and favourite on a database without those properties', () => {
    renderDetail(link)
    expect(screen.queryByRole('region', { name: 'Tags' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Favourite/ })).toBeNull()
  })

  it('edits tags and favourite where the database has them', async () => {
    const user = userEvent.setup()
    const props = renderDetail(link, { capabilities: { tags: true, favourite: true } })
    await user.type(screen.getByLabelText('Add a tag'), 'to cook{Enter}')
    expect(props.onEdit).toHaveBeenCalledWith('l', { tags: ['reading', 'to cook'] })
    await user.click(screen.getByRole('button', { name: 'Remove the tag reading' }))
    expect(props.onEdit).toHaveBeenCalledWith('l', { tags: [] })
    await user.click(screen.getByRole('button', { name: /Favourite/ }))
    expect(props.onEdit).toHaveBeenCalledWith('l', { favourite: true })
  })

  it('closes with Back and with Escape', async () => {
    const user = userEvent.setup()
    const props = renderDetail(link)
    await user.click(screen.getByRole('button', { name: /Back/ }))
    expect(props.onClose).toHaveBeenCalledTimes(1)
    await user.keyboard('{Escape}')
    expect(props.onClose).toHaveBeenCalledTimes(2)
  })
})
