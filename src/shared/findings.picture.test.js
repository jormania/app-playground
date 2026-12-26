import { expect, test, vi } from 'vitest'
import { addFinding, pictureProps } from './findings.js'
import { toDraft, toFindingsPage } from '../marquee/wanderlist.js'
import * as radar from '../radar-b/wanderlist.js'
import { normalizeEvent } from '../radar-b/model.js'

const url = 'https://mare.ro/a.png'
const photo = { files: [{ type: 'external', name: 'Picture', external: { url } }] }

test('a keep from either app takes the event’s picture', () => {
  expect(toFindingsPage(toDraft({ title: 'Hamlet', venue: 'Odeon', date: '2027-01-05' }, { production: { image: url } }), 'db').properties.Photo).toEqual(photo)
  expect(radar.toFindingsPage(radar.toDraft(normalizeEvent({ id: 'a', name: 'Expo', start: '2027-01-05', image: url })), 'db').properties.Photo).toEqual(photo)
})
test('nothing Notion would refuse, and no ticket seller’s stock picture', () => {
  expect(pictureProps(null)).toEqual({})
  expect(pictureProps('/local.png')).toEqual({})
  expect(toDraft({ title: 'x', image: 'https://s.ro/postergeneral.jpg' }).picture).toBeNull()
})
test('a refused picture doesn’t lose the row, and any other refusal is passed on', async () => {
  const page = { parent: {}, properties: { Name: 1, Photo: photo } }
  const call = vi.fn().mockRejectedValueOnce(new Error('Photo is not a property that exists.')).mockResolvedValueOnce({ id: 'r' })
  expect(await addFinding(call, page)).toEqual({ id: 'r' })
  expect(call.mock.calls[1][2].properties).toEqual({ Name: 1 })
  const down = vi.fn().mockRejectedValue(new Error('Notion is busy.'))
  await expect(addFinding(down, page)).rejects.toThrow('busy')
  expect(down).toHaveBeenCalledTimes(1)
})
