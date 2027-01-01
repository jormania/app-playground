// @vitest-environment happy-dom
import { afterEach, describe, it, expect, onTestFinished, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThingCard } from './ThingCard'
import { thing } from './testThings'

vi.mock('./useLinkPreview', () => ({ useLinkPreview: () => null }))
afterEach(cleanup)

const link = thing('l', {
  kind: 'Link', body: 'Curiosity Attractors', link: 'https://www.nesslabs.com/curiosity-attractors',
  note: 'Why some questions pull', kept: '2026-08-20', tags: ['reading'],
})

describe('ThingCard', () => {
  it('shows a link as title, note, then site and date', () => {
    // A date in another year is shown with its year, so the day this runs is fixed inside the link's own.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-09-01T12:00:00Z') })
    onTestFinished(() => { vi.useRealTimers() })
    render(<ThingCard thing={link} layout="card" opened={false} onOpen={() => {}} />)
    expect(screen.getByRole('heading', { name: 'Curiosity Attractors' })).toBeTruthy()
    expect(screen.getByText('Why some questions pull')).toBeTruthy()
    expect(screen.getByText('nesslabs.com')).toBeTruthy()
    expect(screen.getByText('20 Aug')).toBeTruthy()
    expect(screen.getByText('Not yet opened')).toBeTruthy()
    expect(screen.getByText('reading')).toBeTruthy()
  })

  it('opens on a click anywhere, and visits the page from the site line', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    const onVisit = vi.fn()
    render(<ThingCard thing={link} layout="row" onOpen={onOpen} onVisit={onVisit} />)
    await user.click(screen.getByRole('button', { name: /^Open: Curiosity/ }))
    expect(onOpen).toHaveBeenCalledWith('l')
    const site = screen.getByRole('link', { name: /nesslabs\.com/ })
    expect(site.getAttribute('href')).toBe('https://www.nesslabs.com/curiosity-attractors')
    expect(site.getAttribute('rel')).toContain('noopener')
    site.addEventListener('click', (e) => e.preventDefault())
    await user.click(site)
    expect(onVisit).toHaveBeenCalledWith('l')
  })

  it('sets a passage as its own words, with its root', () => {
    render(<ThingCard thing={thing('p', { kind: 'Passage', body: 'I can’t begin to tell you' })} layout="card" sourceTitle="The Civil War" onOpen={() => {}} />)
    expect(screen.getByText('Passage')).toBeTruthy()
    expect(screen.getByText('The Civil War')).toBeTruthy()
    expect(screen.queryByText('Not yet opened')).toBeNull()
  })

  it('uses a preview it is handed for the title of a bare link', () => {
    const bare = thing('b', { kind: 'Link', body: 'https://share.google/x', link: 'https://share.google/x' })
    render(
      <ThingCard
        thing={bare}
        layout="row"
        preview={{ title: 'Where to start with John Berger', description: null, image: null, siteName: 'The Guardian', url: bare.link!, finalUrl: 'https://www.theguardian.com/books/berger' }}
        onOpen={() => {}}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Where to start with John Berger' })).toBeTruthy()
    expect(screen.getByText('theguardian.com')).toBeTruthy()
  })
})
