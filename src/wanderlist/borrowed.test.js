import { expect, test } from 'vitest'
import * as wanderlist from './notion.js'
import { fromFindingsPage } from '../radar-b/notion.js'

const url = 'https://mare.ro/a.png'
const page = (files) => ({ id: 'a', properties: { Name: { title: [{ plain_text: 'Expo' }] }, Photo: { files } } })
const read = wanderlist.fromNotionPage ?? wanderlist.fromPage ?? wanderlist.toEntry

test('a picture that came with a keep is told from a photo you put there', () => {
  expect(read(page([{ name: 'Picture', external: { url } }])).photo).toMatchObject({ url, borrowed: true })
  expect(read(page([{ name: 'mine', file: { url } }])).photo.borrowed).toBeUndefined()
})
test('Radar-B shows it too, but not Notion’s own files, whose links lapse', () => {
  expect(fromFindingsPage(page([{ external: { url } }])).image).toBe(url)
  expect(fromFindingsPage(page([{ file: { url } }])).image).toBeNull()
})
