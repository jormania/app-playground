// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { LOOM_PAIRS, SOLARIZED_PAIRS, SOL_PAIRS, THEMED, setThemes, themesNow } from './appThemes'
import { PRESETS as JOURNAL } from '../../journal/theme.js'
import { PRESETS as SOL } from '../../sol-odyssey/lib/theme.ts'
import { PRESETS as LOOM } from '../../loom/lib/theme.js'

// Mat Days writes to IndexedDB, which the test page doesn't have.
const apps = THEMED.filter((a) => a.title !== 'Mat Days')
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

describe('one light and dark for every app', () => {
  it('sets them all, and reads them back', async () => {
    for (const mode of ['dark', 'light', 'system']) {
      expect(await setThemes(mode, apps, 'dark')).toEqual([])
      expect(themesNow(apps, 'dark')).toEqual({ mode, differ: [] })
    }
  })

  it('names an app that was changed afterwards', async () => {
    await setThemes('dark', apps, 'light')
    localStorage.setItem('tempo:theme', 'light')
    expect(themesNow(apps, 'light')).toEqual({ mode: 'dark', differ: ['Tempo'] })
  })

  it('keeps a palette that is already of the right kind, and takes its other half otherwise', async () => {
    localStorage.setItem('jod_theme', 'quiet-light')
    await setThemes('light', apps)
    expect(localStorage.getItem('jod_theme')).toBe('quiet-light')
    await setThemes('dark', apps)
    expect(localStorage.getItem('jod_theme')).toBe('octagon')
  })

  it('leaves the rest of an app’s settings alone', async () => {
    localStorage.setItem('radarb_prefs', JSON.stringify({ lang: 'ro' }))
    await setThemes('dark', apps)
    expect(JSON.parse(localStorage.getItem('radarb_prefs'))).toEqual({ lang: 'ro', theme: 'dark' })
  })

  it('pairs every palette the apps offer', () => {
    const ids = (pairs) => pairs.flat().sort()
    expect(ids(SOLARIZED_PAIRS)).toEqual(JOURNAL.map((p) => p.id).sort())
    expect(ids(LOOM_PAIRS)).toEqual(LOOM.map((p) => p.id).sort())
    expect(ids(SOL_PAIRS)).toEqual(SOL.map((p) => p.id).sort())
  })
})
