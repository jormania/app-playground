import { useState } from 'react'
import { Button, TextAreaField, ConfirmModal } from '../../ds'
import type { Thing } from '../lib/notion'
import type { Locus } from '../lib/loci'
import type { Path } from '../lib/paths'
import { UndergroundGraph } from './UndergroundGraph'
import { ExpandableText } from './ExpandableText'
import { ThingCard } from './ThingCard'
import type { Source } from '../lib/sources'
import type { LinkPreview } from '../lib/linkPreviewCache'
import type { SeenMap } from '../lib/seen'
import { isLinkThing, previewFor } from '../lib/library'
import { formatShortDate } from '../lib/dates'
import styles from './PathsView.module.css'

export interface PathsViewProps {
  things: Thing[]
  loci: Locus[]
  paths: Path[]
  /** Cached/indexed embedding vectors, owned by App — the graph draws its
   *  mycorrhiza from these and never loads the model itself. */
  vectorsById: Map<string, Float32Array>
  onMake: (fromId: string, toId: string, why: string) => void
  onEditWhy: (pathId: string, why: string) => void
  onRemove: (pathId: string) => void
  /** Settings' "Show the graph" — on by default. Off leaves the path list,
   *  the make-a-path form and paths themselves untouched; only the
   *  whole-forest visualisation is hidden, for the density it can reach at
   *  real scale rather than because it's wrong at smaller ones. */
  showGraph?: boolean
  /** With these, each end of a path is the thing's own card — a link shows
   *  its site and image, a passage its root — and opens its detail. Without
   *  them, the plain text it always was. */
  sources?: Source[]
  previews?: Map<string, LinkPreview>
  opened?: SeenMap
  onOpen?: (id: string) => void
  onVisit?: (id: string) => void
}

/** Everything a path's two ends need to show as cards. */
interface EndContext {
  sourceTitle: (thing: Thing) => string | undefined
  previews: Map<string, LinkPreview>
  opened: SeenMap
  onOpen: (id: string) => void
  onVisit?: (id: string) => void
}

const NO_PREVIEWS = new Map<string, LinkPreview>()

function summarize(thing: Thing | undefined, max = 60): string {
  if (!thing) return '(no longer here)'
  return thing.body.length > max ? `${thing.body.slice(0, max)}…` : thing.body
}

// A path's From/To can be a full passage, not just a line — preview a
// reasonable chunk and let the reader expand rather than dumping the whole
// body into the list by default.
const CONNECTION_PREVIEW_LENGTH = 160

/** Paths — the connections you've made (SILVA.md calls this view "the
 *  Underground"). The graph (solid paths, faint unclickable mycorrhiza,
 *  clustered by locus) sits above the make/edit/remove tools.
 *
 *  ── On the name ─────────────────────────────────────────────────────────
 *  SILVA.md names this view "Underground", and in prose that is the better
 *  word — it is the layer beneath the forest floor, and it is where the
 *  oxblood mycorrhiza lives. But as a *navigation label* it sat one tab away
 *  from "Understory": same prefix, near-identical length, and at the tab
 *  bar's 9.5px small caps the two were genuinely hard to tell apart. So the
 *  view is labelled "Paths" — which is also exactly the Notion database it
 *  reads — and "underground" survives throughout the code and the guide as
 *  the name of the latent layer itself, which is the sense SILVA.md
 *  actually needs it for. */
export function PathsView({
  things,
  loci,
  paths,
  vectorsById,
  onMake,
  onEditWhy,
  onRemove,
  showGraph = true,
  sources = [],
  previews = NO_PREVIEWS,
  opened = {},
  onOpen,
  onVisit,
}: PathsViewProps) {
  const sourceById = new Map(sources.map((src) => [src.id, src.title]))
  const ends: EndContext | null = onOpen
    ? { sourceTitle: (t) => (t.sourceId ? sourceById.get(t.sourceId) : undefined), previews, opened, onOpen, onVisit }
    : null
  const [making, setMaking] = useState(false)
  const kept = things.filter((t) => t.state === 'Kept')
  // Kept-only, same as the graph above it (lib/graph.ts) — a released end
  // used to still render its full passage here while vanishing from the
  // graph's own node set, one view giving two different answers about
  // whether the same thing is still part of the collection.
  const byId = new Map(kept.map((t) => [t.id, t]))

  return (
    <div className={styles.wrap}>
      {showGraph && <UndergroundGraph things={things} loci={loci} paths={paths} vectorsById={vectorsById} />}

      {making ? (
        <MakeForm
          kept={kept}
          onCancel={() => setMaking(false)}
          onMake={(fromId, toId, why) => {
            onMake(fromId, toId, why)
            setMaking(false)
          }}
        />
      ) : (
        <div className={styles.intro}>
          <Button size="sm" onClick={() => setMaking(true)} disabled={kept.length < 2}>
            Walk a new path
          </Button>
        </div>
      )}

      {paths.length === 0 ? (
        <p className={styles.empty}>
          No paths yet. Walk one when you notice two kept things belong together — say
          why, and it stays as a record of your own thinking.
        </p>
      ) : (
        <ul className={styles.list}>
          {paths.map((path) => (
            <PathRow
              key={path.id}
              path={path}
              fromThing={path.fromId ? byId.get(path.fromId) : undefined}
              toThing={path.toId ? byId.get(path.toId) : undefined}
              onEditWhy={onEditWhy}
              onRemove={onRemove}
              ends={ends}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

function MakeForm({
  kept,
  onMake,
  onCancel,
}: {
  kept: Thing[]
  onMake: (fromId: string, toId: string, why: string) => void
  onCancel: () => void
}) {
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [why, setWhy] = useState('')

  const canMake = fromId && toId && fromId !== toId && why.trim().length > 0

  return (
    <div className={styles.form}>
      <div className={styles.pickRow}>
        <select className={styles.select} value={fromId} onChange={(e) => setFromId(e.target.value)}>
          <option value="">From…</option>
          {kept.map((t) => (
            <option key={t.id} value={t.id} disabled={t.id === toId}>{summarize(t, 40)}</option>
          ))}
        </select>
        <span className={styles.arrow}>→</span>
        <select className={styles.select} value={toId} onChange={(e) => setToId(e.target.value)}>
          <option value="">To…</option>
          {kept.map((t) => (
            <option key={t.id} value={t.id} disabled={t.id === fromId}>{summarize(t, 40)}</option>
          ))}
        </select>
      </div>
      <TextAreaField
        label="What did you see between them?"
        hint="Required — a path is a record of this, not just the connection itself."
        value={why}
        onChange={(e) => setWhy(e.target.value)}
        placeholder="Why these belong together"
        rows={3}
      />
      <div className={styles.actions}>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button disabled={!canMake} onClick={() => onMake(fromId, toId, why.trim())}>
          Walk this path
        </Button>
      </div>
    </div>
  )
}

function ConnectionEnd({ label, thing, ends }: { label: string; thing: Thing | undefined; ends: EndContext | null }) {
  const body = thing?.body ?? '(no longer here)'

  // The same card the Forest shows: a link reads as a link (site, image,
  // title) and a passage as a passage (kind, root), and a tap opens it.
  // Plain text gave the two ends of a path no shape at all — an article and
  // a quotation looked identical, and neither went anywhere.
  if (thing && ends) {
    return (
      <div className={styles.connectionCard}>
        <span className={styles.connectionLabel}>{label}</span>
        <ThingCard
          thing={thing}
          layout="row"
          sourceTitle={ends.sourceTitle(thing)}
          preview={previewFor(thing, ends.previews)}
          opened={isLinkThing(thing) ? Boolean(ends.opened[thing.id]) : undefined}
          onOpen={ends.onOpen}
          onVisit={ends.onVisit}
        />
      </div>
    )
  }

  return (
    <div className={styles.connectionEnd}>
      <span className={styles.connectionLabel}>{label}</span>
      <ExpandableText
        text={body}
        max={CONNECTION_PREVIEW_LENGTH}
        textClassName={styles.connectionBody}
        toggleClassName={styles.expandToggle}
      />
    </div>
  )
}

function PathRow({
  path,
  fromThing,
  toThing,
  onEditWhy,
  onRemove,
  ends,
}: {
  path: Path
  fromThing: Thing | undefined
  toThing: Thing | undefined
  ends: EndContext | null
  onEditWhy: (pathId: string, why: string) => void
  onRemove: (pathId: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [why, setWhy] = useState(path.why)
  const [confirmingRemove, setConfirmingRemove] = useState(false)

  return (
    <li className={styles.row}>
      <div className={styles.connection}>
        <ConnectionEnd label="From" thing={fromThing} ends={ends} />
        <ConnectionEnd label="To" thing={toThing} ends={ends} />
      </div>

      {editing ? (
        <div className={styles.editBlock}>
          <TextAreaField label="What did you see between them?" value={why} onChange={(e) => setWhy(e.target.value)} rows={3} />
          <div className={styles.actions}>
            <Button size="sm" variant="ghost" onClick={() => { setWhy(path.why); setEditing(false) }}>Cancel</Button>
            <Button
              size="sm"
              disabled={!why.trim()}
              onClick={() => { onEditWhy(path.id, why.trim()); setEditing(false) }}
            >
              Save
            </Button>
          </div>
        </div>
      ) : (
        <p className={styles.why}>{path.why}</p>
      )}

      <div className={styles.rowFooter}>
        <span className={styles.meta}>
          {/* "Accepted" was the Notion option's name, not something a reader
              would say: it means the pair was Silva's suggestion and you
              kept it. A path of your own needs no badge at all. */}
          {path.origin === 'Accepted' && <span className={styles.originBadge}>Silva's suggestion</span>}
          {path.made ? ` Made ${formatShortDate(path.made)}` : ''}
        </span>
        {!editing && (
          <div className={styles.rowActions}>
            <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Edit why</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmingRemove(true)}>Remove</Button>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={confirmingRemove}
        title="Remove this path"
        message="This removes the path only — the two things it connects are never affected."
        confirmText="Remove"
        variant="danger"
        onCancel={() => setConfirmingRemove(false)}
        onConfirm={() => { onRemove(path.id); setConfirmingRemove(false) }}
      />
    </li>
  )
}
