// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'

const svc = vi.hoisted(() => ({ spotify: { connected: true }, repo: {}, bump: () => {}, say: () => {}, settings: undefined as { standingPlaylist?: boolean } | undefined }))
vi.mock('../app/services', () => ({ useServices: () => svc }))
const line = { now: '' }
vi.mock('../app/playback', () => ({ playbackLine: () => line.now, armWork: () => {}, assumeStart: () => {}, startOnOpen: () => {} }))
const { ListenBar } = await import('./ListenBar')

afterEach(cleanup)

const idle = { devices: [], busy: false, play: async () => true, pause: async () => {}, resume: async () => {} } as never

describe('twin pills with Spotify\'s icon (once "or open in Spotify")', () => {
  // 16 December 2026: in Listen along's "Just the music" (no cover to open Spotify) the link sat in the twin grid,
  // taking a column and halving Play, or the movement steps while it played.
  it('keeps Play alone across the row and puts the link under it', () => {
    const { container } = render(<ListenBar trackIds={['t1']} playback={idle} twin status="below" />)
    const grid = container.querySelector('[class*="listenBarTwin"]')!
    expect(grid.children).toHaveLength(1)
    expect(grid.textContent).toContain('Play')
    expect(grid.querySelector('a[aria-label="Open in Spotify"]')).toBeNull()
    expect(container.querySelector('a[aria-label="Open in Spotify"]')).toBeTruthy()
    // The icon, never the words (26 December 2026).
    expect(container.textContent).not.toContain('open in Spotify')
  })

  it('leaves a bar without twin pills as it was', () => {
    const { container } = render(<ListenBar trackIds={['t1']} playback={idle} />)
    expect(container.querySelector('[class*="listenBar"] a[aria-label="Open in Spotify"]')).toBeTruthy()
  })

  it('says nothing more when the cover already opens Spotify', () => {
    const { container } = render(<ListenBar trackIds={['t1']} playback={idle} twin openAlt={false} />)
    expect(container.querySelector('a[aria-label="Open in Spotify"]')).toBeNull()
  })
})

describe('where it plays and the time, on one row', () => {
  afterEach(() => { line.now = '' })
  // 26 December 2026: with the stage's drawing marking where the music is, the bar went; the time sits at the right of "Playing on".
  it('puts the time at the right end of the "Playing on" line', () => {
    line.now = 'Playing on LG TV'
    const playing = { ...(idle as object), at: { index: 0, playing: true } } as never
    const { container } = render(<ListenBar trackIds={['t1']} playback={playing} twin status="below" openAlt={false} time="1:05 of 3:01" />)
    const row = container.querySelector('[class*="leftLine"]')!
    expect(row.children).toHaveLength(2)
    expect(row.children[0].textContent).toBe('Playing on LG TV')
    expect(row.children[1].textContent).toBe('1:05 of 3:01')
    expect(row.children[1].className).toMatch(/playbackTime/)
  })
})

describe('opening Spotify at the tap', () => {
  it('links straight to the standing playlist this device has, so nothing waits on a request before it opens', async () => {
    const { OpenInSpotify } = await import('./ListenBar')
    const { STANDING_KEY } = await import('../spotify/standing')
    localStorage.setItem(STANDING_KEY, JSON.stringify({ id: 'pl9', url: 'https://open.spotify.com/playlist/pl9', uris: [] }))
    svc.settings = { standingPlaylist: true }
    const { container } = render(<OpenInSpotify trackIds={['t1']} />)
    expect(container.querySelector('a')!.getAttribute('href')).toBe('https://open.spotify.com/playlist/pl9')
    svc.settings = undefined
    cleanup()
    const plain = render(<OpenInSpotify trackIds={['t1']} />)
    expect(plain.container.querySelector('a')!.getAttribute('href')).toBe('https://open.spotify.com/track/t1')
    localStorage.removeItem(STANDING_KEY)
  })
})
