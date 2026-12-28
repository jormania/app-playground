import { loadTokens, refresh, saveTokens, SIGNED_OUT_MESSAGE, SpotifyAuthError, type SpotifyTokens } from './auth'
import type { SpotifyTrackLike } from './match'

/**
 * The few Spotify Web API calls the app makes, as of the February 2026 changes:
 * search pages hold at most ten results, `label` is gone from albums (the ℗
 * line in `copyrights` stands in), and batch lookups are gone — so everything
 * here is one id at a time. Development-mode apps need a Premium account on
 * the owner's side, which a single-listener app has anyway.
 */
const API = 'https://api.spotify.com/v1/'

/** A playlist the app keeps that Spotify no longer lets it fill: deleted, or not this account's (404, 403). */
export class PlaylistGone extends Error {}

export class SpotifyUnavailable extends Error {
  constructor(readonly reason: 'signed-out' | 'busy' | 'offline' | 'failed' | 'no-device' | 'premium', message: string, readonly retryAfterMs?: number) {
    super(message)
  }
}

export interface SpotifyAlbum {
  id: string
  name: string
  uri: string
  release_date?: string
  images?: { url: string; width?: number }[]
  artists: { name: string }[]
  copyrights?: { text: string; type: string }[]
  album_type?: string
  total_tracks?: number
}

export interface RecentPlay {
  played_at: string
  track: SpotifyTrackLike
}

export interface NowPlaying {
  trackId: string
  /** The id that was asked for, when Spotify relinked the track for the market. */
  linkedFromId?: string
  trackName: string
  isPlaying: boolean
  progressMs: number
  durationMs: number
  deviceName?: string
  /** The album the track is on: a later track of the work's own album is the album carrying on (spotify/workGuard.ts). */
  albumId?: string
  /** The device's volume, when Spotify reports it and the device lets it be set (some speakers and TVs don't). */
  volumePercent?: number
}

/** The longest one request waits out Spotify's 429s before saying so. */
const MAX_WAIT_MS = 30_000
/** A long hold Spotify asked for, kept across reloads, so the app doesn't ask again during it and lengthen it. */
const HOLD_KEY = 'long-listen:spotify-hold'

/** "until 15:40", or with the day when it runs past tomorrow. */
export function holdWords(until: number, now = Date.now()): string {
  const d = new Date(until)
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  if (until - now < 20 * 3600_000 && d.getDate() === new Date(now).getDate()) return `until ${time}`
  return `until ${d.toLocaleDateString('en-GB', { weekday: 'long' })} at ${time}`
}
const heldMessage = (until: number) => `Spotify has asked the app to wait ${holdWords(until)}. The lookups carry on by themselves after that.`

export class SpotifyClient {
  private tokens: SpotifyTokens | null
  private refreshing: Promise<void> | null = null
  private signedOutListeners = new Set<(message: string) => void>()
  /**
   * Spotify's "slow down" (429), held for every request on this client (28 December 2026): a programme's lookups
   * run three at a time beside the re-check of older weeks, and the first 429 stopped the pass, leaving most of a
   * week unlooked-up. Now every request waits out Spotify's Retry-After together, and the one refused is sent again.
   */
  private pausedUntil = 0

  constructor(
    private readonly clientId: () => string,
    private readonly fetchImpl: typeof fetch = (...a) => fetch(...a),
    private readonly storage: Storage = localStorage,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {
    this.tokens = loadTokens(storage)
  }

  /**
   * Signed in? A sign-in finished elsewhere (from the installed app, Spotify's
   * page returns in a browser tab) is picked up from storage.
   */
  get connected(): boolean {
    if (!this.tokens) this.tokens = loadTokens(this.storage)
    return Boolean(this.tokens)
  }

  /** Was this permission granted at sign-in? Older sign-ins lack the playlist one. */
  hasScope(scope: string): boolean {
    return Boolean(this.tokens?.scope.split(' ').includes(scope))
  }

  get currentTokens(): SpotifyTokens | null {
    return this.tokens
  }

  setTokens(t: SpotifyTokens | null) {
    this.tokens = t
    saveTokens(t, this.storage)
  }

  /** Told once, when Spotify ends the sign-in (six-monthly expiry, or access withdrawn). */
  onSignedOut(listener: (message: string) => void): () => void {
    this.signedOutListeners.add(listener)
    return () => { this.signedOutListeners.delete(listener) }
  }

  /**
   * One refresh at a time. Several calls finding the token expired together
   * (the verification pass, recent plays, the "now" poll) share it; if Spotify
   * rotates the refresh token, a second parallel refresh could spend the old
   * one. Another tab may have refreshed already — storage is read first.
   */
  private refreshOnce(): Promise<void> {
    this.refreshing ??= (async () => {
      try {
        const stored = loadTokens(this.storage)
        if (stored && stored.expiresAt > Date.now() && stored.accessToken !== this.tokens?.accessToken) {
          this.tokens = stored
          return
        }
        const base = stored ?? this.tokens!
        try {
          this.setTokens(await refresh(base, this.clientId(), this.fetchImpl))
        } catch (e) {
          if (!(e instanceof SpotifyAuthError)) throw new SpotifyUnavailable('offline', (e as Error).message)
          // Spotify says the sign-in is over. Unless another tab has just signed in again, forget it.
          const now = loadTokens(this.storage)
          if (now && now.refreshToken !== base.refreshToken) { this.tokens = now; return }
          this.setTokens(null)
          for (const l of this.signedOutListeners) l(SIGNED_OUT_MESSAGE)
          throw new SpotifyUnavailable('signed-out', SIGNED_OUT_MESSAGE)
        }
      } finally {
        this.refreshing = null
      }
    })()
    return this.refreshing
  }

  private async token(): Promise<string> {
    if (!this.connected) throw new SpotifyUnavailable('signed-out', 'Connect Spotify in Settings to check recordings.')
    if (Date.now() >= this.tokens!.expiresAt) await this.refreshOnce()
    if (!this.tokens) throw new SpotifyUnavailable('signed-out', SIGNED_OUT_MESSAGE)
    return this.tokens.accessToken
  }

  /** When Spotify's long hold ends (ms), or 0 when there is none. */
  get heldUntil(): number {
    const until = Number(this.storage.getItem(HOLD_KEY)) || 0
    return until > Date.now() ? until : 0
  }

  private async request(path: string, init: RequestInit = {}, retried = false, waited = 0): Promise<Response> {
    // Spotify asked for a long wait: nothing is sent until it is over (28 December 2026). Asking again while
    // held is what turns minutes into hours.
    const held = this.heldUntil
    if (held) throw new SpotifyUnavailable('busy', heldMessage(held), held - Date.now())
    const hold = this.pausedUntil - Date.now()
    if (hold > 0) await this.sleep(hold)
    let res: Response
    let sent: string | undefined
    try {
      sent = await this.token()
      res = await this.fetchImpl(API + path, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${sent}` } })
    } catch (e) {
      if (e instanceof SpotifyUnavailable) throw e
      throw new SpotifyUnavailable('offline', 'Spotify can’t be reached right now.')
    }
    if (res.status === 401 && !retried && this.tokens) {
      // Expired only if it is still the token that was refused: a 401 arriving after another request
      // already refreshed would otherwise force a second refresh, spending the new refresh token.
      if (this.tokens.accessToken === sent) this.tokens = { ...this.tokens, expiresAt: 0 }
      return this.request(path, init, true, waited)
    }
    if (res.status === 429) {
      const after = Number(res.headers?.get?.('Retry-After'))
      // A short wait is waited out, by every request together, up to half a minute in all for this one; a long one
      // (Spotify's hour-long holds) is said, and the pass picks up at the next open, as before.
      const ms = Number.isFinite(after) && after > 0 ? after * 1000 : 2000
      if (ms <= MAX_WAIT_MS && waited + ms <= MAX_WAIT_MS) {
        this.pausedUntil = Math.max(this.pausedUntil, Date.now() + ms)
        return this.request(path, init, retried, waited + ms)
      }
      if (ms > MAX_WAIT_MS) {
        const until = Date.now() + ms
        this.storage.setItem(HOLD_KEY, String(until))
        throw new SpotifyUnavailable('busy', heldMessage(until), ms)
      }
      throw new SpotifyUnavailable('busy', 'Spotify asked us to slow down. Try again in a little while.', Number.isFinite(after) && after > 0 ? after * 1000 : undefined)
    }
    return res
  }

  private async get<T>(path: string): Promise<T> {
    const res = await this.request(path)
    if (!res.ok) throw new SpotifyUnavailable('failed', 'Spotify didn’t answer that one.')
    return (await res.json()) as T
  }

  async searchTracks(q: string): Promise<SpotifyTrackLike[]> {
    const data = await this.get<{ tracks?: { items: SpotifyTrackLike[] } }>(`search?${new URLSearchParams({ q, type: 'track', limit: '10' })}`)
    // An item can come back null (a track withdrawn in this market): skipped, never read.
    return (data.tracks?.items ?? []).filter(Boolean)
  }

  /** Albums by title: an album as the work, found as an album (a famous theme's track results are all compilations). */
  async searchAlbums(q: string): Promise<SpotifyAlbum[]> {
    const data = await this.get<{ albums?: { items: SpotifyAlbum[] } }>(`search?${new URLSearchParams({ q, type: 'album', limit: '10' })}`)
    return (data.albums?.items ?? []).filter(Boolean)
  }

  album(id: string): Promise<SpotifyAlbum> {
    return this.get<SpotifyAlbum>(`albums/${encodeURIComponent(id)}`)
  }

  /** An album read again by its id, or null when Spotify no longer has it (withdrawn, or the id retired). */
  async albumIfThere(id: string): Promise<SpotifyAlbum | null> {
    const res = await this.request(`albums/${encodeURIComponent(id)}`)
    if (res.status === 404 || res.status === 400) return null
    if (!res.ok) throw new SpotifyUnavailable('failed', 'Spotify didn’t answer that one.')
    return (await res.json()) as SpotifyAlbum
  }

  /**
   * All of an album's tracks, fifty a page. A box set runs to hundreds, and
   * the work's movements are looked for around the matched track in this list
   * — a match past the last page read would fall back to that one movement
   * alone. Twenty pages (a thousand tracks) is a bound for a runaway answer,
   * not a size any real album reaches.
   */
  async albumTracks(id: string): Promise<SpotifyTrackLike[]> {
    const out: SpotifyTrackLike[] = []
    let offset = 0
    for (let page = 0; page < 20; page++) {
      const data = await this.get<{ items: SpotifyTrackLike[]; next: string | null }>(`albums/${encodeURIComponent(id)}/tracks?limit=50&offset=${offset}`)
      out.push(...data.items)
      if (!data.next) break
      offset += 50
    }
    return out
  }

  async recentlyPlayed(): Promise<RecentPlay[]> {
    const data = await this.get<{ items: RecentPlay[] }>('me/player/recently-played?limit=50')
    return data.items ?? []
  }

  /** Settings → "Test Spotify": who is signed in, and which devices could play. */
  async me(): Promise<{ name: string; id: string }> {
    const d = await this.get<{ display_name?: string; id: string }>('me')
    return { name: d.display_name || d.id, id: d.id }
  }

  async devices(): Promise<SpotifyDevice[]> {
    const d = await this.get<{ devices?: { id?: string | null; name: string; type: string; is_active: boolean; is_restricted?: boolean }[] }>('me/player/devices')
    return (d.devices ?? []).map((x) => ({ id: x.id ?? undefined, name: x.name, type: x.type, active: x.is_active, restricted: Boolean(x.is_restricted) }))
  }

  /**
   * What's playing now, and where, or null — for the "now" marker and the
   * Pause/Resume buttons. Read from `me/player` rather than currently-playing,
   * because it also names the device and gives the track's length, which is
   * what lets the watcher look again just as a movement ends. A track Spotify
   * relinked for the listener's market comes back under another id;
   * `linked_from` keeps the one that was asked for. A 403 means this sign-in
   * can't read playback.
   */
  async nowPlaying(): Promise<NowPlaying | null> {
    const res = await this.request('me/player')
    if (res.status === 403) throw new SpotifyUnavailable('signed-out', 'Reconnect Spotify in Settings so the app can follow what’s playing.')
    if (res.status === 204) return null
    // A server error says nothing about what's playing: keep the last reading rather than show nothing.
    if (!res.ok) throw new SpotifyUnavailable('failed', 'Spotify isn’t answering right now.')
    const d = await res.json().catch(() => null) as {
      item?: { id: string; name: string; duration_ms?: number; linked_from?: { id?: string }; album?: { id?: string } } | null
      is_playing?: boolean; progress_ms?: number | null; device?: { name?: string; type?: string; volume_percent?: number | null; supports_volume?: boolean } | null
    } | null
    if (!d?.item) return null
    return {
      trackId: d.item.id, linkedFromId: d.item.linked_from?.id, trackName: d.item.name,
      isPlaying: Boolean(d.is_playing), progressMs: d.progress_ms ?? 0, durationMs: d.item.duration_ms ?? 0,
      deviceName: shortDevice(d.device?.name, d.device?.type),
      ...(d.item.album?.id ? { albumId: d.item.album.id } : {}),
      ...(d.device?.supports_volume !== false && typeof d.device?.volume_percent === 'number' ? { volumePercent: d.device.volume_percent } : {}),
    }
  }

  /**
   * A private playlist of exactly these tracks. Replaces the tracks when `id`
   * is given. `onCreated` hears of a new playlist before it is filled, so the
   * caller can keep its id even if filling it fails — else the next save would
   * make a second one.
   */
  async writePlaylist(name: string, description: string, uris: string[], id?: string, onCreated?: (made: { id: string; url: string }) => unknown): Promise<{ id: string; url: string }> {
    if (!this.hasScope('playlist-modify-private')) {
      throw new SpotifyUnavailable('signed-out', 'Reconnect Spotify in Settings to let the app make playlists.')
    }
    let playlistId = id
    let url = id ? `https://open.spotify.com/playlist/${id}` : ''
    if (!playlistId) {
      const res = await this.request('me/playlists', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: name.slice(0, 100), description: description.slice(0, 300), public: false }),
      })
      if (!res.ok) throw new SpotifyUnavailable('failed', 'Spotify couldn’t make the playlist.')
      const d = await res.json() as { id: string; external_urls?: { spotify?: string } }
      playlistId = d.id
      url = d.external_urls?.spotify ?? `https://open.spotify.com/playlist/${d.id}`
      await onCreated?.({ id: d.id, url })
    }
    // PUT replaces whatever was there; Spotify takes up to 100 per call.
    const first = await this.request(`playlists/${playlistId}/items`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ uris: uris.slice(0, 100) }),
    })
    if (id && (first.status === 404 || first.status === 403)) throw new PlaylistGone('The playlist is gone.')
    if (!first.ok) throw new SpotifyUnavailable('failed', 'Spotify couldn’t fill the playlist.')
    for (let i = 100; i < uris.length; i += 100) {
      const more = await this.request(`playlists/${playlistId}/items`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ uris: uris.slice(i, i + 100) }) })
      if (!more.ok) throw new SpotifyUnavailable('failed', 'Spotify couldn’t fill the rest of the playlist.')
    }
    return { id: playlistId!, url }
  }

  /**
   * Start the exact tracks on the listener's active Spotify device (Premium),
   * from the first movement, in order, once. A device left on shuffle would
   * start a symphony at a random movement, and one left on repeat would begin
   * the work again after its last movement — so both are turned off first.
   * Those are the only settings of theirs this changes, and only when they
   * press Play. `from` starts at a later movement, for a tap on the movement list;
   * `positionMs` a place inside it, to resume where a listening was left. `contextUri`, a playlist holding exactly
   * these tracks, plays them from it (the standing playlist, `standing.ts`).
   */
  async play(trackUris: string[], from = 0, positionMs = 0, deviceId?: string, contextUri?: string): Promise<void> {
    // On a device chosen by name (a TV with Spotify open but idle): Spotify moves playback there as it starts.
    const on = deviceId ? `device_id=${encodeURIComponent(deviceId)}` : ''
    await Promise.all([
      this.request(`me/player/shuffle?state=false${on ? `&${on}` : ''}`, { method: 'PUT' }).catch(() => undefined),
      this.request(`me/player/repeat?state=off${on ? `&${on}` : ''}`, { method: 'PUT' }).catch(() => undefined),
    ])
    const res = await this.request(`me/player/play${on ? `?${on}` : ''}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      // From a playlist, the movement is named by its track, not its place: a playlist Spotify hasn't yet refreshed
      // refuses it (and the caller plays the tracks instead) rather than starting another work at that place.
      body: JSON.stringify({ ...(contextUri ? { context_uri: contextUri, offset: trackUris[from] ? { uri: trackUris[from] } : { position: from } } : { uris: trackUris, offset: { position: from } }), position_ms: Math.max(0, Math.round(positionMs)) }),
    })
    if (res.status === 404) throw new SpotifyUnavailable('no-device', 'Open Spotify on a device first, then try again.')
    if (res.status === 403 && await premiumRequired(res)) throw new SpotifyUnavailable('premium', PREMIUM)
    if (!res.ok) throw new SpotifyUnavailable('failed', 'Spotify couldn’t start playback.')
  }

  /** Set the active device's volume; false when the device refuses (it may not allow it). */
  async setVolume(percent: number): Promise<boolean> {
    const res = await this.request(`me/player/volume?volume_percent=${Math.max(0, Math.min(100, Math.round(percent)))}`, { method: 'PUT' }).catch(() => null)
    return Boolean(res?.ok)
  }

  /** Pause whatever is playing on the active device. */
  async pause(): Promise<void> {
    await this.control('me/player/pause', 'Spotify couldn’t pause.')
  }

  /** Carry on from where it was paused — no tracks given, so nothing restarts. */
  async resume(): Promise<void> {
    await this.control('me/player/play', 'Spotify couldn’t resume.')
  }

  private async control(path: string, failed: string): Promise<void> {
    const res = await this.request(path, { method: 'PUT' })
    if (res.status === 404) throw new SpotifyUnavailable('no-device', 'Open Spotify on a device first, then try again.')
    // A 403 is either Premium required (refused — said, so nothing pretends it worked) or Spotify's
    // "restriction violated": already paused, or already playing. Nothing to do then.
    if (res.status === 403 && await premiumRequired(res)) throw new SpotifyUnavailable('premium', PREMIUM)
    if (!res.ok && res.status !== 403) throw new SpotifyUnavailable('failed', failed)
  }
}

const PREMIUM = 'Spotify lets the app play and pause only with Premium. “Open in Spotify” still works.'

/** Spotify's 403 for a player command: Premium required (reason PREMIUM_REQUIRED), or a harmless restriction. */
async function premiumRequired(res: Response): Promise<boolean> {
  const body = await res.clone().json().catch(() => null) as { error?: { reason?: string; message?: string } } | null
  return body?.error?.reason === 'PREMIUM_REQUIRED' || /premium/i.test(body?.error?.message ?? '')
}

/** The web link for a track or album — opens the app on a phone. Needs no sign-in. */
export function openUrl(kind: 'track' | 'album', id: string): string {
  return `https://open.spotify.com/${kind}/${id}`
}

/** A Spotify search page for an unverified proposal: a search, never a claim. */
export function searchUrl(q: string): string {
  return `https://open.spotify.com/search/${encodeURIComponent(q)}`
}

/** Where this recording stands on Spotify: which movement, and whether it's sounding. Null when something else (or nothing) is on. */
/** A device Spotify can play on: `id` is missing for one it won't take commands for. */
export interface SpotifyDevice {
  id?: string
  name: string
  type: string
  active: boolean
  restricted: boolean
}

export function playbackOf(np: NowPlaying | null, trackIds: string[]): { index: number; playing: boolean } | null {
  if (!np) return null
  let index = trackIds.indexOf(np.trackId)
  if (index < 0 && np.linkedFromId) index = trackIds.indexOf(np.linkedFromId)
  return index < 0 ? null : { index, playing: np.isPlaying }
}

const DEVICE_KIND: Record<string, string> = {
  tv: 'TV', castvideo: 'TV', speaker: 'speaker', castaudio: 'speaker', computer: 'computer',
  smartphone: 'phone', tablet: 'tablet', automobile: 'car', avr: 'receiver', stb: 'TV box', gameconsole: 'console',
}

/**
 * A device as you'd say it: "LG native TV OLED55G42LW" is "LG TV". A short
 * name is kept as given ("Galaxy S24", "Living Room speaker"); a long one is
 * cut to its first word — usually the maker, or whose it is — and the kind of
 * device Spotify says it is.
 */
export function shortDevice(name: string | undefined, type?: string): string | undefined {
  const n = name?.trim()
  if (!n) return undefined
  if (n.length <= 20) return n
  const first = n.split(/\s+/)[0]
  const kind = type ? DEVICE_KIND[type.toLowerCase()] : undefined
  return kind && kind.toLowerCase() !== first.toLowerCase() ? `${first} ${kind}` : first
}
