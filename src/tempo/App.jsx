import { useEffect, useState } from 'react'
import { useBackToClose } from '../shared/useBackToClose'
import { ConfirmModal } from '../ds'
import { ModePicker } from './components/ModePicker'
import { PresetSetup } from './components/PresetSetup'
import { CustomSetup } from './components/CustomSetup'
import { Player } from './components/Player'
import { MODES } from './lib/modes'
import { loadActiveSession, clearActiveSession } from './lib/storage'
import { usableSession } from './lib/validate'
import { unlockAudio } from './lib/sound'
import { unlockSpeech } from './lib/speech'
import { IMPORT_PREFIX, decodeRoutines, loadRoutines, mergeImported, persistRoutines } from './lib/routines'

// Routines arriving in the link's hash (#import=…): a backup being restored or
// a routine someone shared. Read once at load; the hash is cleared either way
// so a reload doesn't ask again.
function readImport() {
  if (typeof window === 'undefined' || !window.location.hash.startsWith(IMPORT_PREFIX)) return null
  return { routines: decodeRoutines(window.location.hash.slice(IMPORT_PREFIX.length)) }
}

function clearHash() {
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
}

export default function App() {
  // If a practice was left running when the app closed, pick it back up —
  // unless the snapshot is malformed or more than 12 hours old, in which case
  // it's dropped and the app opens on the home screen as usual.
  const [resume] = useState(() => {
    const saved = loadActiveSession()
    const usable = usableSession(saved, new Set(Object.keys(MODES)))
    if (saved && !usable) clearActiveSession()
    return usable
  })

  const [view, setView] = useState(() => (resume ? 'player' : 'home'))
  const [modeId, setModeId] = useState(() => resume?.modeId ?? null)
  const [segments, setSegments] = useState(() => resume?.segments ?? [])
  // A key that changes each session, so the Player (and its engine) remounts clean.
  const [sessionKey, setSessionKey] = useState(0)

  const [incoming, setIncoming] = useState(readImport)

  useEffect(() => {
    if (incoming) clearHash()
  }, [incoming])

  const mode = modeId ? MODES[modeId] : null

  function acceptImport() {
    const existing = loadRoutines()
    const merged = mergeImported(existing, incoming.routines)
    persistRoutines(merged, merged[existing.length].id)
    setIncoming(null)
    setModeId('custom')
    setView('setup')
  }

  function handleSelectMode(id) {
    setModeId(id)
    setView('setup')
  }

  function handleStart(builtSegments) {
    // Still inside the Begin tap: the one moment iOS lets audio start.
    unlockAudio()
    unlockSpeech()
    setSegments(builtSegments)
    setSessionKey((k) => k + 1)
    setView('player')
  }

  function handleQuickStart(id, builtSegments) {
    setModeId(id)
    handleStart(builtSegments)
  }

  function handleExit() {
    clearActiveSession()
    setView('home')
    setModeId(null)
    setSegments([])
  }

  // The phone's Back returns to the home screen instead of leaving the app. (The Player
  // answers it itself: a practice takes two.)
  useBackToClose(view === 'setup', () => setView('home'))

  let screen
  if (view === 'home') {
    screen = <ModePicker onSelect={handleSelectMode} onQuickStart={handleQuickStart} />
  } else if (view === 'setup') {
    const onBack = () => setView('home')
    screen = mode.isCustom ? (
      <CustomSetup onStart={handleStart} onBack={onBack} />
    ) : (
      <PresetSetup mode={mode} onStart={handleStart} onBack={onBack} />
    )
  } else {
    screen = (
      <Player
        key={sessionKey}
        mode={mode}
        segments={segments}
        resumeFrom={view === 'player' && resume && sessionKey === 0 ? resume : null}
        onExit={handleExit}
      />
    )
  }

  return (
    <>
      {screen}
      {incoming && view !== 'player' && (
        <ConfirmModal
          isOpen
          title={incoming.routines ? 'Add routines from this link?' : 'This link can’t be read'}
          message={
            incoming.routines
              ? `${incoming.routines.map((r) => `“${r.name}”`).join(', ')} will be added to Custom, beside the routines you already have. Nothing is replaced.`
              : 'It may have been cut short when it was copied. Nothing was changed.'
          }
          confirmText={incoming.routines ? 'Add' : 'OK'}
          onConfirm={incoming.routines ? acceptImport : () => setIncoming(null)}
          onCancel={() => setIncoming(null)}
        />
      )}
    </>
  )
}
