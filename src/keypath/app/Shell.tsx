import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppContext, type KeyPathApp } from './context'
import { translate } from './i18n'
import { EngagementLog, type Door } from './log'
import { DEFAULT_PROFILE_SETTINGS, ProfileRepo, type Profile, type ProfileSettings } from './profiles'
import { hrefOf, navigate, useRoute, type Route } from './router'
import { indexedDbStore, type KeyValueStore } from './store'
import { useWakeLock } from '../../shared/useWakeLock'
import { useBusy } from '../../shared/busy'
import { useReminderSync } from './reminder'
import { WhoIsPlaying } from './screens/WhoIsPlaying'
import { ErrorBoundary } from './ErrorBoundary'
import { Home } from './screens/Home'
import { SettingsScreen } from './screens/SettingsScreen'
import { DiagnosticsScreen, prefetchDiagnostics } from './screens/DiagnosticsScreen'
import { SongsHome } from './songs/SongsHome'
import { ImportSong } from './songs/ImportSong'
import { PlayScreen } from './songs/PlayScreen'
import { ConnectWizard } from './connect/ConnectWizard'
import { JourneyHome } from './journey/JourneyHome'
import { StepScreen } from './journey/StepScreen'
import { StudioScreen } from './studio/StudioScreen'
import { ChallengesHome } from './challenges/ChallengesHome'
import { NoteRaceScreen } from './challenges/NoteRaceScreen'
import { EchoScreen } from './challenges/EchoScreen'
import { ChordCatchScreen } from './challenges/ChordCatchScreen'
import { EarScreen } from './challenges/EarScreen'
import { ReadPlayScreen } from './challenges/ReadPlayScreen'
import { ProgressScreen } from './progress/ProgressScreen'
import { Notice, useNotice } from './Notice'
import styles from './app.module.css'

/** The door a screen belongs to, for Progress's time per door; null for Home, Settings and the like. */
export function doorOf(route: Route): Door | null {
  switch (route.name) {
    case 'door':
      return route.door
    case 'songImport':
    case 'play':
      return 'songs'
    case 'journeyStep':
      return 'journey'
    case 'challenge':
      return 'challenges'
    case 'studio':
      return 'studio'
    default:
      return null
  }
}

/**
 * The KeyPath app: who's playing, the four doors, settings, diagnostics.
 * Everything is kept on this phone (store.ts).
 */
export function Shell({ store = indexedDbStore }: { store?: KeyValueStore }) {
  const profiles = useMemo(() => new ProfileRepo(store), [store])
  const log = useMemo(() => new EngagementLog(store), [store])
  const route = useRoute()
  useReminderSync(profiles, log)
  const [loaded, setLoaded] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [settings, setSettings] = useState<ProfileSettings>(DEFAULT_PROFILE_SETTINGS)
  const sessionStart = useRef<number | null>(null)

  const startSession = useCallback(
    (p: Profile) => {
      sessionStart.current = Date.now()
      void log.add(p.id, { type: 'session_start' })
    },
    [log],
  )
  const endSession = useCallback(
    (p: Profile | null) => {
      if (!p || sessionStart.current === null) return
      void log.add(p.id, { type: 'session_end', durationMs: Date.now() - sessionStart.current })
      sessionStart.current = null
    },
    [log],
  )

  const load = useCallback(async () => {
    const current = await profiles.current()
    setProfile(current)
    setSettings(current ? await profiles.settings(current.id) : DEFAULT_PROFILE_SETTINGS)
    setLoaded(true)
    return current
  }, [profiles])

  // First load: open straight into this phone's player, if there is one.
  const booted = useRef(false)
  useEffect(() => {
    if (booted.current) return
    booted.current = true
    void load().then((current) => {
      if (current) startSession(current)
    })
  }, [load, startSession])

  // A session ends when KeyPath leaves the screen, and a new one starts on return.
  useEffect(() => {
    const onVisibility = () => {
      if (!profile) return
      if (document.visibilityState === 'hidden') endSession(profile)
      else if (sessionStart.current === null) startSession(profile)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [profile, startSession, endSession])

  // Back on Home from a door: the door's time stops here (Progress). A detour to
  // Settings or the connection wizard mid-song still counts to the door.
  const openDoor = useRef<Door | null>(null)
  useEffect(() => {
    if (!profile) return
    const door = doorOf(route)
    if (door) openDoor.current = door
    else if ((route.name === 'home' || route.name === 'start') && openDoor.current) {
      void log.add(profile.id, { type: 'door_left', door: openDoor.current })
      openDoor.current = null
    }
  }, [route, profile, log])

  // Hands are on the keys, not the phone: the screen stays on for as long as
  // KeyPath is open, on every screen (Gabriel's ask, 2026-12-04; it used to sleep
  // on Home, the lists and Settings, and went dark between songs). Chrome drops
  // the lock when the page is hidden, so leaving the app or locking the phone
  // still lets it sleep; the hook takes the lock back on return.
  useWakeLock(true, { busy: false })
  // Nothing speaks up while she plays: only on Home and in Settings.
  useBusy(route.name !== 'start' && route.name !== 'home' && route.name !== 'settings')

  // Diagnostics is its own download: fetched once KeyPath has settled, so it is cached for offline.
  useEffect(() => {
    const timer = setTimeout(prefetchDiagnostics, 5000)
    return () => clearTimeout(timer)
  }, [])

  // Language drives the page's own lang attribute too (screen readers, hyphenation).
  useEffect(() => {
    document.documentElement.lang = settings.language
  }, [settings.language])

  // The same function until the language changes: screens that read with it in an effect
  // (Today's "next") don't read again on every render of the shell.
  const language = settings.language
  const t = useCallback<KeyPathApp['t']>((key, vars) => translate(language, key, vars), [language])

  const { notice, notify, dismiss, dropUndo } = useNotice()
  const href = hrefOf(route)
  useEffect(() => dropUndo(), [href, dropUndo])

  const app: KeyPathApp = {
    notify,
    dropUndo,
    store,
    profiles,
    log,
    profile,
    settings,
    t,
    updateSetting: async (key, value) => {
      if (!profile) return
      const from = settings[key]
      setSettings((s) => ({ ...s, [key]: value }))
      // Merged into the settings as stored now: KeyPath open twice (the installed app and a
      // browser tab) would otherwise undo one window's change from the other's older copy.
      const next = await profiles.updateSettings(profile.id, (s) => ({ ...s, [key]: value }))
      setSettings(next)
      await log.add(profile.id, { type: 'setting_changed', key, from, to: value })
    },
    choose: async (p) => {
      openDoor.current = null
      endSession(profile)
      await profiles.setCurrent(p?.id ?? null)
      setProfile(p)
      setSettings(p ? await profiles.settings(p.id) : DEFAULT_PROFILE_SETTINGS)
      if (p) startSession(p)
    },
    removeProfile: async (p) => {
      if (profile?.id === p.id) {
        // No session_end for a player being deleted: it would only re-create their log.
        sessionStart.current = null
        await profiles.setCurrent(null)
        setProfile(null)
        setSettings(DEFAULT_PROFILE_SETTINGS)
      }
      await log.settled()
      await profiles.remove(p.id)
    },
    reload: async () => {
      await load()
    },
  }

  if (!loaded) return null

  // Without a player, every screen but Diagnostics leads to "Who's playing?".
  const effective = !profile && route.name !== 'diagnostics' ? 'who' : route.name === 'start' ? 'home' : route.name
  return (
    <AppContext.Provider value={app}>
      <div className={styles.app}>
        <div key={href} className={styles.view}>
        <ErrorBoundary title={app.t('crashTitle')} body={app.t('crashBody')} home={app.t('crashHome')} reload={app.t('crashReload')} onHome={() => navigate({ name: 'home' }, { replace: true })}>
        {effective === 'who' && <WhoIsPlaying onChosen={() => navigate({ name: 'home' }, { replace: true })} />}
        {effective === 'home' && <Home />}
        {effective === 'door' && route.name === 'door' && route.door === 'songs' && <SongsHome />}
        {effective === 'door' && route.name === 'door' && route.door === 'journey' && <JourneyHome />}
        {effective === 'door' && route.name === 'door' && route.door === 'challenges' && <ChallengesHome />}
        {effective === 'door' && route.name === 'door' && route.door === 'studio' && <StudioScreen />}
        {effective === 'songImport' && <ImportSong />}
        {effective === 'play' && route.name === 'play' && <PlayScreen songId={route.songId} />}
        {effective === 'settings' && route.name === 'settings' && <SettingsScreen at={route.at} />}
        {effective === 'diagnostics' && <DiagnosticsScreen />}
        {effective === 'connect' && <ConnectWizard />}
        {effective === 'progress' && <ProgressScreen />}
        {effective === 'studio' && route.name === 'studio' && <StudioScreen key={route.songId} songId={route.songId} />}
        {effective === 'challenge' && route.name === 'challenge' && (route.game === 'race' ? <NoteRaceScreen /> : route.game === 'chord' ? <ChordCatchScreen /> : route.game === 'ear' ? <EarScreen /> : route.game === 'read' ? <ReadPlayScreen /> : <EchoScreen />)}
        {effective === 'journeyStep' && route.name === 'journeyStep' && <StepScreen stepId={route.step} />}
        </ErrorBoundary>
        </div>
        <Notice notice={notice} dismiss={dismiss} top={effective === 'play' || effective === 'challenge' || effective === 'journeyStep'} />
      </div>
    </AppContext.Provider>
  )
}
