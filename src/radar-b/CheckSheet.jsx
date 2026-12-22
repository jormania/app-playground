import { useState } from 'react'
import { Sheet } from '../city/Sheet.jsx'
import { BY_HAND, getLink, looksLikeTask, setLink } from './run.js'
import { useT } from './i18n.js'

/** What Check needs once: the private link to your own Claude task. Until then, the way by hand. */
export function CheckSheet({ onClose, onSaved, lang }) {
  const t = useT()
  const [had] = useState(getLink)
  const [task, setTask] = useState(had?.task ?? '')
  const [token, setToken] = useState('')
  const bad = task.trim() && !looksLikeTask(task)
  const ready = task.trim() && !bad && (token.trim() || had)
  function save(e) {
    e.preventDefault()
    if (!ready) return
    setLink({ task, token: token.trim() || had.token })
    onSaved()
  }
  return (
    <Sheet title={t('check.title')} onClose={onClose} lang={lang} as="form" onSubmit={save}
      foot={(
        <>
          {had
            ? <button type="button" className="ct-btn" onClick={() => { setLink(null); onClose() }}>{t('check.forget')}</button>
            : <a className="ct-btn" href={BY_HAND} target="_blank" rel="noopener">{t('check.byHand')}</a>}
          <button type="submit" className="ct-btn ct-btn--main" disabled={!ready}>{t('check.save')}</button>
        </>
      )}>
      <p className="ct-body checkIntro">{t('check.intro')}</p>
      <ol className="checkSteps">
        <li><a href="https://claude.ai/code/routines" target="_blank" rel="noopener">claude.ai/code/routines</a>: {t('check.step1')}</li>
        <li>{t('check.step2')}</li>
        <li>{t('check.step3')}</li>
      </ol>
      <label className="ct-field"><span className="ct-label">{t('check.link')}</span>
        <input type="text" value={task} onChange={(e) => setTask(e.target.value)} placeholder="https://api.anthropic.com/…/fire" autoComplete="off" spellCheck="false" aria-invalid={bad || undefined} />
        {bad && <small className="ct-group__note checkBad">{t('check.badLink')}</small>}
      </label>
      <label className="ct-field"><span className="ct-label">{t('check.token')}</span>
        <input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder={had ? t('check.kept') : 'sk-ant-oat01-…'} autoComplete="off" />
        <small className="ct-group__note">{t('check.tokenNote')}</small>
      </label>
    </Sheet>
  )
}
