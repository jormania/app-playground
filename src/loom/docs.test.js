import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { TERMS } from './lib/lexicon.js'

// The guide and LOOM.md drifted from the app once already (LOOM_AUDIT.md §8):
// they described buttons that had been removed. This pins the labels the guide
// tells people to tap to the lexicon that renders them, and keeps retired
// controls out of both documents.
const root = resolve(__dirname, '../..')
const guide = readFileSync(resolve(root, 'public/loom-guide.html'), 'utf8')
const maintainer = readFileSync(resolve(root, 'LOOM.md'), 'utf8')

describe('Loom docs stay in step with the app', () => {
  it('names controls by the labels the app shows', () => {
    for (const key of ['setAsRhythm', 'rhythmHistory', 'trash', 'planWeek', 'moreMenu', 'showWoven', 'foldWoven']) {
      const label = TERMS[key].loom.replace(/^The /, '')
      expect(guide.toLowerCase(), `guide should mention "${label}" (${key})`).toContain(label.toLowerCase())
    }
  })

  it('never mentions a retired control', () => {
    const retired = ['Rhythm order', 'Interface style', 'top of each group', 'Reset warp banners', 'floating pill', 'unwoven only', '<b>View</b>', 'the ✂', 'day chips']
    for (const phrase of retired) {
      expect(guide.toLowerCase(), `guide mentions "${phrase}"`).not.toContain(phrase.toLowerCase())
    }
    for (const phrase of ['Interface style** picker', 'Rhythm order** toolbar']) {
      expect(maintainer, `LOOM.md mentions "${phrase}"`).not.toContain(phrase)
    }
  })

  it('does not promise that Re-warp carries missed routine threads', () => {
    expect(guide).not.toMatch(/Re-warp[^.]*(will )?offer to carry it forward/)
  })
})
