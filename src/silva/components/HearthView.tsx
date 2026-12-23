import { NotionPanel } from '../../shared/NotionPanel'
import { useState } from 'react'
import { ClaudePanel } from '../../shared/ClaudePanel'
import { SettingsLayout } from '../../shared/SettingsLayout'
import { usage } from '../lib/usage'
import { Button, SegmentedControl, SettingsToggle, ConfirmModal } from '../../ds'
import { SilvaStore, resetDemoThings } from '../lib/store'
import type { SilvaConfig } from '../lib/settingsConfig'
import type { ThemeChoice } from '../lib/theme'
import styles from './HearthView.module.css'

export interface HearthViewProps {
  config: SilvaConfig
  onChange: (patch: Partial<SilvaConfig>) => void
  /** Live progress of the background embedding pass, or null when idle. */
  indexing?: { done: number; total: number; loadingModel: boolean } | null
  themeChoice: ThemeChoice
  onThemeChange: (choice: ThemeChoice) => void
}

/** Settings — where a Notion token and an Anthropic key live (SILVA.md's
 *  build plan deferred both; this is that session). Silva's four database
 *  ids are fixed to the owner's own live databases (see store.ts's
 *  DEFAULT_*_DATABASE_ID) — there's nothing else to configure per device. */
export function HearthView({ config, onChange, indexing = null, themeChoice, onThemeChange }: HearthViewProps) {
  const [confirmingReset, setConfirmingReset] = useState(false)

  const notion = (
    <section className={styles.section}>
      <h4 className={styles.sectionTitle}>Notion</h4>
      <NotionPanel
        untitled
        without="You are walking the demo forest."
        connected={Boolean(config.notionToken)}
        saved={{ token: config.notionToken }}
        links={[]}
        test={({ token }) => new SilvaStore(token).testConnection()}
        onSave={({ token }) => onChange({ notionToken: token })}
        onDisconnect={() => onChange({ notionToken: '' })}
      />
    </section>
  )

  return (
    <div className={styles.wrap}>
      <SettingsLayout
        connected={Boolean(config.notionToken)}
        notion={notion}
        claude={(
          <section className={styles.section}>
            <h4 className={styles.sectionTitle}>Claude</h4>
            <p className={styles.sectionHint}>
              Used for Tension — the one provocation that needs a real judgment call rather
              than a similarity score — and, if you turn it on below, for reading the words
              off a photographed page. Every other provocation works without this.
            </p>
            <ClaudePanel app="silva" ledger={usage} switchable />
            {/* A separate opt-in from merely having the key set — sending a
             *  photograph to a third party is a different privacy trade than
             *  sending text for Tension, and gets its own explicit consent
             *  rather than riding along on the key silently. */}
            <SettingsToggle
              label="Transcribe photographed pages automatically"
              hint="The moment you photograph a page, its text is pulled out and added as the thing's passage — nothing to type. Needs the key above; verbatim only, never a description of the photo."
              checked={config.autoTranscribe}
              onChange={(e) => onChange({ autoTranscribe: e.target.checked })}
            />
          </section>
        )}
        erase={<>
          {!config.notionToken && (
            <section className={styles.section}>
              <h4 className={styles.sectionTitle}>The demo forest</h4>
              <p className={styles.sectionHint}>
                With no token set you're walking a demo forest, kept on this device. Anything
                you add to it stays until you reset it here.
              </p>
              <Button size="sm" variant="danger" onClick={() => setConfirmingReset(true)}>
                Reset the demo forest
              </Button>
            </section>
          )}
        </>}
      >
        <section className={styles.section}>
          <h4 className={styles.sectionTitle}>Appearance</h4>
          <p className={styles.sectionHint}>
            A herbarium sheet by daylight, or the same cabinet at night. Follows your
            device unless you pick one.
          </p>
          <SegmentedControl
            value={themeChoice ?? 'system'}
            onChange={(v) => onThemeChange(v === 'system' ? null : (v as 'light' | 'dark'))}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Daylight' },
              { value: 'dark', label: 'Night' },
            ]}
          />
        </section>

        {/* Display toggles — nothing here changes what's kept, only what's
         *  shown. Everything defaults on; each toggle exists for someone who'd
         *  rather one specific piece stay out of the way, not because any of
         *  them are wrong at the sizes most forests start at. */}
        <section className={styles.section}>
          <h4 className={styles.sectionTitle}>What you see</h4>
          <SettingsToggle
            label="Show the walk"
            hint="A few kept things on Today, weighted toward what you haven't looked at in a while — the same ones all day. Off leaves the forest to be walked on your own."
            checked={config.showWalk}
            onChange={(e) => onChange({ showWalk: e.target.checked })}
          />
          <SettingsToggle
            label="Show the crossing"
            hint="Where every path you have walked crosses — the whole forest drawn at once, at the head of Paths, and the same small drawing on a thing's own plate under “Near this”. Off leaves the lists, and the form for walking a new path, untouched — only the drawings go."
            checked={config.showGraph}
            onChange={(e) => onChange({ showGraph: e.target.checked })}
          />
          <SettingsToggle
            label="Show the rootstock"
            hint="The crossing's twin, at the head of Roots — the same drawing, gathering what you've kept under the source each thing came from. Off leaves the list of sources and everything in them untouched."
            checked={config.showRootstock}
            onChange={(e) => onChange({ showRootstock: e.target.checked })}
          />
          <SettingsToggle
            label="Let Silva offer provocations"
            hint="Off means what's already the default state otherwise: silence. On, a provocation appears at most once a session, and only when something's actually changed."
            checked={config.provocationsEnabled}
            onChange={(e) => onChange({ provocationsEnabled: e.target.checked })}
          />
        </section>

        {/* The underground layer is the half of Silva that isn't a randomiser,
         *  so it gets its own section rather than living as a checkbox under
         *  "advanced" — but it stays opt-in, because turning it on downloads a
         *  ~25 MB model and doing that unasked on someone's phone data isn't
         *  this app's call to make. */}
        <section className={styles.section}>
          <h4 className={styles.sectionTitle}>The underground</h4>
          <p className={styles.sectionHint}>
            Lets Silva quietly notice which things grew near each other. This is what
            draws the oxblood threads through Paths, and what makes the provocations that
            aren't just a coin flip — near neighbours, a clearing forming, a tension.
            Runs entirely on this device; nothing is ever sent anywhere.
          </p>
          <SettingsToggle
            label="Let Silva notice things"
            hint="First time only: downloads a ~25 MB model, then works offline."
            checked={config.mycorrhizaEnabled}
            onChange={(e) => onChange({ mycorrhizaEnabled: e.target.checked })}
          />
          {indexing && (
            <p className={styles.status}>
              {indexing.loadingModel || indexing.done === 0
                ? 'Fetching the model — first time only…'
                : `Noticing… ${indexing.done} of ${indexing.total}.`}
            </p>
          )}
        </section>
      </SettingsLayout>


      <ConfirmModal
        isOpen={confirmingReset}
        title="Reset the demo forest"
        message="Everything you've added to the demo forest is dropped and the original specimens come back. Nothing in Notion is touched."
        confirmText="Reset"
        variant="danger"
        onCancel={() => setConfirmingReset(false)}
        onConfirm={() => {
          resetDemoThings()
          setConfirmingReset(false)
          window.location.reload()
        }}
      />
    </div>
  )
}
