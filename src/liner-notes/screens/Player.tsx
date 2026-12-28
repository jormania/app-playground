import { useMemo, useState } from 'react'
import { ArrowRight, Disc3, FolderSearch, ListMusic, Search } from 'lucide-react'
import { BackupReminder } from '../../shared/BackupReminder'
import { SyncBanner } from '../../shared/SyncBanner'
import { COVERS, useNotes } from '../app/state'
import { Barcode } from '../components/Barcode'
import { usePhone } from '../app/usePhone'
import { copyText, EveryFile, FolderButton, Sticker } from '../components/bits'
import { Sleeve } from '../components/Sleeve'
import { TROUBLES, type Album, type Trouble } from '../domain'
import { lookFor, nameOf, shoppingList } from '../lib/brief'
import { openTroubles, twiceOver, TROUBLE, type AlbumCheck } from '../lib/checks'
import { askedFor, type Filter } from '../lib/find'
import { dayOf } from '../lib/merge'
import { albumTier, TIER_LABEL, TIERS } from '../lib/quality'
import { room } from '../lib/room'
import { canRemember } from '../lib/source'
import { todoFor } from '../lib/suggest'
import { dayWords, gb, hours, list, plural } from '../lib/words'
import { totalSecs } from '../lib/scan'
import { backupSource } from '../store/backup'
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

/** Whether the player is there, where the browser can know. */
export function Connected() {
  const { there, askThere, reading } = useNotes()
  if (!there || reading) return null
  return (
    <p className={styles.there} data-there={there} role="status">
      {there === 'here' ? 'The player is connected.' : there === 'away' ? 'The player isn’t connected.' : <button type="button" className={styles.link} onClick={() => void askThere()}>Is the player connected?</button>}
    </p>
  )
}

function Row({ album, says, checks, onOpen, onAdd }: { album: Album; says: string; checks: AlbumCheck[]; onOpen: () => void; onAdd?: () => void }) {
  return (
    <li className={styles.news}>
      <button type="button" className={styles.newsMain} onClick={onOpen}>
        <Sleeve album={album} />
        <span><b>{album.title}</b><span>{album.artist}{says && ` · ${says}`}</span>{checks.map((c) => <em key={c.id}>{c.detail}</em>)}</span>
      </button>
      {onAdd && <button type="button" className={styles.small} onClick={onAdd}>Add to the to-do list</button>}
    </li>
  )
}

export function Player({ open, browse }: { open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const n = useNotes()
  const { lib, today, settings, sync, online, unsent, syncNow, addTodos, toast, showing, store, reload, readPlayer, reading, sawAll, lookUp, looking, stopLooking } = n
  const phone = usePhone()
  const here = useMemo(() => lib.albums.filter((a) => !a.gone), [lib.albums])
  const twice = useMemo(() => twiceOver(lib.albums), [lib.albums])
  const open_ = useMemo(() => new Map(here.map((a) => [a.id, openTroubles(a, twice)])), [here, twice])
  const source = useMemo(() => backupSource(store, reload), [store, reload])
  if (!here.length && !lib.todos.length) return <Start />

  const troubled = here.filter((a) => open_.get(a.id)!.length)
  const artists = new Set(here.map((a) => a.artist).filter(Boolean)).size
  const last = [lib.reading, lib.elsewhere].filter((r) => !!r).sort((a, b) => b!.at.localeCompare(a!.at))[0]
  const { used, free, full } = room(lib, settings.cardGb)
  const unlisted = here.filter((a) => !a.published)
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
  const put = (xs: typeof waiting) => addTodos(xs.map((x) => todoFor(x.a, x.checks)))
  const toFind = lib.todos.filter((t) => t.state === 'looking')
  const calm = fresh.filter((x) => !waiting.includes(x))

  const reads = (
    <>
      <div className={styles.actions}>
        <ReadButton main={!phone} />
        <a className={styles.plain} href="#/new"><FolderSearch size={18} aria-hidden /> Check the Music folder</a>
      </div>
      <Connected />
      <p className={styles.quiet}>{last ? `Last read ${dayWords(dayOf(new Date(last.at)), today)}.` : 'Not read yet.'} {(lib.past?.length ?? 0) > 0 && <><a href="#/history">History</a>. </>}{sync.state === 'idle' && !unsent ? `Notion has all ${plural(lib.albums.length, 'album')}.` : ''}</p>
      {!sawAll && !reading && !phone && <EveryFile onFiles={(f) => void readPlayer(f)}>Not every file may be here: Chrome hides those with broken characters in their names. It’s worth looking once.</EveryFile>}
      <BackupReminder app="liner-notes" source={source} worth={showing === 'mine' && lib.albums.length > 0 && sync.state === 'off'} what="what is on your player, your notes and the list" />
    </>
  )

  return (
    <>
      <SyncBanner offline={!online && sync.state !== 'off'} offlineNote="The list and your notes still work." pending={Math.max(0, unsent - sync.refused.length)} syncing={sync.state === 'busy'} failed={sync.error ?? sync.state === 'failed'} onRetry={() => void syncNow()}
        stuck={sync.refused.map((x) => ({ ...x, actions: [{ label: 'Try again', onClick: () => void syncNow() }] }))} />
      <section className={styles.hero}>
        <h1>{plural(here.length, 'album')} by {plural(artists, 'artist')}. {troubled.length ? <button type="button" onClick={() => browse({ trouble: 'any' })}>{troubled.length} {troubled.length === 1 ? 'needs' : 'need'} a look.</button> : 'All in order.'}</h1>
        <p>{plural(here.reduce((s, a) => s + a.tracks.length, 0), 'track')}, {hours(here.reduce((s, a) => s + totalSecs(a), 0))} of music. {gb(used)} used, <a href="#/space">about {gb(free)} free</a>.</p>
      </section>
      {full && <p className={styles.warn}>The card is nearly full. <a href="#/space">See what could make room</a></p>}
      {phone && <Ask search={(query) => browse({ query })} />}
      {phone && toFind.length > 0 && (
        <section className={styles.section} aria-labelledby="find">
          <h2 id="find">To find</h2>
          <ul className={styles.finds}>{toFind.slice(0, 6).map((t) => <li key={t.id}><b>{nameOf(t)}{t.year && ` (${t.year})`}</b><span>{t.detail && t.detail !== nameOf(t) && `${t.detail}. `}Look for {lookFor(t)}.</span></li>)}</ul>
          <div className={styles.actions}>
            <button type="button" className={styles.small} onClick={async () => toast(await copyText(shoppingList(lib.todos)) ? `${plural(toFind.length, 'album')} copied as a shopping list` : { message: 'The browser wouldn’t copy it.', tone: 'danger' })}>Copy as a shopping list</button>
            <a className={styles.link} href="#/todo">{toFind.length > 6 ? `All ${toFind.length}` : 'The whole list'}</a>
          </div>
        </section>
      )}
      <Barcode albums={here} twice={twice} open={open} />
      {!phone && reads}
      {news && r && (
        <section className={styles.section} aria-labelledby="news">
          <h2 id="news">Since the reading before</h2>
          {settled.length > 0 && <p className={styles.done}>Done, and ticked off: {list(settled.map((t) => t.title || t.artist))}.</p>}
          {waiting.length > 0 && (
            <>
              <div className={styles.callout}>
                <p><b>{waiting.length === 1 ? 'One still needs something.' : `${waiting.length} still need something.`}</b></p>
                {waiting.length > 1 && <button type="button" className={styles.small} onClick={() => put(waiting)}>Add all to the to-do list</button>}
              </div>
              <ul className={styles.rows}>{waiting.map((x) => <Row key={x.a.id} album={x.a} says={x.says} checks={x.checks} onOpen={() => open(x.a.id)} onAdd={() => put([x])} />)}</ul>
            </>
          )}
          {calm.length > 0 && <ul className={styles.rows}>{calm.slice(0, 8).map((x) => <Row key={x.a.id} album={x.a} says={x.says} checks={[]} onOpen={() => open(x.a.id)} />)}</ul>}
          {calm.length > 8 && <button type="button" className={styles.link} onClick={() => browse({ sort: 'new' })}>And {calm.length - 8} more</button>}
          {r.gone.length > 0 && <p className={styles.quiet}>No longer there: {list(r.gone.slice(0, 6).map((f) => by.get(f)?.title ?? f))}{r.gone.length > 6 && `, and ${r.gone.length - 6} more`}. <button type="button" className={styles.link} onClick={() => browse({ left: true })}>See them</button></p>}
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
      {here.length > 0 && (looking || unlisted.length > 0) && (
        <section className={styles.section} aria-labelledby="published">
          <h2 id="published">Published track lists</h2>
          {looking
            ? (
              <div className={styles.progress} role="status">
                <div className={styles.track}><span style={{ transform: `scaleX(${looking.done / looking.total})` }} /></div>
                <p><span>{looking.done} of {plural(looking.total, 'album')} compared{looking.left ? `, about ${Math.max(1, Math.round(looking.left / 60))} min to go` : ''}</span> <button type="button" className={styles.link} onClick={stopLooking}>Stop</button></p>
                <p className={styles.quiet}>{looking.busy ? `MusicBrainz is busy. Asking again about ${looking.name}…` : `Asking MusicBrainz about ${looking.name}…`}</p>
              </div>
            )
            : <button type="button" className={styles.small} onClick={() => void lookUp(unlisted)}><ListMusic size={16} aria-hidden /> Compare {plural(unlisted.length, 'album')}</button>}
          <p className={styles.quiet}>{looking ? 'It answers about one album at a time, so this is slow. You can go on using the app, and what is compared is kept when you stop.' : `Finds a missing last track, and knows which short tracks are meant to be short. It asks MusicBrainz, a free public catalogue, for each album by artist and title${showing === 'mine' && unlisted.length > 5 ? `: about ${Math.max(1, Math.round((unlisted.length * 7) / 60))} min` : ''}. No tokens.`}</p>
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
      {phone && <section className={styles.section}><h2>At the computer</h2>{reads}</section>}
    </>
  )
}

/** On a phone, in a shop or on the way: is it on the player, and how good is it? */
function Ask({ search }: { search: (q: string) => void }) {
  const [q, setQ] = useState('')
  return (
    <form className={styles.search} role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) search(q.trim()) }}>
      <Search size={18} aria-hidden />
      <input type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Is it on the player?" aria-label="Is it on the player?" autoComplete="off" />
      {q.trim() && <button type="submit" aria-label="Search"><ArrowRight size={20} aria-hidden /></button>}
    </form>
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
