import { useEffect, useSyncExternalStore } from 'react'
import { downloadFile, dayStamp } from './backup'
import { children, hash, MAX_FILE_BYTES, relayCaller, relayFiles, richText, squeeze, unsqueeze, type Files, type NotionCall } from './notionFiles'
import { parseNotionId } from './notionId'
import { readJson, writeJson } from './storage'

/**
 * An app that lives on the device, kept in Notion as well (the owner's ask, 23 December 2026): its own backup
 * file, gzipped, on a page called "Backup" inside the app's page in Notion. Law of the Day, Lexi5, Mat Days and
 * Daily Stoic use it. The Long Listen has the same idea with its rooms and notebook, in its own notion/copy.ts.
 *
 * One line of copies, one device at a time: a device adds a copy only if it wrote the newest one or restored from
 * it. Otherwise another device has carried on since, and this one writes nothing until the person has chosen
 * (`held`): two histories are never merged, and neither is replaced unasked. What a restore replaces is
 * downloaded first when Notion doesn't have it.
 */
export const COPY_PAGE_TITLE = 'Backup'
const EVERY = 60_000
/** Not a copy a minute while someone plays: only this often, or when the app is left. */
const APART = 5 * 60_000
const LOOK_AGAIN = 5 * 60_000
const AFTER_ERROR = 5 * 60_000
/** The newest few, then the last of each earlier day. */
const NEWEST = 2
const DAYS = 5

export interface CopyConnection { token: string; page: string }
/** How much there is: a number to compare by, and the words for it, which open with a number ("42 laws answered"). */
export interface CopySize { n: number; words: string }
export interface CopySource<F = any> {
  app: string
  title: string
  connection: () => CopyConnection
  /** Keep it; false if the browser wouldn't. */
  connect: (c: CopyConnection) => boolean
  /** The app's own backup file, or null with nothing to keep. */
  build: () => F | null | Promise<F | null>
  /** What makes one file differ from another: not when it was made. */
  rows: (file: F) => unknown
  size: (file: F) => CopySize
  /** The app's own check of a file, the one its Backup panel uses. */
  read: (file: unknown) => { ok: true; value: F } | { ok: false; error: string }
  /** Put it in place of what is here. Throws with nothing changed. */
  put: (file: F) => void | Promise<void>
  /** After a restore: start the app afresh on the new data. */
  restart?: () => void
}
export interface Copy { id: string; at: string; n: number; words: string; key: string; url?: string }
interface Mark { page: string; block: string; made: string; key: string }
export interface CopyView {
  connected: boolean
  busy: boolean
  /** Another device's copy is newer: nothing is written until the person chooses. */
  held?: Copy
  /** What this device has that Notion doesn't, while held. */
  mine?: CopySize
  /** When the copy this device stands on was made (ISO). */
  made?: string
  error?: string
}

/** Kept outside every app's own prefix, so neither ever travels in a backup. */
export const copySettingsKey = (app: string) => `notion-copy:${app}`
const markKey = (app: string) => `notion-copy-mark:${app}`

/** The connection of an app that has no other use for Notion. */
export function copyConnection(app: string): Pick<CopySource, 'connection' | 'connect'> {
  return {
    connection: () => {
      const c = readJson<Partial<CopyConnection> | null>(copySettingsKey(app), null)
      return { token: typeof c?.token === 'string' ? c.token : '', page: typeof c?.page === 'string' ? c.page : '' }
    },
    connect: (c) => writeJson(copySettingsKey(app), c),
  }
}

interface Reach { call: NotionCall; files: Files }
const relay = (token: string): Reach => ({ call: relayCaller(token), files: relayFiles(token) })

/** The copies of one app on a Backup page, oldest first. Anything else there is left alone, another app's copies too. */
function copiesIn(blocks: Record<string, any>[], title: string): Copy[] {
  return blocks.filter((b) => b.type === 'file').flatMap((b) => {
    const caption = ((b.file?.caption ?? []) as { plain_text?: string; text?: { content?: string } }[]).map((t) => t.plain_text ?? t.text?.content ?? '').join('')
    const [name, words, key, ...more] = caption.split(' · ')
    if (name !== title || !words || !key || more.length) return []
    return [{ id: String(b.id), at: String(b.created_time ?? ''), n: parseInt(words, 10) || 0, words, key, url: b.file?.file?.url as string | undefined }]
  })
}

/** Which copies can go once one with `n` is added: never one that holds more than it. */
export function spare(copies: Copy[], n: number): Copy[] {
  const days = new Set<string>()
  return [...copies].reverse().filter((c, i) => {
    const day = c.at.slice(0, 10)
    const last = !days.has(day)
    days.add(day)
    return i >= NEWEST && !(last && days.size <= DAYS) && c.n <= n
  })
}

export function createNotionCopy<F>(source: CopySource<F>, reach: (token: string) => Reach = relay) {
  const { app, title } = source
  const listeners = new Set<() => void>()
  const link = () => {
    const { token, page } = source.connection()
    const id = parseNotionId(page)
    return token.trim() && id ? { token: token.trim(), page: id } : null
  }
  const markFor = (page: string) => {
    const m = readJson<Mark | null>(markKey(app), null)
    return m?.page === page ? m : null
  }
  const remember = (page: string, c: { id: string; at: string }, key: string) => {
    if (!writeJson(markKey(app), { page, block: c.id, made: c.at, key } satisfies Mark)) throw new Error('This browser couldn’t note the copy.')
  }
  const here = async () => {
    const file = await source.build()
    if (!file) return null
    const rows = JSON.parse(JSON.stringify(source.rows(file))) as unknown
    return { file, size: source.size(file), key: `${JSON.stringify(rows).length}-${hash(rows)}` }
  }

  let view: CopyView = { connected: false, busy: false }
  const show = (next: Partial<CopyView>) => { view = { ...view, ...next }; for (const l of listeners) l() }
  const refresh = () => {
    const l = link()
    const made = l ? markFor(l.page)?.made : undefined
    if (view.connected !== Boolean(l) || view.made !== made) show({ connected: Boolean(l), made, ...(l ? {} : { held: undefined, mine: undefined, error: undefined }) })
  }

  async function stand(call: NotionCall, page: string) {
    // By title each time: a page moved to the trash still answers by its id.
    const backup = (await children(call, page)).find((b) => b.type === 'child_page' && String(b.child_page?.title ?? '').trim() === COPY_PAGE_TITLE)?.id as string | undefined
    return { backup, copies: backup ? copiesIn(await children(call, backup), title) : [] }
  }

  let lookedAt = 0
  let savedAt = 0
  let waitUntil = 0

  /**
   * Save what is here if it has changed; with `look`, also see whether another device has carried on.
   * Answers whether a copy was saved.
   */
  async function run({ look = false, takeOver = false }): Promise<boolean> {
    refresh()
    const at = link()
    if (!at) return false
    const mark = markFor(at.page)
    const now = await here()
    const changed = Boolean(now && now.size.n > 0 && now.key !== mark?.key)
    if (!look && !takeOver && !changed) return false
    const { call, files } = reach(at.token)
    const { backup, copies } = await stand(call, at.page)
    lookedAt = Date.now()
    const newest = copies.at(-1)
    const known = Boolean(mark && copies.some((c) => c.id === mark.block))
    const ours = !newest || newest.key === now?.key
      // The newest deleted by hand in Notion: an older one is no other device's.
      || (known ? newest.id === mark!.block : Boolean(mark && newest.at < mark.made))
    if (!ours && !takeOver) {
      show({ held: newest, mine: changed ? now!.size : undefined, error: undefined })
      return false
    }
    if (!now || now.size.n <= 0 || (!changed && !takeOver && newest)) { show({ held: undefined, mine: undefined, error: undefined }); return false }
    if (newest?.key === now.key) {
      remember(at.page, newest, now.key)
      show({ held: undefined, mine: undefined, error: undefined, made: newest.at })
      return false
    }

    const { blob, type, ext } = await squeeze(JSON.stringify(now.file))
    if (blob.size > MAX_FILE_BYTES) throw new Error('There is too much here for one file in Notion. Save a backup file instead.')
    const upload = await files.send(blob, `${app}-${dayStamp()}${ext}`, type)
    // Switched off, or to another page, meanwhile.
    if (link()?.page !== at.page) return false
    const page = backup ?? (await call<{ id: string }>({
      path: 'pages', method: 'POST',
      body: {
        parent: { type: 'page_id', page_id: at.page }, properties: { title: { title: richText(COPY_PAGE_TITLE) } },
        children: [{ object: 'block', type: 'paragraph', paragraph: { rich_text: richText(`Kept by ${title}: everything it has on the device, to restore on another one from the app itself. The newest is last. Please leave the files as they are.`) } }],
      },
    })).id
    const block = await files.append(page, [{
      type: 'file', file: { type: 'file_upload', file_upload: { id: upload }, caption: richText(`${title} · ${now.size.words} · ${now.key}`) },
    }])
    if (!block?.id) throw new Error('Notion didn’t confirm the copy.')
    const made = block.created_time ?? new Date().toISOString()
    remember(at.page, { id: block.id, at: made }, now.key)
    savedAt = Date.now()
    show({ held: undefined, mine: undefined, error: undefined, made })
    // Only now do old ones go.
    const all: Copy[] = [...copies, { id: block.id, at: made, ...now.size, key: now.key }]
    for (const old of spare(all, now.size.n)) await call({ path: `blocks/${old.id}`, method: 'PATCH', body: { archived: true } }).catch(() => undefined)
    return true
  }

  // One at a time, across tabs where the browser has Web Locks.
  let chain: Promise<unknown> = Promise.resolve()
  function alone<T>(work: () => Promise<T>): Promise<T> {
    const go = async () => {
      show({ busy: true })
      try {
        const locks = (globalThis.navigator as Navigator | undefined)?.locks
        return (locks ? await locks.request(`notion-copy:${app}`, work) : await work()) as T
      } finally { show({ busy: false }) }
    }
    const next = chain.then(go, go)
    chain = next.catch(() => undefined)
    return next
  }

  /** Never throws: what went wrong is in the view, and it is tried again. */
  async function sync(opts: { look?: boolean; takeOver?: boolean } = {}): Promise<boolean> {
    try { return await alone(() => run(opts)) } catch (e) {
      waitUntil = Date.now() + AFTER_ERROR
      show({ error: e instanceof TypeError || !(e instanceof Error) ? 'Notion can’t be reached just now. It is tried again by itself.' : `The copy in Notion wasn’t updated: ${e.message}` })
      return false
    }
  }

  /** The newest copy that can be read, in place of what is here. Throws with nothing changed. */
  const restore = () => alone(async () => {
    const at = link()
    if (!at) throw new Error('Not connected to Notion. Nothing here was changed.')
    const { call, files } = reach(at.token)
    const { copies } = await stand(call, at.page)
    for (const copy of [...copies].reverse()) {
      if (!copy.url) continue
      // Offline or refused is not a spoiled file: only one that arrived and can't be read is passed over.
      const bytes = await files.read(copy.url)
      let data: unknown
      try { data = JSON.parse(await unsqueeze(bytes)) } catch { continue }
      const checked = source.read(data)
      if (!checked.ok) continue
      const now = await here()
      const mark = markFor(at.page)
      if (now && now.size.n > 0 && now.key !== mark?.key && !copies.some((c) => c.key === now.key)) downloadFile(`${app}-before-restore-${dayStamp()}.json`, JSON.stringify(now.file))
      await source.put(checked.value)
      const newest = copies.at(-1)!
      remember(at.page, newest, copy.key)
      show({ held: undefined, mine: undefined, error: undefined, made: newest.at })
      source.restart?.()
      return copy
    }
    throw new Error('No copy in Notion could be read. Nothing here was changed.')
  })

  /** While the app is open: look at once, save a while after a change and on leaving, look again on coming back. */
  function start(): () => void {
    refresh()
    const online = () => navigator.onLine !== false
    const tick = () => {
      refresh()
      if (!online() || view.held || document.visibilityState !== 'visible' || Date.now() < waitUntil) return
      if (Date.now() - savedAt >= APART) void sync()
    }
    const seen = () => {
      if (!online() || !link()) return refresh()
      if (document.visibilityState === 'hidden') { if (!view.held) void sync() }
      else if (Date.now() - lookedAt >= LOOK_AGAIN) void sync({ look: true })
    }
    if (online() && link()) void sync({ look: true })
    const timer = setInterval(tick, EVERY)
    document.addEventListener('visibilitychange', seen)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', seen) }
  }

  return {
    source, sync, restore, start, refresh,
    /** Reads only: whether this token opens this page. */
    test: async ({ token, page }: CopyConnection) => {
      const id = parseNotionId(page)
      if (!id) return { ok: false, message: 'That isn’t a Notion link or ID.' }
      await reach(token).call({ path: `pages/${id}`, method: 'GET' })
      return { ok: true, message: `Connected. ${title} keeps its copy on a page called “${COPY_PAGE_TITLE}” there.` }
    },
    view: () => view,
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } },
  }
}
export type NotionCopy = ReturnType<typeof createNotionCopy<any>>

export const useCopyView = (copy: NotionCopy): CopyView => useSyncExternalStore(copy.subscribe, copy.view, copy.view)
/** Once, at the top of the app, when its data is loaded. */
export function useNotionCopy(copy: NotionCopy, ready = true): void {
  useEffect(() => (ready ? copy.start() : undefined), [copy, ready])
}
