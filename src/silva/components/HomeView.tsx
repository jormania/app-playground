import { useMemo, useRef, useState } from 'react'
import { Button } from '../../ds'
import { readJson, writeJson } from '../../shared/storage'
import type { Thing } from '../lib/notion'
import type { Source } from '../lib/sources'
import type { SeenMap } from '../lib/seen'
import type { LinkPreview } from '../lib/linkPreviewCache'
import { ThingCard } from './ThingCard'
import { TodaysWalk } from './TodaysWalk'
import {
  collectionSentence, fromFurtherBack, isLinkThing, recurringDomains, type LibraryContext,
} from '../lib/library'
import styles from './HomeView.module.css'

const GUIDE_KEY = 'silva:home-guide-dismissed'
const NOTHING_SHOWN: string[] = []

export interface HomeViewProps {
  things: Thing[]
  sources: Source[]
  seen: SeenMap
  opened: SeenMap
  previews: Map<string, LinkPreview>
  vectorsById: Map<string, Float32Array>
  showWalk: boolean
  /** Waiting in the Nursery — a count only, as a way in. */
  nurseryCount: number
  renderPlate: (thing: Thing) => React.ReactNode
  onCapture: (text: string) => void
  onOpen: (id: string) => void
  onVisit: (id: string) => void
  onGo: (view: 'forest' | 'nursery' | 'forage') => void
  onBrowseDomain: (domain: string) => void
  onBrowseUnopened: () => void
  /** Things already on screen above Today (the provocation), left out of
   *  "From further back" so the same one is never offered twice. */
  alsoShown?: string[]
  /** A photo planted from Today — camera or gallery — straight into the
   *  Nursery, the same lane as the Nursery's own "Add a photo". */
  onPhoto?: (file: File) => void
  photoBusy?: boolean
}

/**
 * Where Silva opens. A place to put something down quickly, the day's walk,
 * and a few ways back into the collection — what you kept lately, links you
 * kept and never opened, one thing from further back, and the sites you keep
 * returning to.
 *
 * Every section is finite and every one is your own kept things; nothing
 * refreshes on your attention (the "further back" pick is seeded by the
 * date, like the walk). There are no counts of activity, no streaks and no
 * "you haven't visited in N days": SILVA.md's rule that seen history is
 * never a number holds here too. The one sentence of numbers describes the
 * collection, not you.
 */
export function HomeView({
  things, sources, seen, opened, previews, vectorsById, showWalk, nurseryCount, renderPlate,
  onCapture, onOpen, onVisit, onGo, onBrowseDomain, onBrowseUnopened, alsoShown = NOTHING_SHOWN,
  onPhoto, photoBusy = false,
}: HomeViewProps) {
  const [draft, setDraft] = useState('')
  const photoRef = useRef<HTMLInputElement>(null)
  const [guideDismissed, setGuideDismissed] = useState(() => readJson<boolean>(GUIDE_KEY, false))

  const sourceById = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources])
  const ctx: LibraryContext = useMemo(() => ({ sources: sourceById, previews, opened, seen }), [sourceById, previews, opened, seen])
  const kept = useMemo(
    () => things.filter((t) => t.state === 'Kept').sort((a, b) => (b.kept ?? '').localeCompare(a.kept ?? '')),
    [things],
  )
  const recent = kept.slice(0, 4)
  const unopenedAll = useMemo(() => kept.filter((t) => isLinkThing(t) && !opened[t.id]), [kept, opened])
  const recentIds = new Set(recent.map((t) => t.id))
  const unopened = unopenedAll.filter((t) => !recentIds.has(t.id)).slice(0, 3)
  const today = new Date().toLocaleDateString('en-CA')
  const further = useMemo(() => {
    // Chosen from what is not already on this page — the four kept lately
    // and whatever the provocation above is showing — rather than chosen
    // first and then hidden, which left the section empty on exactly the
    // days it collided.
    const onScreen = new Set([...kept.slice(0, 4).map((t) => t.id), ...alsoShown])
    return fromFurtherBack(kept.filter((t) => !onScreen.has(t.id)), ctx, today)
  }, [kept, ctx, today, alsoShown])
  const sites = useMemo(() => recurringDomains(kept, previews).slice(0, 6), [kept, previews])

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (!text) return
    onCapture(text)
    setDraft('')
  }

  function dismissGuide() {
    setGuideDismissed(true)
    writeJson(GUIDE_KEY, true)
  }

  const card = (thing: Thing, layout: 'card' | 'row' = 'row') => (
    <ThingCard
      key={thing.id}
      thing={thing}
      layout={layout}
      sourceTitle={thing.sourceId ? sourceById.get(thing.sourceId)?.title : undefined}
      opened={isLinkThing(thing) ? Boolean(opened[thing.id]) : undefined}
      onOpen={onOpen}
      onVisit={onVisit}
    />
  )

  return (
    <div className={styles.home}>
      <form className={styles.capture} onSubmit={submit}>
        <label className={styles.captureLabel} htmlFor="silva-quick-capture">Plant something</label>
        <div className={styles.captureRow}>
          <input
            id="silva-quick-capture"
            className={styles.captureInput}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="A link, a line, a thought"
            autoComplete="off"
            enterKeyHint="done"
          />
          <Button type="submit" size="sm" disabled={!draft.trim()}>Plant</Button>
          {onPhoto && (
            <>
              <Button type="button" size="sm" variant="outline" disabled={photoBusy} onClick={() => photoRef.current?.click()}>
                {photoBusy ? 'Adding…' : 'Photo'}
              </Button>
              <input
                ref={photoRef}
                type="file"
                accept="image/*"
                className={styles.fileInput}
                aria-label="Plant a photo"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) onPhoto(file)
                }}
              />
            </>
          )}
        </div>
        <p className={styles.captureHint}>
          It goes to the Nursery to wait for you.{' '}
          {nurseryCount > 0 && (
            <button type="button" className={styles.inlineLink} onClick={() => onGo('nursery')}>
              {nurseryCount === 1 ? 'One thing is waiting there' : `${nurseryCount} things are waiting there`}
            </button>
          )}
        </p>
      </form>

      {!guideDismissed && (
        <section className={styles.guide} aria-label="How Silva works">
          <p className={styles.guideTitle}>How Silva works</p>
          <ol className={styles.guideList}>
            <li><strong>Collect freely.</strong> Share a link or a passage to Silva, or plant it here. It lands in the Nursery.</li>
            <li><strong>Keep what deserves it.</strong> From the Nursery, keep or let go. Kept things live in the Forest.</li>
            <li><strong>Organise lightly.</strong> Browse the Forest by kind, site or tag. Clearings gather things that belong together, when you notice they do.</li>
            <li><strong>Rediscover.</strong> The walk below shows a few things you haven't looked at in a while. Forage finds things by meaning.</li>
            <li><strong>Connect deliberately.</strong> A path joins two things, with a sentence saying why.</li>
          </ol>
          <Button size="sm" variant="ghost" onClick={dismissGuide}>Got it</Button>
        </section>
      )}

      {kept.length === 0 ? (
        <section className={styles.empty}>
          <p className={styles.emptyTitle}>The forest is empty so far.</p>
          <p className={styles.emptyText}>
            Plant something above, or open the Nursery to bring in a Kobo export. Once a few things are kept,
            this page starts offering them back to you.
          </p>
        </section>
      ) : (
        <>
          {showWalk && <TodaysWalk things={things} seen={seen} renderThing={renderPlate} vectorsById={vectorsById} />}

          <Section title="Kept lately" action={{ label: 'The whole forest', onClick: () => onGo('forest') }}>
            <div className={styles.grid}>{recent.map((t) => card(t, 'card'))}</div>
          </Section>

          {unopened.length > 0 && (
            <Section
              title="Kept, not yet opened"
              note="Links you saved and haven't followed from Silva."
              action={unopenedAll.length > unopened.length ? { label: `All ${unopenedAll.length}`, onClick: onBrowseUnopened } : undefined}
            >
              <div className={styles.list}>{unopened.map((t) => card(t))}</div>
            </Section>
          )}

          {further && (
            <Section title="From further back" note="One thing you haven't looked at in a while. A different one tomorrow.">
              <div className={styles.list}>{card(further)}</div>
            </Section>
          )}

          {sites.length > 0 && (
            <Section title="Sites you return to">
              <div className={styles.sites}>
                {sites.map((site) => (
                  <button key={site.value} type="button" className={styles.site} onClick={() => onBrowseDomain(site.value)}>
                    {site.label}
                    <span className={styles.siteCount}>{site.count}</span>
                  </button>
                ))}
              </div>
            </Section>
          )}

          <p className={styles.sentence}>
            {collectionSentence(kept)}.{' '}
            <button type="button" className={styles.inlineLink} onClick={() => onGo('forage')}>Forage</button>
          </p>
        </>
      )}
    </div>
  )
}

function Section({ title, note, action, children }: {
  title: string
  note?: string
  action?: { label: string; onClick: () => void }
  children: React.ReactNode
}) {
  return (
    <section className={styles.section} aria-label={title}>
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>{title}</h2>
        {action && <button type="button" className={styles.inlineLink} onClick={action.onClick}>{action.label}</button>}
      </div>
      {note && <p className={styles.sectionNote}>{note}</p>}
      {children}
    </section>
  )
}
