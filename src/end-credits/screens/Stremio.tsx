import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Field } from '../../ds'
import { dayWords, plural } from '../../shared/words'
import { useDiary } from '../app/state'
import { Back, FirstFew, More, Panel, PosterCard } from '../components/bits'
import { dayOf } from '../lib/days'
import { keyIn } from '../lib/stremio'
import { ticksOf } from '../lib/caught'
import { epKey, keyWords } from '../lib/names'
import type { Item } from '../lib/view'
import styles from '../styles'

/** What you have at Stremio just now. Only ever read. */
export function Stremio({ back, open }: { back: () => void; open: (id: string) => void }) {
  const { items, today, showing, show, linked, online, stremio: s, readStremioNow, lookAtStremio, forgetStremio, ask } = useDiary()
  const mine = showing === 'mine'
  useEffect(() => lookAtStremio(), [lookAtStremio])
  const there = useMemo(() => items.filter((i) => i.t.stremio), [items])
  const on = there.map((i) => i.t.stremio!.on).sort().at(-1)
  const by = (k: 'last' | 'added') => (a: Item, b: Item) => (b.t.stremio![k] ?? '').localeCompare(a.t.stremio![k] ?? '') || a.t.title.localeCompare(b.t.title)
  const half = there.filter((i) => i.t.stremio!.percent).sort(by('last'))
  const waits = there.filter((i) => !half.includes(i) && i.t.stremio!.library && i.state === 'waiting' && !i.t.stremio!.watched && !i.t.stremio!.ticked).sort(by('added'))
  /** Ticked there, and neither in the diary nor settled by you. */
  const unnoted = (i: Item): string[] => { const k = ticksOf(i.t.stremio!.ticks); if (!k) return []; const had = new Set([...i.seasons.flatMap((x) => x.cells.filter((c) => c.state !== 'missing').map((c) => c.key))]); return k.eps.map((e) => epKey(k.season, e)).filter((e) => !had.has(e)) }
  const unsaid = there.filter((i) => (!i.viewings.length ? !half.includes(i) && (i.t.stremio!.watched || i.t.stremio!.ticked) : unnoted(i).length)).sort(by('last'))
  const shelf = there.filter((i) => i.t.stremio!.library)
  const rest = shelf.filter((i) => ![half, waits, unsaid].some((l) => l.includes(i))).sort(by('added'))
  return (
    <>
      <Back onClick={back} />
      <h1 className={styles.title}>Your Stremio</h1>
      {!mine ? <p className={styles.lead}>The demo has no Stremio. <button type="button" className={styles.link} onClick={() => show('mine')}>Show my diary</button></p>
        : !linked ? <p className={styles.lead}>What Stremio says is kept in Notion with the rest. <a href="#/settings">Connect Notion first</a>.</p>
          : !s.on ? <Connect /> : <>
            <p className={styles.lead} role="status">{s.busy ? 'Asking Stremio…' : on ? `${plural(shelf.length, 'title')} in your library, as of ${dayWords(on, today)}.` : 'Connected.'}</p>
            {s.error && <p className={styles.warn}>{s.error}</p>}
            <div className={styles.actions}><button type="button" className={styles.main} disabled={s.busy || !online} onClick={() => void readStremioNow()}>{s.busy ? 'Asking…' : 'Ask again'}</button>
              <button type="button" className={styles.plain} onClick={async () => { if (await ask({ title: 'Disconnect Stremio?', message: 'This device forgets the key. What was read stays in your diary, and nothing changes at Stremio.', yes: 'Disconnect' })) forgetStremio() }}>Disconnect</button></div>
            {half.length > 0 && <Panel title="Part way" count={half.length}><Row open={open} of={half} under={(i) => [i.t.stremio!.at && keyWords(i.t.stremio!.at), `${i.t.stremio!.percent}%`, i.t.stremio!.last && dayWords(dayOf(i.t.stremio!.last), today)].filter(Boolean).join(', ')} /></Panel>}
            {waits.length > 0 && <Panel title="Waiting for you" count={waits.length}><Row open={open} of={waits} under={(i) => (i.t.stremio!.added ? `Added ${dayWords(i.t.stremio!.added, today)}` : '')} /></Panel>}
            {unsaid.length > 0 && <Panel title="Watched there, not in your diary" count={unsaid.length}><p className={styles.quiet}>Stremio has these as watched, but not on which day, so the app doesn’t add them by itself. Open one to add it.</p><Row open={open} of={unsaid} under={(i) => (i.viewings.length ? first(unnoted(i)) : i.t.stremio!.ticked ? plural(i.t.stremio!.ticked, 'episode') : i.t.stremio!.last ? dayWords(dayOf(i.t.stremio!.last), today) : 'Marked as watched')} /></Panel>}
            {rest.length > 0 && <Panel title="The rest of your library" count={rest.length}><Row open={open} of={rest} under={(i) => (i.last ? `Watched ${dayWords(i.last, today)}` : '')} /></Panel>}
          </>}
    </>
  )
}
/** "S2 E3, S2 E5 and 4 more". */
const first = (keys: string[]) => (keys.length > 3 ? `${keys.slice(0, 2).map(keyWords).join(', ')} and ${keys.length - 2} more` : keys.map(keyWords).join(', '))
const Row = ({ of, under, open }: { of: Item[]; under: (i: Item) => string; open: (id: string) => void }) => <FirstFew of={of} first={12} what="titles">{(some) => <ul className={styles.posters}>{some.map((i) => <li key={i.t.id}><PosterCard title={i.t} open={open} under={under(i)} part={i.t.stremio!.percent && i.t.stremio!.percent / 100} /></li>)}</ul>}</FirstFew>

function Connect() {
  const { connectStremio, stremio: s, online } = useDiary()
  const [v, setV] = useState({ email: '', password: '', key: '' })
  const go = (by: Parameters<typeof connectStremio>[0]) => async (e: FormEvent) => { e.preventDefault(); await connectStremio(by); setV({ email: '', password: '', key: '' }) }
  const off = s.busy || !online
  return (
    <div className={styles.connect}>
      <p className={styles.lead}>See what’s in your library and where you stopped. It also gives your diary its posters and running times.</p>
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
