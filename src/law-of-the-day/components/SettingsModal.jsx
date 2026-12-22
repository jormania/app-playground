import { useEffect, useState } from 'react'
import { Modal, Field, Button, SegmentedControl } from '../../ds'
import { DIFFICULTIES, DIFFICULTY_LABELS } from '../lib/difficulty'
import { useTheme } from '../lib/themeContext'
import { testKey } from '../lib/generate'
import { usage } from '../lib/usage'
import { lawBackup } from '../lib/backup'
import { ApiSpend } from '../../shared/ApiSpend'
import { BackupPanel } from '../../shared/BackupPanel'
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

// The Anthropic key lets today's scenario be written fresh. It stays on this
// device; nothing is sent anywhere but Anthropic.
export function SettingsModal({ open, onClose, difficulty, onDifficulty, apiKey, onSaveKey }) {
  const { pref, setPref } = useTheme()
  const [draft, setDraft] = useState(apiKey)
  const [check, setCheck] = useState(null) // null | 'testing' | 'ok' | message
  useEffect(() => { if (open) { setDraft(apiKey); setCheck(null) } }, [open, apiKey])

  const dirty = draft.trim() !== apiKey
  async function test() {
    setCheck('testing')
    setCheck(await testKey(draft))
  }

  return (
    <Modal open={open} onClose={onClose} title="Settings">
      <section className={styles.section}>
        <h3 className={styles.heading}>Difficulty</h3>
        <SegmentedControl size="sm" label="Difficulty" options={TIERS} value={difficulty} onChange={onDifficulty} />
        <p className={styles.body}>{TIER_HINTS[difficulty]}</p>
      </section>
      <section className={styles.section}>
        <h3 className={styles.heading}>Theme</h3>
        <SegmentedControl size="sm" label="Theme" options={THEMES} value={pref} onChange={setPref} />
      </section>
      <section className={styles.section}>
        <h3 className={styles.heading}>Fresh scenarios</h3>
        <p className={styles.body}>
          With your own Anthropic API key, each day&rsquo;s scenario is newly written by Claude
          (Haiku) when you open the app — a few seconds, a fraction of a cent, and only on days
          you play. Without one, the scenarios built into the app are used.
        </p>
        <Field
          label="Anthropic API key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="sk-ant-…"
          value={draft}
          onChange={(e) => { setDraft(e.target.value); setCheck(null) }}
          hint="Kept on this device only. Create one at console.anthropic.com; a small monthly spend limit is a good idea."
        />
        <div className={styles.actions}>
          <Button disabled={!dirty} onClick={() => { onSaveKey(draft.trim()); onClose() }}>Save</Button>
          <Button variant="secondary" disabled={!draft.trim() || check === 'testing'} onClick={test}>
            {check === 'testing' ? 'Testing…' : 'Test the key'}
          </Button>
          {apiKey && (
            <Button variant="ghost" onClick={() => { onSaveKey(''); setDraft('') }}>Remove key</Button>
          )}
        </div>
        {check && check !== 'testing' && (
          <p role="status" className={check === 'ok' ? styles.ok : styles.problem}>
            {check === 'ok' ? 'The key works.' : check}
          </p>
        )}
      </section>
      {(apiKey || usage.usageMonths().length > 0) && (
        <section className={styles.section}><ApiSpend ledger={usage} hasKey={!!apiKey} /></section>
      )}
      <section className={styles.section}>
        <BackupPanel source={backupSource} what="your season, record and streak" without="your API key" />
      </section>
    </Modal>
  )
}
