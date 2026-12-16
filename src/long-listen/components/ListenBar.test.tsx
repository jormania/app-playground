// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'

vi.mock('../app/services', () => ({ useServices: () => ({ spotify: { connected: true }, repo: {}, bump: () => {}, say: () => {} }) }))
vi.mock('../app/playback', () => ({ playbackLine: () => '', armWork: () => {}, assumeStart: () => {} }))
const { ListenBar } = await import('./ListenBar')

afterEach(cleanup)

const idle = { devices: [], busy: false, play: async () => true, pause: async () => {}, resume: async () => {} } as never

describe('twin pills with "or open in Spotify"', () => {
  // 16 December 2026: in Listen along's "Just the music" (no cover to open Spotify) the link sat in the twin grid,
  // taking a column and halving Play, or the movement steps while it played.
  it('keeps Play alone across the row and puts the link under it', () => {
    const { container } = render(<ListenBar trackIds={['t1']} playback={idle} twin status="below" />)
    const grid = container.querySelector('[class*="listenBarTwin"]')!
    expect(grid.children).toHaveLength(1)
    expect(grid.textContent).toContain('Play')
    expect(grid.textContent).not.toContain('or open in Spotify')
    expect(container.textContent).toContain('or open in Spotify')
  })

  it('leaves a bar without twin pills as it was', () => {
    const { container } = render(<ListenBar trackIds={['t1']} playback={idle} />)
    expect(container.querySelector('[class*="listenBar"]')!.textContent).toContain('or open in Spotify')
  })

  it('says nothing more when the cover already opens Spotify', () => {
    const { container } = render(<ListenBar trackIds={['t1']} playback={idle} twin openAlt={false} />)
    expect(container.textContent).not.toContain('or open in Spotify')
  })
})
