import { BackupReminder } from '../shared/BackupReminder'
import { lawBackup } from './lib/backup'
import { lawCopy } from './lib/copy'
import { CopyNotice } from '../shared/NotionCopyPanel'
import { useCopyView, useNotionCopy } from '../shared/notionCopy'
import { useEffect, useRef, useState } from 'react'
import laws from './data/laws.json'
import { useClaudeKey } from '../shared/claudeKey'
import { getDailyStatus, recordAnswer, getTodayKey } from './lib/rotation'
import { buildOptions, gradeAnswer } from './lib/quiz'
import { generateFresh } from './lib/generate'
import {
  loadHistory, loadBestStreak, loadDifficulty, saveDifficulty, loadSeasonsCompleted,
  loadFreshContent, saveFreshContent, mayAskFresh, countFreshTry, clearFreshTries, loadSeason,
} from './lib/storage'
import { computeStats } from './lib/stats'
import { normalizeDifficulty, nextDifficulty } from './lib/difficulty'
import { IconGuide, IconRecord, IconSettings } from './components/icons'
import { ScenarioView } from './components/ScenarioView'
import { RevealView } from './components/RevealView'
import { LockedView } from './components/LockedView'
import { StatsModal } from './components/StatsModal'
import { SettingsModal } from './components/SettingsModal'
import { WritingView } from './components/WritingView'
import { Disclaimer } from './components/Disclaimer'
import styles from './App.module.css'

const backupSource = lawBackup.source()

export default function App() {
  useNotionCopy(lawCopy)
  const inNotion = useCopyView(lawCopy).connected
  const [status, setStatus] = useState(() => getDailyStatus(laws))
  const [difficulty, setDifficulty] = useState(() => normalizeDifficulty(loadDifficulty()))
  const [options, setOptions] = useState(() =>
    status.law ? buildOptions(status.law, laws, { difficulty, history: loadHistory() }) : []
  )
  const [reveal, setReveal] = useState(null)
  const [statsOpen, setStatsOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const apiKey = useClaudeKey('law-of-the-day')
  const keyWas = useRef(apiKey)
  useEffect(() => {
    if (keyWas.current === apiKey) return
    keyWas.current = apiKey
    clearFreshTries() // a new key deserves its own tries
  }, [apiKey])
  const history = loadHistory()
  const stats = computeStats(laws, history, loadSeasonsCompleted())
  const season = loadSeason()
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
  const bestStreak = loadBestStreak()

  // Today's scenario, written fresh by Claude when a key is set (lib/generate.js).
  // Kept for the day, so reopening the app shows the same text without a second
  // request. While it's being written the scenario's place shows WritingView;
  // on any failure, or with no key, the bundled text is used.
  const lawId = status.law?.id
  const todayKey = getTodayKey()
  const [fresh, setFresh] = useState(() => (lawId ? loadFreshContent(todayKey, lawId) : null))
  const [writing, setWriting] = useState(false)
  useEffect(() => {
    if (status.phase !== 'quiz' || reveal || !lawId || !apiKey || fresh || !mayAskFresh(todayKey)) return
    countFreshTry(todayKey)
    let cancelled = false
    const controller = new AbortController()
    // A request that hangs shouldn't hold the quiz hostage: after 45 s, the bundled text.
    const timer = setTimeout(() => controller.abort(), 45_000)
    setWriting(true)
    generateFresh(apiKey, status.law, laws, { signal: controller.signal }).then((content) => {
      clearTimeout(timer)
      if (cancelled) return
      if (content) {
        saveFreshContent(todayKey, lawId, content)
        setFresh(content)
      }
      setWriting(false)
    })
    return () => {
      cancelled = true
      clearTimeout(timer)
      controller.abort()
      setWriting(false)
    }
  }, [lawId, todayKey, status.phase, status.law, reveal, apiKey, fresh])

  const displayLaw = status.law && fresh
    ? { ...status.law, scenarioText: fresh.scenarioText, explanationText: fresh.explanationText }
    : status.law

  // Change the difficulty tier. If the user hasn't answered yet, rebuild today's
  // distractors at the new tier so the change takes effect immediately.
  function changeDifficulty(next) {
    setDifficulty(next)
    saveDifficulty(next)
    if (status.phase === 'quiz' && !reveal && status.law) {
      setOptions(buildOptions(status.law, laws, { difficulty: next, history: loadHistory() }))
    }
  }

  function handleAnswer(selectedId) {
    const correct = gradeAnswer(selectedId, status.law.id)
    const { streak } = recordAnswer(status.law.id, correct)
    setReveal({ correct, chosen: correct ? null : laws.find((l) => l.id === selectedId)?.lawTitle })
    setStatus((prev) => ({ ...prev, streak }))
  }

  function handleContinue() {
    window.scrollTo(0, 0)
    setStatus((prev) => ({ ...prev, phase: 'locked', lastResult: reveal }))
  }

  return (
    <div className={styles.shell}>
      <div className={styles.content}>
        <header className={styles.titleRow}>
          <div>
            <h1 className={styles.title}>Law of the Day</h1>
            <p className={styles.date}>{today}</p>
          </div>
          <div className={styles.tools}>
            <button
              type="button"
              className={styles.tool}
              aria-label="Open the guide"
              title="Guide"
              onClick={() => {
                // Plain new-tab open (no window-features string): passing 'noopener'
                // as features makes desktop browsers treat this as a *popup* and
                // silently block it, so the guide never opened on desktop. Sever
                // opener ourselves instead — same security intent, opens as a real tab.
                const w = window.open('/law-of-the-day-guide.html', '_blank')
                if (w) w.opener = null
              }}
            >
              <IconGuide />
            </button>
            <button type="button" className={styles.tool} aria-label="Your record" title="Record" onClick={() => setStatsOpen(true)}>
              <IconRecord />
            </button>
            <button type="button" className={styles.tool} aria-label="Settings" title="Settings" onClick={() => setSettingsOpen(true)}>
              <IconSettings />
            </button>
          </div>
        </header>
        <CopyNotice copy={lawCopy} />
        {status.phase === 'quiz' && !reveal && writing && <WritingView />}
        {status.phase === 'quiz' && !reveal && !writing && (
          <ScenarioView
            law={displayLaw}
            options={options}
            difficulty={difficulty}
            onCycleDifficulty={() => changeDifficulty(nextDifficulty(difficulty))}
            onAnswer={handleAnswer}
          />
        )}
        {status.phase === 'quiz' && reveal && (
          <RevealView law={displayLaw} laws={laws} correct={reveal.correct} chosen={reveal.chosen} onContinue={handleContinue} />
        )}
        {status.phase === 'locked' && (
          <LockedView
            law={displayLaw}
            laws={laws}
            history={history}
            lastResult={status.lastResult}
            streak={status.streak}
            seasonDay={season ? season.position + 1 : null}
            onOpenRecord={() => setStatsOpen(true)}
          />
        )}
        {status.phase === 'locked' && <BackupReminder app="law-of-the-day" source={backupSource} worth={!inNotion && Object.keys(history).length > 2} what="your season, record and streak" />}
        <Disclaimer />
      </div>
      <StatsModal
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        laws={laws}
        history={history}
        streak={status.streak}
        bestStreak={bestStreak}
        stats={stats}
      />
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        difficulty={difficulty}
        onDifficulty={changeDifficulty}
      />
    </div>
  )
}
