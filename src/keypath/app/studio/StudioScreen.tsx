import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, Field, SegmentedControl } from '../../../ds'
import type { Song } from '../../engine'
import { isPlayerChannel } from '../../midi/channels'
import type { MidiEvent } from '../../midi/types'
import { useKeyboard } from '../connect/keyboard'
import { KeyboardStatus } from '../connect/KeyboardStatus'
import { useApp } from '../context'
import { useOnce } from '../useOnce'
import { noteLabel } from '../i18n'
import { PREFIX } from '../store'
import { TopBar } from '../screens/TopBar'
import { keyBoxes, widenRange } from '../songs/keyGeometry'
import { useWide, WIDE_OCTAVES } from '../songs/useWide'
import { SongLibrary } from '../songs/library'
import { PlayKeyboard } from '../songs/PlayKeyboard'
import { Playback, realClock, type Sink } from './playback'
import { midiFilename, takeToSmf } from './midiExport'
import { CLICK, Metronome } from './metronome'
import { MAX_TAKE_MS, Recorder, type Recording } from './recorder'
import { OutputChoice, useOutput } from './output'
import { saveFile } from './saveFile'
import { recordingToWav } from './audioExport'
import { MAX_KEPT, MAX_NAME, TakeRepo, type Draft, type Take } from './takes'
import { readAiKey } from '../ai'
import { navigate } from '../router'
import { answerLine, answerRecording, answerSong, askAnswer, callOf, type Answer } from './answer'
import styles from './studio.module.css'
import { Play, Square, Timer } from 'lucide-react'
import { con, Setting } from '../console/SetupConsole'
import { Emblem } from '../Emblem'

const LOW = 60
const HIGH = 84

/** Count-in tempos on offer; 0 is off. Chosen once per phone, like where takes play. */
const COUNT_INS = [0, 60, 80, 100, 120] as const
const COUNT_IN_KEY = `${PREFIX}studioCountIn`
/** The metronome: clicks for the count-in only, or on every beat of the take too. Remembered like the count-in. */
const CLICK_KEY = `${PREFIX}studioClick`
const BEATS = 4

const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

/**
 * Studio (door D): play freely, over a Style if she likes, record it, keep
 * the takes she likes, play them back. From a song's report it opens as
 * "Make it yours", with that song's tune as a reminder.
 */
export function StudioScreen({ songId }: { songId?: string }) {
  const { t, store, profile, log, settings, notify, dropUndo } = useApp()
  const repo = useMemo(() => new TakeRepo(store), [store])
  const library = useMemo(() => new SongLibrary(store), [store])
  const [takes, setTakes] = useState<Take[] | null>(null)
  const [song, setSong] = useState<Song | null>(null)
  const [held, setHeld] = useState<ReadonlySet<number>>(new Set())
  const [recording, setRecording] = useState<{
    ms: number
    count: number
  } | null>(null)
  const [pending, setPending] = useState<Draft | null>(null)
  /** Record tapped while a take waits to be kept: asked first, never recorded over. */
  const [overwrite, setOverwrite] = useState(false)
  const [countIn, setCountIn] = useState(0)
  /** Clicks still to come before recording starts; null when not counting in. */
  const [counting, setCounting] = useState<number | null>(null)
  /** The take whose name, file and delete are open. */
  const [open, setOpen] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [saved, setSaved] = useState<{ id: string; text: string } | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [sure, setSure] = useState<string | null>(null)
  /** Claude's answers to her takes, by take: asked for, failed, or here to hear and learn. Not kept: learning one keeps it, as a song. */
  const [answers, setAnswers] = useState<Record<string, { state: 'asking' } | { state: 'failed' } | { state: 'ok'; answer: Answer }>>({})

  const recorder = useRef<Recorder | null>(null)
  const recordStart = useRef(0)
  /** Keys before this don't go into the take: the count-in's noodling. Half a beat early still counts, as the downbeat. */
  const recordFrom = useRef(-Infinity)
  const takeBpm = useRef<number | undefined>(undefined)
  const countingIn = useRef<(() => void) | null>(null)
  const metronome = useRef<Metronome | null>(null)
  const [clickAll, setClickAll] = useState(false)
  const styleOn = useRef(false)
  const styleDuringTake = useRef(false)
  const playback = useRef<Playback | null>(null)
  const live = useRef<Sink | null>(null)

  const profileId = profile?.id ?? null
  useEffect(() => {
    if (profileId) void repo.list(profileId).then(setTakes)
  }, [repo, profileId])
  // A take left waiting (she went back, or the phone put KeyPath away) is still here to keep.
  useEffect(() => {
    if (profileId) void repo.draft(profileId).then((d) => d && setPending((p) => p ?? d))
  }, [repo, profileId])
  useEffect(() => {
    void store.get<number>(COUNT_IN_KEY).then((v) => (COUNT_INS as readonly number[]).includes(v as number) && setCountIn(v as number))
    void store.get<boolean>(CLICK_KEY).then((v) => typeof v === 'boolean' && setClickAll(v))
  }, [store])
  const chooseClick = (all: boolean) => {
    setClickAll(all)
    void store.set(CLICK_KEY, all)
  }
  const chooseCountIn = (v: number) => {
    setCountIn(v)
    void store.set(COUNT_IN_KEY, v)
  }
  useEffect(() => {
    if (songId) void library.get(songId, settings.language).then(setSong)
  }, [library, songId, settings.language])
  useEffect(() => {
    if (profileId) void log.add(profileId, songId ? { type: 'studio_opened', from: 'song', songId } : { type: 'studio_opened', from: 'door' })
  }, [log, profileId, songId])

  const label = useCallback((p: number) => noteLabel(p, settings.noteNames, settings.language), [settings.noteNames, settings.language])

  // The keyboard: her notes go to the recorder (and the keys on screen); Start/Stop tell whether a Style runs.
  const onMidi = useCallback((e: MidiEvent) => {
    if (e.type === 'realtime') {
      if (e.status === 0xfa) styleOn.current = true
      if (e.status === 0xfc) styleOn.current = false
      if (styleOn.current && recorder.current) styleDuringTake.current = true
      return
    }
    // While a take plays on the keyboard, anything it echoes back isn't her.
    if (playback.current?.playing) return
    // The metronome's own clicks, should the keyboard send them back, aren't her playing.
    if ((e.type === 'noteon' || e.type === 'noteoff') && metronome.current?.isClick(e.note, e.time)) return
    if (!('time' in e) || e.time >= recordFrom.current) recorder.current?.feed(e)
    if ((e.type === 'noteon' || e.type === 'noteoff') && isPlayerChannel(e.channel)) {
      const on = e.type === 'noteon'
      setHeld((h) => {
        const s = new Set(h)
        if (on) s.add(e.note)
        else s.delete(e.note)
        return s
      })
    }
  }, [])
  const kb = useKeyboard(onMidi)

  // Unplugged mid-take: the keys she held end now, not when Stop is pressed.
  useEffect(() => {
    if (kb.connected) return
    recorder.current?.releaseAll(performance.now())
    setHeld(new Set())
  }, [kb.connected])

  const output = useOutput(kb)
  const { route } = output

  const stopPlayback = useCallback(() => {
    playback.current?.stop()
    playback.current = null
    setPlayingId(null)
  }, [])
  useEffect(() => () => stopPlayback(), [stopPlayback])

  const play = (id: string, r: Recording) => {
    if (playingId === id) return stopPlayback()
    stopPlayback()
    const p = new Playback(r, output.sink(), realClock, () => {
      playback.current = null
      setPlayingId(null)
    })
    playback.current = p
    setPlayingId(id)
    p.start()
    if (profileId && id !== 'new' && !id.startsWith('answer:'))
      void log.add(profileId, {
        type: 'studio_played',
        takeId: id,
        via: route,
      })
  }

  // Recording: a live counter while it runs, and a hard stop at ten minutes.
  const stopRecording = useCallback(() => {
    const rec = recorder.current
    if (!rec) return
    recorder.current = null
    const clicked = !!metronome.current
    metronome.current?.stop()
    metronome.current = null
    setRecording(null)
    const r = rec.stop(performance.now())
    if (r.notes.length === 0) {
      setMessage(t('studioNothing'))
      return
    }
    const style = styleDuringTake.current
    const bpm = takeBpm.current
    const made: Draft = { ...r, style, ...(bpm ? { bpm } : {}), ...(song ? { songId: song.id, songTitle: song.title } : {}) }
    setPending(made)
    if (profileId) void repo.saveDraft(profileId, made)
    if (profileId)
      void log.add(profileId, {
        type: 'studio_recorded',
        ms: r.ms,
        notes: r.notes.length,
        style,
        ...(songId ? { songId } : {}),
        ...(bpm ? { countIn: bpm } : {}),
        ...(clicked ? { click: true } : {}),
      })
  }, [t, profileId, log, songId, song, repo])

  const cancelCountIn = useCallback(() => {
    countingIn.current?.()
    countingIn.current = null
    metronome.current?.stop()
    metronome.current = null
    recorder.current = null
    setCounting(null)
  }, [])
  useEffect(
    () => () => {
      countingIn.current?.()
      metronome.current?.stop()
    },
    [],
  )

  const startRecording = () => {
    stopPlayback()
    // A new take is on its way: the one thrown away can't come back over it.
    dropUndo()
    setPending(null)
    setMessage(null)
    setSaved(null)
    styleDuringTake.current = styleOn.current
    if (!countIn) {
      recordStart.current = performance.now()
      recordFrom.current = -Infinity
      takeBpm.current = undefined
      recorder.current = new Recorder(recordStart.current)
      setRecording({ ms: 0, count: 0 })
      return
    }
    // Four clicks, and the take starts on the fifth beat. The recorder is ready
    // from now, so a downbeat played a hair early still lands at 0:00.
    const beat = 60_000 / countIn
    const clicks: Recording = {
      ms: BEATS * beat,
      notes: Array.from({ length: BEATS }, (_, i) => ({ pitch: CLICK, velocity: i === 0 ? 110 : 70, startMs: Math.round(i * beat), durationMs: 120 })),
      pedal: [],
    }
    const p = new Playback(clicks, output.sink(), realClock)
    p.start()
    const startAt = p.startedAt + BEATS * beat
    recordStart.current = startAt
    recordFrom.current = startAt - beat / 2
    takeBpm.current = countIn
    recorder.current = new Recorder(startAt)
    // "Whole take": the clicks carry on from beat 1, so the bars stay where the count-in put them.
    if (clickAll) {
      metronome.current = new Metronome(output.sink(), countIn, startAt)
      metronome.current.start()
    }
    setCounting(BEATS)
    const id = setInterval(() => {
      const now = performance.now()
      if (now < startAt) return setCounting(Math.max(1, BEATS - Math.max(0, Math.floor((now - p.startedAt) / beat))))
      clearInterval(id)
      countingIn.current = null
      setCounting(null)
      setRecording({ ms: now - startAt, count: recorder.current?.noteCount ?? 0 })
    }, 20)
    countingIn.current = () => {
      clearInterval(id)
      p.stop()
    }
  }
  const isRecording = recording !== null
  useEffect(() => {
    if (!isRecording) return
    const id = setInterval(() => {
      const rec = recorder.current
      if (!rec) return
      setRecording({
        ms: performance.now() - recordStart.current,
        count: rec.noteCount,
      })
    }, 250)
    return () => clearInterval(id)
  }, [isRecording])
  useEffect(() => {
    if (recording && recording.ms >= MAX_TAKE_MS) stopRecording()
  }, [recording, stopRecording])
  useEffect(() => () => void (recorder.current = null), [])

  const once = useOnce()
  const keep = once(async () => {
    if (!pending || !profileId) return
    const { style, bpm, songId: fromId, songTitle: fromTitle, ...notes } = pending
    const take = await repo.keep(profileId, notes, {
      style,
      ...(bpm ? { bpm } : {}),
      // The song it was made from, even when the Studio has since been opened without one.
      ...(fromId ? { songId: fromId, songTitle: fromTitle } : {}),
    })
    if (!take) return setMessage(t('studioFull', { max: MAX_KEPT }))
    if (playingId === 'new') stopPlayback()
    setPending(null)
    setOverwrite(false)
    void repo.clearDraft(profileId)
    setTakes(await repo.list(profileId))
    void log.add(profileId, { type: 'studio_kept', takeId: take.id })
    notify(t('noticeTakeKept', { name: nameOf(take) }))
  })
  const discard = () => {
    if (playingId === 'new') stopPlayback()
    setPending(null)
    setOverwrite(false)
    if (profileId) void repo.clearDraft(profileId)
    const thrown = pending
    if (thrown)
      notify(t('noticeTakeDiscarded'), () => {
        setPending(thrown)
        if (profileId) void repo.saveDraft(profileId, thrown)
      })
  }
  const toggleFavourite = async (take: Take) => {
    if (!profileId) return
    await repo.update(profileId, take.id, { favourite: !take.favourite })
    setTakes(await repo.list(profileId))
    void log.add(profileId, {
      type: 'studio_favourite',
      takeId: take.id,
      on: !take.favourite,
    })
  }
  const toggleOpen = (take: Take) => {
    setSure(null)
    setSaved(null)
    setDraft(take.name ?? '')
    setOpen((o) => (o === take.id ? null : take.id))
  }
  const rename = async (take: Take) => {
    if (!profileId) return
    await repo.rename(profileId, take.id, draft)
    const now = await repo.list(profileId)
    setTakes(now)
    setOpen(null)
    const renamed = now.find((x) => x.id === take.id)
    if (renamed && nameOf(renamed) !== nameOf(take))
      notify(t('noticeNamed', { name: nameOf(renamed) }), () => {
        void repo
          .rename(profileId, take.id, take.name ?? '')
          .then(() => repo.list(profileId))
          .then(setTakes)
      })
    void log.add(profileId, { type: 'studio_renamed', takeId: take.id })
  }
  const exportTake = async (take: Take) => {
    const name = nameOf(take)
    const bytes = takeToSmf(take, { name, ...(take.bpm ? { bpm: take.bpm } : {}) })
    const file = new File([bytes as BlobPart], midiFilename(name), { type: 'audio/midi' })
    const outcome = await saveFile(file, name)
    if (outcome === 'saved') setSaved({ id: take.id, text: t('studioMidiSaved', { file: file.name }) })
    if (outcome === 'error') setSaved({ id: take.id, text: t('studioMidiError') })
    if (profileId) void log.add(profileId, { type: 'studio_exported', takeId: take.id, outcome })
  }
  /** A take as a sound file any phone plays: to send, where a .mid file wouldn't open. */
  const [sendingId, setSendingId] = useState<string | null>(null)
  const sendTake = async (take: Take) => {
    if (sendingId) return
    setSendingId(take.id)
    try {
      const name = nameOf(take)
      const file = await recordingToWav(take, name)
      const outcome = await saveFile(file, name)
      if (outcome === 'saved') setSaved({ id: take.id, text: t('audioSaved', { file: file.name }) })
      if (outcome === 'error') setSaved({ id: take.id, text: t('audioError') })
      if (profileId) void log.add(profileId, { type: 'audio_sent', takeId: take.id, outcome })
    } catch {
      setSaved({ id: take.id, text: t('audioError') })
    } finally {
      setSendingId(null)
    }
  }
  const remove = async (take: Take) => {
    if (!profileId) return
    if (sure !== take.id) return setSure(take.id)
    if (playingId === take.id) stopPlayback()
    await repo.remove(profileId, take.id)
    setSure(null)
    setOpen(null)
    setTakes(await repo.list(profileId))
    void log.add(profileId, { type: 'studio_deleted', takeId: take.id })
    notify(t('noticeDeleted', { name: nameOf(take) }), () => {
      void repo
        .restore(profileId, take)
        .then(() => repo.list(profileId))
        .then(setTakes)
        .then(() => notify(t('noticeBack')))
    })
  }

  /** Long enough for a slow connection; then the answer is given up on. */
  const ANSWER_TIMEOUT_MS = 40_000
  const answerTake = async (take: Take) => {
    const key = readAiKey()
    const call = callOf(take)
    if (!key || !call) return
    setAnswers((a) => ({ ...a, [take.id]: { state: 'asking' } }))
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), ANSWER_TIMEOUT_MS)
    const answer = await askAnswer(key, call, settings.language, { signal: abort.signal })
    clearTimeout(timer)
    setAnswers((a) => ({ ...a, [take.id]: answer ? { state: 'ok', answer } : { state: 'failed' } }))
    if (profileId) void log.add(profileId, { type: 'studio_answer', takeId: take.id, ok: !!answer })
  }
  const learnAnswer = once(async (take: Take, answer: Answer) => {
    const song = answerSong(answer, `answer:${Date.now().toString(36)}`, t('studioAnswerTitle', { name: nameOf(take) }))
    await library.add(song)
    if (profileId) await log.add(profileId, { type: 'studio_answer_learnt', takeId: take.id, songId: song.id })
    stopPlayback()
    navigate({ name: 'play', songId: song.id })
  })

  // The screen's own keys play too: on the keyboard or the phone, and into the take.
  const screenPress = (p: number) => {
    live.current ??= output.sink()
    live.current.noteOn(p, 80, performance.now())
    if (performance.now() >= recordFrom.current) recorder.current?.noteOn(p, 80, performance.now())
    setHeld((h) => new Set(h).add(p))
  }
  const screenRelease = (p: number) => {
    live.current?.noteOff(p, performance.now())
    recorder.current?.noteOff(p, performance.now())
    setHeld((h) => {
      const s = new Set(h)
      s.delete(p)
      return s
    })
  }
  useEffect(() => {
    live.current = null // a new route gets a new sink on the next tap
  }, [route])

  const wide = useWide()
  const boxes = useMemo(() => {
    const r = wide ? widenRange({ low: LOW, high: HIGH }, WIDE_OCTAVES) : { low: LOW, high: HIGH }
    return keyBoxes(r.low, r.high)
  }, [wide])
  const tune = useMemo(() => {
    if (!song) return null
    const bars = new Map<number, string[]>()
    for (const n of song.notes.filter((x) => x.hand === 'right')) {
      if (n.bar >= 8) break
      bars.set(n.bar, [...(bars.get(n.bar) ?? []), label(n.pitch)])
    }
    return [...bars.values()].map((b) => b.join(' ')).join('  |  ')
  }, [song, label])

  const numbered = (take: Take) => (take.songTitle ? t('studioTakeOf', { title: take.songTitle, n: take.n }) : t('studioTakeN', { n: take.n }))
  const nameOf = (take: Take) => take.name ?? numbered(take)

  return (
    <main className={styles.screen}>
      <TopBar title={t('doorStudio')} dense aside={<KeyboardStatus status={kb} missing="keyboardMissingShort" />} />

      {/* The setup console, as on a song or a game; it stays while she records, the keys below. */}
      <section className={con.setup} aria-label={t('setupStudio')} aria-live="polite">
        <div className={con.console}>
          {song ? (
            <>
              <p className={con.lead}>
                <strong>{t('studioMakeItYours', { title: song.title })}</strong> {t('studioMakeItYoursBody')}
              </p>
              {tune && (
                <p className={`${con.lead} ${styles.tune}`} aria-label={t('studioTune')}>
                  {tune}
                </p>
              )}
            </>
          ) : (
            <p className={con.lead}>{t('studioIntro')}</p>
          )}
          {!recording && counting === null && (
            <div className={con.settings}>
              <Setting icon={Timer} caption={t('studioCountInCaption')}>
                <SegmentedControl
                  wrap
                  size="sm"
                  label={t('studioCountIn')}
                  value={String(countIn)}
                  onChange={(v) => chooseCountIn(Number(v))}
                  options={COUNT_INS.map((b) => ({ value: String(b), label: b ? String(b) : t('studioCountInOff') }))}
                />
                {countIn > 0 && (
                  <button type="button" className={con.chip} aria-pressed={clickAll} onClick={() => chooseClick(!clickAll)}>
                    {t('studioClickTake')}
                  </button>
                )}
              </Setting>
              <OutputChoice output={output} label={t('studioPlayOn')} phoneOnly={t('studioPlaysOnPhone')} />
            </div>
          )}
          <div className={`${con.actions} ${styles.recordRow}`} data-single>
            <button
              type="button"
              className={styles.record}
              data-recording={recording || counting !== null ? true : undefined}
              onClick={counting !== null ? cancelCountIn : recording ? stopRecording : pending ? () => setOverwrite(true) : startRecording}
            >
              {counting !== null ? t('studioCancel') : recording ? t('studioStop') : t('studioRecord')}
            </button>
            {counting !== null && (
              <span key={counting} className={styles.countIn} role="status">
                {t('studioCountingIn', { n: counting })}
              </span>
            )}
            {recording && (
              <span className={styles.recordStatus}>
                {t('studioRecording', {
                  time: clock(recording.ms),
                  count: recording.count,
                })}
              </span>
            )}
          </div>
          {countIn > 0 && !recording && counting === null && <p className={con.note}>{t(clickAll ? 'studioClickTakeHint' : 'studioCountInHint', { bpm: countIn })}</p>}
          {message && <p className={con.note}>{message}</p>}
          {pending && (
            <div className={styles.pending}>
              <p>
                {t('studioTakeReady', {
                  time: clock(pending.ms),
                  count: pending.notes.length,
                })}
              </p>
              <div className={styles.actions}>
                <Button variant="outline" onClick={() => play('new', pending)}>
                  {playingId === 'new' ? <Square className={con.btnIcon} size={14} fill="currentColor" aria-hidden /> : <Play className={con.btnIcon} size={14} fill="currentColor" aria-hidden />}
                  {playingId === 'new' ? t('studioStopPlaying') : t('studioPlay')}
                </Button>
                <Button onClick={() => void keep()}>{t('studioKeep')}</Button>
                <Button variant="ghost" onClick={discard}>
                  {t('studioDiscard')}
                </Button>
              </div>
              {overwrite && (
                <div className={styles.overwrite} role="alertdialog" aria-label={t('studioOverwrite')}>
                  <p>{t('studioOverwrite')}</p>
                  <div className={styles.actions}>
                    <Button size="sm" onClick={() => void keep()}>
                      {t('studioKeep')}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        discard()
                        startRecording()
                      }}
                    >
                      {t('studioRecordOver')}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setOverwrite(false)}>
                      {t('cancel')}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <PlayKeyboard boxes={boxes} held={held} targets={new Set()} wrong={new Set()} label={label} names={settings.keyNames} onPress={screenPress} onRelease={screenRelease} />

      <section className={styles.panel}>
        <h2 className={styles.h2}>{t('studioMyTakes')}</h2>
        {takes && takes.length === 0 && <p className={styles.hint}>{t('studioNoTakes')}</p>}
        <ul className={styles.takes}>
          {takes?.map((take) => (
            <li key={take.id} className={styles.take}>
              <button
                type="button"
                className={styles.playButton}
                aria-label={`${playingId === take.id ? t('studioStopPlaying') : t('studioPlay')} ${nameOf(take)}`}
                onClick={() => play(take.id, take)}
              >
                {playingId === take.id ? <Square size={16} fill="currentColor" aria-hidden /> : <Play size={16} fill="currentColor" aria-hidden />}
              </button>
              <span className={styles.takeText}>
                <span className={styles.takeName}>{nameOf(take)}</span>
                <span className={styles.takeMeta}>
                  {clock(take.ms)} · {new Date(take.createdAt).toLocaleDateString(settings.language === 'ro' ? 'ro-RO' : 'en-GB', { day: 'numeric', month: 'short' })}
                  {take.style && ` · ${t('studioWithStyle')}`}
                </span>
              </span>
              <button type="button" className={styles.star} aria-pressed={take.favourite} aria-label={t('studioFavourite')} onClick={() => void toggleFavourite(take)}>
                {take.favourite ? '★' : '☆'}
              </button>
              <button type="button" className={styles.more} aria-expanded={open === take.id} aria-label={t('studioMore', { name: nameOf(take) })} onClick={() => toggleOpen(take)}>
                ⋯
              </button>
              {open === take.id && (
                <div className={styles.takeMore}>
                  <form
                    className={styles.renameRow}
                    onSubmit={(e) => {
                      e.preventDefault()
                      void rename(take)
                    }}
                  >
                    <Field label={t('studioName')} value={draft} placeholder={numbered(take)} maxLength={MAX_NAME} onChange={(e) => setDraft(e.target.value)} />
                    <Button type="submit" size="sm">
                      {t('studioSaveName')}
                    </Button>
                  </form>
                  <div className={styles.actions}>
                    {readAiKey() && take.notes.length >= 3 && (
                      <Button size="sm" variant="outline" disabled={answers[take.id]?.state === 'asking'} onClick={() => void answerTake(take)}>
                        <Emblem inline name="notes" />{t('studioAnswer')}
                      </Button>
                    )}
                    <Button size="sm" variant="outline" disabled={sendingId === take.id} onClick={() => void sendTake(take)}>
                      {sendingId === take.id ? t('audioMaking') : t('studioSendAudio')}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void exportTake(take)}>
                      {t('studioSaveMidi')}
                    </Button>
                    <Button size="sm" variant={sure === take.id ? 'danger' : 'ghost'} onClick={() => void remove(take)}>
                      {sure === take.id ? t('studioSure') : t('studioDelete')}
                    </Button>
                  </div>
                  {saved?.id === take.id && <p className={styles.hint}>{saved.text}</p>}
                  <p className={styles.hint}>{take.bpm ? t('studioMidiBars', { bpm: take.bpm }) : t('studioMidiNoBars')}</p>
                </div>
              )}
              {answers[take.id] && (
                <div className={styles.answer} aria-live="polite">
                  {(() => {
                    const a = answers[take.id]
                    if (a.state === 'asking') return <p className={styles.answerWaiting}>{t('studioAnswering')}</p>
                    if (a.state === 'failed') return <p className={styles.hint}>{t('studioAnswerFailed')}</p>
                    const id = `answer:${take.id}`
                    return (
                      <>
                        <span className={styles.answerLabel}><Emblem inline name="notes" />{t('studioAnswerFrom')}</span>
                        {a.answer.idea && <p>{a.answer.idea}</p>}
                        <p className={styles.tune} aria-label={t('studioTune')}>
                          {answerLine(a.answer, label)}
                        </p>
                        <div className={styles.actions}>
                          <Button size="sm" onClick={() => play(id, answerRecording(a.answer))}>
                            {playingId === id ? <Square className={con.btnIcon} size={14} fill="currentColor" aria-hidden /> : <Play className={con.btnIcon} size={14} fill="currentColor" aria-hidden />}
                            {playingId === id ? t('studioStopPlaying') : t('studioAnswerPlay')}
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => void learnAnswer(take, a.answer)}>
                            {t('studioAnswerLearn')}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => void answerTake(take)}>
                            {t('studioAnswerAgain')}
                          </Button>
                        </div>
                      </>
                    )
                  })()}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
