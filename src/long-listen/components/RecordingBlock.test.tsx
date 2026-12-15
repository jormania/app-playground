// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import type { ProposedRecording, Recording } from '../domain/types'

vi.mock('../app/services', () => ({ useServices: () => ({ spotify: { connected: true }, repo: {}, bump: () => {}, say: () => {} }) }))
vi.mock('../app/playback', () => ({ usePlayback: () => ({ devices: [] }), playbackLine: () => '', armWork: () => {}, assumeStart: () => {} }))
const { RecordingBlock } = await import('./RecordingBlock')

afterEach(cleanup)

const gielen: ProposedRecording = { composer: 'György Ligeti', work: 'Atmosphères', conductor: 'Michael Gielen', orchestra: 'SWR Sinfonieorchester Baden-Baden', soloists: [] }
const missing: Recording = { id: 'r', workId: 'w', soloistIds: [], character: ['dense', 'slow-moving', 'atmospheric'], verification: 'not-found', checkedWith: 99 }

describe('a recording Spotify doesn’t carry', () => {
  // 29 October 2026: its tags, a search and a long note sat above the stand-in that actually plays.
  it('steps back to one line when a stand-in plays below it', () => {
    const { container } = render(<RecordingBlock proposed={gielen} recording={missing} standInBelow />)
    expect(container.textContent).toBe('The curator’s choice, Michael Gielen · SWR Sinfonieorchester Baden-Baden, isn’t on Spotify.')
    expect(container.querySelector('a')).toBeNull()
  })

  it('keeps its tags while nothing plays in its place, and offers no search by hand', () => {
    const { container } = render(<RecordingBlock proposed={gielen} recording={missing} onFindAlternative={() => {}} />)
    expect(container.textContent).toContain('dense')
    expect(container.textContent).not.toContain('Look for it on Spotify')
    expect(container.textContent).toContain('Ask for one that’s on Spotify')
  })
})

describe('a confirmed recording’s cover', () => {
  // 14 December 2026: the cover opens the work in Spotify, with a small visual hint, and the player no longer repeats it.
  const confirmed = {
    id: 'r2', workId: 'w', soloistIds: [], verification: 'verified', albumId: 'alb',
    spotify: {
      albumId: 'alb', albumName: 'La mer', albumUri: 'spotify:album:alb', imageUrl: 'cover.jpg', artistNames: ['Boulez'],
      trackIds: ['t1', 't2'], trackUris: ['u1', 'u2'], trackNames: ['I', 'II'], confidence: 'strong', matchedAt: '2026-12-01T00:00:00.000Z',
    },
  } as unknown as Recording
  const debussy: ProposedRecording = { composer: 'Claude Debussy', work: 'La mer', conductor: 'Pierre Boulez', orchestra: 'The Cleveland Orchestra', soloists: [] }

  it('opens the work in Spotify from the cover and from Spotify’s bar under the sleeve', () => {
    const { container, getByRole } = render(<RecordingBlock proposed={debussy} recording={confirmed} />)
    // The sleeve (15 December 2026, choice Q): the cover, and a bar with Spotify's full logo and "Open Spotify".
    const cover = getByRole('link', { name: 'Open in Spotify' })
    expect(cover.getAttribute('href')).toContain('t1')
    expect(cover.querySelector('img')?.getAttribute('src')).toBe('cover.jpg')
    const bar = getByRole('link', { name: /Spotify.*Open Spotify/ })
    expect(bar.getAttribute('href')).toContain('t1')
    expect(container.textContent).not.toContain('or open in Spotify')
    expect(container.textContent).not.toContain('open in')
    // Spotify's logo once, never its icon in a phrase.
    expect(container.querySelectorAll('[aria-label="Spotify"]').length).toBe(1)
    // The names keep their own links, outside Spotify's.
    expect(getByRole('link', { name: 'Pierre Boulez' }).getAttribute('href')).toContain('performer')
  })

  it('drops the composer the album title repeats', async () => {
    const { withoutComposer } = await import('./RecordingBlock')
    expect(withoutComposer('Brahms: Symphony No. 3; Alto Rhapsody', 'Johannes Brahms')).toBe('Symphony No. 3; Alto Rhapsody')
    expect(withoutComposer('Dvorak: Symphony Nos. 8 & 9', 'Antonín Dvořák')).toBe('Symphony Nos. 8 & 9')
    expect(withoutComposer('Felt (Special Edition)', 'Nils Frahm')).toBe('Felt (Special Edition)')
    expect(withoutComposer('Mahler: Das Lied von der Erde', 'Johannes Brahms')).toBe('Mahler: Das Lied von der Erde')
  })

  it('sets Listen along beside Play, its short note beside "Not this recording?"', () => {
    const { container, getByRole } = render(<RecordingBlock proposed={debussy} recording={confirmed} listenAlong={{ href: '#/listen/x', playable: true }} />)
    expect(getByRole('link', { name: /Listen along/ }).getAttribute('href')).toBe('#/listen/x')
    expect(container.textContent).not.toContain('notes as it plays')
    expect(container.textContent).toContain('Not this recording?')
  })
})
