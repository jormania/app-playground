import { describe, expect, test } from 'vitest'
import { THEMES, dramatizeRichText, targetFor } from './clickdeckDramatize.js'

const run = (content, annotations = {}, link) => ({
  type: 'text',
  text: link ? { content, link } : { content },
  annotations: { bold: false, italic: false, strikethrough: false, underline: false, code: false, color: 'default', ...annotations },
})
const text = (segments) => segments.map((s) => s.text?.content ?? '').join('')
const coloured = (segments) => segments.filter((s) => s.annotations.color !== 'default').map((s) => s.text.content)
const LONG = 'A hand-animated thriller about a lost girl in a dark forest, haunted by unsettling mysteries, with a gorgeous soundtrack and a story full of absurd jokes that never quite lets go of you.'

describe('what gets coloured', () => {
  test('words are known in their other forms too', () => {
    for (const word of ['mysteries', 'mysterious', 'haunting', 'secrets', 'clues', 'comedic', 'beautifully', 'eerie', 'nostalgia', 'surreal']) {
      expect(coloured(dramatizeRichText([run(`It is ${word} here.`)]).segments), word).toEqual([word])
    }
  })
  test('but only whole words, and never part of a name', () => {
    expect(dramatizeRichText([run('The party started on a spacebar.')]).highlighted).toBe(0)
    expect(coloured(dramatizeRichText([run('We met Detective McQueen and Miss Horror at the Haunted House.')]).segments)).toEqual([])
    expect(coloured(dramatizeRichText([run('Mystery with a turn.')]).segments)).toEqual(['Mystery'])
  })
  test('the longer the text, the more of it, up to six', () => {
    expect(targetFor('The hamster was weird.')).toBe(1)
    expect(targetFor(LONG)).toBeGreaterThanOrEqual(4)
    expect(targetFor(LONG.repeat(4))).toBe(6)
  })
  test('a spread of themes comes before a second word of the same one', () => {
    const { segments } = dramatizeRichText([run('A horror of terror, dread and murder, told with humor over a gorgeous and quiet soundtrack tonight.')])
    expect(new Set(segments.map((s) => s.annotations.color).filter((c) => c !== 'default')).size).toBeGreaterThanOrEqual(3)
  })
  test('never two in a row, nor the same idea twice', () => {
    expect(coloured(dramatizeRichText([run('Creeping dread and a suspect among suspects in an old house by the sea at night.')]).segments)).toEqual(['Creeping', 'suspect'])
  })
})

describe('entries that have some already', () => {
  test('one short of its share is topped up, and what was there stays', () => {
    const runs = [run('A dark '), run('comedy', { color: 'green', italic: true }), run(' about grotesque meals served to peculiar guests, on orders from a sinister voice.')]
    const { segments, highlighted } = dramatizeRichText(runs)
    expect(highlighted).toBe(2)
    expect(segments.find((s) => s.text.content === 'comedy').annotations).toMatchObject({ color: 'green', italic: true })
    expect(text(segments)).toBe(text(runs))
  })
  test('one with enough is left alone', () => {
    const { changed } = dramatizeRichText([run('A ', {}), run('horror', { color: 'red' }), run(' and a '), run('mystery', { color: 'blue' }), run(' with great '), run('art', { color: 'pink' }), run(' and secrets.')])
    expect(changed).toBe(false)
  })
  test('a second run changes nothing', () => {
    const once = dramatizeRichText([run(LONG)])
    expect(once.highlighted).toBeGreaterThanOrEqual(4)
    expect(dramatizeRichText(once.segments).changed).toBe(false)
  })
})

describe('what must survive', () => {
  test('emphasis and links on the words around and on the word itself', () => {
    const { segments } = dramatizeRichText([run('A tough detective', { bold: true }, { url: 'https://x.test' }), run(' walks in.')])
    const hit = segments.find((s) => s.text.content === 'detective')
    expect(hit.annotations).toMatchObject({ bold: true, color: 'blue' })
    expect(hit.text.link).toEqual({ url: 'https://x.test' })
    expect(segments.at(-1).annotations.bold).toBe(false)
  })
  test('struck-through text, code and mentions are not touched', () => {
    const mention = { type: 'mention', mention: { type: 'page', page: { id: 'p' } }, plain_text: 'A mystery', annotations: { color: 'default' } }
    const { segments, changed } = dramatizeRichText([run('mystery', { strikethrough: true }), run(' horror ', { code: true }), mention])
    expect(changed).toBe(false)
    expect(segments.at(-1)).toMatchObject({ type: 'mention', mention: mention.mention })
  })
  test('typed ** becomes bold and copied &amp; becomes &, even with nothing to colour', () => {
    const { segments, changed, highlighted } = dramatizeRichText([run('Ron **returns** &amp; walks.')])
    expect([changed, highlighted]).toEqual([true, 0])
    expect(text(segments)).toBe('Ron returns & walks.')
    expect(segments.find((s) => s.text.content === 'returns').annotations.bold).toBe(true)
    expect(text(dramatizeRichText([run('A **'), run('classic', { color: 'orange' }), run('** tale.')]).segments)).toBe('A classic tale.')
  })
  test('nothing in, nothing out', () => {
    for (const none of [undefined, [], [run('')]]) expect(dramatizeRichText(none)).toMatchObject({ highlighted: 0, changed: false })
  })
})

test('each theme has its own colour', () => {
  expect(new Set(THEMES.map((t) => t.format.color)).size).toBe(THEMES.length)
})
