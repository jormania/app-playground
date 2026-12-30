import { useMemo, useState } from 'react'
import { SegmentedControl } from '../../ds'
import { FilterBar } from '../../shared/FilterBar'
import { readJson, writeJson } from '../../shared/storage'
import type { Thing } from '../lib/notion'
import type { Source } from '../lib/sources'
import type { Locus } from '../lib/loci'
import type { Path } from '../lib/paths'
import type { SeenMap } from '../lib/seen'
import type { LinkPreview } from '../lib/linkPreviewCache'
import { SpecimenPlate } from './SpecimenPlate'
import { Neighbourhood } from './Neighbourhood'
import { ThingCard } from './ThingCard'
import { EmptyState, KindChips, Lede, SearchField, findingStyles as find, groupCounts as countGroups, MODE_KEY } from './FindKit'
import { cuttingsFrom } from '../lib/cuttings'
import { useProgressiveList } from './useProgressiveList'
import {
  EMPTY_FILTER, SORTS, collectionSentence, domainFacets, filterThings, isLinkThing, isNarrowed,
  matchReason, matchedFields, previewFor, sortThings, tagFacets, timeSections,
  type LibraryContext, type LibraryFilter, type LibrarySort,
} from '../lib/library'
import styles from './ForestView.module.css'

export type ForestMode = 'plates' | 'cards' | 'list'

const MODES: { value: ForestMode; label: string }[] = [
  { value: 'cards', label: 'Cards' },
  { value: 'list', label: 'List' },
  { value: 'plates', label: 'Plates' },
]

const SORT_KEY = 'silva:forest-sort'

export interface ForestViewProps {
  things: Thing[]
  sources: Source[]
  loci: Locus[]
  paths: Path[]
  vectorsById: Map<string, Float32Array>
  seen: SeenMap
  opened: SeenMap
  previews: Map<string, LinkPreview>
  /** Held by App so other views ("Everything from this site") can open the
   *  Forest already narrowed. */
  filter: LibraryFilter
  onFilterChange: (filter: LibraryFilter) => void
  selectedId?: string | null
  onOpen: (id: string) => void
  onVisit: (id: string) => void
  onEdit: (id: string, patch: Partial<Thing>, sourceInput?: string) => void
  onRelease: (id: string) => void
  onDelete: (id: string) => void
  onCutting?: (thing: Thing, body: string) => void
  /** Edit's "Add a photo" — absent, the button is not offered. */
  onAttachPhoto?: (id: string, file: File) => void
  onSeen: (id: string) => void
  onMakePath: (fromId: string, toId: string, why: string) => void
  showGraph?: boolean
  /** Carries the search box's words to Forage, which also finds by meaning. */
  onForage?: (query: string) => void
}

/**
 * The kept collection, browsable.
 *
 * Plates — the original one-at-a-time reading surface — are still here as
 * a layout, unchanged, with dwell tracking and the neighbourhood. Cards and
 * List are the library layouts the collection had outgrown its absence of:
 * with ten of eleven kept things being links, scrolling plates newest-first
 * was the only way back to anything. The daily walk moved to Home, where it
 * is the first thing you meet rather than something sitting on top of the
 * library. See SILVA.md, "The Forest as a library".
 *
 * Nothing here ranks by worth. Sorts are by date, by title or by how long
 * since you looked; filters are facts about the thing.
 */
export function ForestView({
  things, sources, loci, paths, vectorsById, seen, opened, previews, filter, onFilterChange,
  selectedId, onOpen, onVisit, onEdit, onRelease, onDelete, onCutting, onAttachPhoto, onSeen, onMakePath, showGraph = true, onForage,
}: ForestViewProps) {
  const [mode, setModeState] = useState<ForestMode>(() => readMode())
  const [sort, setSortState] = useState<LibrarySort>(() => readSort())

  function setMode(next: ForestMode) {
    setModeState(next)
    writeJson(MODE_KEY, next)
  }
  function setSort(next: LibrarySort) {
    setSortState(next)
    writeJson(SORT_KEY, next)
  }
  const update = (patch: Partial<LibraryFilter>) => onFilterChange({ ...filter, ...patch })

  const sourceById = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources])
  const locusById = useMemo(() => new Map(loci.map((l) => [l.id, l])), [loci])
  const kept = useMemo(() => things.filter((t) => t.state === 'Kept'), [things])
  const ctx: LibraryContext = useMemo(() => ({ sources: sourceById, previews, opened, seen }), [sourceById, previews, opened, seen])

  const groupCounts = useMemo(() => countGroups(kept), [kept])

  const shown = useMemo(() => sortThings(filterThings(kept, filter, ctx), sort, ctx), [kept, filter, ctx, sort])
  const domains = useMemo(() => domainFacets(kept, previews), [kept, previews])
  const tags = useMemo(() => tagFacets(kept), [kept])
  const linkCount = groupCounts.get('links') ?? 0

  const { visible, hasMore, sentinelRef } = useProgressiveList(shown, mode === 'plates' ? 20 : 48)

  if (kept.length === 0) {
    return (
      <EmptyState title="Nothing kept yet.">
        Things arrive in the Nursery — a link shared from your phone, a passage, a photograph of a page.
        Keep the ones worth keeping and they gather here, where you can browse them by kind, site or tag.
      </EmptyState>
    )
  }

  const narrowed = isNarrowed(filter) || filter.group !== 'all'
  const query = filter.query.trim()

  function renderPlate(thing: Thing) {
    return (
      <SpecimenPlate
        thing={thing}
        source={thing.sourceId ? sourceById.get(thing.sourceId) : undefined}
        locusNames={thing.lociIds.map((id) => locusById.get(id)?.name).filter((n): n is string => Boolean(n))}
        onEdit={onEdit}
        onRelease={onRelease}
        onDelete={onDelete}
        onCutting={onCutting}
        onAttachPhoto={onAttachPhoto}
        cuttings={cuttingsFrom(thing, things)}
        onSeen={onSeen}
        allSources={sources}
      >
        <Neighbourhood thing={thing} things={things} paths={paths} vectorsById={vectorsById} onMakePath={onMakePath} showGraph={showGraph} />
      </SpecimenPlate>
    )
  }

  return (
    <div className={styles.forest} data-mode={mode}>
      <div className={styles.toolbar}>
        {/* The Forest answers "what is here?": it opens on the collection's
            shape (counts by kind), then the kinds, then a word filter. Forage
            is where a half-memory goes; this box only narrows. */}
        <Lede>{collectionSentence(kept)}</Lede>
        <KindChips counts={groupCounts} value={filter.group} onChange={(group) => update({ group })} />
        <SearchField
          label="Filter the forest by words"
          placeholder="Filter by words"
          value={filter.query}
          onChange={(query) => update({ query })}
        />
        {/* Forage shares the box and the kinds above, so only the rest is the shared bar. */}
        <FilterBar
          className={styles.filters}
          fields={[
            { key: 'domain', label: 'Site', any: 'Any site', value: filter.domain ?? '', set: (v) => update({ domain: v || null }), options: domains },
            { key: 'tag', label: 'Tag', any: 'Any tag', value: filter.tag ?? '', set: (v) => update({ tag: v || null }), options: tags },
            { key: 'locus', label: 'Clearing', any: 'Any clearing', value: filter.locusId ?? '', set: (v) => update({ locusId: v || null }), options: loci.map((l) => ({ value: l.id, label: l.name })) },
            ...(kept.some((t) => t.favourite) || filter.favourites ? [{ key: 'favourites', label: 'Favourites', on: filter.favourites, set: (v: boolean) => update({ favourites: v }) }] : []),
            ...(linkCount > 0 ? [
              { key: 'unopened', label: 'Unopened', on: filter.unopened, set: (v: boolean) => update({ unopened: v }) },
              { key: 'preview', label: 'No preview', on: filter.missingPreview, set: (v: boolean) => update({ missingPreview: v }) },
              { key: 'twice', label: 'Kept twice', on: filter.duplicates, set: (v: boolean) => update({ duplicates: v }) },
            ] : []),
          ]}
          sort={{ value: sort, set: (v) => setSort(v as LibrarySort), options: SORTS }}
          side={<SegmentedControl value={mode} onChange={(v) => setMode(v as ForestMode)} options={MODES} size="sm" label="Layout" />}
          found={narrowed ? `${shown.length} of ${kept.length}` : <span className={find.visuallyHidden}>{kept.length} kept</span>}
          tools={query && onForage && shown.length > 0 && <button type="button" className={find.textLink} onClick={() => onForage(query)}>Search by meaning in Forage</button>}
          narrowed={narrowed}
          clear={() => onFilterChange(EMPTY_FILTER)}
        />
      </div>

      {shown.length === 0 ? (
        <EmptyState
          title="Nothing here matches."
          action={query && onForage ? { label: `Look for “${query}” by meaning in Forage`, onClick: () => onForage(query) } : undefined}
        >
          Try fewer words, or clear the narrowing.{query && onForage ? ' Forage also finds things by what they mean.' : ''}
        </EmptyState>
      ) : mode === 'plates' ? (
        <div className={styles.plates}>
          {visible.map((thing) => <div key={thing.id}>{renderPlate(thing)}</div>)}
        </div>
      ) : (
        <div className={styles.sections}>
          {timeSections(visible, sort).map((section) => (
            <section key={section.key || 'all'} aria-label={section.label || undefined} className={styles.section}>
              {section.label && <h2 className={styles.sectionHead}>{section.label}</h2>}
              <div className={mode === 'cards' ? find.grid : find.list}>
          {section.things.map((thing) => (
            <ThingCard
              key={thing.id}
              thing={thing}
              layout={mode === 'cards' ? 'card' : 'row'}
              sourceTitle={thing.sourceId ? sourceById.get(thing.sourceId)?.title : undefined}
              highlight={filter.query}
              preview={previewFor(thing, previews)}
              reason={filter.query.trim() ? reasonFor(filter.query, thing, ctx) : undefined}
              selected={thing.id === selectedId}
              opened={isLinkThing(thing) ? Boolean(opened[thing.id]) : undefined}
              onOpen={onOpen}
              onVisit={onVisit}
            />
          ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {hasMore && <div ref={sentinelRef} aria-hidden="true" className={styles.sentinel} />}
    </div>
  )
}

function reasonFor(query: string, thing: Thing, ctx: LibraryContext): string | undefined {
  const fields = matchedFields(query, thing, ctx)
  // "Found in its words" says nothing a highlighted title doesn't.
  if (fields.length === 0 || (fields.length === 1 && fields[0] === 'words')) return undefined
  return matchReason(fields)
}

function readMode(): ForestMode {
  const stored = readJson<string>(MODE_KEY, 'cards')
  return MODES.some((m) => m.value === stored) ? (stored as ForestMode) : 'cards'
}

function readSort(): LibrarySort {
  const stored = readJson<string>(SORT_KEY, 'recent')
  return SORTS.some((s) => s.value === stored) ? (stored as LibrarySort) : 'recent'
}
