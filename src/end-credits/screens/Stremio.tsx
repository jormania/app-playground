import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { RotateCw } from 'lucide-react'
import { Field } from '../../ds'
import { dayWords, plural } from '../../shared/words'
import { useDiary } from '../app/state'
import { FirstFew, Halves, More, PosterCard } from '../components/bits'
import { OpenStremio } from '../components/OpenStremio'
import { Poster } from '../components/Poster'
import { dayOf } from '../lib/days'
import { keyIn } from '../lib/stremio'
import { keyWords } from '../lib/names'
import { shelves, unnoted } from '../lib/shelf'
import type { Item } from '../lib/view'
import styles from '../styles'

export const PARTS = [{ id: 'half', name: 'Part way' }, { id: 'waits', name: 'Waiting' }, { id: 'unsaid', name: 'Not in your diary' }, { id: 'rest', name: 'The rest' }] as const
export type Part = (typeof PARTS)[number]['id']
export const asPart = (x: unknown): Part | null => PARTS.find((p) => p.id === x)?.id ?? null
const WORDS: Record<Part, [some: string, none: string]> = {
  half: ['What you stopped in the middle of. Say you’ve dropped one, and it leaves this list. Nothing changes at Stremio.', 'Nothing is part way.'],
  waits: ['In your library, and not begun.', 'Nothing in your library is waiting to be begun.'],
  unsaid: ['Stremio has these as watched, but not on which day, so the app doesn’t add them by itself. Open one to add it.', 'Everything Stremio has as watched is in your diary.'],
  rest: ['What else is in your library: watched, going on or dropped.', 'Nothing else is in your library.'],
}
/** What you have at Stremio just now, a part at a time. Only ever read. */
export function Stremio({ part, turn, open }: { part: Part | null; turn: (p: Part) => void; open: (id: string) => void }) {
  const { items, today, showing, show, linked, online, stremio: s, readStremioNow, lookAtStremio } = useDiary()
  useEffect(() => lookAtStremio(), [lookAtStremio])
  const of = useMemo(() => shelves(items), [items])
  const on = of.there.map((i) => i.t.stremio!.on).sort().at(-1)
  // Unless you chose one, the first with something in it.
  const at = part ?? PARTS.find((p) => of[p.id].length)?.id ?? 'half'
  const title = <h1 className={styles.title}>Stremio</h1>
  if (showing !== 'mine') return <>{title}<p className={styles.lead}>The demo has no Stremio. <button type="button" className={styles.link} onClick={() => show('mine')}>Show my diary</button></p></>
  if (!linked) return <>{title}<p className={styles.lead}>What Stremio says is kept in Notion with the rest. <a href="#/settings">Connect Notion first</a>.</p></>
  return (
    <>
      <div className={styles.head}>{title}{s.on && <button type="button" className={styles.small} disabled={s.busy || !online} onClick={() => void readStremioNow()}><RotateCw size={15} aria-hidden /> {s.busy ? 'Asking…' : 'Ask again'}</button>}</div>
      {s.on ? <p className={styles.quiet} role="status">{s.busy ? 'Asking Stremio…' : on ? `${plural(of.shelf.length, 'title')} in your library, as of ${dayWords(on, today)}.` : 'Connected.'}</p> : <Connect />}
      {s.on && s.error && <p className={styles.warn}>{s.error}</p>}
      {/* Another device may have read it, and that came with the diary. */}
      {of.there.length > 0 && <div className={styles.parts}>
        {!s.on && <p className={styles.quiet}>Until then, this is what another device read {on && dayWords(on, today)}.</p>}
        <Halves of={PARTS.map((p) => ({ id: p.id, name: of[p.id].length ? `${p.name} ${of[p.id].length}` : p.name }))} at={at} turn={turn} label="Which part" />
        <p className={styles.quiet}>{WORDS[at][of[at].length ? 0 : 1]}</p>
        {at === 'half' ? <PartWay of={of.half} open={open} /> : <FirstFew key={at} of={of[at]} first={12} what="titles">{(some) => <ul className={styles.posters}>{some.map((i) => (
          <li key={i.t.id} className={styles.withPlay}><PosterCard title={i.t} open={open} under={under[at](i, today)} part={i.t.stremio!.percent && i.t.stremio!.percent / 100} /><i><OpenStremio item={i} on /></i></li>
        ))}</ul>}</FirstFew>}
      </div>}
    </>
  )
}
const capital = (s: string) => s && s[0].toUpperCase() + s.slice(1)
const under: Record<Exclude<Part, 'half'>, (i: Item, today: string) => string> = {
  waits: (i, today) => (i.t.stremio!.added ? `Added ${dayWords(i.t.stremio!.added, today)}` : ''),
  unsaid: (i, today) => (i.viewings.length ? first(unnoted(i)) : i.t.stremio!.ticked ? plural(i.t.stremio!.ticked, 'episode') : i.t.stremio!.last ? capital(dayWords(dayOf(i.t.stremio!.last), today)) : 'Marked as watched'),
  rest: (i, today) => (i.state === 'dropped' ? 'Dropped' : i.last ? `Watched ${dayWords(i.last, today)}` : ''),
}
/** "S2 E3, S2 E5 and 4 more". */
const first = (keys: string[]) => (keys.length > 3 ? `${keys.slice(0, 2).map(keyWords).join(', ')} and ${keys.length - 2} more` : keys.map(keyWords).join(', '))

/** What you stopped in the middle of: how far, when, and what becomes of it now. */
function PartWay({ of, open }: { of: Item[]; open: (id: string) => void }) {
  const { today, say, toast } = useDiary()
  const drop = ({ t }: Item) => { say(t.id, { says: 'dropped' }); toast({ message: `${t.title} is dropped`, actionLabel: 'Undo', onAction: () => say(t.id, { says: t.mine.says }) }) }
  return (
    <FirstFew of={of} first={12} what="titles">{(some) => <ul className={styles.rows} data-two="">{some.map((i) => {
      const s = i.t.stremio!
      return (
        <li key={i.t.id} className={styles.row}>
          <button type="button" className={styles.rowMain} onClick={() => open(i.t.id)} data-title={i.t.id}>
            <Poster title={i.t} />
            <span><b>{i.t.title}</b><span>{s.at ? `${keyWords(s.at)}, ` : ''}{s.percent}% in</span><small>{s.last ? capital(dayWords(dayOf(s.last), today)) : ''}</small><span className={styles.far}><i style={{ width: `${s.percent}%` }} /></span></span>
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
