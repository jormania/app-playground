import { NotionPanel } from '../../shared/NotionPanel'
import { useEffect, useRef, useState } from 'react'
import { ClaudePanel } from '../../shared/ClaudePanel'
import { usage } from '../lib/usage'
import { Check, ChevronRight, Loader2, RefreshCw } from 'lucide-react'
import { Button, SegmentedControl } from '../../ds'
import { NotionClient } from '../lib/notionClient.ts'
import { parseNotionId } from '../../shared/notionId.ts'
import { SettingsLayout } from '../../shared/SettingsLayout'
import WardrobeManager from './WardrobeManager.tsx'
import type { FitCheckConfig } from '../lib/config.ts'
import type { Wardrobe } from '../lib/wardrobes.ts'
import type { Garment } from '../lib/types.ts'

interface Props {
  config: FitCheckConfig
  onChange: (patch: Partial<FitCheckConfig>) => void
  wardrobes: Wardrobe[]
  garments: Garment[]
  wardrobeBusy: boolean
  wardrobeProgress: string
  onCreateWardrobe: (name: string, order: number) => Promise<void>
  onRenameWardrobe: (id: string, name: string) => Promise<void>
  onToggleWardrobe: (id: string, active: boolean) => Promise<void>
  onDeleteWardrobe: (wardrobe: Wardrobe) => Promise<void>
  demoMode: boolean
  syncing: boolean
  onSync: () => void
}

/**
 * The app's own sparkle, inline — same quadratic-curve geometry as
 * public/fit-check-logo.svg (each quadrant's control point sits at the centre,
 * which is what pinches the waist into the four-pointed star). Drawn here
 * rather than loaded as an <img> so it inherits `currentColor` and follows the
 * theme; at this size the tile's seigaiha background would be mud anyway.
 */
function SparkMark() {
  return (
    <svg
      className="fc-guide-link-mark"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path
        d="M0-100Q0 0 42 0Q0 0 0 100Q0 0-42 0Q0 0 0-100Z"
        transform="translate(9.5 13) scale(0.1)"
      />
      <path
        d="M0-100Q0 0 42 0Q0 0 0 100Q0 0-42 0Q0 0 0-100Z"
        transform="translate(18 6) scale(0.045)"
      />
    </svg>
  )
}

/**
 * Settings is Gabriel's screen, not Nora's — she should never need to open it.
 * Everything here is bring-your-own-key per repo convention: nothing ships in
 * the repo, and none of it leaves this device except as a per-request header.
 */
export default function Settings({
  config, onChange, wardrobes, garments, wardrobeBusy, wardrobeProgress,
  onCreateWardrobe, onRenameWardrobe, onToggleWardrobe, onDeleteWardrobe,
  demoMode, syncing, onSync,
}: Props) {

  // There is no Save button: App persists `config` on every change. That's the
  // right behaviour (nothing to lose, nothing to submit) but it's invisible, and
  // the first person to open this screen went looking for a button that was
  // never coming. So the save announces itself instead.
  //
  // Keyed off the config VALUE changing, not off a render count. A
  // "skip the first render" ref is the obvious version and it's wrong: React
  // StrictMode invokes effects twice on mount, so the second pass sees the ref
  // already flipped and flashes "Saved" before anything has been.
  //
  // Now that the credential fields commit on blur rather than per keystroke,
  // this also stops flashing erratically while someone is mid-paste into a
  // token field — it fires once, when the edit actually lands.
  const [justSaved, setJustSaved] = useState(false)
  const lastSeen = useRef(config)
  useEffect(() => {
    if (lastSeen.current === config) return
    lastSeen.current = config
    setJustSaved(true)
    const timer = setTimeout(() => setJustSaved(false), 1800)
    return () => clearTimeout(timer)
  }, [config])

  return (
    <>
      {/*
        The guide's only other link lives in the Notion section below — which is
        Gabriel's half of this screen, and buried in hint text. Nora installs
        this as a PWA and opens it from her home screen, so she never passes
        index.html's app card and would have no route to the guide at all.
        Settings is where people look for help, so it goes first, above the
        setup machinery, phrased for her rather than for whoever holds the
        Notion token.

        target="_blank" deliberately: the manifest scope is
        /fit-check-react.html, so the guide is OUT of scope. Navigating in place
        from a standalone PWA would drop her into a browser view with no
        reliable way back into the app.
      */}
      <a
        className="fc-guide-link"
        href="/fit-check-guide.html"
        target="_blank"
        rel="noopener noreferrer"
      >
        <SparkMark />
        <span className="fc-guide-link-text">
          <b>How Fit Check works</b>
          <span>A short guide — what everything does, in plain words.</span>
        </span>
        <ChevronRight size={18} aria-hidden="true" className="fc-guide-link-chevron" />
      </a>

      {/* Note first, pill second: the pill keeps its space when hidden (so
          nothing jumps as it fades), and putting it last means that reserved
          space sits at the right-hand edge instead of indenting the note. */}
      <p className="fc-autosave" role="status">
        <span>Everything here saves itself. There's no Save button.</span>
        <span
          className="fc-autosave-flash"
          data-visible={justSaved}
          aria-hidden={!justSaved}
        >
          <Check size={14} aria-hidden="true" /> Saved
        </span>
      </p>

      <SettingsLayout
        notion={(
          <section className="fc-settings-group">
            <h2>Notion</h2>
            <NotionPanel
              untitled
              template="https://app.notion.com/p/3b5d3e6d60db81c987d8fbbf162ed216"
              guide="/fit-check-guide.html"
              without="This is the demo wardrobe."
              connected={!demoMode}
              saved={{ token: config.notionToken, garments: config.garmentsDbId, wardrobes: config.wardrobesDbId, outfits: config.outfitsDbId }}
              links={[
                { key: 'garments', label: 'Garments database' },
                { key: 'wardrobes', label: 'Wardrobes database', optional: true, hint: "Without this, your wardrobes can't be saved or shared between devices." },
                { key: 'outfits', label: 'Outfits database', optional: true },
              ]}
              test={(v) => new NotionClient(v.token, { garments: parseNotionId(v.garments), outfits: parseNotionId(v.outfits), wardrobes: parseNotionId(v.wardrobes) }).testConnection()}
              onSave={(v) => onChange({ notionToken: v.token, garmentsDbId: parseNotionId(v.garments), outfitsDbId: parseNotionId(v.outfits), wardrobesDbId: parseNotionId(v.wardrobes) })}
              onDisconnect={() => onChange({ notionToken: '' })}
              actions={
                <Button variant="ghost" onClick={onSync} disabled={syncing} title="Edited something directly in Notion? This brings it in.">
                  {syncing
                    ? <><Loader2 size={16} className="fc-spin" aria-hidden="true" /> Syncing…</>
                    : <><RefreshCw size={16} aria-hidden="true" /> Sync now</>}
                </Button>
              }
            />
          </section>
        )}
        claude={(
          <section className="fc-settings-group">
            <h2>AI tagging</h2>
            <p className="fc-settings-hint">
              Used once per photo to suggest tags. Nothing else is sent. Without it, tags are added by hand.
            </p>
            <ClaudePanel app="fit-check" ledger={usage} switchable />
          </section>
        )}
      >
        <section className="fc-settings-group">
          <h2>Appearance</h2>
          <p className="fc-settings-hint">Follows your phone unless you pick one.</p>
          <SegmentedControl
            value={config.theme ?? 'system'}
            onChange={(v) => onChange({ theme: v === 'system' ? null : (v as 'light' | 'dark') })}
            options={[
              { value: 'system', label: 'Auto' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </section>

        <WardrobeManager
          wardrobes={wardrobes}
          garments={garments}
          busy={wardrobeBusy}
          progress={wardrobeProgress}
          onCreate={onCreateWardrobe}
          onRename={onRenameWardrobe}
          onToggleActive={onToggleWardrobe}
          onDelete={onDeleteWardrobe}
        />
      </SettingsLayout>

    </>
  )
}
