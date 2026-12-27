// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import type { ProposedRecording, Recording } from '../domain/types'

vi.mock('../app/services', () => ({ useServices: () => ({ spotify: { connected: true }, repo: {}, bump: () => {}, say: () => {} }) }))
vi.mock('../app/playback', () => ({ usePlayback: () => ({ devices: [] }), playbackLine: () => '', armWork: () => {}, assumeStart: () => {}, startOnOpen: () => {} }))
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

  it('opens the work in Spotify from its icon alone, and the cover at full size (26 December 2026)', async () => {
    const { container, getAllByRole, getByRole } = render(<RecordingBlock proposed={debussy} recording={confirmed} />)
    const opens = getAllByRole('link', { name: 'Open in Spotify' })
    expect(opens).toHaveLength(1)
    expect(opens[0].getAttribute('href')).toContain('t1')
    expect(opens[0].querySelector('img')).toBeNull()
    fireEvent.click(getByRole('button', { name: /See the cover larger/ }))
    const box = getByRole('dialog')
    expect(box.querySelector('img')?.getAttribute('src')).toBe('cover.jpg')
    fireEvent.click(box)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(container.querySelectorAll('[class*="spotifyMark"]').length).toBeGreaterThan(0)
    expect(container.textContent).not.toContain('Open Spotify')
    expect(container.textContent).not.toContain('open in')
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

describe('an album that only repeats the work (26 December 2026)', () => {
  it('is not named again; one that says more still is', async () => {
    const { albumTitleBeside } = await import('./RecordingBlock')
    expect(albumTitleBeside('Harmonielehre', 'Harmonielehre', 'John Adams')).toBe('')
    expect(albumTitleBeside('Arvo Pärt: Te Deum', 'Te Deum', 'Arvo Pärt')).toBe('')
    // A title that says nothing of what is on the disc goes too; one that names what else is on it stays.
    expect(albumTitleBeside('Orchestral Music', 'Romanian Folk Dances', 'Béla Bartók')).toBe('')
    expect(albumTitleBeside('Bartók: Orchestral Works, Vol. 2', 'Romanian Folk Dances', 'Béla Bartók')).toBe('')
    expect(albumTitleBeside('The Essential Bartók', 'Romanian Folk Dances', 'Béla Bartók')).toBe('')
    expect(albumTitleBeside('Greatest Hits', 'Song', 'Talking Heads')).toBe('')
    expect(albumTitleBeside('Dance Suite, Hungarian Pictures, Romanian Folk Dances', 'Romanian Folk Dances', 'Béla Bartók')).toBe('Dance Suite, Hungarian Pictures, Romanian Folk Dances')
    expect(albumTitleBeside('Symphony No. 3; Alto Rhapsody', 'Symphony No. 4', 'Johannes Brahms')).toBe('Symphony No. 3; Alto Rhapsody')
    expect(albumTitleBeside('Music for 18 Musicians', 'Music for 18 Musicians', 'Steve Reich')).toBe('')
    expect(albumTitleBeside('Music for Airports', 'Ambient 1', 'Brian Eno')).toBe('Music for Airports')
    expect(albumTitleBeside('Symphony No. 5', 'Symphony No. 7', 'Ludwig van Beethoven')).toBe('Symphony No. 5')
    expect(albumTitleBeside('Felt (Special Edition)', 'Felt', 'Nils Frahm')).toBe('')
    expect(albumTitleBeside('Joker (Original Motion Picture Soundtrack)', 'Joker', 'Hildur Guðnadóttir')).toBe('')
    expect(albumTitleBeside('From Sleep', 'Sleep', 'Max Richter')).toBe('From Sleep')
    expect(albumTitleBeside('Substrata 2', 'Substrata', 'Biosphere')).toBe('Substrata 2')
    expect(albumTitleBeside('Brahms: Symphony No. 3; Alto Rhapsody', 'Symphony No. 3 in F major', 'Johannes Brahms')).toBe('Symphony No. 3; Alto Rhapsody')
  })
})
