// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { SETTINGS_KEY, loadSettings, saveSettings } from './settings'

describe('the look (Settings → Look)', () => {
  beforeEach(() => localStorage.clear())

  it('is the stage unless classic was chosen, and keeps the choice', () => {
    expect(loadSettings().look).toBe('stage')
    saveSettings({ ...loadSettings(), look: 'classic' })
    expect(loadSettings().look).toBe('classic')
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ look: 'nonsense' }))
    expect(loadSettings().look).toBe('stage')
  })
})
