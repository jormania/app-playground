import { useEffect, useMemo, useRef, useState } from 'react'
import type { Thing, ThingKind } from '../lib/notion'
import type { Source } from '../lib/sources'
import { embed } from '../lib/embeddings'
import { indexThings, indexSignature } from '../lib/indexer'
import { combineResults, filterByKind, filterBySource, type SearchResult } from '../lib/search'
import type { LinkPreview } from '../lib/linkPreviewCache'
import type { SeenMap } from '../lib/seen'
import { ThingCard } from './ThingCard'
import { isLinkThing, matchReason, matchedFields, previewFor, type LibraryContext } from '../lib/library'
import styles from './ForageView.module.css'

// Same order as notion.ts's ThingKind union — a fixed vocabulary, not
// derived from what's actually present, so a kind with zero things right
// now still shows as a filter (consistent, not a moving target).
const ALL_KINDS: ThingKind[] = ['Passage', 'Observation', 'Dialogue', 'Question', 'Image', 'Link', 'Fragment', 'Mine']

export interface ForageViewProps {
  things: Thing[]
  sources: Source[]
  /** Whatever App already has cached or indexed. Search starts from these
   *  rather than from an empty map, so with the indexer on it is ready the
   *  moment the view opens instead of re-walking the whole collection. */
  vectorsById: Map<string, Float32Array>
  /** Cached link previews, so a link is findable by its page's own words. */
  previews?: Map<string, LinkPreview>
  opened?: SeenMap
  /** Opens a result in the detail sheet. */
  onOpen?: (id: string) => void
  onVisit?: (id: string) => void
  /** Goes to the Forest, where everything is listed — offered when Forage
   *  has nothing to look for yet. */
  onBrowseAll?: () => void
}

type IndexPhase = 'loading-model' | 'indexing' | 'ready'

const NO_PREVIEWS = new Map<string, LinkPreview>()
const NO_OPENED: SeenMap = {}

/** Search — lexical and semantic matching in one box (SILVA.md "Views").
 *  Only starts loading the embedding model and indexing things the first
 *  time this view mounts (i.e. the first time Search is opened), not on
 *  every app load. Lexical results appear immediately; semantic results
 *  fill in once the model and index are ready. */
export function ForageView({ things, sources, vectorsById, previews = NO_PREVIEWS, opened = NO_OPENED, onOpen, onVisit, onBrowseAll }: ForageViewProps) {
  // Released things are out of scope entirely: SILVA.md's "compost, not debt"
  // means something you let go has left the collection, and a box that keeps
  // digging it back up is the opposite of that. They are neither indexed (so
  // nothing is spent embedding them) nor matched.
  const forageable = useMemo(() => things.filter((t) => t.state !== 'Released'), [things])
  const sourceById = useMemo(() => new Map(sources.map((s) => [s.id, { title: s.title, author: s.author }])), [sources])
  // Only sources actually in play — a book with nothing kept from it yet
  // shouldn't clutter a facet meant for narrowing what's here.
  const usedSourceIds = useMemo(() => new Set(forageable.map((t) => t.sourceId).filter((id): id is string => Boolean(id))), [forageable])
  const usedSources = useMemo(
    () => sources.filter((s) => usedSourceIds.has(s.id)).sort((a, b) => a.title.localeCompare(b.title)),
    [sources, usedSourceIds],
  )

  const [phase, setPhase] = useState<IndexPhase>('loading-model')
  const [progress, setProgress] = useState({ done: 0, total: forageable.length })
  const [vectors, setVectors] = useState<Map<string, Float32Array>>(vectorsById)
  const [query, setQuery] = useState('')
  const [kindFilter, setKindFilter] = useState<ThingKind | null>(null)
  const [sourceFilter, setSourceFilter] = useState<string | null>(null)
  const [queryVector, setQueryVector] = useState<Float32Array | null>(null)
  const [modelError, setModelError] = useState('')
  const cancelledRef = useRef(false)

  // Indexing now runs whenever the searchable set changes, not once per mount.
  // Mount-only meant anything captured or edited after Search was first opened
  // stayed unsearchable-by-meaning until the tab was reloaded. Everything
  // already indexed is a cache hit, so re-running is cheap: the pass costs one
  // embed per genuinely new or edited body (lib/indexer.ts).
  const signature = useMemo(() => indexSignature(forageable), [forageable])
  useEffect(() => {
    cancelledRef.current = false

    if (forageable.length === 0) {
      setPhase('ready')
      return
    }

    indexThings(forageable, {
      isCancelled: () => cancelledRef.current,
      onProgress: (p) => {
        if (cancelledRef.current) return
        setProgress({ done: p.done, total: p.total })
        if (p.done > 0) setPhase('indexing')
      },
    })
      .then((map) => {
        if (cancelledRef.current) return
        setVectors(map)
        setPhase('ready')
      })
      .catch((e: unknown) => {
        if (!cancelledRef.current) {
          setModelError((e as Error).message || 'Could not load the search model.')
        }
      })

    return () => {
      cancelledRef.current = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `signature` is the stable identity of `things` for indexing purposes
  }, [signature])

  // Debounced: embed the query itself once the index is ready, so semantic
  // results fill in without blocking lexical ones (which need no vector).
  useEffect(() => {
    setQueryVector(null)
    if (phase !== 'ready' || !query.trim()) return
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const vector = await embed(query.trim())
        if (!cancelled) setQueryVector(vector)
      } catch {
        // Semantic search just doesn't fill in this round — lexical results
        // still work, so this is never surfaced as an error.
      }
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query, phase])

  const faceted = filterBySource(filterByKind(forageable, kindFilter), sourceFilter)
  const results: SearchResult[] = query.trim()
    ? combineResults(query, faceted, queryVector, vectors, sourceById, (thing) => {
      const preview = previewFor(thing, previews)
      return [...(thing.tags ?? []), preview?.title ?? '', preview?.description ?? '', preview?.siteName ?? ''].join(' ')
    })
    : kindFilter || sourceFilter
      ? faceted.map((thing): SearchResult => ({ thing, matchType: 'lexical', score: 1 }))
      : []

  const sourceFilterName = sourceFilter ? sourceById.get(sourceFilter)?.title : null
  const ctx: LibraryContext = { sources: sourceById, previews, opened, seen: {} }

  /** Says where a match was found in words a person uses — "Found in your
   *  note", "Close in meaning" — instead of the old lexical/semantic badge,
   *  which described the machinery rather than the result. */
  function reasonFor(result: SearchResult): string | undefined {
    if (!query.trim()) return undefined
    const fields = result.matchType === 'semantic' ? [] : matchedFields(query, result.thing, ctx)
    const where = fields.length > 0 ? matchReason(fields) : ''
    if (result.matchType === 'semantic') return 'Close in meaning, though none of your words appear'
    if (result.matchType === 'both') return where ? `${where}, and close in meaning` : 'Close in meaning'
    return where || undefined
  }

  return (
    <div className={styles.wrap}>
      <input
        className={styles.input}
        type="text"
        aria-label="Forage for something by its words or by its meaning"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="I remember something about…"
        disabled={forageable.length === 0}
      />

      <div className={styles.kindFilters} role="group" aria-label="Filter by kind">
        <button
          type="button"
          className={styles.kindChip}
          data-active={kindFilter === null}
          aria-pressed={kindFilter === null}
          onClick={() => setKindFilter(null)}
        >
          All
        </button>
        {ALL_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            className={styles.kindChip}
            data-active={kindFilter === kind}
            aria-pressed={kindFilter === kind}
            onClick={() => setKindFilter(kindFilter === kind ? null : kind)}
          >
            {kind}
          </button>
        ))}
      </div>

      {/* A dropdown, not chips like Kind above — a forest can plausibly hold
          dozens of roots, where it holds exactly eight kinds. Only shown
          once there's a second source to actually narrow between. */}
      {usedSources.length > 1 && (
        <label className={styles.sourceFilter}>
          <span className={styles.srOnly}>Narrow to one root</span>
          <select
            className={styles.select}
            value={sourceFilter ?? ''}
            onChange={(e) => setSourceFilter(e.target.value || null)}
          >
            <option value="">Every root</option>
            {usedSources.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
        </label>
      )}

      {phase !== 'ready' && (
        <p className={styles.status}>
          {progress.done === 0
            ? 'Loading the search model — first time only, about 25 MB…'
            : `Indexing ${progress.done} of ${progress.total}…`}
        </p>
      )}

      {modelError && (
        <p className={styles.error}>
          {modelError} Lexical search still works while this is unavailable.
        </p>
      )}

      {/* Forage lists nothing until it has something to look for — "All"
          and "Every root" mean no filter, not "show everything". Said
          plainly, because an empty page under a lit "All" chip reads as
          broken. Browsing everything is the Forest's job. */}
      {forageable.length > 0 && !query.trim() && !kindFilter && !sourceFilter && (
        <div className={styles.idle}>
          <p className={styles.idleText}>
            Type what you remember — a word, a name, a site, or roughly what it was about — and Forage finds it
            by its words or by its meaning. Or pick a kind{usedSources.length > 1 ? ' or a root' : ''} to list just those.
          </p>
          {onBrowseAll && (
            <button type="button" className={styles.idleLink} onClick={onBrowseAll}>
              To see everything, open the Forest
            </button>
          )}
        </div>
      )}

      {forageable.length === 0 && (
        <p className={styles.empty}>Nothing to forage yet. Things you plant and keep become searchable here.</p>
      )}

      {results.length === 0 && (query.trim() || kindFilter || sourceFilter) && (
        <p className={styles.empty}>
          {query.trim()
            ? `Nothing found for "${query.trim()}".`
            : kindFilter && sourceFilterName
              ? `Nothing here is a ${kindFilter} from ${sourceFilterName}.`
              : kindFilter
                ? `Nothing kept as ${kindFilter} yet.`
                : `Nothing here is from ${sourceFilterName} yet.`}
        </p>
      )}

      <ul className={styles.list}>
        {results.map((result) => {
          const source = result.thing.sourceId ? sourceById.get(result.thing.sourceId) : undefined
          return (
            <li key={result.thing.id} className={styles.row}>
              <ThingCard
                thing={result.thing}
                layout="row"
                sourceTitle={source?.title}
                highlight={query}
                preview={previewFor(result.thing, previews)}
                reason={reasonFor(result)}
                opened={isLinkThing(result.thing) ? Boolean(opened[result.thing.id]) : undefined}
                onOpen={(id) => onOpen?.(id)}
                onVisit={onVisit}
              />
              {result.thing.state !== 'Kept' && <p className={styles.meta}><span className={styles.state}>In the nursery</span></p>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
