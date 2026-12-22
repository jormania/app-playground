// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Shell } from './Shell'
import { GUIDE_URL } from './screens/Home'
import { EngagementLog } from './log'
import { exportBackup, markBackedUp } from './backup'
import { ProfileRepo } from './profiles'
import { K, memoryStore, type KeyValueStore } from './store'

vi.mock('../App', () => ({ default: () => <div>probe screen</div> }))

beforeEach(() => {
  history.replaceState(null, '', '#/')
})
afterEach(cleanup)

async function start(store: KeyValueStore = memoryStore()) {
  render(<Shell store={store} />)
  return store
}

async function createPlayer(name: string) {
  fireEvent.change(await screen.findByLabelText(/^Name/), { target: { value: name } })
  fireEvent.click(screen.getByRole('radio', { name: 'Fox' }))
  fireEvent.click(screen.getByRole('button', { name: 'Create' }))
  await screen.findByText(`Hi, ${name}!`)
}

describe('KeyPath shell', () => {
  it('keeps the screen awake on every screen, Home and Settings included', async () => {
    const request = vi.fn(() => Promise.resolve({ release: () => Promise.resolve(), addEventListener: () => {} }))
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } })
    try {
      await start()
      await createPlayer('Nora')
      await waitFor(() => expect(request).toHaveBeenCalledWith('screen'))
      const held = request.mock.calls.length
      fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
      await screen.findByText('Settings for Nora')
      // Moving between screens neither drops nor re-takes the lock.
      expect(request).toHaveBeenCalledTimes(held)
    } finally {
      Reflect.deleteProperty(navigator, 'wakeLock')
    }
  })

  it('asks who’s playing on a new phone, and opens into that player next time', async () => {
    const store = await start()
    expect(await screen.findByText('Who’s playing?')).toBeTruthy()
    await createPlayer('Nora')
    cleanup()
    history.replaceState(null, '', '#/')
    await start(store)
    expect(await screen.findByText('Hi, Nora!')).toBeTruthy()
  })

  it('shows four doors, and logs which one she opens', async () => {
    const store = await start()
    await createPlayer('Nora')
    const doors = within(screen.getByRole('navigation'))
    for (const door of ['Songs', 'Journey', 'Challenges', 'Studio']) expect(doors.getByRole('button', { name: new RegExp(door) })).toBeTruthy()
    // What each holds is said once, until she has it.
    expect(await screen.findByText('How KeyPath works')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.queryByText('How KeyPath works')).toBeNull()
    fireEvent.click(doors.getByRole('button', { name: /Challenges/ }))
    expect(await screen.findByText('Note race')).toBeTruthy()
    const [p] = await new ProfileRepo(store).list()
    const events = await new EngagementLog(store).read(p.id)
    expect(events.map((e) => e.type)).toEqual(['profile_created', 'session_start', 'door_opened'])
    expect(events[2]).toMatchObject({ door: 'challenges' })
  })

  it('switches the whole app to Romanian from settings, for that player only', async () => {
    const store = await start()
    await createPlayer('Nora')
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('radio', { name: 'Română' }))
    expect(await screen.findByText('Setări pentru Nora')).toBeTruthy()
    const [p] = await new ProfileRepo(store).list()
    expect((await new ProfileRepo(store).settings(p.id)).language).toBe('ro')
    expect((await new EngagementLog(store).read(p.id)).at(-1)).toMatchObject({ type: 'setting_changed', key: 'language', from: 'en', to: 'ro' })
  })

  it('reaches Diagnostics from settings, and switches player', async () => {
    await start()
    await createPlayer('Gabriel')
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Diagnostics' }))
    expect(await screen.findByText('probe screen')).toBeTruthy()
    await act(async () => {
      history.back()
      await new Promise((r) => setTimeout(r, 50))
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Switch player' }))
    expect(await screen.findByText('Who’s playing?')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Gabriel/ })).toBeTruthy()
  })

  it('ends a session when KeyPath leaves the screen, and starts one on return', async () => {
    const store = await start()
    await createPlayer('Nora')
    const setVisibility = (v: string) => {
      Object.defineProperty(document, 'visibilityState', { value: v, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }
    const [p] = await new ProfileRepo(store).list()
    const types = async () => (await new EngagementLog(store).read(p.id)).map((e) => e.type)
    // One step at a time: the first session_start must have landed before the app
    // leaves, and session_end before it returns, so a slow store under load only
    // delays a step instead of racing the next one.
    await waitFor(async () => expect(await types()).toEqual(['profile_created', 'session_start']))
    setVisibility('hidden')
    await waitFor(async () => expect(await types()).toEqual(['profile_created', 'session_start', 'session_end']))
    setVisibility('visible')
    await waitFor(async () => {
      expect(await types()).toEqual(['profile_created', 'session_start', 'session_end', 'session_start'])
    })
  })

  it('starts a new player on “Wait for it”, and turns the key names off from settings', async () => {
    const store = await start()
    await createPlayer('Nora')
    const [p] = await new ProfileRepo(store).list()
    expect((await new ProfileRepo(store).settings(p.id)).onWrong).toBe('wait')
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Names on the keys' }))
    await waitFor(async () => expect((await new ProfileRepo(store).settings(p.id)).keyNames).toBe(false))
  })

  it('deletes a player only after confirming, and leaves the others', async () => {
    const store = await start()
    await createPlayer('Gabriel')
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Switch player' }))
    fireEvent.click(await screen.findByRole('button', { name: /Add a player/ }))
    await createPlayer('Nora')
    const repo = new ProfileRepo(store)
    const nora = (await repo.list()).find((p) => p.name === 'Nora')!

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete this player' }))
    expect(screen.getByText(/Delete Nora and everything of theirs on this phone/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await repo.list()).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: 'Delete this player' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete Nora' }))
    expect(await screen.findByText('Who’s playing?')).toBeTruthy()
    expect((await repo.list()).map((p) => p.name)).toEqual(['Gabriel'])
    // Nothing of hers comes back, not even a late session_end.
    await new EngagementLog(store).settled()
    expect((await store.keys()).filter((k) => k.includes(nora.id))).toEqual([])
  })
})

describe('KeyPath shell, after the audit', () => {
  it('creates a player in the language picked on the form, which speaks it as soon as it is picked', async () => {
    const store = await start()
    fireEvent.click(await screen.findByRole('radio', { name: 'Română' }))
    expect(screen.getByText('Cine cântă?')).toBeTruthy()
    fireEvent.change(screen.getByLabelText(/^Nume/), { target: { value: 'Nora' } })
    fireEvent.click(screen.getByRole('button', { name: 'Creează' }))
    expect(await screen.findByText('Salut, Nora!')).toBeTruthy()
    const [p] = await new ProfileRepo(store).list()
    expect((await new ProfileRepo(store).settings(p.id)).language).toBe('ro')
  })

  it('edits a player’s name and face from settings', async () => {
    const store = await start()
    await createPlayer('Nora')
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Edit name and avatar' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Nora B.' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Owl' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Settings for Nora B.')).toBeTruthy()
    expect((await new ProfileRepo(store).list())[0]).toMatchObject({ name: 'Nora B.', avatar: '🦉' })
  })

  it('keeps the player’s options together at the top of Settings, then the rest under headings', async () => {
    await start()
    await createPlayer('Nora')
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    const headings = (await screen.findAllByRole('heading', { level: 2 })).map((h) => h.textContent)
    expect(headings).toEqual(['Player', 'Language and names', 'Playing a song', 'Claude', 'Reminder', 'Progress and backup', 'Keyboard'])
    const player = within(screen.getByRole('region', { name: 'Player' }))
    for (const name of ['Edit name and avatar', 'Switch player', 'Delete this player']) expect(player.getByRole('button', { name })).toBeTruthy()
  })

  it('a PIN is asked when its player is chosen, and can be forgotten: it stops a mix-up, not a determined hand', async () => {
    const store = await start()
    await createPlayer('Nora')
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.change(await screen.findByLabelText('A PIN for this player'), { target: { value: '12ab34' } })
    // Only digits are taken, four at most.
    expect((screen.getByLabelText('A PIN for this player') as HTMLInputElement).value).toBe('1234')
    fireEvent.click(screen.getByRole('button', { name: 'Save PIN' }))
    expect(await screen.findByText('The PIN is set.')).toBeTruthy()
    // Only a hash is kept, never the digits.
    const [nora] = await new ProfileRepo(store).list()
    // Asserted on the shape, not on the text: salt and hash are hex, which can spell "1234" by chance.
    expect(Object.keys(nora.pin ?? {}).sort()).toEqual(['hash', 'salt'])
    expect(nora.pin?.hash).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Switch player' }))
    fireEvent.click(await screen.findByRole('button', { name: /Nora/ }))
    expect(await screen.findByText('PIN for Nora')).toBeTruthy()
    // The fourth digit tries it: no button to press.
    fireEvent.change(screen.getByLabelText('PIN'), { target: { value: '0000' } })
    expect(await screen.findByText('That isn’t the PIN. Try again.')).toBeTruthy()
    expect((screen.getByLabelText('PIN') as HTMLInputElement).value).toBe('')
    fireEvent.change(screen.getByLabelText('PIN'), { target: { value: '1234' } })
    expect(await screen.findByText('Hi, Nora!')).toBeTruthy()

    // Forgotten: anyone with the phone can take it off.
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Switch player' }))
    fireEvent.click(await screen.findByRole('button', { name: /Nora/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Forgot the PIN?' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove the PIN and open' }))
    expect(await screen.findByText('Hi, Nora!')).toBeTruthy()
    expect((await new ProfileRepo(store).list())[0].pin).toBeUndefined()
  })

  it('turns the daily reminder on once notifications are allowed, and says so when they are blocked', async () => {
    localStorage.clear()
    class Allowed {
      static permission = 'default'
      static requestPermission = async () => (Allowed.permission = 'granted')
    }
    vi.stubGlobal('Notification', Allowed)
    try {
      await start()
      await createPlayer('Nora')
      fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
      const toggle = await screen.findByRole('checkbox', { name: /A daily reminder/ })
      fireEvent.click(toggle)
      await screen.findByLabelText('Remind at')
      expect(JSON.parse(localStorage.getItem('keypath:reminder')!)).toMatchObject({ enabled: true, minutes: 17 * 60 })
      fireEvent.change(screen.getByLabelText('Remind at'), { target: { value: '19' } })
      await waitFor(() => expect(JSON.parse(localStorage.getItem('keypath:reminder')!).minutes).toBe(19 * 60))
      fireEvent.click(toggle)
      await waitFor(() => expect(JSON.parse(localStorage.getItem('keypath:reminder')!).enabled).toBe(false))

      // Blocked: nothing turns on, and it says why.
      class Blocked {
        static permission = 'denied'
        static requestPermission = async () => 'denied'
      }
      vi.stubGlobal('Notification', Blocked)
      fireEvent.click(toggle)
      expect(await screen.findByText(/Notifications are blocked for KeyPath/)).toBeTruthy()
      expect(JSON.parse(localStorage.getItem('keypath:reminder')!).enabled).toBe(false)
    } finally {
      vi.unstubAllGlobals()
      localStorage.clear()
    }
  })

  it('saves the phone’s Anthropic key, tests it, and removes it; the key never goes into a backup', async () => {
    localStorage.clear()
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'invalid x-api-key' } }), { status: 401 }))
    vi.stubGlobal('fetch', fetchMock)
    try {
      const store = await start()
      await createPlayer('Nora')
      fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
      expect(await screen.findByText('No key yet.')).toBeTruthy()
      fireEvent.change(screen.getByLabelText('Anthropic API key'), { target: { value: 'sk-ant-api03-abcdefWXYZ' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save key' }))
      expect(await screen.findByText('A key is saved: sk-ant-…WXYZ')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Test the key' }))
      expect(await screen.findByText('Anthropic doesn’t accept this key. Check it was copied whole.')).toBeTruthy()
      fetchMock.mockImplementation(async () => new Response(JSON.stringify({ content: [] }), { status: 200 }))
      fireEvent.click(screen.getByRole('button', { name: 'Test the key' }))
      expect(await screen.findByText('The key works.')).toBeTruthy()
      expect(JSON.stringify(await exportBackup(store))).not.toContain('sk-ant-api03')
      // One tap only asks: a key taken off is a trip to the Anthropic console to put back.
      fireEvent.click(screen.getByRole('button', { name: 'Remove key' }))
      expect(screen.getByText(/A key is saved/)).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Tap again to remove it' }))
      expect(await screen.findByText('No key yet.')).toBeTruthy()
      expect(localStorage.getItem('keypath:anthropicKey')).toBeNull()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('asks before a restore on the page itself, not in a browser dialog', async () => {
    const confirm = vi.fn(() => true)
    window.confirm = confirm
    await start()
    await createPlayer('Nora')
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    const input = await screen.findByLabelText('Restore a backup', { selector: 'input' })
    const file = new File([JSON.stringify({ keypathBackup: 1, exportedAt: '2026-12-01T10:00:00Z', data: {} })], 'keypath-backup.json', { type: 'application/json' })
    fireEvent.change(input, { target: { files: [file] } })
    expect(await screen.findByRole('alertdialog', { name: 'Replace what is on this device with the backup from 1 December 2026?' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(confirm).not.toHaveBeenCalled()
  })

  it('Today: a song, a Journey step and a game, the song the one she is on, logged as opening its door', async () => {
    const store = await start()
    await createPlayer('Nora')
    const [p] = await new ProfileRepo(store).list()
    const log = new EngagementLog(store)
    await log.add(p.id, { type: 'song_finished', songId: 'starter:ode', practice: 'right', stars: 2, score: 0.8, hit: 10, total: 12, wrong: 1 })
    // Today's picks are kept for the day; a new day makes new ones.
    await store.del(K.today(p.id))
    cleanup()
    history.replaceState(null, '', '#/')
    await start(store)
    const today = within(await screen.findByRole('region', { name: /Today/ }))
    // Finished today with two stars: still the one to play, and already ticked off.
    const song = today.getByRole('button', { name: /^A song: Ode to Joy · done$/ })
    expect(today.getByRole('button', { name: /^A Journey step: Find middle C$/ })).toBeTruthy()
    expect(today.getByRole('button', { name: /^A quick game:/ })).toBeTruthy()
    fireEvent.click(song)
    await waitFor(async () => expect((await log.read(p.id)).at(-1)).toMatchObject({ type: 'door_opened', door: 'songs' }))
    expect(location.hash).toBe('#/play/starter%3Aode')
  })

  it('says which release this is at the foot of Settings', async () => {
    await start()
    await createPlayer('Nora')
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(await screen.findByText('KeyPath, release 5')).toBeTruthy()
  })

  it('links the user’s guide from the top of Home, in a new tab', async () => {
    await start()
    await createPlayer('Nora')
    const guide = screen.getByRole('link', { name: 'User’s guide' })
    expect(guide.getAttribute('href')).toBe(GUIDE_URL)
    expect(guide.getAttribute('target')).toBe('_blank')
    expect(guide.getAttribute('rel')).toContain('noopener')
  })

  it('Today all done is noted once, for its sticker', async () => {
    const store = await start()
    await createPlayer('Nora')
    const [p] = await new ProfileRepo(store).list()
    const log = new EngagementLog(store)
    await log.add(p.id, { type: 'song_finished', songId: 'starter:twinkle', practice: 'right', stars: 2, score: 0.8, hit: 10, total: 12, wrong: 1 })
    await log.add(p.id, { type: 'song_finished', songId: 'starter:warmup', practice: 'both', stars: 2, score: 0.8, hit: 10, total: 12, wrong: 1 })
    await log.add(p.id, { type: 'journey_finished', step: 'middleC', mode: 'practice', passed: true, wrong: 0, ms: 1 })
    for (const game of ['race', 'echo', 'chord', 'ear', 'read'] as const) await log.add(p.id, { type: 'challenge_finished', game, level: 1, score: 3, best: false, ms: 1 })
    await store.del(K.today(p.id))
    const doneCount = async () => (await log.read(p.id)).filter((e) => e.type === 'today_done').length
    for (let visit = 0; visit < 2; visit++) {
      cleanup()
      history.replaceState(null, '', '#/')
      await start(store)
      expect(await screen.findByText('All done for today. See you tomorrow!')).toBeTruthy()
      await waitFor(async () => expect(await doneCount()).toBe(1))
    }
  })

  it('stickers: the earned ones in colour, a new one announced once', async () => {
    const store = await start()
    await createPlayer('Nora')
    const [p] = await new ProfileRepo(store).list()
    await new EngagementLog(store).add(p.id, { type: 'song_finished', songId: 'starter:ode', practice: 'right', stars: 3, score: 1, hit: 12, total: 12, wrong: 0 })
    cleanup()
    history.replaceState(null, '', '#/')
    await start(store)
    const shelf = within(await screen.findByRole('region', { name: /Stickers/ }))
    expect(shelf.getByText('2 of 23')).toBeTruthy()
    // Two at once (first song, three stars): counted, not named.
    expect(await shelf.findByText('2 new stickers! Tap one to see what it’s for.')).toBeTruthy()
    expect(shelf.getByRole('button', { name: 'Three stars on a song' }).getAttribute('data-earned')).toBe('true')
    expect(shelf.getByRole('button', { name: 'A tricky bar made clean · not yet' }).getAttribute('data-earned')).toBeNull()
    // Tapping one says what it's for.
    fireEvent.click(shelf.getByRole('button', { name: 'A tricky bar made clean · not yet' }))
    expect(shelf.getByText('A tricky bar made clean · not yet')).toBeTruthy()
    // The far-off ones say how far along she is.
    expect(shelf.getByText('0 of 12')).toBeTruthy()
    fireEvent.click(shelf.getByRole('button', { name: 'Twenty-five different songs finished · 1 of 25' }))
    expect(shelf.getByText('Twenty-five different songs finished · 1 of 25')).toBeTruthy()
    // Next time, nothing new.
    cleanup()
    await start(store)
    await screen.findByRole('region', { name: /Stickers/ })
    expect(screen.queryByText(/New sticker/)).toBeNull()
  })

  it('shows Progress dates the way people write them, once when it is all one day', async () => {
    await start()
    await createPlayer('Nora')
    act(() => {
      history.pushState(null, '', '#/progress')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(await screen.findByText('At a glance')).toBeTruthy()
    const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    expect(screen.getByText(today)).toBeTruthy()
    expect(screen.queryByText(/\d{4}-\d{2}-\d{2}/)).toBeNull()
  })
})

describe('KeyPath shell: time per door', () => {
  it('logs leaving a door when she is back on Home, and not for a detour to Settings', async () => {
    const store = await start()
    await createPlayer('Nora')
    fireEvent.click(screen.getByRole('button', { name: /Songs/ }))
    await screen.findByText('Starter songs')
    act(() => {
      history.pushState(null, '', '#/settings')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    await screen.findByText('Settings for Nora')
    act(() => {
      history.pushState(null, '', '#/')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    await screen.findByText('Hi, Nora!')
    const [p] = await new ProfileRepo(store).list()
    await waitFor(async () => {
      const types = (await new EngagementLog(store).read(p.id)).map((e) => e.type)
      expect(types.filter((x) => x === 'door_left')).toHaveLength(1)
    })
    expect((await new EngagementLog(store).read(p.id)).find((e) => e.type === 'door_left')).toMatchObject({ door: 'songs' })
  })
})

describe('KeyPath shell: the backup, said plainly', () => {
  it('says when the last backup was saved, or that none has been', async () => {
    const store = await start()
    await createPlayer('Nora')
    history.replaceState(null, '', '#/settings/backup')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    expect((await screen.findAllByText('No backup saved yet.')).length).toBeGreaterThan(0)
    cleanup()
    await markBackedUp(store, new Date('2026-10-20T12:00:00'))
    history.replaceState(null, '', '#/settings')
    await start(store)
    expect((await screen.findAllByText('Last saved on 20 October 2026.')).length).toBeGreaterThan(0)
  })

  it('nudges a week of playing with no backup as that, not as “since your last backup”, and leads straight to Backup', async () => {
    const store = memoryStore()
    const p = await new ProfileRepo(store).create('Nora', '🐺', new Date(Date.now() - 9 * 24 * 3600 * 1000))
    await new ProfileRepo(store).setCurrent(p.id)
    history.replaceState(null, '', '#/home')
    await start(store)
    const nudge = await screen.findByRole('button', { name: /no backup yet/ })
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
    fireEvent.click(nudge)
    await screen.findAllByText('No backup saved yet.')
    expect(location.hash).toBe('#/settings/backup')
    expect(scrolled).toHaveBeenCalled()
    scrolled.mockRestore()
  })
})

describe('KeyPath shell: the sound through the keyboard, in Settings', () => {
  it('sets the level where a player looks for it, and keeps it for Diagnostics too', async () => {
    await start()
    await createPlayer('Nora')
    history.replaceState(null, '', '#/settings')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    const slider = (await screen.findByRole('slider', { name: 'KeyPath’s sound through the keyboard' })) as HTMLInputElement
    expect(slider.value).toBe('0')
    fireEvent.change(slider, { target: { value: '60' } })
    expect(JSON.parse(localStorage.getItem('keypath:keyboard-output')!)).toMatchObject({ level: 60 })
    localStorage.removeItem('keypath:keyboard-output')
  })
})

describe('KeyPath shell: her string of days, on Home', () => {
  it('shows the days in a row, and never scolds: a new string just starts', async () => {
    const store = memoryStore()
    const p = await new ProfileRepo(store).create('Nora', '🐺')
    await new ProfileRepo(store).setCurrent(p.id)
    const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString()
    const played = (ago: number) => ({ type: 'song_started', songId: 'starter:ode', practice: 'right', tempo: 1, mode: 'wait', at: day(ago), profileId: p.id })
    // Yesterday and the day before; not yet today. Long ago, a single day.
    await store.set(K.log(p.id), [played(9), played(2), played(1)])
    history.replaceState(null, '', '#/home')
    await start(store)
    expect(await screen.findByRole('heading', { name: 'days in a row' })).toBeTruthy()
    expect(screen.getByText('Play today to make it 3.')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Played on 2 of the last 7 days' })).toBeTruthy()
  })

  it('shows nothing before her first day of playing', async () => {
    await start()
    await createPlayer('Nora')
    await screen.findByText('Hi, Nora!')
    expect(screen.queryByText(/in a row/)).toBeNull()
  })
})
