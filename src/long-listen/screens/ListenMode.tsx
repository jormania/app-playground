import { scrollMotion } from '../app/motion'
import { SECTION, SectionLink } from '../components/SectionLink'
import { venueShort } from '../live/live'
import { useEffect, useRef, useState } from 'react'
import { ComposerLink } from './Composer'
import type { ProgrammeItem } from '../domain/types'
import { creditLine } from '../domain/identity'
import { listeningState } from '../domain/listening'
import { useLoad, useServices } from '../app/services'
import { currentRoom, type Room } from '../app/room'

import { LISTEN_ANCHOR, href, workAnchor } from '../app/router'
import { useWakeLock } from '../../shared/useWakeLock'
import { applyDusk } from '../app/theme'
import { onPlayerReading, onWorkRanOn, pauseIfSounding, usePlayback, usePlayerState } from '../app/playback'
import { MiniPlayer, MovementProgress, MovementSteps, ThenLine, movementLength, useLiveProgress } from '../components/ListenParts'
import { clock, listenForAt, movementTitles, primeMinutes, roman, romanValue, curly } from '../domain/programmeStyle'
import { Credits, PerformerLine, albumFacts, performerLine, shortPhonographic } from '../components/Credits'
import { movementNumeral, noteSubject } from '../curation/companionNotes'
import { SpotifyCorner } from '../components/AlbumCover'
import { Sleeve } from '../components/Sleeve'
import { workEnded } from '../spotify/workGuard'
import { onHeardRecorded } from '../app/HeardWitness'
import { ListenBar } from '../components/ListenBar'
import { FeedbackPanel, workTargets } from '../components/FeedbackPanel'
import { isConfirmed, playedBy } from '../spotify/verify'
import { CharCount, MAX_ASK, NeedsKey, Paragraphs, Problem, Waiting, messageOf } from '../components/common'
import { albumTitleBeside, spotifyQuery } from '../components/RecordingBlock'
import { playbackOf, searchUrl } from '../spotify/client'
import { askedMark } from '../domain/landed'
import { heardAs, standInPlayersOf, standInsOf } from '../domain/standIns'
import { NotFound, type Repo } from '../store/repo'
import { earlierHearing, onDay, reactionAsSaid, shortNote, type EarlierHearing } from '../domain/earlierHearing'
import { isoDateIn } from '../domain/week'
import { Twisty } from '../components/Twisty'
import { useKept } from '../app/kept'
import { SkipWhy } from '../components/SkipWhy'
import { ListeningRow, MoreContextRow, type StateChoice } from '../components/WorkRows'
import { Gloss } from '../components/Gloss'
import { Dictated } from '../components/Dictated'
import s from '../styles/editorial.module.css'
import { ScoreMark } from '../components/ScoreMark'
import { useLook } from '../app/look'
import { useTitle } from '../app/title'
import { inLanguage } from '../domain/types'

/** What a question about the music might be, in the room's own terms (26 December 2026: the horn was asked of a band). */
const ASK_EXAMPLE: Record<Room, string> = {
  journal: 'Why does the horn come back here?',
  side: 'What is making that sound?',
  back: 'Why does the guitar drop out here?',
}

/**
 * One recording, while it plays: the work, who plays it, and what to listen
 * for, in large type with the screen kept awake. With Spotify connected and
 * playing this recording, the movement that's sounding is marked — a place in
 * the music, not a progress bar.
 *
 * One work at a time, and it stops when the work does: nothing plays on by
 * itself. "Heard" asks how it landed in place. The way on is the programme's:
 * back up to it, as a printed programme is turned back to (8 December 2026).
 */

export function ListenModeScreen({ programmeId, itemId }: { programmeId: string; itemId: string }) {
  const { repo, spotify, journey, bump, settings } = useServices()
  const { data, error, retry } = useLoad(async () => {
    const programme = await repo.programmes.require(programmeId)
    const items = programme.sections.flatMap((x) => x.items)
    const item = items.find((i) => i.id === itemId)
    if (!item) throw new NotFound(`item ${itemId} is not in programme ${programmeId}`)
    const comparisons = await repo.comparisons.many(items.map((i) => `cmp:${programmeId}:${i.id}`))
    // Each item's stand-in, where Spotify lacked the curator's recording: read as the item (domain/standIns.ts).
    const standIns = standInsOf(comparisons)
    const players = standInPlayersOf(comparisons)
    const idsOf = (i: ProgrammeItem) => heardAs(i, programmeId, standIns)
    const ids = items.flatMap(idsOf)
    const [recordings, events, feedback, explanation, answers, work, concerts] = await Promise.all([
      repo.recordings.many(ids), repo.events.all(), repo.feedback.all(), repo.explanations.get(`${programmeId}:${itemId}`), journey.answers(programmeId, itemId), repo.works.get(item.workId), repo.concerts.all(),
    ])
    const byId = new Map(recordings.map((r) => [r.id, r]))
    // What plays: the programme's recording, or — when Spotify lacks it — the stand-in found in its place.
    const playable = (i: ProgrammeItem) => {
      if (isConfirmed(byId.get(i.recordingId))) return { recording: byId.get(i.recordingId), proposed: i.proposed, standIn: false }
      const other = players.get(`cmp:${programmeId}:${i.id}`)
      return other && isConfirmed(byId.get(other.recordingId)) ? { recording: byId.get(other.recordingId), proposed: other.proposed, standIn: true } : undefined
    }
    const here = playable(item)
    const notes = here?.recording ? (await repo.marks.get(`companion:${here.recording.id}`))?.value as { movements: string[]; subject?: string } | undefined : undefined
    // Who plays it, as Spotify credits what plays: never the curator's names over another performer's recording.
    const by = here ? playedBy(here.proposed, here.recording) : { credit: item.proposed, instead: [] }
    // What the notes and answers are about: the curator's performers, or the music alone when Spotify credits others
    // (curation/companionNotes.ts). Notes written about another subject are not shown, and written afresh.
    const subject = here ? noteSubject(here.proposed, here.recording) : creditLine(item.proposed)
    const notesStale = Boolean(here?.recording && notes && (notes.subject ?? creditLine(here.proposed)) !== subject)
    // Already heard (by either recording, the stand-in included): the screen opens on how it landed, never on "I've heard it" again.
    const state = listeningState(events, idsOf(item))
    const heardBefore = state === 'heard'
    // The work come back: when it was last heard before this programme, where, and what was said then.
    const dateOf = (at: string) => isoDateIn(new Date(at), settings.timeZone)
    const earlier = earlierHearing({
      workId: item.workId, recordingIds: idsOf(item), since: programme.createdAt, programmeId: programme.id, today: dateOf(new Date().toISOString()), dateOf, events, feedback, concerts,
    })
    const earlierCredit = earlier?.kind === 'recording' && !earlier.sameRecording ? await recordingCredit(repo, earlier.recordingId) : undefined
    return {
      programme, item, recording: here?.recording, credit: by.credit, instead: by.instead, subject, standIn: here?.standIn ?? false, state, heardBefore, ids: idsOf(item), events,
      feedback, notes: notesStale ? [] : notes?.movements ?? [], notesStale,
      // In another language than the curator writes in now: not shown, so the row offers it written afresh.
      explanation: inLanguage(explanation, (await repo.preferences()).language) ? explanation : undefined, answers, work, earlier, earlierCredit,
      // Spotify's close match waiting for the listener's word (on the programme page), when nothing confirmed plays.
      pendingMatch: !here && byId.get(item.recordingId)?.verification === 'unconfirmed',
    }
  }, [programmeId, itemId, settings.timeZone])
  useTitle(data ? curly(data.item.proposed.work) : undefined)

  // The room's night while this screen is open, whatever the hour — once there is a work to show:
  // a dead link is not a visit, and its message reads on the paper.
  const loaded = Boolean(data)
  useEffect(() => (loaded ? applyDusk() : undefined), [loaded])
  const sp0 = isConfirmed(data?.recording) ? data.recording.spotify : undefined
  // Which movement is sounding, playing or paused — shared with the programme's buttons.
  const playback = usePlayback(sp0?.trackUris, sp0?.trackIds, sp0?.trackDurationsMs)
  // The screen kept awake while this work is on — playing or paused in it — not all evening once it has ended.
  useWakeLock(Boolean(playback.at))

  const { curatorReady, say } = useServices()
  // The companion's notes are written once per programme; if this recording has none yet, ask for them now.
  const askedNotes = useRef(false)
  useEffect(() => {
    // …or a note short of its tracks, kept before that was checked (journey.companion asks once more).
    if (!data || !sp0 || (!data.notesStale && data.notes.length === (sp0.trackNames?.length ?? sp0.trackIds.length)) || !curatorReady || askedNotes.current) return
    askedNotes.current = true
    journey.companion(programmeId).then((n) => { if (n) bump() }).catch(() => {})
  }, [data, sp0, curatorReady, journey, programmeId, bump])

  // A question half-typed is kept for this work until it is asked: a tap on a composer or a closed tab doesn't lose it.
  const [question, setQuestion, clearQuestion] = useKept(`ask:${programmeId}:${itemId}`, 'device')
  const [asking, setAsking] = useState(false)
  const [explaining, setExplaining] = useState(false)

  const [heardOpen, setHeardOpen] = useState(false)
  // Skipped a moment ago: the row stays open on the reason.
  const [skipOpen, setSkipOpen] = useState(false)
  // The work ended by itself while the listener read near the top: "How did it land?" opens at the foot,
  // out of sight — so one line by the player says so, and takes them there.
  const [landedLine, setLandedLine] = useState(false)
  const closeRef = useRef<HTMLDivElement>(null)
  // Watched play to its end (app/HeardWitness.tsx): already marked heard — open the same panel as "I've heard it".
  const playedId = data ? (data.recording?.id ?? data.item.recordingId) : undefined
  // Not while still inside the work: a pause in movement II can already read as "heard" in Spotify's history
  // (two of three movements), and asking how it landed then interrupts it.
  const midWork = useRef(false)
  midWork.current = Boolean(playback.at && sp0 && playback.at.index < sp0.trackIds.length - 1)
  // Asked here how it landed: the programme's own "how did it land?" prompt won't ask it again.
  useEffect(() => {
    if (heardOpen && playedId) void repo.marks.put({ id: askedMark(playedId), at: new Date().toISOString() }).catch(() => {})
  }, [heardOpen, playedId, repo])
  useEffect(() => (playedId ? onHeardRecorded((ids) => { if (ids.includes(playedId) && !midWork.current) { setHeardOpen(true); setLandedLine(true) } }) : undefined), [playedId])
  // A ref as well as the state: two taps in one frame both see the state as it was before either.
  const markingNow = useRef(false)

  // Where in the movement it is, to the second (Spotify's reading, carried by the clock).
  const player = usePlayerState()
  const live = useLiveProgress(player.np, sp0?.trackIds)

  // Focus: only the music — the movement sounding, its note, what to listen for, the controls. Per device.
  // A setting now (Settings → The app), off by default; the button on the page is gone (26 December 2026, the owner's ask).
  const focus = settings.justTheMusic
  const look = useLook()

  // The compact player at the foot appears once the Play row has scrolled out of sight.
  const barRef = useRef<HTMLDivElement>(null)
  const [barOut, setBarOut] = useState(false)
  // More than three movements already played fold into one line, opened on a tap (26 December 2026, the owner's ask).
  const [earlierOpen, setEarlierOpen] = useState(false)
  useEffect(() => {
    const el = barRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setBarOut(!e.isIntersecting && e.boundingClientRect.top < 0))
    io.observe(el)
    return () => io.disconnect()
  }, [loaded])

  // A new movement begins: bring its line into view — unless the listener has touched the page in the last few seconds.
  const touchedAt = useRef(0)
  useEffect(() => {
    const touched = () => { touchedAt.current = Date.now() }
    const opts = { passive: true } as const
    window.addEventListener('wheel', touched, opts)
    window.addEventListener('touchmove', touched, opts)
    window.addEventListener('keydown', touched)
    return () => {
      window.removeEventListener('wheel', touched)
      window.removeEventListener('touchmove', touched)
      window.removeEventListener('keydown', touched)
    }
  }, [])
  const shownIndex = useRef<number | null>(null)
  const nowAt = playback.at?.index ?? null
  useEffect(() => {
    const before = shownIndex.current
    shownIndex.current = nowAt
    if (nowAt === null || before === nowAt || Date.now() - touchedAt.current < 8000) return
    // The movement sounding is kept in view, in the middle of the screen (26 December 2026, the owner's ask): as each
    // one begins, and once when the page opens on one already playing, unless the listener has just moved the page.
    const el = document.querySelector('[data-now-card]')
    if (!el) { shownIndex.current = before; return }
    const behavior = before === null ? 'auto' : scrollMotion()
    // One movement before it shows, the one just played, and then the one sounding with its whole note (27 December
    // 2026, the owner's ask: two earlier ones left the note cut off). Just under the pinned head when there is one,
    // else at the top of the screen. If even that would cut the note off, the one sounding starts there itself.
    const place = (how: ScrollBehavior) => {
      const head = document.querySelector<HTMLElement>('[data-pinned]')
      const top = head && getComputedStyle(head).position === 'sticky' ? head.offsetHeight + 8 : 8
      const prev = el.previousElementSibling
      const lift = prev ? el.getBoundingClientRect().top - prev.getBoundingClientRect().top : 0
      const fits = top + lift + el.getBoundingClientRect().height <= window.innerHeight
      const anchor = prev && fits ? prev : el
      window.scrollBy({ top: anchor.getBoundingClientRect().top - top, behavior: how })
    }
    place(behavior)
    // The note can arrive a moment later and lengthen the card past the screen's foot: placed again as it grows, for
    // a few seconds, unless the listener has moved the page since (27 December 2026 audit).
    if (typeof ResizeObserver === 'undefined') return
    const placedAt = Date.now()
    let lastHeight = el.getBoundingClientRect().height
    const watch = new ResizeObserver(() => {
      const h = el.getBoundingClientRect().height
      if (Math.abs(h - lastHeight) < 24) return
      lastHeight = h
      if (touchedAt.current > placedAt) { watch.disconnect(); return }
      place('auto')
    })
    watch.observe(el)
    const stop = setTimeout(() => watch.disconnect(), 5000)
    return () => { clearTimeout(stop); watch.disconnect() }
  }, [nowAt])

  // The last movement has just ended: the work is heard — said at once, and "how did it land" opens,
  // rather than waiting a minute for Spotify's history. (One-track works: app/HeardWitness.tsx does this.)
  const ended = useRef(false)
  // The latest of what's loaded and shown, for a listener set up once per work.
  const latest = useRef({ data, heardOpen })
  latest.current = { data, heardOpen }
  const trackKey = sp0?.trackIds.join() ?? ''
  useEffect(() => {
    if (!data || !sp0 || sp0.trackIds.length < 2) return
    const ids = sp0.trackIds
    let prev: typeof player.np = null
    // The movements seen playing on this visit: the work counts as heard only when most of it was —
    // the rule Spotify's history is read by (60%) — not when only the finale was played.
    const seen = new Set<number>()
    const endedHere = () => {
      if (ended.current || seen.size / ids.length < 0.6) return
      ended.current = true
      const { data: d, heardOpen: open } = latest.current
      if (!d || open) return
      const played = { recordingId: d.recording?.id ?? d.item.recordingId, workId: d.item.workId }
      const mark = d.heardBefore ? Promise.resolve() : journey.markListening(played, 'heard', d.programme.id, 'app').then(() => bump())
      // Not kept (storage failing): said, rather than nothing at all happening.
      mark.then(() => { setHeardOpen(true); setLandedLine(true) }, (e: unknown) => say(messageOf(e), 'danger'))
    }
    const stopReading = onPlayerReading((np) => {
      const was = prev
      prev = np
      const at = playbackOf(np, ids)
      if (at?.playing) seen.add(at.index)
      if (workEnded(was, np, ids)) endedHere()
    })
    // The guard saw this work run on past its close — even with the page asleep through the end, which
    // the readings around the close can't show: an end all the same.
    const stopRanOn = onWorkRanOn((ranIds) => { if (ranIds.join() === ids.join()) endedHere() })
    return () => { stopReading(); stopRanOn() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackKey, loaded])

  // A programme written before "listen for" was tied to movements: the curator ties it now, once,
  // for the whole programme (journey.tagListenFor), and the page reads the tags when they come.
  const tagging = useRef(false)
  useEffect(() => {
    if (!data || !curatorReady || tagging.current || !data.item.listenFor.length || data.item.listenForAt) return
    tagging.current = true
    journey.tagListenFor(data.programme.id).then((n) => { if (n) bump() }).catch(() => {})
  }, [data, curatorReady, journey, bump])

  // Each movement's length: kept with new matches; for a recording confirmed before that, read from its album once.
  const filling = useRef(false)
  useEffect(() => {
    const rec = data?.recording
    if (!rec || !sp0 || sp0.trackDurationsMs || !spotify.connected || filling.current) return
    filling.current = true
    spotify.albumTracks(sp0.albumId).then(async (tracks) => {
      const byTrack = new Map(tracks.map((x) => [x.id, x.duration_ms]))
      const durations = sp0.trackIds.map((id) => byTrack.get(id))
      if (durations.some((d) => !d)) return
      const fresh = await repo.recordings.get(rec.id)
      if (!fresh?.spotify || fresh.spotify.trackIds.join() !== sp0.trackIds.join()) return
      await repo.recordings.put({ ...fresh, spotify: { ...fresh.spotify, trackDurationsMs: durations as number[] } })
      bump()
    }).catch(() => {})
  }, [data, sp0, spotify, repo, bump])

  if (error) return <Problem error={error} onRetry={retry} notFound={{ text: 'There’s no such work to listen to — perhaps an old link.', link: { href: href({ name: 'week' }), label: 'This week' } }} />
  if (!data) return <Waiting>Opening the listening view…</Waiting>
  const { programme, item, recording, credit, standIn, notes, subject } = data
  const sp = isConfirmed(recording) ? recording.spotify : undefined
  // The stage's drawing shows where the music is, so the bar under it would say it twice: the time alone then.
  const drawn = Boolean(sp) && !focus && look === 'stage'
  // What is marked, and reacted to, is the recording that plays — a stand-in's own, where it stands in.
  const played = { recordingId: recording?.id ?? item.recordingId, workId: item.workId }
  // This recording's own movements, as its album divides them — named as a programme names them.
  // Without Spotify's names (an older match), its tracks still numbered, so the list and the player still follow.
  const titled = sp?.trackNames?.length ? movementTitles(sp.trackNames)
    : sp && sp.trackIds.length > 1 ? sp.trackIds.map((_, i) => ({ numeral: roman(i + 1), title: `Track ${i + 1}` })) : []
  // The work's own movements, by numeral — an album may split one across two tracks (I, I, II…);
  // when every track carries a numeral, movements are counted and matched by it, not by track.
  const numerals = titled.map((m) => romanValue(m.numeral))
  const byNumeral = numerals.length > 0 && numerals.every((n) => n > 0)
  const movementCount = byNumeral ? new Set(numerals).size : titled.length
  // Where the listening was left, once Spotify has let go of it: marked in the list, its note shown, as if paused there.
  const leftIndex = spotify.connected && !playback.at ? playback.left?.index ?? null : null
  const movementNow = nowIndexOf(playback.at?.index ?? leftIndex, byNumeral ? numerals : null)
  const work = data.work
  // One line of facts under the title, and the performers on one line: what it is, at a glance.
  // An album as the work counts its tracks, not movements (26 December 2026).
  const facts = [work?.form ? work.form.charAt(0).toUpperCase() + work.form.slice(1) : '', work?.composed ?? '', movementCount > 1 ? `${movementCount} ${item.proposed.album ? 'tracks' : 'movements'}` : '', primeMinutes(sp?.durationMs) ?? ''].filter(Boolean).join(' · ')
  const performers = performerLine(credit, ' · ', item.proposed.composer)
  // What to listen for, tied to the movement sounding where the curator said which (programmes from 14 October 2026).
  const forAt = listenForAt(item.listenForAt, item.listenFor.length, movementCount, item.listenFor)
  // Each movement's first track: where its points go in the list.
  const firstTrackOf = new Map<number, number>()
  titled.forEach((_, i) => { const m = byNumeral ? numerals[i] : i + 1; if (!firstTrackOf.has(m)) firstTrackOf.set(m, i) })
  // A work in movements, its points tied to them: each point sits under its movement, with the
  // companion's note, and only the whole work's stand above the list — never a second list below.
  const inLine = titled.length > 1 && forAt.some((at) => at !== null && firstTrackOf.has(at))
  const pointsAt = (track: number) => item.listenFor.filter((_, k) => forAt[k] !== null && firstTrackOf.get(forAt[k]!) === track)
  const throughout = inLine ? item.listenFor.filter((_, k) => forAt[k] === null || !firstTrackOf.has(forAt[k]!)) : []

  async function ask() {
    const q = question.trim()
    if (!q) return
    setAsking(true)
    try {
      // The movement as the list names it ("II. Jeux de vagues"), kept with the answer for the listener; the curator
      // is told only its numeral and the curator's own performers, never Spotify's titles or credits (Policy III.14).
      const movement = nowIndex !== null && titled[nowIndex] ? `${titled[nowIndex].numeral}. ${titled[nowIndex].title}` : undefined
      const numeral = nowIndex !== null ? movementNumeral(sp?.trackNames?.[nowIndex]) : undefined
      await journey.explain(programme.id, item.id, q, { ...(subject === 'music' ? {} : { recording: subject }), numeral, movement })
      clearQuestion()
      bump()
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setAsking(false)
    }
  }

  async function explain() {
    setExplaining(true)
    try { await journey.explain(programme.id, item.id); bump() } catch (e) { say(messageOf(e), 'danger') } finally { setExplaining(false) }
  }

  // Once per tap: a second tap while the first is being kept would record the work heard twice.
  async function mark(to: StateChoice) {
    // Tapping where you already are says nothing new (a second "heard" would count twice).
    if (markingNow.current || to.value === data?.state) return
    markingNow.current = true
    try {
      await journey.markListening(played, to.kind, programme.id)
      // Skipped while it sounds: it stops (app/playback.ts).
      if (to.value === 'skipped') await pauseIfSounding(spotify, sp?.trackIds)
      bump()
      // Heard: how it landed is asked in place.
      if (to.value === 'heard') setHeardOpen(true)
      else setHeardOpen(false)
      setSkipOpen(to.value === 'skipped')
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      markingNow.current = false
    }
  }

  // Something already said about this work or the recording that plays: the panel opens folded on a return visit.
  const saidSomething = Boolean(data && data.feedback.some((f) => (f.reaction || f.note) && (f.target.id === (data.recording?.id ?? data.item.recordingId) || f.target.id === data.item.workId)))

  const started = () => { void journey.markListening(played, 'play-started', programme.id, 'app').then(bump, (e: unknown) => say(messageOf(e), 'danger')) }
  const nowIndex = playback.at?.index ?? null
  const pinned = drawn && nowIndex !== null
  // The two played last stay in view; those before them fold.
  const folded = look === 'stage' && nowIndex !== null && nowIndex > 3 && !earlierOpen
  // The guide's movement (roadmap 2): the one sounding, or paused on, or — once Spotify has let go — where it was
  // left. Its note, what to listen for in it and the way to ask about it stand together under the player; the
  // list below keeps every movement, this one marked by name only.
  const cardIndex = titled.length > 1 ? nowIndex ?? leftIndex : null
  const cardMovement = cardIndex !== null ? titled[cardIndex] : undefined
  // What a question is asked about: ask() sends the movement only while Spotify is on it, so the name follows that.
  const askLabel = titled.length > 1 && nowIndex !== null && titled[nowIndex] ? 'Ask about this movement' : 'Ask about this work'

  // A movement can be started from the list: the place in the music, by its name.
  // Not the movement already sounding (or paused on): the row is a wide target, and a brush along it on an
  // armrest used to start it again from the top. Play and pause are the bar's.
  async function playFrom(i: number) {
    if (nowIndex === i) return
    if (await playback.play(i)) started()
  }

  return (
    <article className={focus ? `${s.listenMode} ${s.listenFocus}` : s.listenMode}>
      {/* Spotify's icon at the composer line's right end, the page's top right (16 December 2026, the owner's ask),
          wherever the cover shows; it and the cover open the work in Spotify. */}
      {/* While a movement of this work plays, the stage look keeps all this (title, album, drawing, controls) fixed at
          the top, and the movements scroll beneath it (26 December 2026, the owner's ask). */}
      <div className={s.listenHead} data-pinned={pinned ? '' : undefined}>
      {/* With the sleeve, the composer heads it beside the cover (components/Sleeve.tsx), the same as the programme's
          recording card: the page opens on the title. Without it (Just the music, or no recording), above the title. */}
      <p id={LISTEN_ANCHOR} className={`${s.composer} ${s.listenTop} ${s.labelRow}${sp?.imageUrl && !focus ? ` ${s.composerOverSleeve}` : ''}`}>
        <ComposerLink name={item.proposed.composer} />
      </p>
      <h1 className={s.title}>{curly(item.proposed.work)}</h1>
      {/* What the work is (its form, years, movements and length), under its title as on the programme. */}
      {facts && <p className={s.listenFacts}>{facts}</p>}
      {sp?.imageUrl && !focus ? (
        <Sleeve
          imageUrl={sp.imageUrl} albumName={sp.albumName}
          label={<ComposerLink name={item.proposed.composer} />}
          corner={<SpotifyCorner albumId={sp.albumId} open={{ trackIds: sp.trackIds, durationMs: sp.durationMs, durationsMs: sp.trackDurationsMs }} />}
          credits={<Credits r={credit} className={s.credit} empty="Performers not named" programme composer={item.proposed.composer} />}
          albumTitle={albumTitleBeside(sp.albumName, item.proposed.work, item.proposed.composer)}
          facts={albumFacts(undefined, sp.releaseDate?.slice(0, 4), shortPhonographic(sp.phonographic)?.replace(/^℗ /, ''))}
        />
      ) : (
        performers && <PerformerLine r={credit} roles bareConductor composer={item.proposed.composer} className={s.listenPerformers} />
      )}
      {/* Spotify credits other performers than the curator proposed: said once, under the names that play. */}
      {data.earlier && !focus && <EarlierLine earlier={data.earlier} credit={data.earlierCredit} today={isoDateIn(new Date(), settings.timeZone)} />}
      {standIn && !focus && <p className={s.note}>On Spotify in place of the curator’s choice ({creditLine(item.proposed)}), which Spotify doesn’t carry.</p>}

      {/* The same listen bar as the programme; placed first, since pressing it is what this screen is for.
          While this work is on, previous and next sit either side of Pause — kept inside the work. */}
      {/* In the stage look the player is a panel of its own, the drawing over the controls (classic: no box). */}
      <div ref={barRef} className={sp ? s.listenStage : undefined}>
        {/* The stage look's drawing of the work, with where the music is (components/ScoreMark.tsx). Not in Just the
            music, which keeps to the essentials (25 December 2026, the owner's ask). */}
        {sp && !focus && (
          <ScoreMark seed={item.workId} className={s.listenScore} height={34}
            parts={titled.length > 1 ? titled.map((m, i) => ({ title: m.title, ms: sp.trackDurationsMs?.[i] ?? null })) : [{ title: item.proposed.work, ms: sp.durationMs ?? null }]}
            labels={titled.length > 1 ? titled.map((m) => m.numeral) : undefined}
            progress={workProgress(sp.trackDurationsMs, live)} />
        )}
        {sp
          ? <ListenBar
              trackIds={sp.trackIds} durationsMs={sp.trackDurationsMs} durationMs={sp.durationMs} playback={playback} onStarted={started} className={s.mtMd} openAlt={!sp.imageUrl && !focus}
              steps={playback.at && sp.trackIds.length > 1 ? (control) => <MovementSteps wide playback={playback} index={playback.at!.index} count={sp.trackIds.length} onPlayed={started}>{control}</MovementSteps> : undefined}
              twin
              status="below"
              time={drawn && live ? `${clock(live.progressMs)} of ${clock(live.durationMs)}${titled.length > 1 && live.index === titled.length - 1 ? ' · last movement' : ''}` : undefined}
            />
          : (
            // Not confirmed on Spotify (or Spotify not connected): the same search as the programme offers, so it can still be heard.
            <>
              {/* The same small link as on the programme's work card: a search outside the app, not the page's main action. */}
              <p className={s.mtMd}>
                <a className={s.searchLink} href={searchUrl(spotifyQuery(credit))} target="_blank" rel="noopener noreferrer">Look for it on Spotify ↗</a>
              </p>
              {/* Why the movements aren't here: said once, with the way to them. */}
              <p className={s.note}>
                {data.pendingMatch
                  ? <>Spotify has something close, waiting for your word on <SectionLink to={href({ name: 'programme', id: programme.id })} anchor={workAnchor(item.id)}>the programme</SectionLink>. Confirm it there and its movements and notes follow the music here.</>
                  : spotify.connected
                    ? `Spotify hasn’t confirmed this recording, so the ${item.proposed.album ? 'tracks' : 'movements'} can’t follow it here; what to listen for and the questions still work.`
                    : <>Connect Spotify in <SectionLink to={href({ name: 'settings' })} anchor={SECTION.spotify}>Settings</SectionLink> and the {item.proposed.album ? 'tracks' : 'movements'} and notes follow the music here.</>}
              </p>
            </>
          )}
      </div>
      </div>
      {landedLine && heardOpen && !saidSomething && (
        <p className={s.landedLine} role="status">
          Heard.{' '}
          <button className={s.textButton} onClick={() => { setLandedLine(false); closeRef.current?.scrollIntoView({ behavior: scrollMotion(), block: 'start' }) }}>How did it land? ↓</button>
        </p>
      )}

      {/* The movement sounding as a block of its own only in Just the music, where the list is hidden. With
          everything shown its row in the list opens in place instead (16 December 2026, the owner's report: the
          block and the list's marked row named the same movement twice). */}
      {focus && cardMovement && cardIndex !== null && (
        <section className={s.nowCard} aria-label="The movement sounding" data-now-card="">
          {/* The back link's rule in a mirror: the line comes in from the left. */}
          <div className={s.nowRule} aria-hidden="true" />
          <p className={s.nowCardHead}>
            {nowIndex !== null ? (playback.at?.playing ? 'Now playing' : 'Paused') : `Left at ${clock(playback.left?.progressMs ?? 0)}`}
          </p>
          <p className={s.nowCardTitle}>
            <span className={s.movementNumeral}>{cardMovement.numeral}.</span> <span>{cardMovement.title}</span>
            {movementLength(sp?.trackDurationsMs, cardIndex) && <span className={s.movementLength}>{movementLength(sp?.trackDurationsMs, cardIndex)}</span>}
          </p>
          {nowIndex === cardIndex && live && live.index === cardIndex && <MovementProgress progressMs={live.progressMs} durationMs={live.durationMs} last={cardIndex === titled.length - 1} />}
          {notes[cardIndex] && <p className={s.movementNote}><Gloss text={notes[cardIndex]} /></p>}
          {inLine && pointsAt(cardIndex).length > 0 && (
            <ul className={`${s.listenFor} ${s.movementListen}`}>
              {pointsAt(cardIndex).map((text, n) => <li key={n}><Gloss text={text} /></li>)}
            </ul>
          )}
          {/* No "Ask about this movement ↓" here: the box of that name is below the movements, a scroll away (15 December 2026). */}
          {focus && <ThenLine next={titled[cardIndex + 1]} nextLength={movementLength(sp?.trackDurationsMs, cardIndex + 1)} leftMs={live && live.index === cardIndex ? live.durationMs - live.progressMs : undefined} />}
        </section>
      )}

      {/* The whole work's points, before its movements; in focus, once the music has begun, only the movement sounding. */}
      {throughout.length > 0 && !(focus && nowIndex !== null) && (
        <>
          <p className={`${s.label} ${s.mtLg}`}>Listen for, throughout</p>
          <ul className={`${s.listenFor} ${s.listenForThroughout}`}>
            {throughout.map((text, n) => <li key={n}><Gloss text={text} /></li>)}
          </ul>
        </>
      )}

      {/* Every movement, as before; in Just the music, once one is sounding, the block above is all there is. */}
      {titled.length > 1 && !(focus && cardIndex !== null) && (
        <ol className={s.movements}>
          {titled.map((m, i) => {
            if (folded && i < nowIndex! - 2) {
              return i === 0 ? (
                <li key="earlier" className={s.movementsEarlier}>
                  <button type="button" className={s.textButton} onClick={() => setEarlierOpen(true)} aria-expanded="false">
                    {`Played: ${titled[0].numeral}–${titled[nowIndex! - 3].numeral}`}
                  </button>
                </li>
              ) : null
            }
            const now = nowIndex === i
            // Already played in this work: faded back, so the one sounding leads (26 December 2026).
            const past = nowIndex !== null && i < nowIndex
            // The list shows only outside focus, where no block above repeats a movement: the one sounding (or
            // left) opens here, with its progress, note and points; it is what scrolls into view as movements change.
            return (
              <li key={`${i}-${m.title}`} data-movement={i} data-now-card={cardIndex === i ? '' : undefined} className={now ? s.movementNow : past ? s.movementPast : undefined} aria-current={now ? 'true' : undefined}>
                <span className={s.movementLine}>
                  <span className={s.movementNumeral}>{m.numeral}.</span>
                  <span className={s.movementName}>
                    {spotify.connected
                      ? <button type="button" className={s.movementButton} onClick={() => void playFrom(i)} disabled={playback.busy} aria-disabled={now || undefined} title={now ? undefined : 'Play from this movement'}>{m.title}</button>
                      : m.title}
                    {now && <span className={s.nowWord}> — {playback.at?.playing ? 'now' : 'paused'}</span>}
                    {leftIndex === i && playback.left && <span className={s.nowWord}> — left at {clock(playback.left.progressMs)}</span>}
                  </span>
                  {movementLength(sp?.trackDurationsMs, i) && <span className={s.movementLength}>{movementLength(sp?.trackDurationsMs, i)}</span>}
                </span>
                {/* Where in the movement it is: a hairline and a clock, carried by the clock between readings. */}
                {now && live && live.index === i && !drawn && <MovementProgress progressMs={live.progressMs} durationMs={live.durationMs} last={i === titled.length - 1} />}
                {/* The companion's note opens as Spotify reaches the movement (2026-12-03: notes for every movement
                    before Play read as a wall, and the owner wants them to unfold with the music). Only with no
                    Spotify to reach them do they all stand, outside focus. */}
                {notes[i] && (now || leftIndex === i || (!spotify.connected && !focus)) && <p className={s.movementNote}><Gloss text={notes[i]} /></p>}
                {/* What to listen for in this movement folds with its note (2026-12-03, the owner's ask): with Spotify
                    connected it opens in the block above as the music reaches the movement; without Spotify, all stand. */}
                {inLine && pointsAt(i).length > 0 && (now || leftIndex === i || !spotify.connected) && (
                  <ul className={`${s.listenFor} ${s.movementListen} ${nowIndex !== null && !now ? s.listenForLater : ''}`}>
                    {pointsAt(i).map((text, n) => <li key={n}><Gloss text={text} /></li>)}
                  </ul>
                )}
              </li>
            )
          })}
        </ol>
      )}

      {/* A work in one track: its place, under the bar. */}
      {titled.length <= 1 && live && !drawn && <p className={s.mtSm}><MovementProgress progressMs={live.progressMs} durationMs={live.durationMs} /></p>}
      {titled.length <= 1 && notes[0] && (playback.at || leftIndex !== null || (!spotify.connected && !focus)) && <p className={s.movementNote}><Gloss text={notes[0]} /></p>}

      {!inLine && (() => {
        // Each point with where it belongs: the movement sounding stands out, the rest step back; in focus, only
        // the movement sounding's own and the whole work's. Nothing left to show, no heading over an empty list.
        const points = item.listenFor.map((text, i) => {
          const at = forAt[i]
          const n = i
          const here = at !== null && movementNow !== null && at === movementNow
          const elsewhere = at !== null && movementNow !== null && !here
          return { text, at, here, elsewhere, n }
        }).filter((x) => !(focus && x.elsewhere))
        if (!points.length) return null
        return (
          <>
            <p className={`${s.label} ${s.mtXl}`}>Listen for</p>
            <ul className={`${s.listenFor} ${s.listenForLarge}`}>
              {points.map(({ text, at, here, elsewhere, n }) => (
                // Tied to a movement, its numeral takes the note's place in the margin.
                <li key={n} className={[at !== null ? s.listenForTagged : '', here ? s.listenForNow : elsewhere ? s.listenForLater : ''].filter(Boolean).join(' ') || undefined} data-at={at !== null ? roman(at) : undefined}>
                  <Gloss text={text} />
                </li>
              ))}
            </ul>
          </>
        )
      })()}

      {!focus && (<>
      {/* One box, named for what goes with the question: the movement while one is sounding (or paused on), else
          the work (2026-12-03). */}
      <section className={s.companion} aria-label={askLabel}>
        <p className={s.label}>{askLabel}</p>
        {/* Every answer folds to its question, oldest first. A new one opens the first time it is shown, and
            can be folded at once; on later visits each stays folded until opened, however many there are. */}
        {data.answers.map((a) => (
          <Twisty key={a.id} label="Asked" value={`${a.question}${a.movement ? ` · during ${a.movement}` : ''}`} readOnce={`answer:${a.id}`}>
            <Paragraphs text={a.body} className={s.prose} glossed />
          </Twisty>
        ))}
        {curatorReady ? (
          <form className={s.askRow} onSubmit={(e) => { e.preventDefault(); void ask() }}>
            <label className={s.visuallyHidden} htmlFor="ask">Your question</label>
            <Dictated value={question} onChange={setQuestion} max={MAX_ASK} disabled={asking} label="Speak your question">
              <input id="ask" className={s.input} maxLength={MAX_ASK} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={ASK_EXAMPLE[currentRoom()]} disabled={asking} />
            </Dictated>
            <button className={`${s.outlineButton} ${s.smallButton}`} type="submit" disabled={asking || !question.trim()}>{asking ? 'Asking…' : 'Ask'}</button>
          </form>
        ) : <NeedsKey />}
        {curatorReady && <CharCount value={question} />}
      </section>
      </>)}

      {/* The work closes on the programme's own two rows, alike in shape and weight: where you stand
          with it (how it landed, once heard) and the curator's note. */}
      <div ref={closeRef} className={`${s.workClose} ${s.mtXl}`}>
        <ListeningRow work={item.proposed.work} state={data.state} open={heardOpen || (skipOpen && data.state === 'skipped')} onPick={(to) => { void mark(to) }}>
          {data.state === 'skipped' && (
            <div className={s.workFeedback}>
              <SkipWhy workId={item.workId} programmeId={programme.id} ids={data.ids} events={data.events} feedback={data.feedback} />
            </div>
          )}
          {/* Heard: say how it landed here. Coming back to it, what was said stays folded; open only if nothing was said yet. */}
          {(heardOpen || data.heardBefore) && (
            <div className={s.workFeedback}>
              <FeedbackPanel
                // Reads startOpen once: a hearing that ends while it's folded opens it afresh.
                key={heardOpen ? 'open' : 'folded'}
                targets={workTargets(item, played.recordingId)}
                programmeId={programme.id}
                feedback={data.feedback}
                startOpen={heardOpen || !saidSomething}
              />
            </div>
          )}
        </ListeningRow>
        {/* The same note as on the programme, read once wherever it is first read. */}
        <MoreContextRow explanation={data.explanation} readKey={`context:${programme.id}:${item.id}`} writing={explaining} canAsk={curatorReady} onAsk={() => void explain()} />
      </div>

      {/* The Play row out of sight while this work is on: the player pinned to the foot. */}
      {sp && playback.at && barOut && (
        <MiniPlayer playback={playback} movement={titled[playback.at.index]} index={playback.at.index} count={sp.trackIds.length} progress={live} onPlayed={started} />
      )}
    </article>
  )
}

/**
 * "Heard before": one line when a work comes back — when, in which recording or
 * hall, and what was said then. Memory at the moment it's useful, not a record.
 */
function EarlierLine({ earlier, credit, today }: { earlier: EarlierHearing; credit?: string; today: string }) {
  const said = earlier.said && ('note' in earlier.said
    ? <> You said <q>{shortNote(earlier.said.note)}</q></>
    : <> You {reactionAsSaid(earlier.said.reaction)}.</>)
  if (earlier.kind === 'concert') {
    const c = earlier.concert
    return (
      <p className={s.earlierHearing}>
        <span className={s.earlierWord}>Heard before</span>{' '}
        Live, <a href={href({ name: 'concert', id: c.id })} className={s.quietLink}>{c.hall ? `${venueShort(c.venue)}, ${c.hall}` : venueShort(c.venue)}</a>, on {onDay(earlier.on, today)}{c.conductor ? `, with ${c.conductor}` : ''}.{said}
      </p>
    )
  }
  return (
    <p className={s.earlierHearing}>
      <span className={s.earlierWord}>Heard before</span>{' '}
      On {onDay(earlier.on, today)}, {earlier.sameRecording ? 'in this same recording' : credit ? <>in another recording ({credit})</> : 'in another recording'}.{said}
    </p>
  )
}

/** A recording's performers as one line, from the people it names. */
async function recordingCredit(repo: Repo, recordingId: string): Promise<string | undefined> {
  const rec = await repo.recordings.get(recordingId)
  if (!rec) return undefined
  const ids = [rec.conductorId, rec.orchestraId, rec.ensembleId, ...rec.soloistIds].filter((x): x is string => Boolean(x))
  const names = new Map((await repo.artists.many(ids)).map((a) => [a.id, a.name]))
  const name = (id?: string) => (id ? names.get(id) : undefined)
  return creditLine({
    conductor: name(rec.conductorId), orchestra: name(rec.orchestraId), ensemble: name(rec.ensembleId),
    soloists: rec.soloistIds.map((id) => ({ name: name(id) ?? '' })).filter((x) => x.name),
  }) || undefined
}

/** The movement sounding, as the work numbers it: by the track's numeral where every track has one, else by position. */
function nowIndexOf(trackIndex: number | null, numerals: number[] | null): number | null {
  if (trackIndex === null) return null
  return numerals ? numerals[trackIndex] ?? null : trackIndex + 1
}

/** Where the music is across the whole work, 0 to 1, for the stage's drawing: null until each movement's length is known. */
export function workProgress(durations: readonly number[] | undefined, live: { index: number; progressMs: number } | null | undefined): number | null {
  if (!live || !durations?.length || live.index >= durations.length) return null
  const total = durations.reduce((n, d) => n + d, 0)
  if (!total) return null
  const before = durations.slice(0, live.index).reduce((n, d) => n + d, 0)
  return (before + Math.min(live.progressMs, durations[live.index])) / total
}
