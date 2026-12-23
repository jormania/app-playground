import { Modal, SegmentedControl } from '../../ds'
import { DIFFICULTIES, DIFFICULTY_LABELS } from '../lib/difficulty'
import { useTheme } from '../lib/themeContext'
import { usage } from '../lib/usage'
import { lawBackup } from '../lib/backup'
import { lawCopy } from '../lib/copy'
import { NotionCopyPanel } from '../../shared/NotionCopyPanel'
import { useCopyView } from '../../shared/notionCopy'
import { ClaudePanel } from '../../shared/ClaudePanel'
import { BackupPanel } from '../../shared/BackupPanel'
import { SettingsLayout } from '../../shared/SettingsLayout'
import styles from './SettingsModal.module.css'

const THEMES = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]
const TIERS = DIFFICULTIES.map((value) => ({ value, label: DIFFICULTY_LABELS[value] }))
const TIER_HINTS = {
  standard: 'A fair spread of wrong answers.',
  complex: 'Every wrong answer comes from the same family of laws.',
  extreme: 'The nearest cousins of the right law, and the ones you tend to confuse.',
}

const backupSource = lawBackup.source()

// With the key every app here shares, today's scenario is written fresh.
export function SettingsModal({ open, onClose, difficulty, onDifficulty }) {
  const { pref, setPref } = useTheme()
  const inNotion = useCopyView(lawCopy).connected

  return (
    <Modal open={open} onClose={onClose} title="Settings">
      <SettingsLayout
        notion={<section className={styles.section}><NotionCopyPanel copy={lawCopy} /></section>}
        claude={(
          <section className={styles.section}>
            <h3 className={styles.heading}>Fresh scenarios</h3>
            <p className={styles.body}>
              With your own Anthropic API key, each day&rsquo;s scenario is newly written by Claude
              (Sonnet) when you open the app — a few seconds, about a cent, and only on days you
              play. Without one, the scenarios built into the app are used.
            </p>
            <ClaudePanel app="law-of-the-day" ledger={usage} switchable />
          </section>
        )}
        backup={(
          <section className={styles.section}>
            <BackupPanel source={backupSource} what="your season, record and streak" without="your keys" intro={inNotion ? 'Your season, record and streak, in one file to put somewhere safe. The copy in Notion is separate.' : undefined} />
          </section>
        )}
      >
        <section className={styles.section}>
          <h3 className={styles.heading}>Difficulty</h3>
          <SegmentedControl size="sm" label="Difficulty" options={TIERS} value={difficulty} onChange={onDifficulty} />
          <p className={styles.body}>{TIER_HINTS[difficulty]}</p>
        </section>
        <section className={styles.section}>
          <h3 className={styles.heading}>Theme</h3>
          <SegmentedControl size="sm" label="Theme" options={THEMES} value={pref} onChange={setPref} />
        </section>
      </SettingsLayout>
    </Modal>
  )
}
