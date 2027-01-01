import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { inStremio, itemFrom, keyIn, readStremio, signIn, StremioSaid, ticksIn, type Ask } from './stremio'

const packed = (bytes: number[]) => deflateSync(Uint8Array.from(bytes)).toString('base64')
describe('Stremio', () => {
  it('counts the ticks of a series', async () => {
    expect(await ticksIn(`tt1:1:5:12:${packed([0b00011111, 0b00000101])}`)).toEqual({ ticked: 7 })
    expect(await ticksIn('tt1:1:5:12:notpacked')).toBeUndefined()
    expect(await ticksIn(undefined)).toBeUndefined()
  })
  it('reads an item, and takes 1970 for never', async () => {
    const i = await itemFrom({ _id: 'tt5', name: 'The Harbour', type: 'series', removed: false, temp: false, state: { lastWatched: '1970-01-01T00:00:00Z', video_id: 'tt5:2:7', timeOffset: 600_000, duration: 2_400_000 } }, '2026-04-01')
    expect(i).toMatchObject({ id: 'tt5', kind: 'series', minutes: 40, stremio: { library: true, percent: 25, at: '2x7' } })
    expect(i!.stremio.last).toBeUndefined()
    expect(await itemFrom({ _id: 'yt1', name: 'A channel', type: 'channel' }, '2026-04-01')).toBeNull()
  })
  it('finds the key in whatever was pasted', () => {
    expect([' abc ', '"abc"', '{"auth":{"key":"abc","user":{}}}', '{"auth":null}', 'two words'].map(keyIn)).toEqual(['abc', 'abc', 'abc', '', ''])
  })
  it('asks for three things and no more, and says what Stremio said', async () => {
    const asked: string[] = []
    const ask: Ask = async (m) => { asked.push(m); return m === 'login' ? { authKey: 'k' } : [] }
    expect(await signIn('a@b.c', 'secret', ask)).toBe('k')
    await readStremio('k', '2026-04-01', ask)
    expect(asked).toEqual(['login', 'datastoreGet'])
    await expect(readStremio('k', '2026-04-01', async () => ({}))).rejects.toThrow(StremioSaid)
  })
})

it('opens the app itself on an Android phone, with the site to fall back on, and the site elsewhere', () => {
  expect(inStremio({ kind: 'film' }, undefined, false)).toBeNull()
  expect(inStremio({ kind: 'series', imdb: 'tt1' }, [2, 3], false)).toBe('https://web.stremio.com/#/detail/series/tt1/tt1%3A2%3A3')
  const phone = inStremio({ kind: 'film', imdb: 'tt1' }, undefined, true)!
  expect(phone).toMatch(/^intent:\/\/\/detail\/movie\/tt1#Intent;scheme=stremio;/)
  expect(decodeURIComponent(phone.match(/S\.browser_fallback_url=([^;]*);end$/)![1])).toBe('https://web.stremio.com/#/detail/movie/tt1')
})
