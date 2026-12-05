import { useEffect, useMemo, useRef, useState } from 'react'
import type { Thing } from '../lib/notion'
import type { Source } from '../lib/sources'
import { embed } from '../lib/embeddings'
import { indexThings, indexSignature } from '../lib/indexer'
import { combineResults, filterBySource, type SearchResult } from '../lib/search'
import type { LinkPreview } from '../lib/linkPreviewCache'
import type { SeenMap } from '../lib/seen'
import { ThingCard } from './ThingCard'
import { readJson } from '../../shared/storage'
import { KIND_GROUPS, isLinkThing, kindGroupOf, matchReason, matchedFields, previewFor, type KindGroup, type LibraryContext } from '../lib/library'
import { EmptyState, KindChips, Lede, SearchField, findingStyles as find, groupCounts, MODE_KEY } from './FindKit'
import styles from './ForageView.module.css'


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
  /** Words carried over from the Forest's search box. */
  initialQuery?: string
}

type IndexPhase = 'loading-model' | 'indexing' | 'ready'

const NO_PREVIEWS = new Map<string, LinkPreview>()
const NO_OPENED: SeenMap = {}

/** Search — lexical and semantic matching in one box (SILVA.md "Views").
 *  Only starts loading the embedding model and indexing things the first
 *  time this view mounts (i.e. the first time Search is opened), not on
 *  every app load. Lexical results appear immediately; semantic results
 *  fill in once the model and index are ready. */
export function ForageView({ things, sources, vectorsById, previews = NO_PREVIEWS, opened = NO_OPENED, onOpen, onVisit, onBrowseAll, initialQuery = '' }: ForageViewProps) {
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
  const [query, setQuery] = useState(initialQuery)
  const [group, setGroup] = useState<KindGroup>('all')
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

  // The Forest's layout, so a result looks the same whichever way you found it.
  const layout = readJson<string>(MODE_KEY, 'cards') === 'list' ? 'row' : 'card'
  const counts = useMemo(() => groupCounts(forageable), [forageable])
  const kindFilter = group !== 'all'
  const groupLabel = KIND_GROUPS.find((g) => g.value === group)?.label.toLowerCase() ?? ''
  const faceted = filterBySource(kindFilter ? forageable.filter((t) => kindGroupOf(t) === group) : forageable, sourceFilter)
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

  const q = query.trim()
  const looking = Boolean(q || kindFilter || sourceFilter)

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
      <Lede>What you half remember, found by meaning too.</Lede>
      <div className={find.searchRow}>
        <SearchField
          label="Forage for something by its words or by its meaning"
          placeholder="Search by meaning"
          value={query}
          onChange={setQuery}
          disabled={forageable.length === 0}
        />
      </div>

      <KindChips counts={counts} value={group} onChange={setGroup} />

      {/* A dropdown, not chips like Kind above — a forest can plausibly hold
          dozens of roots. Only shown once there's a second source to
          actually narrow between. */}
      {usedSources.length > 1 && (
        <label className={styles.sourceFilter}>
          <span className={find.visuallyHidden}>Narrow to one root</span>
          <select
            className={find.select}
            value={sourceFilter ?? ''}
            onChange={(e) => setSourceFilter(e.target.value || null)}
          >
            <option value="">Every root</option>
            {usedSources.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
        </label>
      )}

      {(phase !== 'ready' || (looking && results.length > 0)) && (
        <p className={find.status} aria-live="polite">
          {phase !== 'ready' && (
            <span>
              {progress.done === 0
                ? 'Loading the search model — first time only, about 25 MB…'
                : `Learning what things mean: ${progress.done} of ${progress.total}…`}
            </span>
          )}
          {phase === 'ready' && looking && results.length > 0 && <span>{results.length} found</span>}
          {looking && results.length > 0 && (
            <button type="button" className={find.textLink} onClick={() => { setQuery(''); setGroup('all'); setSourceFilter(null) }}>Clear</button>
          )}
        </p>
      )}

      {modelError && (
        <p className={find.error}>
          {modelError} Word matches still work while this is unavailable.
        </p>
      )}

      </div>

      {/* Forage lists nothing until it has something to look for — the
          Everything chip and "Every root" mean no filter, not "show
          everything". Said plainly, because an empty page under a lit chip
          reads as broken. Browsing everything is the Forest's job. */}
      {forageable.length > 0 && !looking && (
        <EmptyState
          title="What do you remember?"
          action={onBrowseAll ? { label: 'To see everything, open the Forest', onClick: onBrowseAll } : undefined}
        >
          Type a word, a name, a site, or roughly what it was about. Forage finds it by its words or by its
          meaning. Or pick a kind{usedSources.length > 1 ? ' or a root' : ''} to list just those.
        </EmptyState>
      )}

      {forageable.length === 0 && (
        <EmptyState title="Nothing to forage yet.">Things you plant and keep become searchable here.</EmptyState>
      )}

      {results.length === 0 && looking && (
        <EmptyState
          title={q ? `Nothing found for “${q}”.` : 'Nothing here yet.'}
          action={onBrowseAll ? { label: 'Browse the Forest instead', onClick: onBrowseAll } : undefined}
        >
          {q
            ? phase === 'ready'
              ? 'Try other words, or describe it differently. Meaning matches need no exact words.'
              : 'Meaning matches arrive once the search model is ready; word matches are already in.'
            : kindFilter && sourceFilterName
              ? `No ${groupLabel} from ${sourceFilterName}.`
              : kindFilter
                ? `No ${groupLabel} kept yet.`
                : `Nothing here is from ${sourceFilterName} yet.`}
        </EmptyState>
      )}

      <div className={layout === 'card' ? find.grid : find.list}>
        {results.map((result) => {
          const source = result.thing.sourceId ? sourceById.get(result.thing.sourceId) : undefined
          return (
            <div key={result.thing.id} className={styles.row}>
              <ThingCard
                thing={result.thing}
                layout={layout}
                sourceTitle={source?.title}
                highlight={query}
                preview={previewFor(result.thing, previews)}
                reason={reasonFor(result)}
                opened={isLinkThing(result.thing) ? Boolean(opened[result.thing.id]) : undefined}
                onOpen={(id) => onOpen?.(id)}
                onVisit={onVisit}
              />
              {result.thing.state !== 'Kept' && <p className={styles.meta}><span className={styles.state}>In the nursery</span></p>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
