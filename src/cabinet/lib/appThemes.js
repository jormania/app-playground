// Light and dark for every app at once, set from the Cabinet's "All my apps" page.
//
// There is no shared setting behind it. Each app keeps its own choice where it always did
// (its page paints from that before anything loads), and this writes them all. So an app
// changed afterwards simply differs, and nothing has to know about "following" or not.
//
// Apps with palettes rather than light and dark get the palette's other half, and only when
// the one they have is of the wrong kind: a chosen Quiet Light stays under "light".
import { readJson, writeJson, readSessionJson, writeSessionJson } from '../../shared/storage'
import { systemPrefersDark } from '../../shared/theme.ts'

const raw = (key) => { try { return localStorage.getItem(key) } catch { return null } }
const setRaw = (key, value) => { try { localStorage.setItem(key, value) } catch { /* private mode */ } }
const known = (v) => (v === 'light' || v === 'dark' ? v : 'system')

/** Kept as a bare word. */
const word = (key, unset = 'system') => ({ get: () => { const v = raw(key); return v === 'system' ? v : v ? known(v) : unset }, set: (mode) => setRaw(key, mode) })
/** A field of the app's settings, where nothing at all means "as the phone". */
const field = (key, { blank = false } = {}) => ({
  get: () => known(readJson(key, null)?.theme),
  set: (mode) => { writeJson(key, { ...(readJson(key, null) ?? {}), theme: blank && mode === 'system' ? null : mode }) },
})
/** Named palettes: `pairs` is dark ↔ light. The app doesn't follow the phone by itself. */
const palettes = (key, pairs, unset) => {
  const dark = pairs.map(([d]) => d), light = pairs.map(([, l]) => l)
  const now = () => { const v = raw(key); return dark.includes(v) || light.includes(v) ? v : unset }
  return {
    fixed: true,
    get: () => (dark.includes(now()) ? 'dark' : 'light'),
    set: (mode) => {
      const id = now()
      if (mode === 'dark' && light.includes(id)) setRaw(key, dark[light.indexOf(id)])
      if (mode === 'light' && dark.includes(id)) setRaw(key, light[dark.indexOf(id)])
    },
  }
}

export const SOLARIZED_PAIRS = [['solarized-dark', 'solarized-light'], ['octagon', 'quiet-light'], ['spectrum', 'filter-sun']]
export const WANDERLIST_PAIRS = [['atlas-night', 'atlas-day'], ...SOLARIZED_PAIRS]
export const SOL_PAIRS = [['indigo-dark', 'indigo-light'], ['octagon', 'quiet-light'], ['ristretto', 'filter-sun'], ['spectrum', 'solarized-light']]
export const LOOM_PAIRS = [['twilight', 'parchment']]

// WhereItWent keeps its settings for this tab only when "Remember me" is off.
const WIW = 'whereItWent_config'
const whereItWent = {
  fixed: true,
  get: () => { const t = (readJson(WIW, null) ?? readSessionJson(WIW, null))?.theme; return t === 'light' || t === 'dark' ? t : systemPrefersDark() ? 'dark' : 'light' },
  set: (mode) => {
    const kept = readJson(WIW, null)
    if (kept) writeJson(WIW, { ...kept, theme: mode })
    else {
      const tab = readSessionJson(WIW, null)
      if (tab) writeSessionJson(WIW, { ...tab, theme: mode })
      else writeJson(WIW, { theme: mode })
    }
  },
}

// InFlow reads settings with nothing but a theme in them as someone who had used it before, so
// they go through its own loader.
const inflow = {
  get: () => known(readJson('inflow:settings', null)?.theme),
  set: async (mode) => {
    const { loadSettings, saveSettings } = await import('../../inflow/store/settings.ts')
    saveSettings({ ...loadSettings(), theme: mode })
  },
}

// Mat Days keeps it with its other preferences in IndexedDB; the page paints from a copy.
const MAT_KEY = 'stillflow:theme'
const matDays = {
  get: () => known(readJson(MAT_KEY, 'system')),
  set: async (mode) => {
    const { openRepo } = await import('../../mat-days/store/repo.ts')
    const repo = openRepo()
    await repo.putPreferences({ ...(await repo.load()).preferences, theme: mode })
    writeJson(MAT_KEY, mode)
  },
}
const jsonWord = (key) => ({ get: () => known(readJson(key, null)), set: (mode) => writeJson(key, mode === 'system' ? null : mode) })
/** The word itself as JSON, "system" included. */
const jsonMode = (key) => ({ get: () => known(readJson(key, 'system')), set: (mode) => writeJson(key, mode) })

export const THEMED = [
  { title: 'Daily Stoic', ...word('daily-stoic:theme') },
  { title: 'End Credits', ...jsonMode('end-credits:theme') },
  { title: 'Fit Check', ...field('fitCheck_config', { blank: true }) },
  { title: 'InFlow', ...inflow },
  { title: 'Journal of Delights', ...palettes('jod_theme', SOLARIZED_PAIRS, 'solarized-dark') },
  { title: 'Law of the Day', ...word('lawofday:theme') },
  { title: 'Lexi5', ...field('lexi5_config', { blank: true }) },
  { title: 'Liner Notes', ...jsonMode('liner-notes:theme') },
  { title: 'Loom', ...palettes('loom:theme', LOOM_PAIRS, 'twilight') },
  { title: 'Marginalia', ...jsonMode('marginalia:theme') },
  { title: 'Marquee', ...field('marquee_prefs') },
  { title: 'Mat Days', ...matDays },
  { title: 'Radar-B', ...field('radarb_prefs') },
  { title: 'Silva', ...jsonWord('silva:theme') },
  { title: 'Sol Odyssey', ...palettes('sol-odyssey:theme', SOL_PAIRS, 'indigo-light') },
  { title: 'Tempo', ...word('tempo:theme', 'light') },
  { title: 'The Long Listen', ...jsonMode('long-listen:theme') },
  { title: 'Wanderlist', ...palettes('wanderlist_theme', WANDERLIST_PAIRS, 'atlas-day') },
  { title: 'WhereItWent', ...whereItWent },
]

/** What an app without a "same as the phone" of its own should hold for a choice. */
const wanted = (app, mode, phone) => (mode === 'system' && app.fixed ? phone : mode)

/** The choice most apps hold, and the ones that differ from it. */
export function themesNow(apps = THEMED, phone = systemPrefersDark() ? 'dark' : 'light') {
  const held = apps.map((a) => a.get())
  const score = (mode) => apps.filter((a, i) => held[i] === wanted(a, mode, phone)).length
  const [mode] = ['system', 'light', 'dark'].sort((a, b) => score(b) - score(a))
  return { mode, differ: apps.filter((a, i) => held[i] !== wanted(a, mode, phone)).map((a) => a.title) }
}

/** Set every app. Nothing stops at one that fails; those are named. */
export async function setThemes(mode, apps = THEMED, phone = systemPrefersDark() ? 'dark' : 'light') {
  const failed = []
  for (const app of apps) {
    try { await app.set(wanted(app, mode, phone)) } catch { failed.push(app.title) }
  }
  return failed
}
