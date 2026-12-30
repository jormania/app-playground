import { useMemo, useState } from 'react'
import { ArrowRight, Disc3, FolderInput, Gauge, ListMusic, Search, ShoppingBag, Sparkles, TriangleAlert, Usb } from 'lucide-react'
import { BackupReminder } from '../../shared/BackupReminder'
import { SyncBanner } from '../../shared/SyncBanner'
import { useNotes } from '../app/state'
import { usePhone } from '../app/usePhone'
import { useWeighed } from '../app/weighed'
import { copyText, EveryFile, Panel, Sticker } from '../components/bits'
import { Crate } from '../components/Crate'
import { Meter } from '../components/Meter'
import { Sleeve } from '../components/Sleeve'
import { Leds, ReadButton } from '../components/Status'
import { DrawnSleeve } from '../components/drawn'
import { stand } from '../components/Crate'
import { TROUBLES, type Album, type Trouble } from '../domain'
import { lookFor, nameOf, shoppingList } from '../lib/brief'
import { openTroubles, twiceOver, TROUBLE, type AlbumCheck } from '../lib/checks'
import { askedFor, type Filter } from '../lib/find'
import { dayOf } from '../lib/merge'
import { albumTier, TIER_LABEL, TIERS } from '../lib/quality'
import { room } from '../lib/room'
import { isEvery, unfit } from '../lib/shows'
import { everyCover, todoFor } from '../lib/suggest'
import { dayWords, gb, hours, list, plural } from '../lib/words'
import { totalSecs } from '../lib/scan'
import { backupSource } from '../store/backup'
import { connected, roomOn } from '../store/settings'
import styles from '../styles'
import stage from '../styles/stage.module.css'

/** An album of the last reading: its sleeve, what is new about it, and right under that what can be done. */
function Fresh({ album, says, checks, onOpen, onAdd }: { album: Album; says: string; checks: AlbumCheck[]; onOpen: () => void; onAdd?: () => void }) {
  return (
    <li>
      <button type="button" onClick={onOpen}>
        <span className={styles.cover}><Sleeve album={album} /></span>
        <span className={styles.cardText}><b>{album.title}</b><span>{album.artist}{says && `, ${says}`}</span>{checks.map((c) => <em key={c.id}>{c.detail}</em>)}</span>
      </button>
      {onAdd && <button type="button" className={styles.link} onClick={onAdd}>Add to the to-do list</button>}
    </li>
  )
}

export function Player({ open, browse }: { open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const n = useNotes()
  const { lib, today, settings, sync, online, unsent, syncNow, addTodos, toast, showing, store, reload, readPlayer, reading, sawAll, lookUp, looking, stopLooking, there } = n
  const phone = usePhone()
  const here = useMemo(() => lib.albums.filter((a) => !a.gone), [lib.albums])
  const twice = useMemo(() => twiceOver(lib.albums), [lib.albums])
  const open_ = useMemo(() => new Map(here.map((a) => [a.id, openTroubles(a, twice)])), [here, twice])
  const source = useMemo(() => backupSource(store, reload), [store, reload])
  const { open: undecided } = useWeighed()
  const banner = (
    <SyncBanner offline={!online && sync.state !== 'off'} offlineNote="The list and your notes still work." pending={Math.max(0, unsent - sync.refused.length)} syncing={sync.state === 'busy'} failed={sync.error ?? sync.state === 'failed'} onRetry={() => void syncNow()}
      stuck={sync.refused.map((x) => ({ ...x, actions: [{ label: 'Try again', onClick: () => void syncNow() }] }))} />
  )
  if (!here.length && !lib.todos.length) return <>{banner}<Start phone={phone} /></>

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
  const news = r && fresh.length > 0 && fresh.length < here.length
  const put = (xs: typeof waiting) => addTodos(xs.map((x) => todoFor(x.a, x.checks)))
  const toFind = lib.todos.filter((t) => t.state === 'looking')
  // One job for all of them: a hundred covers are not a hundred decisions.
  const misfits = here.filter((a) => unfit(a) && open_.get(a.id)!.some((c) => c.id === 'picture' || c.id === 'tags')).length
  const fitting = lib.todos.some((t) => t.state !== 'done' && !t.dropped && isEvery(t))
  const calm = fresh.filter((x) => !waiting.includes(x))

  const device = (
    <Panel title="The player" icon={Usb} id="device">
      <a href="#/space" className={styles.meterLink}><Meter used={used} size={roomOn(settings.cardGb)} /></a>
      <p className={styles.big}><a className={styles.reach} href="#/space">About {gb(free)} free</a></p>
      <p className={styles.quiet}>{last ? `Last read ${dayWords(dayOf(new Date(last.at)), today)}.` : 'Not read yet.'} {(lib.past?.length ?? 0) > 0 && <><a className={styles.reach} href="#/history">History</a>. </>}{sync.state === 'idle' && !unsent ? 'It’s all saved in Notion.' : ''}</p>
      <div className={styles.actions}><ReadButton main={!phone} /></div>
      {there === 'away' && !reading && <p className={styles.quiet}>It isn’t plugged in right now.</p>}
      {!sawAll && !reading && !phone && <EveryFile onFiles={(f) => void readPlayer(f)}>Chrome sometimes hides files with odd characters in their names. It’s worth checking once.</EveryFile>}
    </Panel>
  )
  return (
    <>
      {banner}
      {phone && <div className={styles.first}><Ask search={(query) => browse({ query })} /></div>}
      {here.length > 0 && <Crate albums={here} twice={twice} today={today} open={open} />}
      <section className={styles.hero}>
        <h1><span>{plural(here.length, 'album')} by {plural(artists, 'artist')}.</span> {troubled.length ? <button type="button" onClick={() => browse({ trouble: 'any' })}>{troubled.length} {troubled.length === 1 ? 'needs' : 'need'} a look.</button> : 'All in order.'}</h1>
        <p>{plural(here.reduce((s, a) => s + a.tracks.length, 0), 'track')}, {hours(here.reduce((s, a) => s + totalSecs(a), 0))} of music.</p>
        {!phone && <Ask search={(query) => browse({ query })} />}
      </section>
      {undecided.length > 0 && <p className={styles.notice}><FolderInput size={18} aria-hidden /> <span>{undecided.length === 1 ? `${undecided[0].a.title || 'Something new'} is in your Music folder, waiting for your OK.` : `${undecided.length} new albums in your Music folder are waiting for your OK.`}</span> <a href="#/new">Have a look</a></p>}
      {full && <p className={styles.notice} data-tone="needs"><TriangleAlert size={18} aria-hidden /> <span>The card is nearly full.</span> <a href="#/space">See what could make room</a></p>}
      <BackupReminder app="liner-notes" source={source} worth={showing === 'mine' && lib.albums.length > 0 && sync.state === 'off'} what="what is on your player, your notes and the list" />

      <div className={styles.bands}>
          {phone && toFind.length > 0 && (
            <Panel title="To find" icon={ShoppingBag} count={toFind.length} id="find">
              <ul className={styles.rows}>{toFind.slice(0, 6).map((t) => <li key={t.id} className={styles.find}><b>{nameOf(t)}{t.year && ` (${t.year})`}</b><span>{t.detail && t.detail !== nameOf(t) && `${t.detail}. `}Look for {lookFor(t)}.</span></li>)}</ul>
              <div className={styles.actions}>
                <button type="button" className={styles.small} onClick={async () => toast(await copyText(shoppingList(lib.todos)) ? `${plural(toFind.length, 'album')} copied as a shopping list` : { message: 'The browser wouldn’t copy it.', tone: 'danger' })}>Copy as a shopping list</button>
                <a className={styles.link} href="#/todo">{toFind.length > 6 ? `All ${toFind.length}` : 'The whole list'}</a>
              </div>
            </Panel>
          )}
          {news && r && (
            <Panel title="What’s new" icon={Sparkles} id="news">
              {settled.length > 0 && <p className={styles.done}>Ticked off your list: {list(settled.map((t) => t.title || t.artist))}.</p>}
              {waiting.length > 0 && <p><b>{waiting.length === 1 ? 'One still needs you.' : `${waiting.length} still need you.`}</b> {waiting.length > 1 && <button type="button" className={styles.link} onClick={() => put(waiting)}>Add all to the to-do list</button>}</p>}
              {fresh.length > 0 && (
                <ul className={styles.fresh}>
                  {waiting.map((x) => <Fresh key={x.a.id} album={x.a} says={x.says} checks={x.checks} onOpen={() => open(x.a.id)} onAdd={() => put([x])} />)}
                  {calm.slice(0, 6).map((x) => <Fresh key={x.a.id} album={x.a} says={x.says} checks={[]} onOpen={() => open(x.a.id)} />)}
                </ul>
              )}
              {calm.length > 6 && <button type="button" className={styles.link} onClick={() => browse({ sort: 'new' })}>And {calm.length - 6} more</button>}
            </Panel>
          )}
          {!!r?.unreadable.length && (
            <Panel title="These won’t open" icon={TriangleAlert} tone="needs">
              <p className={styles.quiet}>They’re on the player, but probably damaged.</p>
              <ul className={styles.files}>{r.unreadable.slice(0, 20).map((f) => <li key={f}>{f}</li>)}</ul>
            </Panel>
          )}
          {counts.length > 0 && (
            <Panel title="Needs a look" icon={TriangleAlert} tone="needs" id="look">
              <ul className={styles.counts}>
                {counts.map(({ id, n: c }) => (
                  <li key={id}><button type="button" onClick={() => browse({ trouble: id as Trouble })}><strong>{c}</strong><Sticker id={id} /><small>{TROUBLE[id].what}</small></button></li>
                ))}
              </ul>
              {fitting ? <p className={styles.quiet}>Making the covers fit is <a className={styles.reach} href="#/todo">on your to-do list</a>.</p>
                : misfits > 1 && <div className={styles.oneGo}>
                  <button type="button" className={styles.small} onClick={() => addTodos([everyCover(misfits)])}>Make all {misfits} fit the player</button>
                  <p className={styles.quiet}>One job for the skill: smaller covers and plain track numbers. The music isn’t touched.</p>
                </div>}
            </Panel>
          )}
          {!news && !counts.length && here.length > 0 && <Panel title="All in order" icon={Sparkles}><p className={styles.quiet}>No low bitrates, nothing missing, nothing cut off.</p></Panel>}
          <div className={styles.dials}>
          {!phone && device}
          <Panel title="Quality" icon={Gauge} id="quality">
            <ul className={styles.tiers}>
              {tiers.filter((x) => x.of.length).map(({ t, of }) => (
                <li key={t}><button type="button" onClick={() => browse({ tier: t })}><span>{TIER_LABEL[t]}</span><strong>{of.length}</strong><span className={styles.leds} data-tier={t}><span style={{ clipPath: `inset(0 ${(100 - (of.length / most) * 100).toFixed(1)}% 0 0)` }} /></span></button></li>
              ))}
            </ul>
            <p className={styles.quiet}>Each album is judged by its worst track.</p>
          </Panel>
          {here.length > 0 && (looking || unlisted.length > 0) && (
            <Panel title="Is anything missing?" icon={ListMusic} id="published">
              {looking
                ? (
                  <div className={styles.progress} role="status">
                    <Leds part={looking.done / looking.total} />
                    <p><span>{looking.done} of {plural(looking.total, 'album')} checked</span> <button type="button" className={styles.link} onClick={stopLooking}>Stop</button></p>
                    <p className={styles.quiet}>{looking.busy ? `Deezer is busy. Asking again about ${looking.name}…` : `Asking Deezer about ${looking.name}…`}</p>
                  </div>
                )
                : <button type="button" className={styles.small} onClick={() => void lookUp(unlisted)}>Check {plural(unlisted.length, 'album')}</button>}
              {!looking && <p className={styles.quiet}>Looks up each album on Deezer and compares the track lists. That’s how a missing last track shows up. It’s free, and uses no tokens.</p>}
            </Panel>
          )}
          {phone && device}
          </div>
      </div>
    </>
  )
}

/** In a shop or on the way: is it on the player, and how good is it? */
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

const EMPTY_CRATE = [['Tessera', 'Fold'], ['Paper Harbour', 'Breakwater'], ['Cold Orchard', 'Windfall'], ['Vera Lund', 'Attic Songs'], ['Ilse Korrin', 'Glasshouse'], ['Marlow Vane', 'Tin Parade'], ['The Quiet Ferries', 'Low Water']]
/** Nothing read yet. */
function Start({ phone }: { phone: boolean }) {
  const { show, sync, syncNow, settings, online } = useNotes()
  const linked = connected(settings) || sync.state !== 'off'
  const fetching = online && linked && (sync.state === 'busy' || sync.state === 'off')
  const lost = linked && (!online || sync.state === 'failed')
  const demo = <button type="button" className={styles.plain} onClick={() => show('demo')}><Disc3 size={18} aria-hidden /> Look at the demo first</button>
  return (
    <section className={styles.start}>
      <div className={stage.stage} aria-hidden="true" style={{ '--size': '210px' } as React.CSSProperties}><div className={stage.floor}>{EMPTY_CRATE.map(([artist, title], i) => <div key={title} className={stage.card} style={stand(i - 3, 210)}><span className={styles.sleeve}><DrawnSleeve artist={artist} title={title} /></span></div>)}</div></div>
      {fetching ? <><h1>Getting your albums from Notion…</h1><p role="status">The first time takes a little while.</p></> : phone ? <>
        <h1>{lost ? 'Notion can’t be reached just now.' : linked ? 'Nothing in Notion yet.' : 'Your player, on your phone.'}</h1>
        <p>{lost ? 'Your albums show up here as soon as it can.' : linked ? 'Open Liner Notes on the computer and read the player there. What it finds shows up here.' : 'The player is read on your computer. Connect Notion here, and the same albums and to-do list show up on this phone.'}</p>
        <div className={styles.actions}>{!linked ? <a className={styles.main} href="#/settings">Connect Notion</a> : lost && online && <button type="button" className={styles.main} onClick={() => void syncNow()}>Try again</button>}{demo}</div>
      </> : <>
      <h1>Connect the player and let me read it.</h1>
      <p>Plug it in and choose its drive, usually F:. In a few minutes you’ll see every album, how good each copy is, and what’s missing or cut off. Nothing on the player is changed and nothing is uploaded.</p>
      <div className={styles.actions}><ReadButton />{demo}</div>
      <p className={styles.quiet}>This works in Chrome or Edge on the computer the player is plugged into. {!linked && <>On your phone, <a href="#/settings">connect Notion</a> and the same list appears there.</>}</p>
      </>}
    </section>
  )
}
