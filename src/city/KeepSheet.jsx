import { useState } from 'react'
import { FINDINGS_CATEGORIES } from '../shared/findings.js'
import { Sheet } from './Sheet.jsx'
import { KINDS } from './kinds.js'
import { words } from './words.js'

/**
 * What Radar-B and Marquee keep an event with: a draft of the Wanderlist row, to look over and
 * change before anything is written. The day first, since that is what you decide; `Going` is never
 * set here, because a known date is not a promise to be there.
 *
 * `draft` is the app's own (its `toDraft`). `plansOn(day)` names what is already planned that day.
 * `warning` is what the app knows about it being there already; `block` asks for a second yes.
 * `onKeep(draft)` writes it, and may throw: the sheet stays, with everything typed.
 */
export function KeepSheet({ draft: start, context, warning, block = false, plansOn, onKeep, onClose, lang }) {
  const t = words(lang)
  const [draft, setDraft] = useState(start)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState(null)
  const [twice, setTwice] = useState(false)
  const set = (name) => (e) => setDraft((d) => ({ ...d, [name]: e.target.value || (name === 'name' ? '' : null) }))
  const clash = draft.plannedDate ? plansOn?.(draft.plannedDate) ?? [] : []

  async function submit(e) {
    e.preventDefault()
    if (saving || !draft.name.trim() || (block && !twice)) return
    setSaving(true)
    setFailure(null)
    try {
      await onKeep(draft)
      onClose()
    } catch (err) {
      setFailure(err?.message || t('failed'))
      setSaving(false)
    }
  }
  const field = (name, props = {}, hint) => (
    <label className="ct-field">
      <span className="ct-label">{t(props.word ?? name)}</span>
      <input value={draft[name] ?? ''} onChange={set(name)} {...props} word={undefined} />
      {hint && <small className="ct-group__note">{hint}</small>}
    </label>
  )
  return (
    <Sheet
      title={t('keepTitle')} onClose={onClose} lang={lang} as="form" onSubmit={submit}
      foot={(
        <>
          <button type="button" className="ct-btn" onClick={onClose} disabled={saving}>{t('cancel')}</button>
          {block && !twice
            ? <button type="button" className="ct-btn ct-btn--care" onClick={() => setTwice(true)}>{t('keepTwice')}</button>
            : <button type="submit" className="ct-btn ct-btn--main" disabled={saving || !draft.name.trim()}>{saving ? t('saving') : t('keepIt')}</button>}
        </>
      )}
    >
      {context && <p className="ct-when">{context}</p>}
      {warning}
      {field('name', { required: true })}
      <div className="ct-field__pair">
        {field('plannedDate', { type: 'date', word: 'date' })}
        {field('plannedTime', { type: 'time', word: 'time' })}
      </div>
      {clash.length > 0 && <p className="ct-note">{t('clash', { list: clash.map((p) => `${p.time ? `${p.time} ` : ''}${p.name}`).join(', ') })}</p>}
      {field('place', {}, t('placeHint'))}
      <div className="ct-field__pair">
        <label className="ct-field">
          <span className="ct-label">{t('category')}</span>
          <select value={draft.category} onChange={set('category')}>
            {KINDS.filter((k) => FINDINGS_CATEGORIES.includes(k)).map((k) => <option key={k} value={k}>{t(k)}</option>)}
          </select>
        </label>
        <label className="ct-field">
          <span className="ct-label">{t('cost')}</span>
          <input type="number" inputMode="numeric" min="0" value={draft.cost ?? ''} onChange={(e) => setDraft((d) => ({ ...d, cost: e.target.value === '' ? null : Number(e.target.value) }))} />
        </label>
      </div>
      <label className="ct-field">
        <span className="ct-label">{t('description')}</span>
        <textarea rows={3} value={draft.description ?? ''} onChange={set('description')} />
      </label>
      {field('link', { type: 'url' })}
      {field('dateExpiring', { type: 'date', word: 'expires' }, t('expiresHint'))}
      <p className="ct-group__note">{t('keepNote')}</p>
      {failure && <p className="ct-note ct-note--care" role="alert">{failure}</p>}
    </Sheet>
  )
}
