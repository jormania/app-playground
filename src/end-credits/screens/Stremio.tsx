import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { RotateCw } from 'lucide-react'
import { Field } from '../../ds'
import { FilterBar } from '../../shared/FilterBar'
import { dayWords, plural } from '../../shared/words'
import { keepFor, recall } from '../app/nav'
import { useDiary } from '../app/state'
import { FirstFew, Halves, More, PosterCard } from '../components/bits'
import { OpenStremio } from '../components/OpenStremio'
import { Poster } from '../components/Poster'
import { keyIn } from '../lib/stremio'
import { keyWords } from '../lib/names'
import { lastOn, partWay, shelves, upNext } from '../lib/shelf'
import { standing, type Item } from '../lib/view'
import styles from '../styles'

/** The sections Stremio has itself (the owner: "inherit from Stremio, don't try to be very inventive"). */
export const PARTS = [{ id: 'going', name: 'Continue watching' }, { id: 'watched', name: 'Watched' }, { id: 'unwatched', name: 'Not watched' }] as const
export type Part = (typeof PARTS)[number]['id']
export const asPart = (x: unknown): Part | null => PARTS.find((p) => p.id === x)?.id ?? null
const WORDS: Record<Part, [some: string, none: string]> = {
  going: ['As in Stremio, the latest first. Say you’ve dropped one, and it leaves this list. Nothing changes at Stremio.', 'You’re not in the middle of anything.'],
  watched: ['What you’ve watched there, in your library or not, the latest first.', 'Nothing watched yet.'],
  unwatched: ['In your library, and not watched yet.', 'You’ve watched everything in your library.'],
}
type Of = Item['t']['kind'] | ''
/** Films, series or both, in the words and the order of *Titles*. */
const KINDS: readonly { value: Of; label: string; none: string }[] = [{ value: '', label: 'Everything', none: '' }, { value: 'film', label: 'Films', none: 'No films here.' }, { value: 'series', label: 'Series', none: 'No series here.' }]
/** What you have at Stremio just now, a part at a time, all of it or only the films or the series. Only ever read. */
export function Stremio({ part, turn, open }: { part: Part | null; turn: (p: Part) => void; open: (id: string) => void }) {
  const { items, today, showing, show, linked, online, stremio: s, readStremioNow, lookAtStremio } = useDiary()
  useEffect(() => lookAtStremio(), [lookAtStremio])
  const of = useMemo(() => shelves(items), [items])
  // It stays as you go from part to part, and to a title and back.
  const [kind, setKindState] = useState<Of>(() => KINDS.find((k) => k.value === recall('kind'))?.value ?? '')
  const setKind = (k: Of) => { setKindState(k); keepFor('kind', k) }
  const only = (p: Part, k: Of = kind) => (k ? of[p].filter((i) => i.t.kind === k) : of[p])
  const on = of.there.map((i) => i.t.stremio!.on).sort().at(-1)
  // Unless you chose one, the first with something in it.
  const at = part ?? PARTS.find((p) => of[p.id].length)?.id ?? 'going'
  const shown = only(at)
  const title = <h1 className={styles.title}>Stremio</h1>
  if (showing !== 'mine') return <>{title}<p className={styles.lead}>The demo has no Stremio. <button type="button" className={styles.link} onClick={() => show('mine')}>Show my diary</button></p></>
  if (!linked) return <>{title}<p className={styles.lead}>What Stremio says is kept in Notion with the rest. <a href="#/settings">Connect Notion first</a>.</p></>
  return (
    <>
      <div className={styles.head}>{title}{s.on && <button type="button" className={styles.small} disabled={s.busy || !online} onClick={() => void readStremioNow()}><RotateCw size={15} aria-hidden /> Ask again</button>}</div>
      {s.on ? <p className={styles.quiet} role="status">{s.busy ? 'Asking Stremio…' : on ? `${plural(of.library.length, 'title')} in your library, as of ${dayWords(on, today)}.` : 'Connected.'}</p> : <Connect />}
      {s.on && s.error && <p className={styles.warn}>{s.error}</p>}
      {/* Another device may have read it, and that came with the diary. */}
      {of.there.length > 0 && <div className={styles.parts}>
        {!s.on && <p className={styles.quiet}>Until then, this is what another device read {on && dayWords(on, today)}.</p>}
        <Halves of={PARTS.map((p) => ({ id: p.id, name: [p.name, only(p.id).length || ''].join(' ').trim() }))} at={at} turn={turn} label="Which part" />
        {of[at].length > 0 && <FilterBar className={styles.filters} quick={{ label: 'What', value: kind, options: KINDS.map(({ value, label }) => ({ value, label, count: only(at, value).length })), set: (v) => setKind(v as Of) }} />}
        <p className={styles.quiet}>{shown.length ? WORDS[at][0] : of[at].length ? KINDS.find((k) => k.value === kind)!.none : WORDS[at][1]}</p>
        {at === 'going' ? <Going key={kind} of={shown} open={open} /> : <FirstFew key={`${at} ${kind}`} of={shown} first={12} what="titles">{(some) => <ul className={styles.posters}>{some.map((i) => (
          <li key={i.t.id} className={styles.withPlay}><PosterCard title={i.t} open={open} under={under(i, at, today)} /><i><OpenStremio item={i} on /></i></li>
        ))}</ul>}</FirstFew>}
      </div>}
    </>
  )
}
const capital = (s: string) => s && s[0].toUpperCase() + s.slice(1)
const when = (day: string | undefined, today: string) => (day ? capital(dayWords(day, today)) : '')
const under = (i: Item, at: Part, today: string) => (i.state === 'dropped' ? 'Dropped' : at === 'watched' ? when(lastOn(i), today) : i.t.stremio!.added ? `Added ${dayWords(i.t.stremio!.added, today)}` : '')

/** What you're in the middle of: where you are, when that was, and what becomes of it now. */
function Going({ of, open }: { of: Item[]; open: (id: string) => void }) {
  const { today, say, toast } = useDiary()
  const drop = ({ t }: Item) => { say(t.id, { says: 'dropped' }); toast({ message: `${t.title} is dropped`, actionLabel: 'Undo', onAction: () => say(t.id, { says: t.mine.says }) }) }
  return (
    <FirstFew of={of} first={12} what="titles">{(some) => <ul className={styles.rows} data-two="">{some.map((i) => {
      const [ep, far] = [upNext(i), partWay(i)]
      return (
        <li key={i.t.id} className={styles.row}>
          <button type="button" className={styles.rowMain} onClick={() => open(i.t.id)} data-title={i.t.id}>
            <Poster title={i.t} />
            <span><b>{i.t.title}</b><span>{far ? `${ep ? `${keyWords(ep)}, ` : ''}${far}% in` : ep ? `Next ${keyWords(ep)}` : i.t.kind === 'film' ? 'Only just begun' : standing(i)}</span><small>{when(lastOn(i), today)}</small>{far ? <span className={styles.far}><i style={{ width: `${far}%` }} /></span> : null}</span>
          </button>
          <div className={styles.rowActs}><OpenStremio item={i} on /><button type="button" className={styles.small} onClick={() => drop(i)}>I’ve dropped it</button></div>
        </li>
      )
    })}</ul>}</FirstFew>
  )
}

function Connect() {
  const { connectStremio, stremio: s, online } = useDiary()
  const [v, setV] = useState({ email: '', password: '', key: '' })
  const go = (by: Parameters<typeof connectStremio>[0]) => async (e: FormEvent) => { e.preventDefault(); await connectStremio(by); setV({ email: '', password: '', key: '' }) }
  const off = s.busy || !online
  return (
    <div className={styles.connect}>
      <p className={styles.lead}>See what’s in your library and where you stopped.</p>
      <p className={styles.lead}>From then on, this device asks Stremio each time you open the app, and adds what you’ve watched since.</p>
      <p className={styles.quiet}>The app only reads: it has no code that changes anything at Stremio. Stremio has no key for reading alone, though, so the one it gives opens your whole account. It stays on this device, and goes neither to Notion nor into a backup.</p>
      {s.error && <p className={styles.warn} role="alert">{s.error}</p>}
      <form onSubmit={go({ email: v.email, password: v.password })}>
        <Field label="Your Stremio email" type="email" autoComplete="username" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        <Field label="Password" type="password" autoComplete="current-password" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} hint="Sent once, straight to Stremio, and not kept." />
        <button type="submit" className={styles.main} disabled={off || !v.email.trim() || !v.password}>{s.busy ? 'Connecting…' : 'Connect'}</button>
      </form>
      <More words="If you sign in with Facebook or Apple">
        <form onSubmit={go({ key: keyIn(v.key) })}>
          <ol className={styles.says}><li>Open <a href="https://web.stremio.com" target="_blank" rel="noopener noreferrer">web.stremio.com</a> on a computer and sign in.</li><li>Press F12, open <b>Application</b>, then <b>Local storage</b>, and copy the value of <b>profile</b>.</li><li>Paste it here. The app takes only the key out of it.</li></ol>
          <Field label="Key or profile" type="password" autoComplete="off" value={v.key} onChange={(e) => setV({ ...v, key: e.target.value })} error={v.key && !keyIn(v.key) ? 'There’s no key in that.' : undefined} />
          <button type="submit" className={styles.plain} disabled={off || !keyIn(v.key)}>Connect with the key</button>
        </form>
      </More>
    </div>
  )
}
