import { exclusive, K, update, type KeyValueStore } from '../store'
import type { Recording } from './recorder'

/** A take she chose to keep. Takes stay on this phone, with the player who made them. */
export interface Take extends Recording {
  id: string
  /** "Take 3": numbered per player, never reused. */
  n: number
  createdAt: string
  favourite: boolean
  /** A Style was running on the keyboard while she recorded (it isn't in the take). */
  style: boolean
  /** Made from a song's "Make it yours". */
  songId?: string
  songTitle?: string
  /** Her own name for it; the numbered name otherwise. */
  name?: string
  /** Recorded after a count-in at this tempo: she started on its beat. */
  bpm?: number
}

/**
 * A take recorded and not yet kept or thrown away. Kept on the phone until she
 * says, so leaving the Studio (the back arrow, the phone putting KeyPath away)
 * doesn't lose it, with the song it was made from, if any.
 */
export interface Draft extends Recording {
  style: boolean
  bpm?: number
  songId?: string
  songTitle?: string
}

/** A take's name is kept short enough to fit its row. */
export const MAX_NAME = 40

/** Kept takes per player. At the limit, one has to go before another is kept. */
export const MAX_KEPT = 50

export class TakeRepo {
  constructor(private readonly store: KeyValueStore) {}

  /** The take waiting for Keep or Discard, if any. */
  async draft(profileId: string): Promise<Draft | null> {
    const d = await this.store.get<Draft>(K.studioDraft(profileId))
    return d && Array.isArray(d.notes) && typeof d.ms === 'number' ? { ...d, pedal: Array.isArray(d.pedal) ? d.pedal : [] } : null
  }

  async saveDraft(profileId: string, d: Draft): Promise<void> {
    await this.store.set(K.studioDraft(profileId), d)
  }

  async clearDraft(profileId: string): Promise<void> {
    await this.store.del(K.studioDraft(profileId))
  }

  /** Newest first. */
  async list(profileId: string): Promise<Take[]> {
    const all = (await this.store.get<Take[]>(K.studio(profileId))) ?? []
    return [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  keep(profileId: string, r: Recording, meta: Pick<Take, 'style' | 'songId' | 'songTitle' | 'bpm'>, now = new Date()): Promise<Take | null> {
    return exclusive(this.store, K.studio(profileId), async () => {
      const all = (await this.store.get<Take[]>(K.studio(profileId))) ?? []
      if (all.length >= MAX_KEPT) return null
      const n = all.reduce((m, t) => Math.max(m, t.n), 0) + 1
      const take: Take = { ...r, ...meta, id: `take:${now.getTime().toString(36)}:${n}`, n, createdAt: now.toISOString(), favourite: false }
      await this.store.set(K.studio(profileId), [...all, take])
      return take
    })
  }

  async update(profileId: string, id: string, patch: Partial<Pick<Take, 'favourite'>>): Promise<void> {
    await update<Take[]>(this.store, K.studio(profileId), (all = []) =>
      all.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    )
  }

  /** Name a take; a blank name gives it back its numbered one. */
  async rename(profileId: string, id: string, name: string): Promise<void> {
    const clean = name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME)
    await update<Take[]>(this.store, K.studio(profileId), (all = []) =>
      all.map((t) => {
        if (t.id !== id) return t
        const { name: _old, ...rest } = t
        return clean ? { ...rest, name: clean } : rest
      }),
    )
  }

  async remove(profileId: string, id: string): Promise<void> {
    await update<Take[]>(this.store, K.studio(profileId), (all = []) =>
      all.filter((t) => t.id !== id),
    )
  }

  /** Undo a deletion: the take as it was. (The list sorts by date, so its place comes with it.) */
  async restore(profileId: string, take: Take): Promise<void> {
    await update<Take[]>(this.store, K.studio(profileId), (all = []) => (all.some((t) => t.id === take.id) ? all : [...all, take]))
  }
}
