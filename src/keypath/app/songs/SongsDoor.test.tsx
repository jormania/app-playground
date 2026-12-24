// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { songOf } from '../../engine/testing/songs'
import { melodyFile } from '../../engine/testing/smfBuilder'
import { Shell } from '../Shell'
import { EngagementLog } from '../log'
import { ProfileRepo } from '../profiles'
import { memoryStore } from '../store'
import { buildImport, openSongFile, SongLibrary } from './library'
import { PartsRepo, partSteps } from './parts'
import { STARTER_PACK, starterSong } from '../../engine/starterPack'

vi.mock('../../App', () => ({ default: () => <div>probe screen</div> }))
// No keyboard: the screen's keys are all she has.
vi.mock('../connect/keyboard', () => ({
  useKeyboard: () => ({ connected: false, access: 'granted', name: null, checking: false, snapshot: { access: 'granted', error: null, inputs: [] } }),
}))
// The phone's synth, observed rather than played.
const played: number[] = []
vi.mock('../../probe/synth', () => ({
  SimpleSynth: class {
    async noteOn(p: number) {
      played.push(p)
    }
    noteOff() {}
    allOff() {}
  },
}))

let wide = false
beforeEach(() => {
  played.length = 0
  wide = false
  window.matchMedia = ((q: string) => ({ matches: wide && q.includes('landscape'), addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const SHORT = songOf([[60, 0], [62, 500], [64, 1000]], 'Three notes')

async function setUp(route: string) {
  const store = memoryStore()
  const profiles = new ProfileRepo(store)
  const p = await profiles.create('Nora', '🐺')
  await profiles.setCurrent(p.id)
  await new SongLibrary(store).add(SHORT)
  const log = new EngagementLog(store)
  history.replaceState(null, '', route)
  return { store, profileId: p.id, log, go: () => render(<Shell store={store} />) }
}

describe('Songs, for everyday use', () => {
  it('lists the starter songs easiest first, each with its level', async () => {
    ;(await setUp('#/door/songs')).go()
    await screen.findByText('Twinkle, Twinkle, Little Star')
    const rows = [...document.querySelectorAll('[class*="songTitle"]')].map((e) => e.textContent)
    // Her own song first, then the level-1 songs, the Minuet in G last.
    expect(rows.slice(0, 7)).toEqual(['Three notes', 'Twinkle, Twinkle, Little Star', 'Ode to Joy', 'Au clair de la lune', 'Hot Cross Buns', 'Mary Had a Little Lamb', 'When the Saints Go Marching In'])
    expect(rows[15]).toBe('Minuet in G')
    // The starter songs stand under their level; an added song says its own on its row.
    const under = (level: string) => [...screen.getByRole('heading', { name: level }).parentElement!.querySelectorAll('[class*="songTitle"]')].length
    expect(['Easy', 'Medium', 'Harder'].map(under)).toEqual([6, 6, 3])
    expect(screen.getByRole('button', { name: /^Three notes/ }).textContent).toContain('Easy')
  })

  it('says for each song one hand or two, and how long', async () => {
    ;(await setUp('#/door/songs')).go()
    const twinkle = await screen.findByRole('button', { name: /Twinkle/ })
    expect(twinkle.textContent).toContain('Two hands')
    expect(twinkle.textContent).toContain('0:32')
    expect(screen.getByRole('button', { name: /Frère Jacques/ }).textContent).toContain('One hand')
  })

  it('an added song’s level can be changed, and set back to its rating', async () => {
    const { store, go } = await setUp('#/door/songs')
    go()
    const row = () => screen.getByRole('button', { name: /^Three notes/ })
    await screen.findByText('Three notes')
    expect(row().textContent).toContain('Easy')
    fireEvent.click(screen.getByRole('button', { name: 'More for Three notes' }))
    expect(screen.getByText('Rated from its notes: Easy. If it plays easier or harder than that, choose another.')).toBeTruthy()
    const menu = within(document.querySelector<HTMLElement>('[class*="_songMore_"]')!)
    fireEvent.click(menu.getByRole('radio', { name: 'Harder' }))
    await waitFor(() => expect(row().textContent).toContain('Harder'))
    expect((await new SongLibrary(store).get(SHORT.id, 'en'))?.level).toBe(3)
    // Back to the rating: nothing is kept, so the rating stays live.
    fireEvent.click(menu.getByRole('radio', { name: 'Easy' }))
    await waitFor(() => expect(row().textContent).toContain('Easy'))
    expect((await new SongLibrary(store).get(SHORT.id, 'en'))?.level).toBeUndefined()
  })

  it('moves an added song up or down by semitones from its menu, and back', async () => {
    const { store, go } = await setUp('#/door/songs')
    go()
    fireEvent.click(await screen.findByRole('button', { name: 'More for Three notes' }))
    expect(screen.getByText('As it is')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'A semitone higher' }))
    fireEvent.click(screen.getByRole('button', { name: 'A semitone higher' }))
    await screen.findByText('+2 semitones')
    expect((await new SongLibrary(store).get(SHORT.id, 'en'))?.notes.map((n) => n.pitch)).toEqual([62, 64, 66])
    fireEvent.click(screen.getByRole('button', { name: 'A semitone lower' }))
    fireEvent.click(screen.getByRole('button', { name: 'A semitone lower' }))
    await screen.findByText('As it is')
    const back = await new SongLibrary(store).get(SHORT.id, 'en')
    expect(back?.notes.map((n) => n.pitch)).toEqual([60, 62, 64])
    expect(back?.transpose).toBeUndefined()
  })

  it('finds a song in the longer list: by title, level and hands, and back to all of them', async () => {
    const { go } = await setUp('#/door/songs')
    go()
    const titles = () => [...document.querySelectorAll('[class*="songTitle"]')].map((e) => e.textContent)
    fireEvent.change(await screen.findByLabelText('Find a song'), { target: { value: 'elise' } })
    await waitFor(() => expect(titles()).toEqual(['Für Elise (opening)']))
    expect(screen.getByText('1 song')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }))
    await waitFor(() => expect(titles().length).toBeGreaterThan(14))
    fireEvent.click(screen.getByRole('radio', { name: 'Harder' }))
    fireEvent.click(screen.getByRole('radio', { name: 'One hand' }))
    await waitFor(() => expect(titles()).toEqual(['Happy Birthday', 'Für Elise (opening)', 'Minuet in G']))
    fireEvent.change(screen.getByLabelText('Find a song'), { target: { value: 'nothing like it' } })
    expect(await screen.findByText(/No song matches/)).toBeTruthy()
  })

  it('shows her best stars and when she last played, song by song', async () => {
    const { profileId, log, go } = await setUp('#/door/songs')
    await log.add(profileId, { type: 'song_started', songId: 'starter:ode', practice: 'right', tempo: 1, mode: 'wait' })
    await log.add(profileId, { type: 'song_finished', songId: 'starter:ode', practice: 'right', stars: 2, score: 0.8, hit: 10, total: 12, wrong: 1 })
    go()
    const stars = await screen.findByLabelText('Best: 2 of 3 stars')
    expect(stars.textContent).toBe('★★☆')
    expect(screen.getByText('played today')).toBeTruthy()
    // A song never played says nothing.
    expect(screen.getByRole('button', { name: /Twinkle/ }).textContent).not.toMatch(/played/)
  })

  it('renames and removes an added song, only after a second tap', async () => {
    const { store, profileId, go } = await setUp('#/door/songs')
    go()
    expect(screen.queryByRole('button', { name: 'More for Twinkle, Twinkle, Little Star' })).toBeNull() // starters can't be changed
    fireEvent.click(await screen.findByRole('button', { name: 'More for Three notes' }))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Nora’s tune' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save title' }))
    expect(await screen.findByText('Nora’s tune')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'More for Nora’s tune' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove this song' }))
    expect(await new SongLibrary(store).get(SHORT.id, 'en')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Sure? Remove it' }))
    await waitFor(() => expect(screen.queryByText('Nora’s tune')).toBeNull())
    expect(await new SongLibrary(store).get(SHORT.id, 'en')).toBeNull()
    // Said in the status line, and Undo brings it back whole.
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Nora’s tune')).toBeTruthy()
    expect((await new SongLibrary(store).get(SHORT.id, 'en'))?.notes).toHaveLength(3)
    expect(screen.getByText('Put back.')).toBeTruthy()
    const types = (await new EngagementLog(store).read(profileId)).map((e) => e.type)
    expect(types).toEqual(expect.arrayContaining(['song_renamed', 'song_removed']))
  })

  it('plays the other hand for her while she practises one, and can be told not to', async () => {
    const { store, go } = await setUp('#/play/starter%3Atwinkle')
    go()
    // Right hand, with the left played for her: the default.
    expect((await screen.findByRole('button', { name: 'Other hand plays along' })).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(await screen.findByRole('button', { name: 'Play Part 1' }))
    const key = (p: number) => {
      const el = document.querySelector<HTMLElement>(`[data-pitch="${p}"]`)!
      fireEvent.pointerDown(el, { pointerId: 1 })
      fireEvent.pointerUp(el, { pointerId: 1 })
    }
    key(60) // middle C: begin
    await waitFor(() => expect(document.querySelector('[data-target]')?.getAttribute('data-pitch')).toBe('60'))
    played.length = 0
    act(() => key(60)) // her first note: Twinkle's left hand starts on the C below, with it
    await waitFor(() => expect(played).toContain(48))

    // Off, and remembered on the phone.
    cleanup()
    played.length = 0
    go()
    fireEvent.click(await screen.findByRole('button', { name: 'Other hand plays along' }))
    await waitFor(async () => expect(await store.get('keypath:v1:otherHand')).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: 'Play Part 1' }))
    key(60)
    await waitFor(() => expect(document.querySelector('[data-target]')?.getAttribute('data-pitch')).toBe('60'))
    played.length = 0
    act(() => key(60))
    await new Promise((r) => setTimeout(r, 50))
    expect(played).not.toContain(48)
  })

  it('asks what to do with notes past the keyboard when a song is added, and again from its ⋯ menu', async () => {
    const { store, go } = await setUp('#/songs/import')
    go()
    await screen.findByRole('button', { name: 'Choose files' })
    // A0 to C8: wider than the 61 keys, so the whole song can't simply move.
    const midi = melodyFile([[21, 1], [60, 1], [108, 1]])
    const file = new File([midi.slice().buffer as ArrayBuffer], 'wide.mid', { type: 'audio/midi' })
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } })
    expect(await screen.findByText('Notes outside your keyboard')).toBeTruthy()
    expect(screen.getByText(/2 notes of this song are lower or higher than your 61 keys/)).toBeTruthy()
    const moveNotes = screen.getByRole('radio', { name: /Move only the notes that don’t fit/ }) as HTMLInputElement
    expect(moveNotes.checked).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: /Leave out the notes that don’t fit/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Add to my songs' }))
    await waitFor(() => expect(location.hash).toMatch(/^#\/play\/import/))
    const saved = (await store.get<{ title: string; notes: { pitch: number }[]; fit: string }[]>('keypath:v1:songs'))!.find((x) => x.title === 'wide')!
    expect(saved.fit).toBe('dropNotes')
    expect(saved.notes.map((n) => n.pitch)).toEqual([60])

    // Changed later, from the song list.
    cleanup()
    history.replaceState(null, '', '#/door/songs')
    go()
    fireEvent.click(await screen.findByRole('button', { name: /More for wide/ }))
    expect((screen.getByRole('radio', { name: /Leave out/ }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: /Move only the notes/ }))
    await waitFor(async () => {
      const again = (await store.get<{ title: string; notes: { pitch: number }[] }[]>('keypath:v1:songs'))!.find((x) => x.title === 'wide')!
      expect(again.notes.map((n) => n.pitch)).toEqual([45, 60, 96])
    })
  })

  describe('several files at once', () => {
    const midi = (name: string, pitch = 60) => new File([melodyFile([[pitch, 1], [pitch + 2, 1]]).slice().buffer as ArrayBuffer], name)
    const pick = (...files: File[]) => fireEvent.change(document.querySelector('input[type=file]')!, { target: { files } })
    const saved = async (store: ReturnType<typeof memoryStore>) => (await store.get<{ id: string; title: string; level?: number }[]>('keypath:v1:songs'))!.slice(1)

    it('reads them in turn, says which can’t be used, and adds the rest together, in order', async () => {
      const { store, log, profileId, go } = await setUp('#/songs/import')
      go()
      await screen.findByRole('button', { name: 'Choose files' })
      pick(midi('first.mid'), new File(['hello'], 'notes.txt'), midi('second.mid', 64), midi('third.mid', 67), midi('first (2).mid'))
      expect(screen.getByRole('heading', { name: 'Reading file 1 of 5' })).toBeTruthy()
      expect((screen.getByRole('button', { name: 'Add to my songs' }) as HTMLButtonElement).disabled).toBe(true)
      await screen.findByRole('heading', { name: '3 songs ready' })
      const bad = screen.getByText('notes.txt').closest('li')!
      expect(within(bad).getByText(/isn’t a MuseScore, MusicXML or MIDI file/)).toBeTruthy()

      // The same music under another name is passed over.
      expect(within(screen.getByText('first (2)').closest('li')!).getByText(/Already in your songs/)).toBeTruthy()

      // One opened and changed, the others as suggested.
      fireEvent.click(screen.getByRole('button', { name: /^second/ }))
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Renamed' } })
      fireEvent.click(screen.getByRole('radio', { name: 'Harder' }))
      fireEvent.click(screen.getByRole('button', { name: 'Add 3 songs' }))
      await waitFor(() => expect(location.hash).toBe('#/door/songs'))
      const songs = await saved(store)
      expect(songs.map((s) => [s.title, s.level])).toEqual([['first', undefined], ['Renamed', 3], ['third', undefined]])
      expect(new Set(songs.map((s) => s.id)).size).toBe(3)
      expect((await log.read(profileId)).filter((r) => r.type === 'song_added')).toHaveLength(3)
      expect(await screen.findByText('3 songs are in your songs.')).toBeTruthy()
    })

    it('the whole folder picked again adds only what is new, even after a song was renamed', async () => {
      const { store, go } = await setUp('#/songs/import')
      go()
      await screen.findByRole('button', { name: 'Choose files' })
      pick(midi('first.mid'), midi('second.mid', 64))
      fireEvent.click(await screen.findByRole('button', { name: 'Add 2 songs' }))
      await waitFor(async () => expect(await saved(store)).toHaveLength(2))
      await new SongLibrary(store).rename((await saved(store))[0].id, 'Our tune')

      cleanup()
      history.replaceState(null, '', '#/songs/import')
      go()
      await screen.findByRole('button', { name: 'Choose files' })
      pick(midi('first.mid'), midi('second.mid', 64))
      await screen.findByRole('heading', { name: 'Nothing new to add' })
      pick(midi('third.mid', 67))
      fireEvent.click(await screen.findByRole('button', { name: 'Add 1 song' }))
      await waitFor(async () => expect((await saved(store)).map((s) => s.title)).toEqual(['Our tune', 'second', 'third']))
    })

    it('a song read wrongly before is put right in its place, and keeps its name, stars and parts', async () => {
      const { store, log, profileId, go } = await setUp('#/songs/import')
      const library = new SongLibrary(store)
      const tune = () => new File([melodyFile([60, 62, 64, 65, 67, 69, 67, 64, 62, 60].map((p): [number, number] => [p, 1])).slice().buffer as ArrayBuffer], 'tune.mid')
      // As an older reader left it: the same notes, an octave out, with no reader on record.
      const draft = await openSongFile(await tune().arrayBuffer(), 'tune.mid')
      if (typeof draft === 'string') throw new Error(draft)
      const right = buildImport(draft, 'Our tune').song
      const down = right.notes.map((n) => ({ ...n, pitch: n.pitch - 12 }))
      await library.add({ ...right, id: 'old', notes: down, source: down, level: 3 }, { ...SHORT, id: 'after' })
      const parts = new PartsRepo(store)
      await parts.pass(profileId, 'old', 'right', 'p1')
      go()
      await screen.findByRole('button', { name: 'Choose files' })
      pick(midi('first.mid'), tune())
      const fix = await screen.findByRole('button', { name: 'Add 1, correct 1' })
      expect(within(screen.getByText('Our tune').closest('li')!).getByText(/its stars and plays stay/)).toBeTruthy()

      // It can be kept as a song of its own instead.
      fireEvent.click(screen.getByRole('button', { name: /^Our tune/ }))
      fireEvent.click(screen.getByLabelText(/add this as another song/))
      expect(screen.getByRole('button', { name: 'Add 2 songs' })).toBeTruthy()
      fireEvent.click(screen.getByLabelText(/add this as another song/))

      fireEvent.click(fix)
      await waitFor(async () => expect(await saved(store)).toHaveLength(3))
      const songs = await saved(store)
      expect(songs.map((s) => s.title)).toEqual(['Our tune', 'Three notes', 'first'])
      expect(songs[0]).toMatchObject({ id: 'old', level: 3 })
      expect((await library.get('old', 'en'))!.notes.map((n) => n.pitch)).toEqual(right.notes.map((n) => n.pitch))
      expect((await parts.get(profileId, 'old', 'right')).size).toBe(1)
      expect((await log.read(profileId)).filter((r) => r.type === 'song_added')).toHaveLength(1)
    })

    it('files picked later join the queue, and one can be left out', async () => {
      const { store, go } = await setUp('#/songs/import')
      go()
      await screen.findByRole('button', { name: 'Choose files' })
      pick(midi('first.mid'))
      await screen.findByRole('button', { name: 'Add to my songs' })
      pick(midi('second.mid', 64), midi('third.mid', 67))
      await screen.findByRole('heading', { name: '3 songs ready' })
      fireEvent.click(screen.getByRole('button', { name: 'Leave out second' }))
      fireEvent.click(screen.getByRole('button', { name: 'Add 2 songs' }))
      await waitFor(async () => expect((await saved(store)).map((s) => s.title)).toEqual(['first', 'third']))
    })
  })

  it('sounds the on-screen keys on the phone when no keyboard is connected', async () => {
    const { go } = await setUp('#/play/Three%20notes')
    go()
    await screen.findByRole('button', { name: /Start/ })
    const c = screen.getAllByRole('button', { name: 'C' })[0]
    await act(async () => {
      fireEvent.pointerDown(c, { pointerId: 1 })
      fireEvent.pointerUp(c, { pointerId: 1 })
    })
    expect(played.length).toBe(1)
  })

  it('draws three octaves in landscape, where a short song would get keys as wide as a hand', async () => {
    const portrait = await setUp('#/play/Three%20notes')
    portrait.go()
    await screen.findByRole('button', { name: /Start/ })
    const narrow = [...document.querySelectorAll('[aria-pressed]')].length
    cleanup()
    wide = true
    const landscape = await setUp('#/play/Three%20notes')
    landscape.go()
    await screen.findByRole('button', { name: /Start/ })
    const wideKeys = [...document.querySelectorAll('[aria-pressed]')].length
    expect(narrow).toBe(13) // C4 to C5
    expect(wideKeys).toBe(37) // C3 to C6, middle C in the first half
  })
})

describe('Songs: parts learnt in the list', () => {
  it('shows how many parts of a song she has learnt, and when it is all of them', async () => {
    const { store, profileId, go } = await setUp('#/door/songs')
    const ode = starterSong(STARTER_PACK.find((x) => x.id === 'starter:ode')!, 'en')
    const steps = partSteps(ode, 'right')
    const parts = new PartsRepo(store)
    await parts.pass(profileId, ode.id, 'right', steps[0].id)
    go()
    const row = await screen.findByRole('button', { name: /^Ode to Joy/ })
    await waitFor(() => expect(row.textContent).toContain(`1 of ${steps.length} parts`))
    cleanup()
    for (const x of steps) await parts.pass(profileId, ode.id, 'right', x.id)
    go()
    const again = await screen.findByRole('button', { name: /^Ode to Joy/ })
    await waitFor(() => expect(again.textContent).toContain(`All ${steps.length} parts learnt`))
    expect(screen.getByRole('button', { name: /^Twinkle/ }).textContent).not.toContain('parts')
  })
})
