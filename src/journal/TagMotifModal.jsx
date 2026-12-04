import { useMemo, useRef, useState } from 'react'
import Modal from './Modal.jsx'
import { formatMedium } from './dates.js'
import { snippet } from './search.js'
import { getClient } from './store.js'
import { motifMatches, resolveTagName, cleanTagName, planTagging, planUntagging, applyPlan, setLastTagging } from './bulkTag.js'
import { foldText } from '../shared/text'

// Review, then write: a recurring word becomes a tag on the delights the writer ticks
// (bulkTag.js). Nothing is written until the button that names the count is pressed, and
// the finished run can be undone, here or later from Rediscover (`undo` opens on it).
function Excerpt({ text, word }) {
  const parts = snippet(text, word, { radius: 50 })
  if (!parts) return null
  return <span className="tm-excerpt">{parts.map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>))}</span>
}

export default function TagMotifModal({ word, entries, undo = null, onClose, onWritten }) {
  const matches = useMemo(() => (undo ? [] : motifMatches(entries, word)), [entries, word, undo])
  const [name, setName] = useState(() => (undo ? undo.tag : resolveTagName(word, entries)))
  const tag = resolveTagName(name, entries)
  const already = (e) => (e.tags || []).some(t => foldText(t) === foldText(tag))
  const [unticked, setUnticked] = useState(() => new Set())
  const [phase, setPhase] = useState(undo ? 'undo' : 'review') // review | undo | running | done
  const [progress, setProgress] = useState(null)
  const [result, setResult] = useState(null) // { kind: 'added'|'removed', tag, done, skipped }
  const abort = useRef({ aborted: false })

  const chosen = matches.filter(e => !already(e) && !unticked.has(e.id))
  const undoList = useMemo(() => (undo ? planUntagging(entries, undo.tag, undo.ids) : []), [entries, undo])

  async function run(kind, plan, tagName) {
    abort.current = { aborted: false }
    setPhase('running')
    setProgress({ done: 0, total: plan.length })
    const r = await applyPlan(getClient(), plan, { onProgress: setProgress, signal: abort.current })
    if (kind === 'added') setLastTagging(r.done.length ? { tag: tagName, ids: r.done, at: new Date().toISOString() } : null)
    else setLastTagging(null)
    setResult({ kind, tag: tagName, ...r })
    setPhase('done')
    onWritten?.()
  }

  const add = () => run('added', planTagging(entries, tag, chosen.map(e => e.id)), tag)
  // Undo plans from a fresh read: the run just written has changed those delights, and each
  // undo write is checked against the copy it was planned from.
  async function takeBack(t, ids) {
    let fresh = entries
    try { fresh = await getClient().listEntries() } catch { /* offline: the outbox copy */ }
    return run('removed', planUntagging(fresh, t, ids), t)
  }
  const toggle = (id) => setUnticked(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  return (
    <Modal title={undo ? 'Undo a tagging' : `Tag “${word}”`} onClose={phase === 'running' ? () => { abort.current.aborted = true } : onClose} wide>
      {phase === 'review' && (
        <>
          <p className="tm-lede">“{word}” turns up in {matches.length} {matches.length === 1 ? 'delight' : 'delights'}. Tick the ones it belongs to; only their tags change, never the writing.</p>
          <label className="tm-name">
            <span className="field-label">tag</span>
            <input type="text" value={name} maxLength={100} onChange={e => setName(e.target.value)} aria-label="Tag name" />
          </label>
          {cleanTagName(name) !== tag && <p className="hint">Uses your existing tag “{tag}”.</p>}
          <ul className="tm-list">
            {matches.map(e => (
              <li key={e.id}>
                <label className={`tm-item${already(e) ? ' tm-has' : ''}`}>
                  <input type="checkbox" checked={!already(e) && !unticked.has(e.id)} disabled={already(e)} onChange={() => toggle(e.id)} />
                  <span className="tm-text">
                    <span className="tm-top"><span className="related-date">{formatMedium(e.date)}</span> <span className="tm-title">{e.title || 'untitled'}</span>{already(e) && <span className="tm-already"> · already tagged</span>}</span>
                    <Excerpt text={e.entry} word={word} />
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="btn-row">
            <button type="button" className="btn primary" disabled={!tag || !chosen.length} onClick={add}>
              Add #{tag || '…'} to {chosen.length} {chosen.length === 1 ? 'delight' : 'delights'}
            </button>
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          </div>
        </>
      )}

      {phase === 'undo' && (
        <>
          <p className="tm-lede">The last tagging added #{undo.tag} to {undo.ids.length} {undo.ids.length === 1 ? 'delight' : 'delights'}. {undoList.length === undo.ids.length ? 'All' : `${undoList.length}`} still carry it.</p>
          <ul className="tm-list">
            {undoList.map(({ entry: e }) => <li key={e.id} className="tm-item"><span className="related-date">{formatMedium(e.date)}</span> <span className="tm-title">{e.title || 'untitled'}</span></li>)}
          </ul>
          <div className="btn-row">
            <button type="button" className="btn primary" disabled={!undoList.length} onClick={() => takeBack(undo.tag, undo.ids)}>Take #{undo.tag} off {undoList.length} {undoList.length === 1 ? 'delight' : 'delights'}</button>
            <button type="button" className="btn-ghost" onClick={() => { setLastTagging(null); onClose() }}>Keep it, forget the undo</button>
          </div>
        </>
      )}

      {phase === 'running' && progress && (
        <div role="status" className="tm-progress">
          <p>Writing {progress.done} of {progress.total}… one at a time, so Notion keeps up.</p>
          <button type="button" className="btn-ghost" onClick={() => { abort.current.aborted = true }}>Stop after this one</button>
        </div>
      )}

      {phase === 'done' && result && (
        <div role="status" className="tm-result">
          <p>{result.kind === 'added' ? `Added #${result.tag} to` : `Took #${result.tag} off`} {result.done.length} {result.done.length === 1 ? 'delight' : 'delights'}.</p>
          {result.skipped.length > 0 && (
            <>
              <p>Left as they were:</p>
              <ul className="tm-list">{result.skipped.map(s => <li key={s.entry.id} className="tm-item"><span className="related-date">{formatMedium(s.entry.date)}</span> <span className="tm-title">{s.entry.title || 'untitled'}</span> — {s.reason}</li>)}</ul>
            </>
          )}
          <div className="btn-row">
            {result.kind === 'added' && result.done.length > 0 && <button type="button" className="btn" onClick={() => takeBack(result.tag, result.done)}>Undo</button>}
            <button type="button" className="btn primary" onClick={onClose}>Done</button>
          </div>
        </div>
      )}
    </Modal>
  )
}
