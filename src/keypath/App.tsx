import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Button, SegmentedControl } from '../ds'
import { useWakeLock } from '../shared/useWakeLock'
import { PSR_E383_RANGE } from './midi/noteNames'
import { SimulatedConnection } from './midi/simulatedConnection'
import { WebMidiConnection } from './midi/webMidiConnection'
import { readEnvironment, type EnvironmentFacts } from './probe/environment'
import { ProbeSession } from './probe/probeSession'
import { TESTS } from './probe/diagnostics'
import { buildReport, countDrops } from './probe/report'
import { findYamahaOnUsb, type UsbFinding } from './probe/usb'
import { playTestTone, previewKeyboardOutput, readAudioDevices, watchAudioDevices, type AudioDeviceView, type HeardFrom, type ToneResult } from './probe/audioRouting'
import { SimpleSynth } from './probe/synth'
import { loadOutputLevel, saveOutputLevel, toggled, withLevel, type OutputLevel } from './probe/outputLevel'
import { setKeyboardLevel } from './probe/audioContext'
import { canShareReport, shareReport } from './probe/shareReport'
import { durationOf, echoed, messagesFor, NO_FINDINGS, type MidiOutFindings, type OutCheck } from './probe/midiOut'
import type { MidiEvent } from './midi/types'
import { MidiOutPanel } from './components/MidiOutPanel'
import { AudioPanel } from './components/AudioPanel'
import { EventLog } from './components/EventLog'
import { LivePanel } from './components/LivePanel'
import { PianoKeyboard } from './components/PianoKeyboard'
import { StatusPanel } from './components/StatusPanel'
import { TestPanel } from './components/TestPanel'
import styles from './components/probe.module.css'

type Source = 'webmidi' | 'simulated'

// Computer-keyboard piano for the simulator on a laptop: A W S E D F T G Y H U J K → C4…C5.
const KEYMAP: Record<string, number> = { a: 60, w: 61, s: 62, e: 63, d: 64, f: 65, t: 66, g: 67, y: 68, h: 69, u: 70, j: 71, k: 72 }

/**
 * One probe session for the page, opened the first time Diagnostics is and
 * kept: each visit used to make a new one and leave the last still bound to
 * the keyboard, handling every key for nobody.
 */
let pageSession: ProbeSession | null = null
const probeSession = () => (pageSession ??= new ProbeSession(new WebMidiConnection()))
/** Tests start each render with a session of its own, as a fresh page would. */
export function forgetProbeSession(): void {
  pageSession = null
}

export default function App() {
  const [session] = useState(probeSession)
  const snap = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const [env, setEnv] = useState<EnvironmentFacts | null>(null)
  const [usb, setUsb] = useState<UsbFinding | null>(null)
  const [copied, setCopied] = useState(false)
  const [shareNote, setShareNote] = useState<string | null>(null)
  const [tone, setTone] = useState<ToneResult | null>(null)
  const [heard, setHeard] = useState<HeardFrom | null>(null)
  const [devices, setDevices] = useState<AudioDeviceView | null>(null)
  const [deviceChanges, setDeviceChanges] = useState(0)
  const [soundOn, setSoundOn] = useState(true)
  const [output, setOutput] = useState<OutputLevel>(loadOutputLevel)
  const synth = useRef<SimpleSynth | null>(null)
  const [midiOut, setMidiOut] = useState<MidiOutFindings>(NO_FINDINGS)
  const [outRunning, setOutRunning] = useState<OutCheck | null>(null)
  const simulated = snap.sourceKind === 'simulated'
  const granted = snap.connection.access === 'granted'

  // The screen stays on for as long as KeyPath is open — hands are on the
  // keys, not the phone. Chrome drops the lock when the page is hidden; the
  // hook takes it back when the page is visible again.
  useWakeLock(true, { busy: false })

  useEffect(() => {
    readEnvironment().then(setEnv)
    findYamahaOnUsb(false).then(setUsb)
    readAudioDevices().then(setDevices)
    // No dispose on unmount: the session lives as long as the page, and
    // StrictMode's rehearsal unmount would otherwise detach it for good.
  }, [])

  useEffect(() => {
    setKeyboardLevel(output.level)
    saveOutputLevel(output)
  }, [output])

  // Plugging the Yamaha in may add a USB audio device; count each change the OS reports.
  useEffect(
    () =>
      watchAudioDevices((view) => {
        setDevices(view)
        setDeviceChanges((n) => n + 1)
      }),
    [],
  )

  // Re-read the MIDI permission once access settles, so the report says what Chrome now says.
  useEffect(() => {
    if (snap.connection.access === 'granted' || snap.connection.access === 'denied') readEnvironment().then(setEnv)
  }, [snap.connection.access])

  const switchSource = (next: string) => {
    if (next === snap.sourceKind) return
    session.use(next === 'simulated' ? new SimulatedConnection() : new WebMidiConnection())
    if (next === 'simulated') session.open()
  }

  const sim = simulated ? (session.source as SimulatedConnection) : null
  const press = useCallback((n: number) => sim?.press(n), [sim])
  const release = useCallback((n: number) => sim?.release(n), [sim])

  // Simulator notes get a sound; the real keyboard never does (it makes its own).
  useEffect(() => {
    if (!sim || !soundOn) return
    const voice = (synth.current ??= new SimpleSynth())
    const off = sim.onEvent((e) => {
      if (e.type === 'noteon') voice.noteOn(e.note, e.velocity).catch(() => {})
      else if (e.type === 'noteoff') voice.noteOff(e.note)
    })
    return () => {
      off()
      voice.allOff()
    }
  }, [sim, soundOn])

  useEffect(() => {
    if (!sim) return
    const down = (e: KeyboardEvent) => {
      const n = KEYMAP[e.key.toLowerCase()]
      if (n !== undefined && !e.repeat && !e.metaKey && !e.ctrlKey) sim.press(n)
    }
    const up = (e: KeyboardEvent) => {
      const n = KEYMAP[e.key.toLowerCase()]
      if (n !== undefined) sim.release(n)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [sim])

  // The on-screen keyboard shows what you play, not the Style's drums.
  const t = snap.player
  const held = useMemo(() => new Map(t.held.map((h) => [h.note, h.velocity])), [t.held])
  // While a test is running, mark its keys on the on-screen keyboard.
  const targets = useMemo(() => {
    const spec = snap.test && !snap.test.finished ? TESTS.find((x) => x.kind === snap.test!.kind) : undefined
    return spec?.targets ? new Set(spec.targets) : undefined
  }, [snap.test])
  const low = Math.min(PSR_E383_RANGE.low, t.lowest ?? Infinity)
  const high = Math.max(PSR_E383_RANGE.high, t.highest ?? -Infinity)

  // Phone → keyboard: schedule the check's messages on Web MIDI's own clock,
  // and listen meanwhile for the keyboard sending them back (an echo).
  const outPort = snap.connection.outputs?.find((o) => o.state === 'connected' && o.looksLikeYamaha) ?? snap.connection.outputs?.find((o) => o.state === 'connected') ?? null
  const runOut = (check: OutCheck) => {
    const source = session.source
    if (!source.send) return
    const start = performance.now() + 50
    const seen: MidiEvent[] = []
    const off = source.onEvent((e) => seen.push(e))
    for (const m of messagesFor(check)) source.send(m.data, start + m.at)
    setOutRunning(check)
    setMidiOut((f) => ({ ...f, port: outPort ? outPort.name || outPort.id : null }))
    setTimeout(() => {
      off()
      setOutRunning(null)
      if (check !== 'style') setMidiOut((f) => ({ ...f, notes: { ...f.notes, echoed: f.notes.echoed || echoed(start, seen, check) } }))
    }, durationOf(check) + 600)
  }

  const report = () => JSON.stringify(buildReport(snap, env, usb, { heard, tone, devices, deviceChanges, keyboardOutput: output }, midiOut), null, 2)
  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(report())
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      downloadReport()
    }
  }
  const sendReport = async () => {
    const outcome = await shareReport(report())
    // A failed share falls back to the clipboard, so the report is never lost.
    if (outcome === 'error' || outcome === 'unsupported') {
      await copyReport()
      setShareNote('Sharing failed, so the report was copied instead. Paste it into Claude.')
    } else {
      setShareNote(null)
    }
  }
  const downloadReport = () => {
    const url = URL.createObjectURL(new Blob([report()], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `keypath-probe-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <main className={styles.app}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.h1}>KeyPath</h1>
          <p className={styles.sub}>MIDI probe · PSR-E383 → {env?.model ?? 'Android phone'}</p>
        </div>
        <SegmentedControl
          wrap
          size="sm"
          value={snap.sourceKind}
          onChange={switchSource}
          options={[
            { value: 'webmidi' satisfies Source, label: 'Keyboard' },
            { value: 'simulated' satisfies Source, label: 'Simulator' },
          ]}
        />
      </header>

      <StatusPanel
        simulated={simulated}
        connection={snap.connection}
        env={env}
        usb={usb}
        onConnect={() => session.open()}
        onLookUsb={() => findYamahaOnUsb(true).then(setUsb)}
        drops={countDrops(snap.connectionHistory)}
      />

      <section className={styles.panel} aria-label="Keyboard">
        <PianoKeyboard low={low} high={high} held={held} targets={targets} onPress={sim ? press : undefined} onRelease={sim ? release : undefined} />
        {sim && (
          <div className={styles.simBar}>
            <p className={styles.faint}>Simulator: tap keys (several fingers for a chord), or type A W S E D F T G Y H U J K for C4–C5.</p>
            <Button size="sm" variant="outline" onClick={() => setSoundOn((on) => !on)} aria-pressed={soundOn}>
              {soundOn ? 'Sound on' : 'Sound off'}
            </Button>
          </div>
        )}
      </section>

      <LivePanel snap={snap} />

      <TestPanel
        test={snap.test}
        results={snap.results}
        disabled={!granted}
        onStart={(k) => session.startTest(k)}
        onFinish={() => session.finishTest()}
        onCancel={() => session.cancelTest()}
      />

      {!simulated && (
        <AudioPanel
          tone={tone}
          heard={heard}
          devices={devices}
          deviceChanges={deviceChanges}
          onPlay={() => playTestTone().then(setTone)}
          onHeard={setHeard}
          output={output}
          onToggleOutput={() => setOutput(toggled)}
          onOutputLevel={(n) => setOutput((o) => withLevel(o, n))}
          onPreviewOutput={() => void previewKeyboardOutput()}
        />
      )}

      {!simulated && (
        <MidiOutPanel
          port={granted && outPort ? outPort.name || outPort.id : null}
          findings={midiOut}
          running={outRunning}
          onRun={runOut}
          onNotes={(h) => setMidiOut((f) => ({ ...f, notes: { ...f.notes, heard: h } }))}
          onVoice={(v) => setMidiOut((f) => ({ ...f, voice: v }))}
          onStyle={(h) => setMidiOut((f) => ({ ...f, style: h }))}
        />
      )}

      <EventLog log={snap.log} origin={snap.origin} />

      <section className={styles.panel} aria-label="Report">
        <h2 className={styles.h2}>Report</h2>
        <p className={styles.faint}>Everything above as one JSON file: environment, device, counters, timing and test results. No content, no personal data beyond the phone model and browser.</p>
        <div className={styles.actions}>
          {canShareReport() && <Button onClick={sendReport}>Share to Claude…</Button>}
          <Button variant={canShareReport() ? 'outline' : 'primary'} onClick={copyReport}>
            {copied ? 'Copied' : 'Copy report'}
          </Button>
          <Button variant="outline" onClick={downloadReport}>Download</Button>
          <Button variant="ghost" onClick={() => session.resetCounters()}>Reset counters</Button>
        </div>
        {canShareReport() && <p className={styles.faint}>Share opens Android’s share sheet. Pick Claude, or any app you want to send the report to.</p>}
        {shareNote && <p className={styles.faint}>{shareNote}</p>}
      </section>
    </main>
  )
}
