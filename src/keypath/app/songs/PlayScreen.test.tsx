// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { MidiEvent } from '../../midi/types'
import { songOf } from '../../engine/testing/songs'
import { Shell } from '../Shell'
import { EngagementLog } from '../log'
import { DEFAULT_PROFILE_SETTINGS, ProfileRepo, type ProfileSettings } from '../profiles'
import { memoryStore, type KeyValueStore } from '../store'
import { SongLibrary } from './library'
import { PartsRepo } from './parts'
import { SetupRepo } from './setup'
import { TakeRepo } from '../studio/takes'
import { IntroRepo } from '../screens/IntroCard'
import { forgetAsked } from './TimeInvite'

vi.mock('../../App', () => ({ default: () => <div>probe screen</div> }))
// No OfflineAudioContext here: the sound file's rendering has its own tests (studio/audioExport.test.ts).
const sent: { name: string; title: string }[] = []
vi.mock('../studio/audioExport', () => ({
  recordingToWav: async (_r: unknown, name: string) => new File([new Uint8Array(44)], `${name.replace(/[^\p{L}\p{N}]+/gu, '-')}.wav`, { type: 'audio/wav' }),
}))
vi.mock('../studio/saveFile', () => ({
  saveFile: async (file: File, title: string) => {
    sent.push({ name: file.name, title })
    return 'saved'
  },
}))

// Stand-in for the Yamaha: the test plays into whatever the play screen is listening with.
let yamaha: ((e: MidiEvent) => void) | null = null
vi.mock('../connect/keyboard', () => ({
  useKeyboard: (onEvent?: (e: MidiEvent) => void) => {
    if (onEvent) yamaha = onEvent
    return { connected: true, access: 'granted', name: 'Digital Keyboard', checking: false, snapshot: { access: 'granted', error: null, inputs: [] } }
  },
}))
const midi = (type: 'noteon' | 'noteoff', note: number, channel = 1, velocity = 80): MidiEvent =>
  ({ type, note, channel, velocity, time: performance.now() }) as unknown as MidiEvent

beforeEach(() => {
  yamaha = null
  forgetAsked()
})
afterEach(cleanup)

// Ode to Joy's two phrases (right hand), as the starter pack has them.
const ODE_1 = [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62]
const ODE_2 = [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 62, 60, 60]
/** Play these keys on the screen, each once the song is waiting for it (a repeated note is simply played again). */
async function playThrough(pitches: number[]) {
  for (const p of pitches) {
    await waitFor(() => expect(Number(target()?.getAttribute('data-pitch'))).toBe(p))
    act(() => tap(document.querySelector<HTMLElement>(`[data-pitch="${p}"]`)!))
  }
}

const THREE = songOf([[60, 0], [62, 500], [64, 1000]], 'Three notes')

async function setUp(settings: Partial<ProfileSettings>, route: string) {
  const store = memoryStore()
  const profiles = new ProfileRepo(store)
  const p = await profiles.create('Nora', '🐺')
  await profiles.setCurrent(p.id)
  await profiles.saveSettings(p.id, { ...DEFAULT_PROFILE_SETTINGS, ...settings })
  await new SongLibrary(store).add(THREE)
  history.replaceState(null, '', route)
  render(<Shell store={store} />)
  return { store, profileId: p.id }
}

const events = (store: KeyValueStore, id: string) => new EngagementLog(store).read(id)
/** The on-screen key the song wants next. */
const target = () => document.querySelector<HTMLElement>('[data-target]')
const tap = (el: HTMLElement) => {
  fireEvent.pointerDown(el, { pointerId: 1 })
  fireEvent.pointerUp(el, { pointerId: 1 })
}

describe('Songs door', () => {
  it('lists the starter pack and the family’s own songs, and opens one', async () => {
    await setUp({}, '#/door/songs')
    expect(await screen.findByText('Twinkle, Twinkle, Little Star')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Three notes/ }))
    expect(await screen.findByRole('button', { name: /Start/ })).toBeTruthy()
    expect(location.hash).toBe('#/play/Three%20notes')
  })

  it('goes back to the list for a song that is not on this phone', async () => {
    await setUp({}, '#/play/import%3Agone')
    expect(await screen.findByText('Starter songs')).toBeTruthy()
  })
})

describe('Play screen', () => {
  it('shows finger numbers on a starter song’s notes, and none once the setting is off', async () => {
    await setUp({}, '#/play/starter%3Aode')
    await screen.findByRole('button', { name: /Listen/ })
    // Ode to Joy's right hand starts E E F G: fingers 3 3 4 5.
    const fingers = () => [...document.querySelectorAll('[data-finger]')].map((e) => e.textContent)
    expect(fingers().slice(0, 4)).toEqual(['3', '3', '4', '5'])
    cleanup()
    await setUp({ fingers: false }, '#/play/starter%3Aode')
    await screen.findByRole('button', { name: /Listen/ })
    expect(fingers()).toEqual([])
  })

  it('learns a song in parts: part 1, part 2, then the whole song, each straight after the last', async () => {
    const { store, profileId } = await setUp({ onWrong: 'keepGoing' }, '#/play/starter%3Aode')
    // Ode to Joy is two phrases: 1, 2, then all of it. The first not learnt is chosen.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Part 1' }).getAttribute('aria-pressed')).toBe('true'))
    expect(screen.getByRole('button', { name: 'Part 2' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Whole song' })).toBeTruthy()
    expect(screen.getByText('Bars 1–4. A part waits for each note.')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Play Part 1' }))
    tap(target()!) // middle C
    // A part waits for each note, whatever her own setting ("Keep going" here).
    await playThrough(ODE_1)
    expect(await screen.findByText('✓ Part 1 learnt!')).toBeTruthy()

    // Straight on: no middle C this time.
    fireEvent.click(screen.getByRole('button', { name: 'Play Part 2' }))
    await playThrough(ODE_2)
    expect(await screen.findByText('✓ Part 2 learnt!')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Play All' }))
    // The whole song is played her own way: "Keep going" runs on a clock, with a count-in.
    await waitFor(() => expect(document.querySelector('[class*="countIn"]')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await screen.findByRole('button', { name: 'Whole song' })

    const learnt = await new PartsRepo(store).get(profileId, 'starter:ode', 'right')
    expect([...learnt].sort()).toEqual(['p1', 'p2'])
    const parts = (await events(store, profileId)).filter((e) => e.type === 'song_part')
    expect(parts.map((e) => (e.type === 'song_part' ? [e.part, e.passed] : null))).toEqual([
      ['p1', true],
      ['p2', true],
    ])
    // Back in the setup, the whole song is the one still to learn.
    expect(screen.getByRole('button', { name: 'Whole song' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('a part with too many wrong keys isn’t learnt, and offers another go', async () => {
    const { store, profileId } = await setUp({}, '#/play/starter%3Aode')
    fireEvent.click(await screen.findByRole('button', { name: 'Play Part 1' }))
    tap(target()!)
    // Ode to Joy starts on E.
    await waitFor(() => expect(target()?.getAttribute('aria-label')).toBe('E'))
    for (const k of ['A', 'B', 'A']) act(() => tap(screen.getAllByRole('button', { name: k })[0]))
    await playThrough(ODE_1)
    expect(await screen.findByText('3 keys went astray. Once more?')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Play Part 2' })).toBeNull()
    expect(await new PartsRepo(store).get(profileId, 'starter:ode', 'right')).toEqual(new Set())
  })

  it('once middle C is found, Play again starts straight away', async () => {
    await setUp({ onWrong: 'wait' }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    tap(target()!)
    await playThrough([60, 62, 64])
    fireEvent.click(await screen.findByRole('button', { name: 'Play again' }))
    // No "Press middle C" this time: the first note is waiting.
    await waitFor(() => expect(Number(target()?.getAttribute('data-pitch'))).toBe(60))
    expect(screen.queryByText('Press middle C to begin')).toBeNull()
  })

  it('a long song’s parts are the same chips as any song’s, on one line', async () => {
    const store = memoryStore()
    const profiles = new ProfileRepo(store)
    const p = await profiles.create('Nora', '🐺')
    await profiles.setCurrent(p.id)
    // 36 bars, every four a phrase of its own: 9 phrases, 17 parts.
    const long = songOf(Array.from({ length: 144 }, (_, i): [number, number] => [48 + Math.floor(i / 16) * 2 + (i % 4), i * 500]), 'Long')
    await new SongLibrary(store).add(long)
    history.replaceState(null, '', '#/play/Long')
    render(<Shell store={store} />)
    const row = await screen.findByRole('group', { name: 'Parts' })
    expect(row.hasAttribute('data-scroll')).toBe(true)
    const chips = within(row).getAllByRole('button')
    expect(chips.map((c) => c.textContent)).toEqual(['1', '2', '1–2', '3', '1–3', '4', '1–4', '5', '1–5', '6', '1–6', '7', '1–7', '8', '1–8', '9', 'All'])
    // The first part not learnt is chosen once her progress is read.
    await waitFor(() => expect(chips[0].getAttribute('aria-pressed')).toBe('true'))
    fireEvent.click(chips[2])
    expect(screen.getByRole('button', { name: 'Play Parts 1–2' })).toBeTruthy()
  })

  it('an added song’s finger numbers are suggestions, drawn dashed, and go with the setting', async () => {
    await setUp({}, '#/play/Three%20notes')
    await screen.findByRole('button', { name: /Start/ })
    const nums = [...document.querySelectorAll('[data-finger]')]
    // Three notes, C D E, one hand: 1 2 3.
    expect(nums.map((e) => e.textContent)).toEqual(['1', '2', '3'])
    expect(nums.every((e) => e.hasAttribute('data-suggested'))).toBe(true)
    cleanup()
    await setUp({ fingers: false }, '#/play/Three%20notes')
    await screen.findByRole('button', { name: /Start/ })
    expect(document.querySelector('[data-finger]')).toBeNull()
  })

  it('plays a song through on the screen keys in “Wait for it”, then shows the report and logs it', async () => {
    const { store, profileId } = await setUp({ onWrong: 'wait' }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    expect(screen.getByText('Press middle C to begin')).toBeTruthy()

    // Any other key is explained, not started.
    tap(screen.getByRole('button', { name: 'D' }))
    expect(await screen.findByText('That was D. Middle C is the marked key.')).toBeTruthy()

    tap(target()!)
    for (const pitch of [60, 62, 64]) {
      await waitFor(() => expect(target()?.getAttribute('aria-label')).toBe({ 60: 'C', 62: 'D', 64: 'E' }[pitch]))
      act(() => tap(target()!))
    }
    expect(await screen.findByText('How it went')).toBeTruthy()
    expect(screen.getByText('You played it to the end!')).toBeTruthy()
    expect(screen.getByLabelText('3 / 3')).toBeTruthy()
    // Next up: the easiest song she hasn't finished.
    expect(await screen.findByRole('button', { name: 'Twinkle, Twinkle, Little Star' })).toBeTruthy()

    const log = await events(store, profileId)
    expect(log.find((e) => e.type === 'song_started')).toMatchObject({ songId: 'Three notes', practice: 'right', tempo: 1, mode: 'wait' })
    expect(log.find((e) => e.type === 'song_finished')).toMatchObject({ songId: 'Three notes', stars: 3, hit: 3, total: 3, wrong: 0 })
  })

  it('asks for the coach’s note only when its fold is opened, once, and offers none when the player turned it off', async () => {
    localStorage.setItem('keypath:anthropicKey', JSON.stringify('sk-ant-test'))
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: 'text', text: 'Steady and even. Next, try it at full speed with the song keeping time.' }], stop_reason: 'end_turn' }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    try {
      await setUp({ onWrong: 'wait' }, '#/play/Three%20notes')
      fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
      tap(target()!)
      await playThrough([60, 62, 64])
      // Folded: nothing is asked for until she wants it.
      const label = await screen.findByText(/Your coach/)
      expect(fetchMock).not.toHaveBeenCalled()
      const fold = label.closest('details')!
      const toggle = (open: boolean) => act(() => {
        fold.open = open
        fold.dispatchEvent(new Event('toggle'))
      })
      toggle(true)
      expect(await screen.findByText('Steady and even. Next, try it at full speed with the song keeping time.')).toBeTruthy()
      toggle(false)
      toggle(true)
      // Asked once, with the facts of this attempt and none of her name.
      expect(fetchMock).toHaveBeenCalledTimes(1)
      const body = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string
      expect(body).toContain('Three notes')
      expect(body).not.toContain('Nora')

      // No answer: she asked, so it says so, and only the button asks again.
      cleanup()
      fetchMock.mockClear()
      fetchMock.mockImplementationOnce(async () => new Response('{}', { status: 529 }))
      await setUp({ onWrong: 'wait' }, '#/play/Three%20notes')
      fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
      tap(target()!)
      await playThrough([60, 62, 64])
      const again = (await screen.findByText(/Your coach/)).closest('details')!
      act(() => {
        again.open = true
        again.dispatchEvent(new Event('toggle'))
      })
      fireEvent.click(await screen.findByRole('button', { name: 'Ask again' }))
      expect(await screen.findByText(/Steady and even/)).toBeTruthy()
      expect(fetchMock).toHaveBeenCalledTimes(2)

      cleanup()
      fetchMock.mockClear()
      await setUp({ onWrong: 'wait', coach: false }, '#/play/Three%20notes')
      fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
      tap(target()!)
      await playThrough([60, 62, 64])
      await screen.findByText('How it went')
      expect(screen.queryByText(/Your coach/)).toBeNull()
      expect(fetchMock).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
      localStorage.clear()
    }
  })

  it('practises a bar from the report until it’s clean, then goes back to the report', async () => {
    const { store, profileId } = await setUp({ onWrong: 'wait' }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    tap(target()!)
    // A wrong key on the way: bar 1 is worth another go.
    await waitFor(() => expect(target()?.getAttribute('aria-label')).toBe('C'))
    act(() => tap(screen.getByRole('button', { name: 'G' })))
    for (const pitch of [60, 62, 64]) {
      await waitFor(() => expect(target()?.getAttribute('aria-label')).toBe({ 60: 'C', 62: 'D', 64: 'E' }[pitch]))
      act(() => tap(target()!))
    }
    expect(await screen.findByText('Bar 1 is worth another go.')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Practise bar 1' }))
    // No middle C again: the octave is already known. In "Wait for it" one clean pass does it.
    expect(await screen.findByText('Play it clean: every note, no wrong key.')).toBeTruthy()
    for (const pitch of [60, 62, 64]) {
      await waitFor(() => expect(target()?.getAttribute('aria-label')).toBe({ 60: 'C', 62: 'D', 64: 'E' }[pitch]))
      act(() => tap(target()!))
    }
    expect(await screen.findByText('Bar 1 is clean!')).toBeTruthy()
    await waitFor(async () => expect((await events(store, profileId)).at(-1)).toMatchObject({ type: 'song_loop', bar: 1, passes: 1, done: true, tempo: 1 }))

    fireEvent.click(screen.getByRole('button', { name: 'Back to how it went' }))
    expect(await screen.findByText('How it went')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Practise bar 1' }))
    expect(await screen.findByText('Play it clean: every note, no wrong key.')).toBeTruthy()
    // Stopping part-way goes back to the report too, logged as not done.
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(await screen.findByText('How it went')).toBeTruthy()
    await waitFor(async () => expect((await events(store, profileId)).at(-1)).toMatchObject({ type: 'song_loop', passes: 0, done: false }))
  })

  it('a bar that isn’t clean goes round again', async () => {
    await setUp({ onWrong: 'wait' }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    tap(target()!)
    await waitFor(() => expect(target()?.getAttribute('aria-label')).toBe('C'))
    act(() => tap(screen.getByRole('button', { name: 'G' })))
    for (const pitch of [60, 62, 64]) {
      await waitFor(() => expect(target()?.getAttribute('aria-label')).toBe({ 60: 'C', 62: 'D', 64: 'E' }[pitch]))
      act(() => tap(target()!))
    }
    fireEvent.click(await screen.findByRole('button', { name: 'Practise bar 1' }))
    await screen.findByText('Play it clean: every note, no wrong key.')
    await waitFor(() => expect(target()?.getAttribute('aria-label')).toBe('C'))
    act(() => tap(screen.getByRole('button', { name: 'G' })))
    for (const pitch of [60, 62, 64]) {
      await waitFor(() => expect(target()?.getAttribute('aria-label')).toBe({ 60: 'C', 62: 'D', 64: 'E' }[pitch]))
      act(() => tap(target()!))
    }
    expect(await screen.findByText('Once more.')).toBeTruthy()
    // After the break it starts again by itself.
    expect(await screen.findByText('Once more.', { selector: 'span' }, { timeout: 3000 })).toBeTruthy()
  })

  it('tells her about Transpose when the marked key keeps arriving as another note', async () => {
    await setUp({ onWrong: 'wait' }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    // Transpose +2: middle C arrives as D.
    act(() => yamaha!(midi('noteon', 62)))
    expect(await screen.findByText('That was D. Middle C is the marked key.')).toBeTruthy()
    act(() => yamaha!(midi('noteoff', 62)))
    act(() => yamaha!(midi('noteon', 62)))
    expect(await screen.findByText(/That was D again\. If you pressed the marked key, the keyboard is transposed/)).toBeTruthy()
  })

  it('reads the Yamaha’s octave from the middle-C check, and ignores the accompaniment', async () => {
    await setUp({ onWrong: 'wait' }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    // Keyboard set an octave down (Function 014 = −1): middle C arrives as 48.
    act(() => yamaha!(midi('noteon', 48)))
    await waitFor(() => expect(target()?.getAttribute('aria-label')).toBe('C'))
    act(() => {
      yamaha!(midi('noteon', 36, 10)) // a Style's kick drum
      yamaha!(midi('noteon', 48, 1, 3)) // a grazed key
      yamaha!(midi('noteon', 48))
      yamaha!(midi('noteon', 50))
      yamaha!(midi('noteon', 52))
    })
    expect(await screen.findByText('You played it to the end!')).toBeTruthy()
    expect(screen.getByText('3 of 3 notes right')).toBeTruthy()
  })

  it('logs a song stopped part-way as abandoned', async () => {
    const { store, profileId } = await setUp({ onWrong: 'wait' }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    tap(target()!)
    await waitFor(() => expect(target()?.getAttribute('aria-label')).toBe('C'))
    act(() => tap(target()!))
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }))
    expect(await screen.findByRole('button', { name: /Start/ })).toBeTruthy()
    await waitFor(async () => expect((await events(store, profileId)).at(-1)).toMatchObject({ type: 'song_abandoned', hit: 1, total: 3 }))
  })

  it('plays the song for her first with Listen, and logs it', async () => {
    const { store, profileId } = await setUp({}, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Listen/ }))
    expect(await screen.findByRole('button', { name: 'Stop' })).toBeTruthy()
    await waitFor(async () => expect((await events(store, profileId)).find((e) => e.type === 'song_listened')).toMatchObject({ songId: 'Three notes', practice: 'right', tempo: 1 }))
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(await screen.findByRole('button', { name: /Listen/ })).toBeTruthy()
  })

  it('marks the note sounding on the music strip while she listens', async () => {
    await setUp({ score: true }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Listen/ }))
    await waitFor(() => expect(document.querySelector('svg [class*="scoreNow"]')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
  })
})

describe('Play screen, after the audit', () => {
  it('logs leaving a song mid-way (the back arrow) as stopping it', async () => {
    const { store, profileId } = await setUp({ onWrong: 'wait' }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    tap(target()!)
    await waitFor(() => expect(target()?.getAttribute('aria-label')).toBe('C'))
    act(() => tap(target()!))
    act(() => {
      history.pushState(null, '', '#/door/songs')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    await screen.findByText('Starter songs')
    await waitFor(async () => expect((await events(store, profileId)).at(-1)).toMatchObject({ type: 'song_abandoned', songId: 'Three notes', hit: 1, total: 3 }))
  })

  it('draws the keys the chosen hands need, not the whole song', async () => {
    await setUp({}, '#/play/starter%3Aode')
    await screen.findByRole('button', { name: /Start/ })
    const keys = () => document.querySelectorAll('[aria-pressed]').length
    const right = keys()
    fireEvent.click(screen.getByRole('radio', { name: 'Both' }))
    await waitFor(() => expect(keys()).toBeGreaterThan(right))
    expect(right).toBeLessThanOrEqual(25) // two octaves at most for the right hand of Ode to Joy
  })

  it('says which mode and timing are on, with the way to change them, and lets the middle-C wait go back', async () => {
    await setUp({ onWrong: 'wait', timing: 'relaxed' }, '#/play/Three%20notes')
    expect(await screen.findByText('On a wrong note: Wait for it · Timing: Relaxed')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Start/ }))
    expect(screen.getByText('Press middle C to begin')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Change speed' }))
    expect(screen.getByRole('button', { name: /Start/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Change' }))
    expect(await screen.findByText('Settings for Nora')).toBeTruthy()
  })

  it('sends “Another song” to the song list, wherever the song was opened from', async () => {
    await setUp({ onWrong: 'wait' }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    tap(target()!)
    for (const pitch of [60, 62, 64]) {
      await waitFor(() => expect(target()?.getAttribute('aria-label')).toBe({ 60: 'C', 62: 'D', 64: 'E' }[pitch]))
      act(() => tap(target()!))
    }
    fireEvent.click(await screen.findByRole('button', { name: 'Another song' }))
    expect(await screen.findByText('Starter songs')).toBeTruthy()
    expect(location.hash).toBe('#/door/songs')
  })
})

describe('Play together', () => {
  it('scores two players on one keyboard, each on their own hand, each in their own log', async () => {
    const { store, profileId } = await setUp({ onWrong: 'wait' }, '#/door/songs')
    const gabriel = await new ProfileRepo(store).create('Gabriel', '🦊')
    await new SongLibrary(store).add(songOf([[64, 0, 'right'], [48, 500, 'left']], 'Duet'))
    cleanup()
    history.replaceState(null, '', '#/play/Duet')
    render(<Shell store={store} />)
    fireEvent.click(await screen.findByRole('radio', { name: 'Both' }))
    // Only "Both" hands offers it, and one player is picked from the others.
    fireEvent.click(await screen.findByRole('button', { name: /Gabriel/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'I play the left' }))
    fireEvent.click(screen.getByRole('button', { name: /Start/ }))
    tap(target()!)
    await playThrough([64, 48])
    // Nora took the left hand, so Gabriel has the right.
    expect(await screen.findByText(/Nora, left hand: ★★★/)).toBeTruthy()
    expect(screen.getByText(/Gabriel, right hand: ★★★/)).toBeTruthy()
    const finished = async (id: string) => (await events(store, id)).filter((e) => e.type === 'song_finished').map((e) => (e.type === 'song_finished' ? [e.songId, e.practice, e.stars] : null))
    await waitFor(async () => expect(await finished(profileId)).toEqual([['Duet', 'left', 3]]))
    expect(await finished(gabriel.id)).toEqual([['Duet', 'right', 3]])
  })
})

describe('Play screen: memory and guidance', () => {
  const fingers = () => [...document.querySelectorAll('[data-finger]')].map((e) => e.textContent)

  it('fades a song’s finger numbers once its whole song is learnt, and only for the hands learnt', async () => {
    const { store, profileId } = await setUp({}, '#/play/starter%3Aode')
    await screen.findByRole('button', { name: /Listen/ })
    expect(fingers().length).toBeGreaterThan(0)
    cleanup()
    await new PartsRepo(store).pass(profileId, 'starter:ode', 'right', 'whole')
    history.replaceState(null, '', '#/play/starter%3Aode')
    render(<Shell store={store} />)
    await screen.findByRole('button', { name: /Listen/ })
    await waitFor(() => expect(fingers()).toEqual([]))
  })

  it('keeps them when the fade is switched off, or the song is another’s', async () => {
    const { store, profileId } = await setUp({ fingersFade: false }, '#/play/starter%3Aode')
    await new PartsRepo(store).pass(profileId, 'starter:ode', 'right', 'whole')
    cleanup()
    history.replaceState(null, '', '#/play/starter%3Aode')
    render(<Shell store={store} />)
    await screen.findByRole('button', { name: /Listen/ })
    expect(fingers().length).toBeGreaterThan(0)
  })

  it('remembers the hands and the speed for this song, and for this player', async () => {
    const { store, profileId } = await setUp({}, '#/play/starter%3Atwinkle')
    fireEvent.click(await screen.findByRole('radio', { name: 'Left' }))
    fireEvent.click(screen.getByRole('radio', { name: '75%' }))
    await waitFor(async () => expect(await new SetupRepo(store).get(profileId, 'starter:twinkle')).toEqual({ practice: 'left', speed: '0.75' }))
    cleanup()
    history.replaceState(null, '', '#/play/starter%3Atwinkle')
    render(<Shell store={store} />)
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Left' }).getAttribute('aria-checked')).toBe('true'))
    expect(screen.getByRole('radio', { name: '75%' }).getAttribute('aria-checked')).toBe('true')
    // Another song starts as it always did.
    cleanup()
    history.replaceState(null, '', '#/play/starter%3Aode')
    render(<Shell store={store} />)
    await screen.findByRole('radio', { name: '100%' })
    expect(screen.getByRole('radio', { name: '100%' }).getAttribute('aria-checked')).toBe('true')
  })

  it('says where the hands go before the start: the thumb from the finger numbers, marked on the keys', async () => {
    await setUp({}, '#/play/starter%3Aode')
    fireEvent.click(await screen.findByRole('button', { name: 'Play Part 1' }))
    // Ode to Joy opens E E F G with fingers 3 3 4 5: the right thumb sits on C.
    expect(await screen.findByText('Right thumb on C')).toBeTruthy()
    expect(document.querySelector('[data-hand="right"][aria-hidden]')?.textContent).toBe('1')
  })
})

describe('Play screen: practice tools', () => {
  const aria = (l: string) => waitFor(() => expect(target()?.getAttribute('aria-label')).toBe(l))

  it('plays her try back from the report, once she has pressed some keys', async () => {
    await setUp({ onWrong: 'wait' }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    tap(target()!)
    await playThrough([60, 62, 64])
    await screen.findByText('How it went')
    fireEvent.click(screen.getByRole('button', { name: 'Hear your try' }))
    expect(await screen.findByRole('button', { name: 'Stop listening' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Stop listening' }))
    expect(await screen.findByRole('button', { name: 'Hear your try' })).toBeTruthy()
  })

  it('keeps her try in the Studio, named after the song, and sends it as a sound file', async () => {
    const { store, profileId } = await setUp({ onWrong: 'wait' }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    tap(target()!)
    await playThrough([60, 62, 64])
    await screen.findByText('How it went')
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(await screen.findByText('Kept in the Studio as “Three notes, take 1”.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Keep it' })).toBeNull()
    const [take] = await new TakeRepo(store).list(profileId)
    expect(take).toMatchObject({ songTitle: 'Three notes', n: 1 })
    expect(take.notes.map((n) => n.pitch)).toEqual([60, 62, 64])
    fireEvent.click(screen.getByRole('button', { name: 'Send it' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ name: 'Three-notes-take-1.wav', title: 'Three notes, take 1' })
    expect(await screen.findByText(/Saved as Three-notes-take-1\.wav/)).toBeTruthy()
  })

  it('practises any bar from the setup: middle C first, then the loop, then back to the setup', async () => {
    const { store, profileId } = await setUp({ onWrong: 'wait' }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Practice range/ }))
    expect(screen.getByRole('group', { name: 'Bars' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Loop it' }))
    // The octave isn't known yet: middle C first, as for a song.
    expect(await screen.findByText('Press middle C to begin')).toBeTruthy()
    tap(target()!)
    expect(await screen.findByText('Play it clean: every note, no wrong key.')).toBeTruthy()
    for (const l of ['C', 'D', 'E']) {
      await aria(l)
      act(() => tap(target()!))
    }
    expect(await screen.findByText('Bar 1 is clean!')).toBeTruthy()
    await waitFor(async () => expect((await events(store, profileId)).at(-1)).toMatchObject({ type: 'song_loop', bar: 1, done: true }))
    // No report to go back to: the setup.
    fireEvent.click(screen.getByRole('button', { name: 'Change speed' }))
    expect(await screen.findByRole('button', { name: /Start$/ })).toBeTruthy()
  })

  it('says where the hands go for the bar picked, not the start of the song', async () => {
    const { store } = await setUp({ onWrong: 'wait' }, '#/door/songs')
    // A bar of C D E with the thumb on C (eight notes, all a hand's place is read from), then G A B with the thumb on G.
    const first = [60, 62, 64, 62, 60, 62, 64, 62].map((p, i): [number, number] => [p, i * 250])
    const shift = songOf([...first, [67, 2000], [69, 2500], [71, 3000]], 'Shift')
    const fingers = [1, 2, 3, 2, 1, 2, 3, 2, 1, 2, 3] as const
    await new SongLibrary(store).add({ ...shift, notes: shift.notes.map((n, i) => ({ ...n, finger: fingers[i] })) })
    cleanup()
    history.replaceState(null, '', '#/play/Shift')
    render(<Shell store={store} />)
    fireEvent.click(await screen.findByRole('button', { name: /Practice range/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Start a bar later' }))
    fireEvent.click(screen.getByRole('button', { name: 'Loop it' }))
    expect(await screen.findByText('Right thumb on G')).toBeTruthy()
  })

  it('loops a stretch of bars, from one to another, until it is all clean', async () => {
    const { store, profileId } = await setUp({ onWrong: 'wait' }, '#/door/songs')
    const pitches = [60, 62, 64, 62, 60, 62, 64, 62, 67, 69, 71]
    const first = pitches.slice(0, 8).map((p, i): [number, number] => [p, i * 250])
    await new SongLibrary(store).add(songOf([...first, [67, 2000], [69, 2500], [71, 3000]], 'Shift'))
    cleanup()
    history.replaceState(null, '', '#/play/Shift')
    render(<Shell store={store} />)
    fireEvent.click(await screen.findByRole('button', { name: /Practice range/ }))
    // The end starts on the same bar: one bar, unless she moves it on. It can't go before the start.
    expect(screen.getByLabelText('From bar 1')).toBeTruthy()
    expect(screen.getByLabelText('To bar 1')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'End a bar earlier' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'End a bar later' }))
    expect(screen.getByLabelText('To bar 2')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'End a bar later' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Loop it' }))
    tap(target()!) // middle C
    expect(await screen.findByText('Bars 1–2')).toBeTruthy()
    for (const p of pitches) {
      await aria(({ 60: 'C', 62: 'D', 64: 'E', 67: 'G', 69: 'A', 71: 'B' } as Record<number, string>)[p])
      act(() => tap(target()!))
    }
    expect(await screen.findByText('Bars 1–2 are clean!')).toBeTruthy()
    await waitFor(async () => expect((await events(store, profileId)).at(-1)).toMatchObject({ type: 'song_loop', bar: 1, to: 2, passes: 1, done: true }))
  })

  it('moves the end along when the start passes it', async () => {
    const { store } = await setUp({ onWrong: 'wait' }, '#/door/songs')
    const first = [60, 62, 64, 62, 60, 62, 64, 62].map((p, i): [number, number] => [p, i * 250])
    await new SongLibrary(store).add(songOf([...first, [67, 2000], [69, 2500], [71, 3000]], 'Shift'))
    cleanup()
    history.replaceState(null, '', '#/play/Shift')
    render(<Shell store={store} />)
    fireEvent.click(await screen.findByRole('button', { name: /Practice range/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Start a bar later' }))
    expect(screen.getByLabelText('From bar 2')).toBeTruthy()
    expect(screen.getByLabelText('To bar 2')).toBeTruthy()
  })

  it('goes from a bar practised with a part chosen to the whole song, and counts it as the whole song', async () => {
    const { store, profileId } = await setUp({ onWrong: 'wait' }, '#/play/starter%3Aode')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Part 1' }).getAttribute('aria-pressed')).toBe('true'))
    // The keys show where the hands go before anything starts: the right thumb on C.
    expect(document.querySelector('[data-hand="right"][aria-hidden]')?.textContent).toBe('1')
    fireEvent.click(screen.getByRole('button', { name: /Practice range/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Loop it' }))
    tap(target()!) // middle C
    await playThrough(ODE_1.slice(0, 4))
    fireEvent.click(await screen.findByRole('button', { name: 'Whole song' }))
    await playThrough([...ODE_1, ...ODE_2])
    expect(await screen.findByRole('button', { name: 'Play again' })).toBeTruthy()
    const parts = (await events(store, profileId)).flatMap((e) => (e.type === 'song_part' ? [e.part] : []))
    expect(parts).toEqual(['whole'])
    expect([...(await new PartsRepo(store).get(profileId, 'starter:ode', 'right'))]).toEqual(['whole'])
  })
})

describe('Play screen: the written view', () => {
  it('shows the notes on the staff alone, keeps the keys dark until she is stuck, and writes a wrong key in red', async () => {
    const { store, profileId } = await setUp({ onWrong: 'keepGoing' }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('radio', { name: 'Written' }))
    // The staff is there before the start, and there are no falling notes.
    await waitFor(() => expect(document.querySelector('svg[data-big]')).toBeTruthy())
    expect(document.querySelector('[class*="fallLayer"]')).toBeNull()
    expect(screen.getByText(/Written: read the notes/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Start/ }))
    tap(target()!) // middle C, lit as always
    // It waits, whatever her own setting ("Keep going" here), and C is not lit.
    await waitFor(() => expect(screen.queryByText('Press middle C to begin')).toBeNull())
    // The staff marks where she is; the key stays dark.
    await waitFor(() => expect(document.querySelector('svg[data-big] [class*="scoreNow"]')).toBeTruthy())
    expect(target()).toBeNull()
    // A wrong key: red on the staff, and now the key to play lights up.
    act(() => tap(document.querySelector<HTMLElement>('[data-pitch="65"]')!))
    await waitFor(() => expect(document.querySelector('[data-wrong="65"]')).toBeTruthy())
    // The key lights in its own render, which can land a frame after the red mark (slow CI runners).
    await waitFor(() => expect(target()?.getAttribute('data-pitch')).toBe('60'))
    for (const p of [60, 62, 64]) {
      await waitFor(() => expect(document.querySelector('svg[data-big]')).toBeTruthy())
      act(() => tap(document.querySelector<HTMLElement>(`[data-pitch="${p}"]`)!))
    }
    expect(await screen.findByRole('button', { name: 'Play again' })).toBeTruthy()
    // All three found: in the falling view that would offer a harder setting, which the written view doesn't use.
    expect(screen.queryByText(/next time\?/)).toBeNull()
    const started = (await events(store, profileId)).find((e) => e.type === 'song_started')
    expect(started).toMatchObject({ mode: 'wait', view: 'written' })
    expect(await new SetupRepo(store).get(profileId, 'Three notes')).toMatchObject({ view: 'written' })
  })
})

describe('Play screen: the music written', () => {
  it('is over the notes once a song is under way, when it is switched on, and not otherwise', async () => {
    await setUp({ score: true }, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    expect(await screen.findByRole('img', { name: 'The music: bars 1 and 2' })).toBeTruthy()
    cleanup()
    await setUp({}, '#/play/Three%20notes')
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    await screen.findByText('Press middle C to begin')
    expect(screen.queryByRole('img', { name: /The music/ })).toBeNull()
  })
})

describe('Play screen: the setup console', () => {
  const setupRegion = () => screen.queryByRole('region', { name: 'Set up the song' })

  it('names its rows without headings, and Play says which part', async () => {
    await setUp({ onWrong: 'wait' }, '#/play/starter%3Atwinkle')
    expect(await screen.findByRole('radiogroup', { name: 'Hands' })).toBeTruthy()
    expect(screen.getByRole('radiogroup', { name: 'Speed' })).toBeTruthy()
    expect(screen.getByRole('radiogroup', { name: 'Notes' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Parts' })).toBeTruthy()
    // No visible headings any more: an icon stands where each was.
    expect(screen.queryByText('Hands', { selector: 'span' })).toBeNull()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Play Part 1' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Part 2' }))
    expect(screen.getByRole('button', { name: 'Play Part 2' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Parts 1–2' }))
    expect(screen.getByRole('button', { name: 'Play Parts 1–2' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Whole song' }))
    expect(screen.getByRole('button', { name: 'Play All' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Listen' })).toBeTruthy()
  })

  it('keeps the practice range folded to one line until it is opened, and says which bars', async () => {
    await setUp({ onWrong: 'wait' }, '#/play/starter%3Aode')
    const toggle = await screen.findByRole('button', { name: /Practice range/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    // It names what it opens only while that is there to open.
    expect(toggle.getAttribute('aria-controls')).toBeNull()
    expect(toggle.textContent).toContain('Bar 1')
    expect(screen.queryByRole('button', { name: 'Loop it' })).toBeNull()
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toBeTruthy()
    expect(toggle.textContent).toContain('Hide')
    fireEvent.click(screen.getByRole('button', { name: 'End a bar later' }))
    fireEvent.click(screen.getByRole('button', { name: 'End a bar later' }))
    // Folded again, the line keeps the range she set.
    fireEvent.click(toggle)
    expect(toggle.textContent).toContain('Bars 1–3')
    expect(screen.queryByRole('button', { name: 'Loop it' })).toBeNull()
  })

  it('goes away while the song plays, and comes back after Stop with every choice as it was', async () => {
    await setUp({ onWrong: 'wait' }, '#/play/starter%3Aode')
    await screen.findByRole('button', { name: 'Play Part 1' })
    fireEvent.click(screen.getByRole('radio', { name: '75%' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Written' }))
    fireEvent.click(screen.getByRole('button', { name: 'Part 2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Play Part 2' }))
    expect(setupRegion()).toBeNull()
    tap(target()!) // middle C
    await waitFor(() => expect(screen.queryByText('Press middle C to begin')).toBeNull())
    expect(setupRegion()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await waitFor(() => expect(setupRegion()).toBeTruthy())
    expect(screen.getByRole('radio', { name: '75%' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Written' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('button', { name: 'Part 2' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Play Part 2' })).toBeTruthy()
  })
})

describe('Play screen: asked at the start, and where she stopped', () => {
  // Two bars: four notes in the first, two in the second.
  const SIX = songOf([[60, 0], [62, 500], [64, 1000], [65, 1500], [67, 2000], [65, 2500]], 'Six notes')
  async function withSong(song = THREE, seed?: (store: KeyValueStore, id: string) => Promise<void>) {
    const store = memoryStore()
    const profiles = new ProfileRepo(store)
    const p = await profiles.create('Nora', '🐺')
    await profiles.setCurrent(p.id)
    await profiles.saveSettings(p.id, { ...DEFAULT_PROFILE_SETTINGS, onWrong: 'wait' })
    await new SongLibrary(store).add(song)
    if (seed) await seed(store, p.id)
    history.replaceState(null, '', `#/play/${encodeURIComponent(song.id)}`)
    render(<Shell store={store} />)
    return { store, profileId: p.id }
  }
  const threeStars = (songId: string) => async (store: KeyValueStore, id: string) => {
    await new EngagementLog(store).add(id, { type: 'song_finished', songId, practice: 'right', stars: 3, score: 1, hit: 3, total: 3, wrong: 0 })
  }

  it('asks her to play along with the music on a song she has three stars on, and puts that song in time when she says yes', async () => {
    const { store, profileId } = await withSong(THREE, threeStars('Three notes'))
    const card = await screen.findByRole('dialog', { name: 'Want to play along with the music?' })
    expect(within(card).getByText('The song stops and waits for you.')).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: /Yes, let’s try/ }))
    // This song alone, at 75% for a first go; her setting for every other song still waits.
    expect(await screen.findByText(/In time on this song/)).toBeTruthy()
    expect(screen.getByRole('radio', { name: '75%' }).getAttribute('aria-checked')).toBe('true')
    await waitFor(async () => expect(await new SetupRepo(store).get(profileId, 'Three notes')).toMatchObject({ inTime: true, speed: '0.75' }))
    expect((await new ProfileRepo(store).settings(profileId)).onWrong).toBe('wait')
    const log = await events(store, profileId)
    expect(log.find((r) => r.type === 'suggestion')).toMatchObject({ setting: 'onWrong', to: 'show', accepted: true, step: 'songStart' })
    expect(log.find((r) => r.type === 'setting_changed')).toMatchObject({ key: 'onWrong', to: 'show', songId: 'Three notes' })
    expect(screen.queryByRole('dialog')).toBeNull()
    // And back, from the same line.
    fireEvent.click(screen.getByRole('button', { name: 'Back to Wait for it' }))
    expect(await screen.findByText(/On a wrong note: Wait for it/)).toBeTruthy()
    await waitFor(async () => expect((await new SetupRepo(store).get(profileId, 'Three notes'))?.inTime).toBeUndefined())
  })

  it('opens a song she plays in time on the whole song, not the next part to learn', async () => {
    const ode = 'starter:ode'
    const store = memoryStore()
    const profiles = new ProfileRepo(store)
    const p = await profiles.create('Nora', '🐺')
    await profiles.setCurrent(p.id)
    await profiles.saveSettings(p.id, { ...DEFAULT_PROFILE_SETTINGS, onWrong: 'wait' })
    await new SetupRepo(store).set(p.id, ode, { practice: 'right', speed: '0.75', inTime: true })
    history.replaceState(null, '', '#/play/starter%3Aode')
    render(<Shell store={store} />)
    expect(await screen.findByText(/In time on this song/)).toBeTruthy()
    const chips = within(screen.getByRole('group', { name: 'Parts' })).getAllByRole('button')
    expect(chips.at(-1)!.getAttribute('aria-pressed')).toBe('true')
  })

  it('plays a song set in time in time, while another song still waits', async () => {
    const { store, profileId } = await withSong(SIX, async (store, id) => {
      await new SetupRepo(store).set(id, 'Six notes', { practice: 'right', speed: '1', inTime: true })
      await new SongLibrary(store).add(THREE)
    })
    expect(await screen.findByText(/In time on this song/)).toBeTruthy()
    cleanup()
    history.replaceState(null, '', '#/play/Three%20notes')
    render(<Shell store={store} />)
    expect(await screen.findByText(/On a wrong note: Wait for it/)).toBeTruthy()
    expect((await new ProfileRepo(store).settings(profileId)).onWrong).toBe('wait')
  })

  it('doesn’t ask on a song without three stars, nor again within a week of “Wait for it is perfect”', async () => {
    await withSong(THREE)
    await screen.findByRole('button', { name: /Start/ })
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByRole('dialog')).toBeNull()
    cleanup()
    forgetAsked()
    const { store, profileId } = await withSong(THREE, async (store, id) => {
      await threeStars('Three notes')(store, id)
      await new EngagementLog(store).add(id, { type: 'suggestion', setting: 'onWrong', to: 'show', accepted: false, songId: 'Three notes', step: 'songStart' })
    })
    await screen.findByRole('button', { name: /Start/ })
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect((await new ProfileRepo(store).settings(profileId)).onWrong).toBe('wait')
  })

  it('asks on a song with three stars and parts still to learn, and Yes plays the whole song', async () => {
    const store = memoryStore()
    const profiles = new ProfileRepo(store)
    const p = await profiles.create('Nora', '🐺')
    await profiles.setCurrent(p.id)
    await profiles.saveSettings(p.id, { ...DEFAULT_PROFILE_SETTINGS, onWrong: 'wait' })
    await threeStars('starter:ode')(store, p.id)
    history.replaceState(null, '', '#/play/starter%3Aode')
    render(<Shell store={store} />)
    const card = await screen.findByRole('dialog', { name: 'Want to play along with the music?' })
    // The setup opened on part 1, which always waits.
    const chips = () => within(screen.getByRole('group', { name: 'Parts', hidden: true })).getAllByRole('button', { hidden: true })
    expect(chips()[0].getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(within(card).getByRole('button', { name: /Yes, let’s try/ }))
    await waitFor(() => expect(chips().at(-1)!.getAttribute('aria-pressed')).toBe('true'))
  })

  it('“Don’t show this again” is kept for this player, and leaves Wait for it on', async () => {
    const { store, profileId } = await withSong(THREE, threeStars('Three notes'))
    const card = await screen.findByRole('dialog', { name: 'Want to play along with the music?' })
    fireEvent.click(within(card).getByRole('button', { name: 'Don’t show this again' }))
    await waitFor(async () => expect(await new IntroRepo(store).dismissed(profileId)).toContain('inTime'))
    expect((await new ProfileRepo(store).settings(profileId)).onWrong).toBe('wait')
  })

  it('after Stop part-way, offers the bar she stopped in, and practises it', async () => {
    const { store, profileId } = await withSong(SIX)
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    tap(target()!) // middle C
    await playThrough([60, 62, 64, 65])
    await waitFor(() => expect(Number(target()?.getAttribute('data-pitch'))).toBe(67))
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(await screen.findByText('Tricky bit at bar 2?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Practise bar 2' }))
    expect(await screen.findByText('Play it clean: every note, no wrong key.')).toBeTruthy()
    // Offered and taken, in the log, so Progress can tell "didn't see it" from "said no".
    const offers = (await events(store, profileId)).filter((r) => r.type === 'bar_offer')
    expect(offers).toMatchObject([{ bar: 2, answer: 'shown' }, { bar: 2, answer: 'taken' }])
  })

  it('“No, thanks” puts the offer away, and is logged', async () => {
    const { store, profileId } = await withSong(SIX)
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    tap(target()!)
    await playThrough([60, 62, 64, 65])
    await waitFor(() => expect(Number(target()?.getAttribute('data-pitch'))).toBe(67))
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    fireEvent.click(await screen.findByRole('button', { name: 'No, thanks' }))
    expect(screen.queryByText(/Tricky bit/)).toBeNull()
    await waitFor(async () => expect((await events(store, profileId)).at(-1)).toMatchObject({ type: 'bar_offer', answer: 'declined' }))
  })

  it('offers nothing when she stopped before playing much', async () => {
    await withSong(SIX)
    fireEvent.click(await screen.findByRole('button', { name: /Start/ }))
    tap(target()!)
    await playThrough([60])
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await screen.findByRole('button', { name: /Start/ })
    expect(screen.queryByText(/Tricky bit/)).toBeNull()
  })
})
