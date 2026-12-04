import { useEffect, useMemo, useState } from 'react'
import { formatMedium, todayKey } from './dates.js'
import { getSeen } from './store.js'
import { chipToken } from './search.js'
import { echoesInSlices, describeReason } from './connections.js'
import { seeded, randomDelight, thisMonthBefore, forgotten, recentlyOpened, motifs, observations, span } from './rediscover.js'
import PhotoImg from './PhotoImg.jsx'
import TagMotifModal from './TagMotifModal.jsx'
import { getLastTagging } from './bulkTag.js'

// Ways back into older delights that don't depend on remembering what to search for.
// A commonplace book is reread, not only written; this page is for the rereading.
//
// Nothing here counts days, keeps a streak or ranks a period. Every section is a plain
// description of what is in the journal, every number says "how many", and every claim
// links to its evidence (a card opens the delight, a motif or an observation runs the
// search that shows it). All of it is computed on this device from the entries in
// memory; nothing is stored except the local "last opened" times (store.js).
//
// Echoes are the one costly part (pairs across the whole journal), so they are worked out
// in slices after the page has painted, and kept for as long as the entries don't change.
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const echoCache = new WeakMap() // index -> echoes

function Card({ entry, onOpen, onStale, long = false }) {
  return (
    <button type="button" className="rd-card" onClick={onOpen}>
      <span className="rd-date">{formatMedium(entry.date)}</span>
      <span className="rd-title">{entry.title || 'untitled'}</span>
      {entry.photo && long && <PhotoImg src={entry.photo.url} className="rd-photo" loading="lazy" onStale={onStale} />}
      {entry.entry && <span className="rd-text">{entry.entry}</span>}
    </button>
  )
}

function Section({ id, title, children, action }) {
  return (
    <section className="rd-section" aria-labelledby={`rd-h-${id}`}>
      <div className="rd-head">
        <h2 className="ev-label" id={`rd-h-${id}`}>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export default function RediscoverView({ entries, index, onOpen, onSearch, onStale, onWritten }) {
  const today = todayKey()
  // Today's picks are seeded by the date: they hold through the day. "Another" draws
  // freely and is not remembered.
  const [randomId, setRandomId] = useState(null)
  const daily = useMemo(() => randomDelight(entries, seeded(`random:${today}`)), [entries, today])
  const shown = (randomId && entries.find(e => e.id === randomId)) || daily
  // Read once per visit to this view: opening a delight from here updates it for next time.
  const seen = useMemo(() => getSeen(), [])

  const month = useMemo(() => thisMonthBefore(entries, today), [entries, today])
  const lost = useMemo(() => forgotten(entries, seen, { today }), [entries, seen, today])
  const recent = useMemo(() => recentlyOpened(entries, seen, 6), [entries, seen])
  const themes = useMemo(() => motifs(entries), [entries])
  const notes = useMemo(() => observations(entries, { today }), [entries, today])

  // Turning a recurring word into a tag (TagMotifModal): { word } or { undo }.
  const [tagging, setTagging] = useState(null)
  const [lastRun, setLastRun] = useState(() => getLastTagging())
  const [echoList, setEchoList] = useState(() => (index && echoCache.get(index)) || null)
  useEffect(() => {
    if (!index) return undefined
    const cached = echoCache.get(index)
    if (cached) { setEchoList(cached); return undefined }
    setEchoList(null)
    const signal = { aborted: false }
    // Start after the first paint, then work in slices (connections.js).
    const t = setTimeout(async () => {
      const found = await echoesInSlices(index, { signal })
      if (!found) return
      echoCache.set(index, found)
      setEchoList(found)
    }, 50)
    return () => { signal.aborted = true; clearTimeout(t) }
  }, [index])

  if (entries.length < 3) {
    return (
      <div className="rediscover">
        <p className="rd-empty">Rediscover grows with the journal. Once there are a handful of delights, this page will bring older ones back to you — at random, by season, and by what they have in common.</p>
      </div>
    )
  }

  const open = (list) => (e) => onOpen(e, list.map(x => x.id))
  const monthName = MONTH[Number(today.slice(5, 7)) - 1]

  return (
    <div className="rediscover">
      <p className="rd-intro">Older delights, brought back without needing to remember what to look for.</p>

      {shown && (
        <Section
          id="random"
          title="A delight at random"
          action={entries.length > 1 && (
            <button type="button" className="btn btn-sm" onClick={() => setRandomId(randomDelight(entries, Math.random, shown.id)?.id ?? null)}>Another</button>
          )}
        >
          <div className="rd-random"><Card entry={shown} long onOpen={() => onOpen(shown, [shown.id])} onStale={onStale} /></div>
        </Section>
      )}

      {month.length > 0 && (
        <Section id="month" title={`${monthName} in other years`}>
          <div className="rd-cards">{month.slice(0, 6).map(e => <Card key={e.id} entry={e} onOpen={() => open(month)(e)} />)}</div>
          {month.length > 6 && <p className="rd-quiet">and {month.length - 6} more from {monthName}s past</p>}
        </Section>
      )}

      {lost.length > 0 && (
        <Section id="forgotten" title="Not opened in a while">
          <div className="rd-cards">{lost.map(e => <Card key={e.id} entry={e} onOpen={() => open(lost)(e)} />)}</div>
        </Section>
      )}

      <Section id="echoes" title="Echoes">
        {echoList == null
          ? <p className="rd-quiet" role="status">Listening for echoes…</p>
          : echoList.length === 0
            ? <p className="rd-quiet">No echoes yet: pairs of delights far apart in time that share people, tags or words. They appear as the journal grows.</p>
            : echoList.map(p => (
                <div key={`${p.older.id}-${p.newer.id}`} className="rd-echo-wrap">
                  <div className="rd-echo">
                    <Card entry={p.older} onOpen={() => onOpen(p.older, [p.older.id, p.newer.id])} />
                    <span className="rd-echo-join" aria-hidden="true">~</span>
                    <Card entry={p.newer} onOpen={() => onOpen(p.newer, [p.older.id, p.newer.id])} />
                  </div>
                  <p className="rd-why">{p.reasons.map(describeReason).join(' · ')}</p>
                </div>
              ))}
      </Section>

      {themes.length > 0 && (
        <Section id="motifs" title="What keeps coming back">
          <div className="rd-motifs">
            {themes.map(m => {
              const chip = (
                <button
                  key={`${m.kind}-${m.label}`}
                  type="button"
                  className={`chip ${m.kind === 'tag' ? 'tag' : 'word'}`}
                  onClick={() => onSearch(m.kind === 'tag' ? chipToken('tags', m.label) : m.label)}
                  title={`${m.count} delights, ${span(m.first, m.last)}`}
                >
                  {m.kind === 'tag' ? `#${m.label}` : m.label} · {m.count}
                </button>
              )
              if (m.kind === 'tag') return chip
              return (
                <span key={`word-${m.label}`} className="rd-motif-pair">
                  {chip}
                  <button type="button" className="rd-tag-it" onClick={() => setTagging({ word: m.label })} aria-label={`Make “${m.label}” a tag`} title="Make it a tag…">+#</button>
                </span>
              )
            })}
          </div>
          <p className="rd-quiet">Your tags, and words that recur across different months. Tap one to read them together; <b>+#</b> makes a word a tag on the delights you choose.</p>
          {lastRun && (
            <p className="rd-quiet">
              Last tagging: #{lastRun.tag} on {lastRun.ids.length} {lastRun.ids.length === 1 ? 'delight' : 'delights'}.{' '}
              <button type="button" className="hint-btn" onClick={() => setTagging({ undo: lastRun })}>Undo…</button>
            </p>
          )}
        </Section>
      )}

      {tagging && (
        <TagMotifModal
          word={tagging.word}
          undo={tagging.undo || null}
          entries={entries}
          onWritten={() => { setLastRun(getLastTagging()); onWritten?.() }}
          onClose={() => { setTagging(null); setLastRun(getLastTagging()) }}
        />
      )}

      {notes.length > 0 && (
        <Section id="noticed" title="Noticed in the journal">
          <ul className="rd-obs">
            {notes.map(o => <li key={o.text}><button type="button" onClick={() => onSearch(o.query)}>{o.text}</button></li>)}
          </ul>
        </Section>
      )}

      {recent.length > 0 && (
        <Section id="recent" title="Recently opened here">
          <div className="rd-cards">{recent.map(e => <Card key={e.id} entry={e} onOpen={() => open(recent)(e)} />)}</div>
        </Section>
      )}
    </div>
  )
}
