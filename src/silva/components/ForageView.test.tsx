// @vitest-environment happy-dom
import { afterEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ForageView } from './ForageView'
import type { Thing } from '../lib/notion'
import type { Source } from '../lib/sources'

// The semantic half of Forage loads a ~25 MB model. These tests are about
// the view's own behaviour — what it lists, what it hides, what you can do
// with a result — so the index resolves empty and matching stays lexical.
vi.mock('../lib/indexer', () => ({
  indexThings: vi.fn(async () => new Map()),
  indexableThings: (things: Thing[]) => things,
  indexSignature: (things: Thing[]) => things.map((t) => `${t.id}:${t.body}`).join('|'),
}))
vi.mock('../lib/embeddings', () => ({
  embed: vi.fn(async () => new Float32Array([1, 0])),
  cosineSimilarity: () => 0,
  contentHash: (s: string) => s,
}))

// Cards fetch their own link preview; these tests hand previews in.
vi.mock('./useLinkPreview', () => ({ useLinkPreview: () => null }))

afterEach(cleanup)

function thing(id: string, over: Partial<Thing> = {}): Thing {
  return {
    id,
    handle: id,
    body: `body of ${id}`,
    kind: null,
    state: 'Kept',
    sourceId: null,
    locator: '',
    encountered: '2026-01-01',
    kept: '2026-01-02',
    note: '',
    lociIds: [],
    image: null,
    link: null,
    koboBookmarkId: null,
    arrived: null,
    ...over,
  }
}

function source(id: string, title: string): Source {
  return { id, title, author: '', kind: null, cover: null, koboVolumeId: null, notes: '' }
}

function renderView(things: Thing[], sources: Source[] = [], onOpen = vi.fn()) {
  return render(<ForageView things={things} sources={sources} vectorsById={new Map()} onOpen={onOpen} />)
}

/** A result's title is split around <mark>ed search terms, so match on the
 *  heading's whole text rather than on one text node. */
const resultTitled = (text: string | RegExp) => screen.queryByRole('heading', {
  name: (name) => (typeof text === 'string' ? name === text : text.test(name)),
})

describe('ForageView', () => {
  it('shows nothing until you actually ask for something', () => {
    renderView([thing('a')])
    expect(screen.queryByText(/body of a/)).toBeNull()
  })

  it('finds a thing by its words', async () => {
    const user = userEvent.setup()
    renderView([thing('a', { body: 'a dog at the tram stop' }), thing('b', { body: 'something else' })])

    await user.type(screen.getByRole('searchbox'), 'tram')
    await waitFor(() => expect(resultTitled(/a dog at the tram stop/)).toBeTruthy())
    expect(resultTitled(/something else/)).toBeNull()
  })

  // SILVA.md's "compost, not debt": something you let go has left the
  // collection, and a box that keeps digging it back up is the opposite.
  it('never digs up a released thing', async () => {
    const user = userEvent.setup()
    renderView([
      thing('kept', { body: 'a kept tram passage' }),
      thing('gone', { body: 'a released tram passage', state: 'Released' }),
    ])

    await user.type(screen.getByRole('searchbox'), 'tram')
    await waitFor(() => expect(resultTitled(/a kept tram passage/)).toBeTruthy())
    expect(resultTitled(/a released tram passage/)).toBeNull()
  })

  // The dead end the old in-place expander fixed — finding a thing and not
  // being able to read it — is now closed by opening the result in the
  // detail sheet, where the whole plate is.
  it('opens a result in the detail sheet', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    renderView([thing('a', { body: `tram ${'x'.repeat(400)}` })], [], onOpen)

    await user.type(screen.getByRole('searchbox'), 'tram')
    const open = await screen.findByRole('button', { name: /^Open: tram/ })
    await user.click(open)
    expect(onOpen).toHaveBeenCalledWith('a')
  })

  it('marks the words searched for, and says where a match was found', async () => {
    const user = userEvent.setup()
    renderView([thing('a', { body: 'a short passage', note: 'read on the tram' })])

    await user.type(screen.getByRole('searchbox'), 'tram')
    await waitFor(() => expect(screen.getByText('Found in your note')).toBeTruthy())
    expect(screen.getByText('tram', { selector: 'mark' })).toBeTruthy()
  })

  it('finds a link by its tags and its page description', async () => {
    const user = userEvent.setup()
    const link = 'https://share.google/abc'
    const previews = new Map([[link, { title: 'Where to start with John Berger', description: 'Ways of Seeing and after', image: null, siteName: 'theguardian.com', url: link }]])
    render(
      <ForageView
        things={[thing('l', { kind: 'Link', body: link, link, tags: ['berger-essays'] }), thing('o', { body: 'other' })]}
        sources={[]}
        vectorsById={new Map()}
        previews={previews}
      />,
    )
    await user.type(screen.getByRole('searchbox'), 'ways of seeing')
    await waitFor(() => expect(resultTitled(/John Berger/)).toBeTruthy())
    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'berger-essays')
    await waitFor(() => expect(screen.getByText('Found in a tag')).toBeTruthy())
  })

  // Refining is a second step: listing a kind with no question is the
  // Forest's job, so the kinds appear once there is something to refine.
  it('offers kinds only once there is a question, then narrows by them', async () => {
    const user = userEvent.setup()
    renderView([thing('q', { kind: 'Question' }), thing('p', { kind: 'Passage' })])
    expect(screen.queryByRole('group', { name: 'Kind' })).toBeNull()

    await user.type(screen.getByRole('searchbox'), 'body')
    await user.click(screen.getByRole('button', { name: /^Questions/ }))
    await waitFor(() => expect(resultTitled(/body of q/)).toBeTruthy())
    expect(resultTitled(/body of p/)).toBeNull()
  })

  // A dropdown that can only ever say "Every source" is noise.
  it('offers a source filter only once there are two sources to choose between', async () => {
    const oneSource = [thing('a', { sourceId: 's1' })]
    const { rerender } = renderView(oneSource, [source('s1', 'Meditations')])
    await userEvent.type(screen.getByRole('searchbox'), 'body')
    expect(screen.queryByRole('combobox')).toBeNull()

    rerender(
      <ForageView
        things={[thing('a', { sourceId: 's1' }), thing('b', { sourceId: 's2' })]}
        sources={[source('s1', 'Meditations'), source('s2', 'The Civil War')]}
        vectorsById={new Map()}
      />,
    )
    expect(screen.getByRole('combobox')).toBeTruthy()
  })

  it('says plainly when a search found nothing', async () => {
    const user = userEvent.setup()
    renderView([thing('a', { body: 'nothing relevant here' })])

    await user.type(screen.getByRole('searchbox'), 'zzzzz')
    await waitFor(() => expect(screen.getByText(/Nothing found for “zzzzz”/)).toBeTruthy())
  })
})

// "All" lit and an empty page read as broken (owner's report, December 2026):
// with nothing to look for, Forage now says what it does and where
// everything is.
describe('Forage with nothing to look for', () => {
  it('explains itself and offers the Forest', async () => {
    const onBrowseAll = vi.fn()
    render(<ForageView things={[thing('a')]} sources={[]} vectorsById={new Map()} onBrowseAll={onBrowseAll} />)
    expect(screen.getByText(/What do you remember?/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'To see everything, open the Forest' }))
    expect(onBrowseAll).toHaveBeenCalledOnce()
  })

  it('stops explaining once there is a question', async () => {
    renderView([thing('a', { kind: 'Passage' })])
    await userEvent.type(screen.getByRole('searchbox'), 'body')
    expect(screen.queryByText(/What do you remember?/)).toBeNull()
  })

  it('says plainly when there is nothing at all to forage', () => {
    renderView([])
    expect(screen.getByText(/Nothing to forage yet/)).toBeTruthy()
    expect(screen.queryByText(/What do you remember?/)).toBeNull()
  })
})

describe('Forage, in step with the Forest', () => {
  it('starts from words handed over by the Forest', async () => {
    render(<ForageView things={[thing('a', { body: 'a tram at dusk' })]} sources={[]} vectorsById={new Map()} initialQuery="tram" />)
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('tram')
    await waitFor(() => expect(screen.getByText('tram', { selector: 'mark' })).toBeTruthy())
  })

  it('names kinds as the Forest does, with counts', async () => {
    renderView([thing('q', { kind: 'Question' }), thing('d', { kind: 'Dialogue' }), thing('p', { kind: 'Passage' })])
    await userEvent.type(screen.getByRole('searchbox'), 'body')
    const kinds = within(screen.getByRole('group', { name: 'Kind' })).getAllByRole('button').map((b) => b.textContent)
    expect(kinds).toEqual(['Everything3', 'Passages2', 'Questions1'])
  })
})

describe('Forage, apart from the Forest', () => {
  it('heads word matches as such', async () => {
    renderView([thing('a', { body: 'a tram at dusk' })])
    await userEvent.type(screen.getByRole('searchbox'), 'tram')
    expect(await screen.findByRole('region', { name: 'With your words' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Close in meaning' })).toBeNull()
  })

  it('offers no thread to follow from a thing it has not read yet', async () => {
    renderView([thing('a', { body: 'a tram at dusk' })])
    await userEvent.type(screen.getByRole('searchbox'), 'tram')
    await screen.findByRole('region', { name: 'With your words' })
    expect(screen.queryByRole('button', { name: 'More like this' })).toBeNull()
  })
})

describe('Forage, refining what was found', () => {
  it('counts each kind among the results, not across the whole collection', async () => {
    renderView([
      thing('q1', { kind: 'Question', body: 'a tram question?' }),
      thing('p1', { kind: 'Passage', body: 'a tram passage' }),
      thing('p2', { kind: 'Passage', body: 'nothing to do with it' }),
    ])
    await userEvent.type(screen.getByRole('searchbox'), 'tram')
    const kinds = within(screen.getByRole('group', { name: 'Kind' })).getAllByRole('button').map((b) => b.textContent)
    expect(kinds).toEqual(['Everything2', 'Passages1', 'Questions1'])
  })
})
