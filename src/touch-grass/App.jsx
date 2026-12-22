import { useState, useEffect, useRef } from 'react'
import DeparturePanel from './DeparturePanel.jsx'
import OutPanel from './OutPanel.jsx'
import ResultPanel from './ResultPanel.jsx'
import SettingsPanel from './SettingsPanel.jsx'
import MixerPanel from './MixerPanel.jsx'
import GeneratingPanel from './GeneratingPanel.jsx'
import ReliquaryPanel from './ReliquaryPanel.jsx'
import { RelicPanel } from './ResultPanel.jsx'
import TarotCard from './TarotCard.jsx'
import Stage from './Stage.jsx'
import Locus from './Locus.jsx'
import { useAmbientSound } from './useAmbientSound.js'
import { DEFAULT_MIX, MIX_VERSION, MAX_CUSTOM_MIXES, describeMix } from './mix.js'
import { buildBackup, backupFileName, parseBackup, mergeHistory, mergeMixes } from './backup.js'
import { saveFile } from '../shared/backup'
import { readJson, writeJson } from '../shared/storage'
import { useNotificationPermission } from './useNotificationPermission.js'
import { usePrefersReducedMotion } from './motion.js'
import { useBackToClose } from '../shared/useBackToClose'
import { useDailyCall } from './useDailyCall.js'
import { showWalkNotice, clearWalkNotice } from './walkNotice.js'
import { useWorld } from './world.jsx'
import { moonPhaseName } from './context.js'
import { weatherWord } from './weather.js'
import { rollTier, generateDiscovery } from './engine.js'

// a soft haptic tick at the two moments that matter (Android honours it; iOS
// Safari ignores navigator.vibrate, so this is a no-op there)
function buzz(pattern) {
  try { if (navigator.vibrate) navigator.vibrate(pattern) } catch (_) {}
}

const STORAGE_KEY = 'tg-react-state'
const API_KEY_STORAGE = 'tg-react-apikey'
const SOUND_STORAGE = 'tg-react-sound'
const STEREO_STORAGE = 'tg-react-stereo'
const VOICES_STORAGE = 'tg-react-voices'
const SIGNS_STORAGE = 'tg-react-signs'
const MOTION_STORAGE = 'tg-react-motion'
const CALL_STORAGE = 'tg-react-call'
const REMINDER_STORAGE = 'tg-react-walknotice'
const HISTORY_STORAGE = 'tg-react-history'
const VIEW_STORAGE = 'tg-react-view'
const THRESHOLD_STORAGE = 'tg-react-threshold'
const MIX_STORAGE = 'tg-react-mix'
const MIXES_STORAGE = 'tg-react-mixes'
const THRESHOLD_MODES = ['almanac', 'tonight', 'arc']
// Raised from 300 (2026-12): a find is ~300 bytes, so a thousand is ~300 KB, far
// inside localStorage's budget. The format is unchanged.
const HISTORY_CAP = 1000

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const s = JSON.parse(raw)
      // a generation that was interrupted by a reload would be stuck forever —
      // fall back to "out" so the walker can simply return again
      if (s.status === 'generating') return { ...s, status: 'out', pendingTier: null }
      return s
    }
  } catch (_) {}
  return { status: 'idle', departedAt: null, lastWalk: null, pendingTier: null }
}

function loadApiKey() {
  return localStorage.getItem(API_KEY_STORAGE) || ''
}

function loadSound() {
  return localStorage.getItem(SOUND_STORAGE) !== '0' // default on
}

function loadSigns() {
  return localStorage.getItem(SIGNS_STORAGE) !== '0' // default on
}

function loadMotion() {
  return localStorage.getItem(MOTION_STORAGE) !== '0' // default on
}

function loadStereo() {
  return localStorage.getItem(STEREO_STORAGE) !== '0' // default on
}

function loadVoices() {
  return localStorage.getItem(VOICES_STORAGE) !== '0' // default on
}

function loadCall() {
  return localStorage.getItem(CALL_STORAGE) !== '0' // default on
}

function loadReminder() {
  return localStorage.getItem(REMINDER_STORAGE) !== '0' // default on
}

function loadThreshold() {
  const v = localStorage.getItem(THRESHOLD_STORAGE)
  return THRESHOLD_MODES.includes(v) ? v : 'almanac' // default: the living-world almanac
}

// The stored mix carries a version stamp; a mix saved under an older engine
// (whose numbers meant something else) is dropped rather than misread.
function loadMix() {
  try {
    const raw = localStorage.getItem(MIX_STORAGE)
    if (raw) {
      const s = JSON.parse(raw)
      if (s && s._v === MIX_VERSION) return { ...DEFAULT_MIX, ...s }
    }
  } catch (_) {}
  return { ...DEFAULT_MIX }
}

// user-saved Chorus blends: { _v, list: [{ id, name, mix }] } — versioned the
// same way, so pre-rewrite saves are cleared rather than played at wrong levels
function loadCustomMixes() {
  try {
    const raw = localStorage.getItem(MIXES_STORAGE)
    if (raw) {
      const s = JSON.parse(raw)
      if (s && s._v === MIX_VERSION && Array.isArray(s.list)) return s.list
    }
  } catch (_) {}
  return []
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE)
    if (raw) {
      const h = JSON.parse(raw)
      if (Array.isArray(h)) return h
    }
  } catch (_) {}
  return []
}

// which panel was open (Keeper / Reliquary / stepped-back Threshold), so closing
// and reopening the PWA returns to the exact screen
function loadView() {
  try {
    const raw = localStorage.getItem(VIEW_STORAGE)
    if (raw) {
      const v = JSON.parse(raw)
      return { settings: !!v.settings, reliquary: !!v.reliquary, departure: !!v.departure }
    }
  } catch (_) {}
  return { settings: false, reliquary: false, departure: false }
}

const LAST_BACKUP = 'backup:last:touch-grass'

export default function App() {
  const [state, setState] = useState(loadState)
  const [apiKey, setApiKey] = useState(loadApiKey)
  const [soundOn, setSoundOn] = useState(loadSound)
  const [stereoOn, setStereoOn] = useState(loadStereo)
  const [voicesOn, setVoicesOn] = useState(loadVoices)
  // the zodiac "Signs" overlay keeps its stored preference; its Keeper switch has
  // been hidden since before this pass (kept for later), so it is read-only here
  const [signsOn] = useState(loadSigns)
  const [motionOn, setMotionOn] = useState(loadMotion)
  const [callOn, setCallOn] = useState(loadCall)
  const [reminderOn, setReminderOn] = useState(loadReminder)
  const [thresholdMode, setThresholdMode] = useState(loadThreshold)
  const [mix, setMix] = useState(loadMix)
  const [customMixes, setCustomMixes] = useState(loadCustomMixes)
  const [history, setHistory] = useState(loadHistory)
  const [showSettings, setShowSettings] = useState(() => loadView().settings)
  const [showMixer, setShowMixer] = useState(false)
  const [showReliquary, setShowReliquary] = useState(() => loadView().reliquary)
  const [showDeparture, setShowDeparture] = useState(() => loadView().departure)
  const [departureKey, setDepartureKey] = useState(0)
  const [relicIndex, setRelicIndex] = useState(null) // a kept find being re-read
  const [mixBasis, setMixBasis] = useState(null)     // the scene/blend last chosen this session
  const [persisted, setPersisted] = useState(null)   // navigator.storage.persisted(), if known
  const [notifPerm, requestNotif] = useNotificationPermission()
  const osReduce = usePrefersReducedMotion()
  const still = !motionOn || osReduce
  const returning = useRef(false) // one return per walk, however many taps or notifications

  // Back (gesture, button) and Escape close the layer on top instead of leaving
  // the app: the Chorus, then the Keeper; a re-read find, then the Reliquary.
  const closeSettings = () => { setShowSettings(false); setDepartureKey(k => k + 1) }
  const closeReliquary = () => { setShowReliquary(false); setRelicIndex(null); setDepartureKey(k => k + 1) }
  useBackToClose(showSettings, closeSettings)
  useBackToClose(showMixer, () => setShowMixer(false))
  useBackToClose(showReliquary, closeReliquary)
  useBackToClose(relicIndex != null, () => setRelicIndex(null))
  const escRef = useRef(() => {})
  escRef.current = () => {
    if (showMixer) setShowMixer(false)
    else if (showSettings) closeSettings()
    else if (relicIndex != null) setRelicIndex(null)
    else if (showReliquary) closeReliquary()
  }
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') escRef.current() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // whether the browser has promised not to evict this site's storage
  useEffect(() => {
    try { navigator.storage?.persisted?.().then(p => setPersisted(!!p)).catch(() => {}) } catch (_) {}
  }, [])

  const { reveal: playReveal, depart: playDepart } = useAmbientSound(soundOn, mix, stereoOn, voicesOn)
  const world = useWorld()
  useDailyCall(callOn, world.coords, history, world.moments)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch (_) {}
  }, [state])

  useEffect(() => {
    try {
      localStorage.setItem(MIX_STORAGE, JSON.stringify({ ...mix, _v: MIX_VERSION }))
    } catch (_) {}
  }, [mix])

  useEffect(() => {
    try {
      localStorage.setItem(MIXES_STORAGE, JSON.stringify({ _v: MIX_VERSION, list: customMixes }))
    } catch (_) {}
  }, [customMixes])

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE, JSON.stringify(history))
    } catch (_) {}
  }, [history])

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_STORAGE, JSON.stringify({ settings: showSettings, reliquary: showReliquary, departure: showDeparture }))
    } catch (_) {}
  }, [showSettings, showReliquary, showDeparture])

  // raise the standing reminder while out; take it down whenever we're not
  useEffect(() => {
    if (state.status !== 'out') clearWalkNotice()
  }, [state.status])

  // while out, the browser tab quietly carries the walk — a glance at a
  // backgrounded tab or the recent-apps view becomes a gentle nudge back outside
  useEffect(() => {
    const base = 'Touch Grass'
    if (state.status !== 'out') { document.title = base; return }
    const update = () => {
      const min = Math.floor((Date.now() - state.departedAt) / 60000)
      document.title = `◷ Outside · ${min}m — ${base}`
    }
    update()
    const id = setInterval(update, 30000)
    return () => { clearInterval(id); document.title = base }
  }, [state.status, state.departedAt])

  // a notification tap reopens the app and asks to return — straight to the
  // result. Handle both a cold open (?return=1) and a focus of the live app
  // (a 'tg-return' message from the service worker). Kept in a ref so the
  // handlers always see the current state.
  const tryReturnRef = useRef(() => {})
  tryReturnRef.current = () => { if (state.status === 'out') returnFromWalk() }

  useEffect(() => {
    try {
      const p = new URLSearchParams(window.location.search)
      if (p.get('return') === '1') {
        p.delete('return')
        const qs = p.toString()
        window.history.replaceState({}, '', window.location.pathname + (qs ? `?${qs}` : ''))
        tryReturnRef.current()
      }
    } catch (_) {}
    const sw = navigator.serviceWorker
    if (!sw) return
    const onMsg = (e) => { if (e.data && e.data.type === 'tg-return') tryReturnRef.current() }
    sw.addEventListener('message', onMsg)
    return () => sw.removeEventListener('message', onMsg)
  }, [])

  function startWalk() {
    returning.current = false
    setShowDeparture(false)
    setState(prev => ({ ...prev, status: 'out', departedAt: Date.now(), pendingTier: null }))
    playDepart()
    if (reminderOn) showWalkNotice()
    buzz(18) // a single soft tick as you set out
  }

  async function returnFromWalk() {
    if (returning.current) return
    returning.current = true
    const durationMinutes = (Date.now() - state.departedAt) / 60000
    const tier = rollTier(durationMinutes)
    setState(prev => ({ ...prev, status: 'generating', pendingTier: tier }))
    const recent = (history || []).slice(0, 8).map(w => w && w.discovery && w.discovery.name).filter(Boolean)
    const ctx = { timeOfDay: world.timeOfDay, season: world.season, weather: world.weather, moon: world.moon, coords: world.coords, biome: world.biome, moments: world.moments, recent }
    const { discovery, isStatic, apiAttempted } = await generateDiscovery(tier, durationMinutes, apiKey, ctx)
    // the sky this find was kept under — a small memory carried by each relic
    const sky = {
      moon: world.moon ? moonPhaseName(world.moon.phase) : null,
      weather: world.weather ? weatherWord(world.weather.condition) : null,
      biome: world.biome || null,
      tod: world.timeOfDay || null,
    }
    const walk = { ts: Date.now(), durationMinutes, tier, discovery, isStatic, apiAttempted, sky }
    setState(prev => ({ ...prev, status: 'idle', departedAt: null, pendingTier: null, lastWalk: walk }))
    setHistory(prev => [walk, ...prev].slice(0, HISTORY_CAP))
    playReveal()
    buzz([0, 14, 70, 22]) // a gentle double-tick as the card turns over
  }

  // saving keeps the Keeper open (it says "Saved" in place); closing it refreshes
  // the Threshold, which reads the new key
  function saveApiKey(key) {
    try {
      if (key) localStorage.setItem(API_KEY_STORAGE, key)
      else localStorage.removeItem(API_KEY_STORAGE)
    } catch (_) {}
    setApiKey(key)
  }

  function toggleSound() {
    setSoundOn(prev => {
      const next = !prev
      localStorage.setItem(SOUND_STORAGE, next ? '1' : '0')
      return next
    })
  }

  function toggleStereo() {
    setStereoOn(prev => {
      const next = !prev
      localStorage.setItem(STEREO_STORAGE, next ? '1' : '0')
      return next
    })
  }

  function toggleVoices() {
    setVoicesOn(prev => {
      const next = !prev
      localStorage.setItem(VOICES_STORAGE, next ? '1' : '0')
      return next
    })
  }

  function toggleMotion() {
    setMotionOn(prev => {
      const next = !prev
      localStorage.setItem(MOTION_STORAGE, next ? '1' : '0')
      return next
    })
  }

  // Calls to go out. Turning them on is a real tap, so if the browser hasn't been
  // asked yet, ask now. (They are never asked for on an arbitrary first tap.)
  function setCall(next) {
    localStorage.setItem(CALL_STORAGE, next ? '1' : '0')
    setCallOn(next)
    if (next && notifPerm === 'default') requestNotif()
  }

  function setReminder(next) {
    localStorage.setItem(REMINDER_STORAGE, next ? '1' : '0')
    setReminderOn(next)
  }

  function chooseThreshold(mode) {
    const next = THRESHOLD_MODES.includes(mode) ? mode : 'almanac'
    localStorage.setItem(THRESHOLD_STORAGE, next)
    setThresholdMode(next)
  }

  function updateMix(patch) { setMix(prev => ({ ...prev, ...patch })) }
  // back to the out-of-box Forest scene, keeping your own volume
  function resetMix() { setMix(prev => ({ ...DEFAULT_MIX, volume: prev.volume ?? DEFAULT_MIX.volume })) }

  // "+ save this mix" in the Chorus — names are capped at two words so a chip
  // never grows wide (mirrors Yoru's own saved-mixes UI)
  function saveCustomMix(name) {
    const trimmed = (name || '').trim().split(/\s+/).slice(0, 2).join(' ').slice(0, 18)
    if (!trimmed || customMixes.length >= MAX_CUSTOM_MIXES) return null
    const entry = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: trimmed, mix: { ...mix } }
    setCustomMixes(prev => [...prev, entry])
    return trimmed
  }
  function deleteCustomMix(id) {
    setCustomMixes(prev => prev.filter(m => m.id !== id))
  }

  // removing a find also takes it off the Discovery screen if it is still showing
  function forget(removed) {
    if (removed.some(w => state.lastWalk && w && w.ts === state.lastWalk.ts)) {
      setState(prev => ({ ...prev, lastWalk: null }))
    }
  }
  function clearAllHistory() { forget(history); setHistory([]); setRelicIndex(null) }
  function clearLastHistory() { forget(history.slice(0, 1)); setHistory(prev => prev.slice(1)); setRelicIndex(null) }

  // ---- backup (Keeper → Your collection) ----
  const backup = {
    adds: true,
    last: () => readJson(LAST_BACKUP, null),
    save: async () => {
      if (!history.length && !customMixes.length) return 'empty'
      const data = buildBackup({ history, customMixes, mix })
      const r = await saveFile(backupFileName(), JSON.stringify(data, null, 2), 'Touch Grass backup')
      if (r !== 'cancelled') writeJson(LAST_BACKUP, data.exportedAt)
      return r
    },
    read: (text) => {
      const parsed = parseBackup(text)
      if (!parsed.ok) return parsed
      const at = JSON.parse(text).exportedAt
      return { ok: true, value: parsed, from: Number.isNaN(Date.parse(at)) ? null : at }
    },
    restore: (parsed) => {
      const h = mergeHistory(history, parsed.history, HISTORY_CAP)
      const m = mergeMixes(customMixes, parsed.mixes, MAX_CUSTOM_MIXES)
      setHistory(h.history)
      if (m.added) setCustomMixes(m.list)
      const parts = [`Added ${h.added} ${h.added === 1 ? 'find' : 'finds'}`]
      if (h.skipped) parts.push(`${h.skipped} already here`)
      if (m.added) parts.push(`${m.added} saved ${m.added === 1 ? 'mix' : 'mixes'}`)
      return { ok: true, message: parts.join(', ') + '.' }
    },
  }
  function askToPersist() {
    try {
      navigator.storage?.persist?.().then(p => setPersisted(!!p)).catch(() => {})
    } catch (_) {}
  }

  const { status, departedAt, lastWalk } = state
  const mixLabel = describeMix(mix, customMixes, mixBasis)

  let panel, title, face = 'front', fill = false
  if (showMixer) {
    title = 'The Chorus'
    face = 'back'
    panel = <MixerPanel mix={mix} onChange={updateMix} onReset={resetMix} onClose={() => setShowMixer(false)} mixLabel={mixLabel} onBasis={setMixBasis} customMixes={customMixes} onSaveMix={saveCustomMix} onDeleteMix={deleteCustomMix} soundOn={soundOn} onToggleSound={toggleSound} stereoOn={stereoOn} onToggleStereo={toggleStereo} voicesOn={voicesOn} onToggleVoices={toggleVoices} />
  } else if (showSettings) {
    title = 'The Keeper'
    face = 'back'
    panel = (
      <SettingsPanel
        soundOn={soundOn} onToggleSound={toggleSound} mixLabel={mixLabel} onOpenMixer={() => setShowMixer(true)}
        thresholdMode={thresholdMode} onThreshold={chooseThreshold}
        motionOn={motionOn} onToggleMotion={toggleMotion} osReduce={osReduce}
        callOn={callOn} onToggleCall={setCall} reminderOn={reminderOn} onToggleReminder={setReminder}
        notifPerm={notifPerm} onRequestNotif={requestNotif}
        currentKey={apiKey} onSaveKey={saveApiKey}
        backup={backup} persisted={persisted} onPersist={askToPersist}
        onClose={closeSettings}
      />
    )
  } else if (showReliquary && relicIndex != null && history[relicIndex]) {
    title = 'The Reliquary'
    fill = true
    panel = <RelicPanel walk={history[relicIndex]} index={relicIndex} total={history.length} onPrev={() => setRelicIndex(i => Math.max(0, i - 1))} onNext={() => setRelicIndex(i => Math.min(history.length - 1, i + 1))} onClose={() => setRelicIndex(null)} />
  } else if (showReliquary) {
    title = 'The Reliquary'
    face = 'back'
    panel = <ReliquaryPanel history={history} onOpen={setRelicIndex} onClearLast={clearLastHistory} onClearAll={clearAllHistory} onClose={closeReliquary} />
  } else if (status === 'generating') {
    title = 'The Omen'
    panel = <GeneratingPanel tier={state.pendingTier} />
  } else if (status === 'out') {
    title = 'The Wandering'
    panel = <OutPanel departedAt={departedAt} onReturn={returnFromWalk} />
  } else if (lastWalk && !showDeparture) {
    title = 'The Discovery'
    panel = <ResultPanel lastWalk={lastWalk} onGoBack={() => { setShowDeparture(true); setDepartureKey(k => k + 1) }} />
  } else {
    title = 'The Threshold'
    panel = <DeparturePanel key={departureKey} onDepart={startWalk} apiKey={apiKey} fill={thresholdMode} />
  }

  const layerOpen = showSettings || showReliquary || showMixer

  // the masthead text inverts against the daily stage: cream on the dark midday
  // surface, dark ink on the pale dawn/dusk/night surfaces — readable either way
  const darkStage = world.timeOfDay === 'day'

  return (
    <div className={still ? 'tg-app tg-still' : 'tg-app'}>
      <Stage />
      <a className="tg-guide-link" href="/touch-grass-react-guide.html" target="_blank" rel="noopener" aria-label="The Guide (opens in a new tab)" title="The Guide">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <g fill="none" stroke="#e7c24a" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
            <path d="M12 6.8 C9.5 5.6 6 5.6 3.5 6 V17.6 C6 17.1 9.5 17.3 12 18.9 C14.5 17.3 18 17.1 20.5 17.6 V6 C18 5.6 14.5 5.6 12 6.8 Z" />
            <line x1="12" y1="6.8" x2="12" y2="18.9" />
          </g>
        </svg>
      </a>
      <header className={darkStage ? 'tg-masthead on-dark' : 'tg-masthead'}>
        <p className="tg-masthead-title">Touch Grass</p>
        <p className="tg-masthead-sub">A small rite for going outside</p>
      </header>
      <main className="tg-shell">
        <TarotCard
          title={title}
          face={face}
          showSigns={signsOn}
          motionOn={!still}
          fill={fill}
          onSettings={layerOpen ? null : () => setShowSettings(true)}
          onReliquary={layerOpen ? null : () => setShowReliquary(true)}
        >{panel}</TarotCard>
      </main>
      <Locus still={still} />
    </div>
  )
}
