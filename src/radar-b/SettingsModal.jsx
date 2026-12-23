import { NotionPanel } from '../shared/NotionPanel'
import { SettingsLayout } from '../shared/SettingsLayout'
import { Modal, SegmentedControl } from '../ds'
import { getToken, setToken, clearToken, isLive, radarDb, findingsDb, suggestedPage, testConnection } from './store.js'
import { useT, LANGS } from './i18n.js'
import { SharedSettings, Switch } from '../city/SharedSettings.jsx'

/** Settings in the order the three city apps share: what is one choice for all three, this app's own
 *  (what gets in, the language, Check), then Notion. */
/** A switch that also says how much it is hiding right now. */
function Toggle({ hint, count, countLabel, ...rest }) {
  return <Switch {...rest} hint={<>{hint}{count > 0 && <> · {countLabel}</>}</>} />
}

/** What "Test connection" found, one line per thing Radar-B reads. A failure
 *  names the resource and what to do about it; the optional sources (Radar,
 *  Suggested) failing doesn't make the app unusable, and the summary says so. */
const CHECK_ORDER = ['auth', 'radar', 'findings', 'suggested']

export function ConnectionReport({ status, t }) {
  return (
    <div className="diagReport">
      <ul className="diagList">
        {CHECK_ORDER.map((id) => status.checks.find((c) => c.resource === id)).filter(Boolean).map((c) => (
          <li key={c.resource} className={`diagRow ${c.ok === true ? 'ok' : c.ok === false ? 'fail' : 'na'}`}>
            <span className="diagMark" aria-hidden="true">{c.ok === true ? '✓' : c.ok === false ? '✕' : '–'}</span>
            <span>
              <strong>{t(`diag.${c.resource}`)}</strong>
              {' — '}
              {c.ok === true
                ? (c.resource === 'auth' ? (c.name ? t('diag.authOk', { name: c.name }) : t('diag.ok')) : c.empty ? t('diag.okEmpty') : t('diag.ok'))
                : t(`diag.kind.${c.kind}`, { resource: t(`diag.${c.resource}`) })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function SettingsModal({ prefs, onSet, onLang, linked, onCheck, onClose, onSaved, intake, onIntake, hiddenCounts = {} }) {
  const t = useT()

  const setIntake = (patch) => onIntake({ ...intake, ...patch })

  // Usable is enough to connect: the optional sources can fail and the app still reads the week.
  async function test({ token, radar, findings, suggested }) {
    const r = await testConnection(token, radar, findings, suggested)
    return {
      ok: r.usable,
      message: r.ok ? t('diag.allOk') : r.usable ? t('diag.partial') : t('diag.unusable'),
      details: <ConnectionReport status={r} t={t} />,
    }
  }

  function save({ token, radar, findings, suggested }) {
    setToken(token)
    radarDb.set(radar)
    findingsDb.set(findings)
    suggestedPage.set(suggested)
    onSaved()
  }

  return (
    <Modal open onClose={onClose} title={t('settings.title')}>
      <SettingsLayout
        notion={<>
          {/* ── Notion ───────────────────────────────────────────────── */}
          <h3 className="ct-section settingsSection">{t('settings.connection')}</h3>
          <NotionPanel
            untitled
            language={prefs.lang}
            guide="/radar-b-guide.html"
            without={t('settings.withoutNotion')}
            connected={isLive()}
            saved={{ token: getToken(), radar: isLive() ? radarDb.get() : '', findings: isLive() ? findingsDb.get() : '', suggested: isLive() ? suggestedPage.get() : '' }}
            links={[
              { key: 'radar', label: t('settings.radarDb'), hint: t('settings.radarDbHint'), optional: true },
              { key: 'findings', label: t('settings.findingsDb'), hint: t('settings.findingsDbHint'), optional: true },
              { key: 'suggested', label: t('settings.suggestedPage'), hint: t('settings.suggestedPageHint'), optional: true },
            ]}
            test={test}
            onSave={save}
            onDisconnect={() => { clearToken(); onSaved() }}
          />
        </>}
      >
        <SharedSettings theme={prefs.theme} swipe={prefs.swipe !== false} fullscreen={prefs.fullscreen === true} onSet={onSet} lang={prefs.lang} />

        {/* ── This app's own ──────────────────────────────────────────────── */}
        <h3 className="ct-section settingsSection">{t('settings.intake')}</h3>
        <p className="settingsIntro">
          {t('settings.intakeIntro')}
        </p>

        <Toggle
          label={t('settings.hideAttended')}
          hint={t('settings.hideAttendedHint')}
          count={hiddenCounts.hideAttended}
          countLabel={t('settings.hiddenNow', { n: hiddenCounts.hideAttended })}
          checked={intake.hideAttended}
          onChange={(v) => setIntake({ hideAttended: v })}
        />
        <Toggle
          label={t('settings.hideIdeas')}
          hint={t('settings.hideIdeasHint')}
          count={hiddenCounts.hideIdeas}
          countLabel={t('settings.hiddenNow', { n: hiddenCounts.hideIdeas })}
          checked={intake.hideIdeas}
          onChange={(v) => setIntake({ hideIdeas: v })}
        />
        <Toggle
          label={t('settings.hideNonEvents')}
          hint={t('settings.hideNonEventsHint')}
          count={hiddenCounts.hideNonEvents}
          countLabel={t('settings.hiddenNow', { n: hiddenCounts.hideNonEvents })}
          checked={intake.hideNonEvents}
          onChange={(v) => setIntake({ hideNonEvents: v })}
        />
        <Toggle
          label={t('settings.hideDismissed')}
          hint={t('settings.hideDismissedHint')}
          count={hiddenCounts.hideDismissed}
          countLabel={t('settings.hiddenNow', { n: hiddenCounts.hideDismissed })}
          checked={intake.hideDismissed}
          onChange={(v) => setIntake({ hideDismissed: v })}
        />

        <div className="field">
          <span>{t('settings.language')}</span>
          <SegmentedControl options={LANGS.map((l) => ({ value: l.id, label: l.label }))} value={prefs.lang} onChange={onLang} />
        </div>

        <h3 className="ct-section settingsSection">{t('settings.check')}</h3>
        <div className="checkRow">
          <p className="hint">{linked ? t('settings.checkOn') : t('settings.checkOff')}</p>
          <button type="button" className="ct-chip" onClick={onCheck}>{linked ? t('settings.checkEdit') : t('settings.checkSet')}</button>
        </div>
      </SettingsLayout>

    </Modal>
  )
}
