import { useEffect, useMemo, useRef, useState } from 'react'
import type { Thing } from '../lib/notion'
import type { Source } from '../lib/sources'
import { embed } from '../lib/embeddings'
import { indexThings, indexSignature } from '../lib/indexer'
import { combineResults, filterBySource, type SearchResult } from '../lib/search'
import type { LinkPreview } from '../lib/linkPreviewCache'
import type { SeenMap } from '../lib/seen'
import { ThingCard } from './ThingCard'
import { isLinkThing, kindGroupOf, matchReason, matchedFields, previewFor, titleOf, type KindGroup, type LibraryContext } from '../lib/library'
import { EmptyState, KindChips, Lede, SearchField, findingStyles as find, groupCounts } from './FindKit'
import { nearTo, nearness, splitByWords, startingPoints } from '../lib/forage'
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
  /** The ids followed by "More like this", oldest first. The last is the
   *  question now; earlier ones are the way back. Ids, not things, so an
   *  edit shows and a thing released meanwhile drops out of the trail. */
  const [trailIds, setTrailIds] = useState<string[]>([])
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

  const kindFilter = group !== 'all'
  const q = query.trim()
  const byId = useMemo(() => new Map(forageable.map((t) => [t.id, t])), [forageable])
  const trail = trailIds.map((id) => byId.get(id)).filter((t): t is Thing => Boolean(t))
  const origin = trail.length > 0 ? trail[trail.length - 1] : null

  // Matched across every kind first, so the kind chips can count what was
  // found (a refine step says how much each kind would leave), then cut.
  const rooted = filterBySource(forageable, sourceFilter)
  const unrefined: SearchResult[] = origin
    ? nearTo(origin, rooted, vectors)
    : q
      ? combineResults(query, rooted, queryVector, vectors, sourceById, (thing) => {
        const preview = previewFor(thing, previews)
        return [...(thing.tags ?? []), preview?.title ?? '', preview?.description ?? '', preview?.siteName ?? ''].join(' ')
      })
      : []
  const counts = groupCounts(unrefined.map((r) => r.thing))
  const refined = kindFilter ? unrefined.filter((r) => kindGroupOf(r.thing) === group) : unrefined
  const { withWords, byMeaning } = splitByWords(origin ? [] : refined)
  const near = origin ? refined : []
  const found = refined.length

  const keptThings = useMemo(() => forageable.filter((t) => t.state === 'Kept'), [forageable])
  const today = new Date().toLocaleDateString('en-CA')
  const starts = useMemo(() => startingPoints(keptThings, vectors, today), [keptThings, vectors, today])

  const ctx: LibraryContext = { sources: sourceById, previews, opened, seen: {} }
  const titleFor = (thing: Thing) => titleOf(thing, previewFor(thing, previews))

  /** Where a word match was found, in words a person uses. */
  function whereFound(result: SearchResult): string | undefined {
    const fields = matchedFields(query, result.thing, ctx)
    const where = fields.length > 0 ? matchReason(fields) : ''
    if (result.matchType === 'both') return where ? `${where}, and close in meaning` : 'Close in meaning too'
    return where || undefined
  }

  function typeQuery(next: string) {
    setQuery(next)
    if (trailIds.length) setTrailIds([])
  }
  function follow(thing: Thing) {
    setTrailIds((prev) => [...prev, thing.id])
    setQuery('')
    window.scrollTo?.({ top: 0 })
  }
  function clearAll() {
    setQuery('')
    setTrailIds([])
    setGroup('all')
    setSourceFilter(null)
  }

  const looking = Boolean(q || origin)
  const canFollow = (thing: Thing) => vectors.has(thing.id)

  function renderResult(result: SearchResult, reason?: string) {
    const thing = result.thing
    const source = thing.sourceId ? sourceById.get(thing.sourceId) : undefined
    return (
      <li key={thing.id} className={styles.row}>
        <ThingCard
          thing={thing}
          layout="row"
          sourceTitle={source?.title}
          highlight={origin ? '' : query}
          preview={previewFor(thing, previews)}
          reason={reason}
          opened={isLinkThing(thing) ? Boolean(opened[thing.id]) : undefined}
          onOpen={(id) => onOpen?.(id)}
          onVisit={onVisit}
        />
        <p className={styles.meta}>
          {thing.state !== 'Kept' && <span className={styles.state}>In the nursery</span>}
          {canFollow(thing) && (
            <button type="button" className={find.textLink} onClick={() => follow(thing)}>
              More like this
            </button>
          )}
        </p>
      </li>
    )
  }

  function renderSection(title: string, results: SearchResult[], reasonOf: (r: SearchResult) => string | undefined, note?: string) {
    if (results.length === 0) return null
    return (
      <section className={styles.section} aria-label={title}>
        <h2 className={styles.sectionHead}>
          {title} <span className={find.count}>{results.length}</span>
        </h2>
        {note && <p className={styles.sectionNote}>{note}</p>}
        <ul className={styles.results}>
          {results.map((r) => renderResult(r, reasonOf(r)))}
        </ul>
      </section>
    )
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        {/* Forage answers "where was that?" and "what else is like it?":
            a question first, then what is near it, then a thread to follow.
            The Forest is where the whole collection is listed. */}
        <Lede>Describe what you half remember. Forage looks for your words, and for things that mean something close.</Lede>
        <div className={find.searchRow}>
          <SearchField
            label="Forage for something by its words or by its meaning"
            placeholder="I remember something about…"
            value={query}
            onChange={typeQuery}
            disabled={forageable.length === 0}
          />
        </div>

        {origin && (
          <div className={styles.thread} aria-label="Following a thread">
            <p className={styles.threadLabel}>Near</p>
            <p className={styles.threadTitle}>{titleFor(origin)}</p>
            <p className={find.status}>
              {trail.length > 1 && (
                <button type="button" className={find.textLink} onClick={() => setTrailIds(trail.slice(0, -1).map((t) => t.id))}>
                  Back to {shorten(titleFor(trail[trail.length - 2]), 40)}
                </button>
              )}
              <button type="button" className={find.textLink} onClick={() => onOpen?.(origin.id)}>Open it</button>
              <button type="button" className={find.textLink} onClick={() => setTrailIds([])}>End the thread</button>
            </p>
          </div>
        )}

        {/* Refining is a second step here, after there is something to
            refine: listing a kind with no question is the Forest's job. */}
        {looking && (
          <div className={styles.refine}>
            <KindChips counts={counts} value={group} onChange={setGroup} />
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
          </div>
        )}

        {(phase !== 'ready' || (looking && found > 0)) && (
          <p className={find.status} aria-live="polite">
            {phase !== 'ready' && (
              <span>
                {progress.done === 0
                  ? 'Loading the search model — first time only, about 25 MB…'
                  : `Reading what things mean: ${progress.done} of ${progress.total}…`}
              </span>
            )}
            {phase === 'ready' && looking && found > 0 && <span>{found} found</span>}
            {looking && found > 0 && (
              <button type="button" className={find.textLink} onClick={clearAll}>Clear</button>
            )}
          </p>
        )}

        {modelError && (
          <p className={find.error}>
            {modelError} Word matches still work while this is unavailable.
          </p>
        )}
      </div>

      {forageable.length === 0 && (
        <EmptyState title="Nothing to forage yet.">Things you plant and keep become searchable here.</EmptyState>
      )}

      {forageable.length > 0 && !looking && (
        <>
          <EmptyState title="What do you remember?">
            A word, a name, a site, or roughly what it was about. Things that share your words come first;
            things that only mean something close come after. Any of them can lead to more like it.
          </EmptyState>
          {starts.length > 0 ? (
            <section className={styles.section} aria-label="Start from something you kept">
              <h2 className={styles.sectionHead}>Or start from something you kept</h2>
              <p className={styles.sectionNote}>Three kept things, different each day. Follow one to see what sits near it.</p>
              <ul className={styles.results}>
                {starts.map((thing) => renderResult({ thing, matchType: 'semantic', score: 1 }))}
              </ul>
            </section>
          ) : phase !== 'ready' && !modelError ? (
            <p className={styles.sectionNote}>Starting points appear here once Forage has read your collection.</p>
          ) : null}
          {onBrowseAll && (
            <button type="button" className={`${find.textLink} ${styles.centre}`} onClick={onBrowseAll}>
              To see everything, open the Forest
            </button>
          )}
        </>
      )}

      {looking && found === 0 && (
        <EmptyState
          title={origin ? 'Nothing sits close to this yet.' : `Nothing found for “${q}”.`}
          action={onBrowseAll ? { label: 'Browse the Forest instead', onClick: onBrowseAll } : undefined}
        >
          {origin
            ? kindFilter || sourceFilter
              ? 'Try every kind and every root.'
              : 'It may be the only one of its kind so far. That is worth knowing too.'
            : phase === 'ready'
              ? 'Try other words, or describe it differently. Meaning matches need no exact words.'
              : 'Meaning matches arrive once the search model is ready; word matches are already in.'}
        </EmptyState>
      )}

      {origin ? (
        renderSection('Near it, closest first', near, (r) => nearness(r.score))
      ) : q ? (
        <>
          {renderSection('With your words', withWords, whereFound)}
          {renderSection(
            'Close in meaning',
            byMeaning,
            (r) => nearness(r.score),
            'None of your words appear in these. Forage found them by what they are about.',
          )}
        </>
      ) : null}
    </div>
  )
}

/** A title cut at a word, with an ellipsis, for a one-line link. */
function shorten(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:—–-]+$/, '')}…`
}
