import { useMemo } from 'react'
import { ArrowRight, Disc3, FolderSearch } from 'lucide-react'
import { BackupReminder } from '../../shared/BackupReminder'
import { SyncBanner } from '../../shared/SyncBanner'
import { COVERS, useNotes } from '../app/state'
import { Barcode } from '../components/Barcode'
import { EveryFile, FolderButton, Sticker } from '../components/bits'
import { Sleeve } from '../components/Sleeve'
import { TROUBLES, type Album, type Trouble } from '../domain'
import { openTroubles, twiceOver, TROUBLE, type AlbumCheck } from '../lib/checks'
import { askedFor, type Filter } from '../lib/find'
import { dayOf } from '../lib/merge'
import { albumTier, TIER_LABEL, TIERS } from '../lib/quality'
import { canRemember } from '../lib/source'
import { todoFor } from '../lib/suggest'
import { dayWords, gb, hours, list, plural } from '../lib/words'
import { totalSecs } from '../lib/scan'
import { backupSource } from '../store/backup'
import { roomOn } from '../store/settings'
import styles from '../styles/ui.module.css'

/** The button that reads the player, and what it shows while it does. */
export function ReadButton({ main = true }: { main?: boolean }) {
  const { reading, stopReading, readPlayer, showing } = useNotes()
  if (reading) {
    const part = reading.total ? reading.done / reading.total : 0
    return (
      <div className={styles.progress} role="status">
        <div className={styles.track}><span style={{ transform: `scaleX(${part})` }} /></div>
        <p><span>{reading.total ? `${reading.done.toLocaleString('en-GB')} of ${plural(reading.total, reading.name === COVERS ? 'cover' : 'file')}` : 'Looking at the folders'}</span> <button type="button" className={styles.link} onClick={stopReading}>Stop</button></p>
      </div>
    )
  }
  const plain = showing === 'mine' && !canRemember()
  return <FolderButton className={main ? styles.main : styles.plain} onFiles={(f) => void readPlayer(f)} onPick={plain ? undefined : () => void readPlayer()}><Disc3 size={18} aria-hidden /> Read the player</FolderButton>
}

function Row({ album, says, checks, onOpen, onAdd }: { album: Album; says: string; checks: AlbumCheck[]; onOpen: () => void; onAdd?: () => void }) {
  return (
    <li className={styles.news}>
      <button type="button" className={styles.newsMain} onClick={onOpen}>
        <Sleeve album={album} />
        <span><b>{album.title}</b><span>{album.artist}{says && ` · ${says}`}</span>{checks.map((c) => <em key={c.id}>{c.detail}</em>)}</span>
      </button>
      {onAdd && <button type="button" className={styles.small} onClick={onAdd}>Put on the list</button>}
    </li>
  )
}

export function Player({ open, browse }: { open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const n = useNotes()
  const { lib, today, settings, sync, online, unsent, syncNow, addTodo, toast, showing, store, reload, readPlayer, reading, sawAll } = n
  const here = useMemo(() => lib.albums.filter((a) => !a.gone), [lib.albums])
  const twice = useMemo(() => twiceOver(lib.albums), [lib.albums])
  const open_ = useMemo(() => new Map(here.map((a) => [a.id, openTroubles(a, twice)])), [here, twice])
  const source = useMemo(() => backupSource(store, reload), [store, reload])
  if (!here.length && !lib.todos.length) return <Start />

  const troubled = here.filter((a) => open_.get(a.id)!.length)
  const artists = new Set(here.map((a) => a.artist).filter(Boolean)).size
  const last = [lib.reading, lib.elsewhere].filter((r) => !!r).sort((a, b) => b!.at.localeCompare(a!.at))[0]
  const used = last?.bytes ?? here.reduce((s, a) => s + a.bytes, 0)
  const room = roomOn(settings.cardGb)
  const counts = TROUBLES.map((id) => ({ id, n: here.filter((a) => open_.get(a.id)!.some((c) => c.id === id)).length })).filter((x) => x.n)
  const tiers = TIERS.map((t) => ({ t, of: here.filter((a) => albumTier(a) === t) }))
  const most = Math.max(1, ...tiers.map((x) => x.of.length))

  const r = lib.reading
  const by = new Map(lib.albums.map((a) => [a.folder, a]))
  const fresh = (r ? [...r.added.map((f) => ({ folder: f, says: 'new' })), ...r.changed.map((c) => ({ folder: c.folder, says: c.what }))] : []).flatMap(({ folder, says }) => { const a = by.get(folder); return a && !a.gone ? [{ a, says, checks: open_.get(a.id) ?? [] }] : [] })
  const waiting = fresh.filter((x) => x.checks.length && !askedFor(x.a, lib.todos).length)
  const settled = r ? lib.todos.filter((t) => t.state === 'done' && t.doneOn === dayOf(new Date(r.at)) && t.result) : []
  // A first reading makes everything new: that is a beginning, not news.
  const news = r && fresh.length + r.gone.length > 0 && fresh.length < here.length
  const put = (xs: typeof waiting) => { for (const x of xs) addTodo(todoFor(x.a, x.checks)); toast(xs.length === 1 ? 'On the list' : `${xs.length} put on the list`) }
  const calm = fresh.filter((x) => !waiting.includes(x))

  return (
    <>
      <SyncBanner offline={!online && sync.state !== 'off'} offlineNote="The list and your notes still work." pending={Math.max(0, unsent - sync.refused.length)} syncing={sync.state === 'busy'} failed={sync.error ?? sync.state === 'failed'} onRetry={() => void syncNow()}
        stuck={sync.refused.map((x) => ({ ...x, actions: [{ label: 'Try again', onClick: () => void syncNow() }] }))} />
      <section className={styles.hero}>
        <h1>{plural(here.length, 'album')} by {plural(artists, 'artist')}. {troubled.length ? <button type="button" onClick={() => browse({ trouble: 'any' })}>{troubled.length} {troubled.length === 1 ? 'needs' : 'need'} a look.</button> : 'All in order.'}</h1>
        <p>{plural(here.reduce((s, a) => s + a.tracks.length, 0), 'track')}, {hours(here.reduce((s, a) => s + totalSecs(a), 0))} of music. {gb(used)} used, about {gb(Math.max(0, room - used))} free.</p>
      </section>
      <Barcode albums={here} twice={twice} open={open} />
      <div className={styles.actions}>
        <ReadButton />
        <a className={styles.plain} href="#/new"><FolderSearch size={18} aria-hidden /> Check new files</a>
      </div>
      <p className={styles.quiet}>{last ? `Last read ${dayWords(dayOf(new Date(last.at)), today)}.` : 'Not read yet.'} {sync.state === 'idle' && !unsent ? `Notion has all ${plural(lib.albums.length, 'album')}.` : ''}</p>
      {!sawAll && !reading && <EveryFile onFiles={(f) => void readPlayer(f)}>Not every file may be here: Chrome hides those with broken characters in their names. It’s worth looking once.</EveryFile>}
      <BackupReminder app="liner-notes" source={source} worth={showing === 'mine' && lib.albums.length > 0 && sync.state === 'off'} what="what is on your player, your notes and the list" />

      {news && r && (
        <section className={styles.section} aria-labelledby="news">
          <h2 id="news">Since the reading before</h2>
          {settled.length > 0 && <p className={styles.done}>Done, and ticked off: {list(settled.map((t) => t.title || t.artist))}.</p>}
          {waiting.length > 0 && (
            <>
              <div className={styles.callout}>
                <p><b>{waiting.length === 1 ? 'One still needs something.' : `${waiting.length} still need something.`}</b></p>
                {waiting.length > 1 && <button type="button" className={styles.small} onClick={() => put(waiting)}>Put all on the list</button>}
              </div>
              <ul className={styles.rows}>{waiting.map((x) => <Row key={x.a.id} album={x.a} says={x.says} checks={x.checks} onOpen={() => open(x.a.id)} onAdd={() => put([x])} />)}</ul>
            </>
          )}
          {calm.length > 0 && <ul className={styles.rows}>{calm.slice(0, 8).map((x) => <Row key={x.a.id} album={x.a} says={x.says} checks={[]} onOpen={() => open(x.a.id)} />)}</ul>}
          {calm.length > 8 && <button type="button" className={styles.link} onClick={() => browse({ sort: 'new' })}>And {calm.length - 8} more</button>}
          {r.gone.length > 0 && <p className={styles.quiet}>No longer there: {list(r.gone.slice(0, 6).map((f) => by.get(f)?.title ?? f))}{r.gone.length > 6 && `, and ${r.gone.length - 6} more`}. <button type="button" className={styles.link} onClick={() => browse({ left: true })}>See what left</button></p>}
        </section>
      )}
      {!!r?.unreadable.length && (
        <section className={styles.section}>
          <h2>Couldn’t be read</h2>
          <p className={styles.quiet}>These files are on the player and may be damaged.</p>
          <ul className={styles.files}>{r.unreadable.slice(0, 20).map((f) => <li key={f}>{f}</li>)}</ul>
        </section>
      )}

      {counts.length > 0 && (
        <section className={styles.section} aria-labelledby="look">
          <h2 id="look">Needs a look</h2>
          <ul className={styles.counts}>
            {counts.map(({ id, n: c }) => (
              <li key={id}><button type="button" onClick={() => browse({ trouble: id as Trouble })}><strong>{c}</strong><span><Sticker id={id} /><small>{TROUBLE[id].what}</small></span><ArrowRight size={18} aria-hidden /></button></li>
            ))}
          </ul>
        </section>
      )}
      <section className={styles.section} aria-labelledby="quality">
        <h2 id="quality">Quality</h2>
        <ul className={styles.tiers}>
          {tiers.filter((x) => x.of.length).map(({ t, of }) => (
            <li key={t}><button type="button" onClick={() => browse({ tier: t })}><span>{TIER_LABEL[t]}</span><i><b data-tier={t} style={{ width: `${(of.length / most) * 100}%` }} /></i><strong>{of.length}</strong></button></li>
          ))}
        </ul>
        <p className={styles.quiet}>An album counts as good as its worst track.</p>
      </section>
    </>
  )
}

/** Nothing read yet. */
function Start() {
  const { show, settings } = useNotes()
  return (
    <section className={styles.start}>
      <h1>Connect the player and let me read it.</h1>
      <p>Plug it in, choose its drive (it is usually F:), and in a few minutes every album is here with its bitrates, what is missing and what is cut off. The files are only read, in this browser: nothing on the player is changed and nothing is uploaded.</p>
      <div className={styles.actions}><ReadButton /></div>
      <p className={styles.quiet}>This works in Chrome or Edge on the computer the player is plugged into. {settings.notionToken ? '' : <>On your phone, <a href="#/settings">connect Notion</a> and the same list appears there. </>}<button type="button" className={styles.link} onClick={() => show('demo')}>Look at the demo first</button></p>
    </section>
  )
}
