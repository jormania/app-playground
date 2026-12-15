import { describe, expect, it } from 'vitest'
import { playbackLine, type Playback } from './playback'

const at = (playing: boolean, device?: string) =>
  ({ at: { index: 1, playing }, device } as unknown as Playback)

describe('the playback line beside Pause', () => {
  it('says where it plays, never which movement', () => {
    expect(playbackLine(at(true, 'LG TV'))).toBe('Playing on LG TV')
    expect(playbackLine(at(false, 'LG TV'))).toBe('Paused on LG TV')
    expect(playbackLine(at(true))).toBe('Playing now')
    expect(playbackLine({ at: null } as unknown as Playback)).toBe('')
  })
})
