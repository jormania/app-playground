// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SETTINGS_KEY, THEME_KEY, loadSettings, saveSettings } from './settings'
import { DEFAULT_TIME_ZONE } from '../domain/week'

const store = (value: unknown) => localStorage.setItem(SETTINGS_KEY, JSON.stringify(value))

describe('loadSettings / saveSettings', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.unstubAllEnvs())

  it('reads defaults from an empty store', () => {
    const s = loadSettings()
    expect(s).toMatchObject({
      notionToken: '',
      notionPage: '',
      textSize: 'standard',
      timeZone: DEFAULT_TIME_ZONE,
      theme: 'system',
      look: 'stage',
      justTheMusic: false,
      hideSkipped: true,
      standingPlaylist: true,
      demo: false,
    })
  })

  describe('demo mode never reaches production', () => {
    it('is honoured in development when stored as true', () => {
      vi.stubEnv('DEV', true)
      store({ demo: true })
      expect(loadSettings().demo).toBe(true)
    })

    it('is ignored in a production build, whatever is left in storage', () => {
      vi.stubEnv('DEV', false)
      store({ demo: true })
      expect(loadSettings().demo).toBe(false)
    })

    it('needs a real true, not a truthy value', () => {
      vi.stubEnv('DEV', true)
      store({ demo: 'true' })
      expect(loadSettings().demo).toBe(false)
    })
  })

  it('keeps the theme under its own key and reads anything but light/dark as system', () => {
    saveSettings({ ...loadSettings(), theme: 'dark' })
    expect(JSON.parse(localStorage.getItem(THEME_KEY)!)).toBe('dark')
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)!)).not.toHaveProperty('theme')
    expect(loadSettings().theme).toBe('dark')

    localStorage.setItem(THEME_KEY, JSON.stringify('light'))
    expect(loadSettings().theme).toBe('light')
    localStorage.setItem(THEME_KEY, JSON.stringify('sepia'))
    expect(loadSettings().theme).toBe('system')
  })

  it('never saves the shared Anthropic key with the settings', () => {
    saveSettings({ ...loadSettings(), anthropicKey: 'sk-ant-secret', notionToken: 'secret_x' })
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY)!)
    expect(saved).not.toHaveProperty('anthropicKey')
    expect(saved.notionToken).toBe('secret_x')
    expect(loadSettings().notionToken).toBe('secret_x')
  })

  it('falls back to the default time zone when the stored one is invalid', () => {
    store({ timeZone: 'Not/AZone' })
    expect(loadSettings().timeZone).toBe(DEFAULT_TIME_ZONE)
    store({ timeZone: 42 })
    expect(loadSettings().timeZone).toBe(DEFAULT_TIME_ZONE)
  })

  it('canonicalises a zone saved untrimmed', () => {
    store({ timeZone: 'Europe/London ' })
    expect(loadSettings().timeZone).toBe('Europe/London')
  })

  it('falls back to the build env Spotify Client ID only when the stored one is empty', async () => {
    // ENV_CLIENT_ID is read once when the module loads, so load it afresh with the env set.
    vi.stubEnv('VITE_LONG_LISTEN_SPOTIFY_CLIENT_ID', 'from-env')
    vi.resetModules()
    const fresh = await import('./settings')
    store({ spotifyClientId: 'mine' })
    expect(fresh.loadSettings().spotifyClientId).toBe('mine')
    store({ spotifyClientId: '' })
    expect(fresh.loadSettings().spotifyClientId).toBe('from-env')
    localStorage.clear()
    expect(fresh.loadSettings().spotifyClientId).toBe('from-env')
  })

  it('reads textSize as large or standard, nothing else', () => {
    store({ textSize: 'large' })
    expect(loadSettings().textSize).toBe('large')
    store({ textSize: 'huge' })
    expect(loadSettings().textSize).toBe('standard')
  })

  it('reads non-string credentials as empty', () => {
    store({ notionToken: 123, notionPage: { a: 1 } })
    const s = loadSettings()
    expect(s.notionToken).toBe('')
    expect(s.notionPage).toBe('')
  })

  it('treats the two default-on switches as on unless explicitly false', () => {
    store({ hideSkipped: false, standingPlaylist: false, justTheMusic: true })
    expect(loadSettings()).toMatchObject({ hideSkipped: false, standingPlaylist: false, justTheMusic: true })
  })
})
