import { NotionPanel } from '../../shared/NotionPanel'
import { parseNotionId } from '../../shared/notionId'
import { useState } from 'react'
import { ClaudePanel } from '../../shared/ClaudePanel'
import { SettingsLayout } from '../../shared/SettingsLayout'
import { usage } from '../lib/usage'
import { Button, SegmentedControl, SettingsToggle, ConfirmModal } from '../../ds'
import { resetDemoThings, storeFor } from '../lib/store'
import { queuedCaptures } from '../lib/outbox'
import { SILVA_DATABASES, type SilvaConfig } from '../lib/settingsConfig'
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
 *  build plan deferred both; this is that session). The four databases are
 *  the owner's own (store.ts's DEFAULT_*_DATABASE_ID) unless all four are
 *  given here, which is how someone else walks their own forest. */
const LINKS = [
  { key: 'thingsDb', label: 'Things database', optional: true, hint: 'Only for a forest of your own: give all four, or none.' },
  { key: 'sourcesDb', label: 'Sources database', optional: true },
  { key: 'lociDb', label: 'Loci database', optional: true },
  { key: 'pathsDb', label: 'Paths database', optional: true },
]
const forestOf = (v: Record<string, string>) => {
  const id = (key: (typeof SILVA_DATABASES)[number]) => parseNotionId(v[key] ?? '') ?? ''
  return { thingsDb: id('thingsDb'), sourcesDb: id('sourcesDb'), lociDb: id('lociDb'), pathsDb: id('pathsDb') }
}
const NOT_ALL = 'Give all four databases, or leave all four empty.'
const halfGiven = (ids: ReturnType<typeof forestOf>) => { const n = SILVA_DATABASES.filter((k) => ids[k]).length; return n > 0 && n < 4 }

export function HearthView({ config, onChange, indexing = null, themeChoice, onThemeChange }: HearthViewProps) {
  const [confirmingReset, setConfirmingReset] = useState(false)

  const notion = (
    <section className={styles.section}>
      <h4 className={styles.sectionTitle}>Notion</h4>
      <NotionPanel
        untitled
        without="You are walking the demo forest."
        connected={Boolean(config.notionToken)}
        guide="/silva-guide.html"
        saved={{ token: config.notionToken, thingsDb: config.thingsDb, sourcesDb: config.sourcesDb, lociDb: config.lociDb, pathsDb: config.pathsDb }}
        links={LINKS}
        test={async (values) => {
          const ids = forestOf(values)
          if (halfGiven(ids)) return { ok: false, message: NOT_ALL }
          return storeFor({ notionToken: values.token, ...ids }).testConnection()
        }}
        onSave={async (values) => {
          const ids = forestOf(values)
          if (halfGiven(ids)) return NOT_ALL
          // What was kept offline has no forest written on it, so it is sent to its own before the forest changes.
          if (SILVA_DATABASES.some((k) => ids[k] !== config[k]) && (await queuedCaptures()).length) {
            return 'Something you kept offline hasn’t reached Notion yet. Open Silva online, let it send, then change the databases.'
          }
          onChange({ notionToken: values.token, ...ids })
        }}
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
