import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, Plus, Search } from 'lucide-react'
import { Button, Field, SegmentedControl } from '../../../ds'
import { useApp } from '../context'
import { navigate } from '../router'
import { TopBar } from '../screens/TopBar'
import { MAX_TITLE, MAX_TRANSPOSE, SongLibrary, suggestEasy, type LibraryEntry } from './library'
import { fitOptions, notesToFit, type FitMode } from '../../engine'
import { FitChoice } from './FitChoice'
import { byLevel, levelOf, ratedLevel, type Level } from './level'
import { EasyPick, KeyPick, LEVEL_NAME, LevelPick, SongFacts } from './SongFacts'
import { FILTER_FROM, filterSongs, isFiltering, NO_FILTER, type SongFilter } from './filter'
import { playedWhen, songProgress, type SongProgress } from './songProgress'
import { partsDone, PartsRepo } from './parts'
import styles from './songs.module.css'

/** The Songs door: the starter pack, then the family's own songs, then "Add a song". Each with her stars and when she last played it. */
export function SongsHome() {
  const { t, store, settings, profile, log, notify } = useApp()
  const library = useMemo(() => new SongLibrary(store), [store])
  const [entries, setEntries] = useState<LibraryEntry[] | null>(null)
  const [progress, setProgress] = useState<ReadonlyMap<string, SongProgress>>(new Map())
  /** The added song whose title and Remove are open. */
  const [open, setOpen] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [sure, setSure] = useState(false)
  const [filter, setFilter] = useState<SongFilter>(NO_FILTER)
  /** The parts she has learnt, every song and hands, keyed `songId|practice`. */
  const [parts, setParts] = useState<Record<string, string[]>>({})

  useEffect(() => {
    void library.list(settings.language).then(setEntries)
  }, [library, settings.language])
  useEffect(() => {
    if (profile) void log.read(profile.id).then((r) => setProgress(songProgress(r)))
  }, [log, profile])
  useEffect(() => {
    if (profile) void new PartsRepo(store).all(profile.id).then(setParts)
  }, [store, profile])
  const partsOf = useMemo(() => {
    const out = new Map<string, { done: number; total: number }>()
    for (const e of entries ?? []) {
      const d = partsDone(e.song, parts)
      if (d) out.set(e.song.id, d)
    }
    return out
  }, [entries, parts])

  if (!entries) return null
  // Easiest first, so the list itself is a way up.
  const filtering = entries.length >= FILTER_FROM
  const shown = filtering ? filterSongs(entries, filter) : entries
  const starters = byLevel(shown.filter((e) => e.source === 'starter'))
  const own = shown.filter((e) => e.source === 'import')

  const when = (iso: string) => {
    const w = playedWhen(iso)
    if (w.kind === 'today') return t('songPlayedToday')
    if (w.kind === 'yesterday') return t('songPlayedYesterday')
    const date = new Date(`${w.date}T12:00`).toLocaleDateString(settings.language === 'ro' ? 'ro-RO' : 'en-GB', { day: 'numeric', month: 'short' })
    return t('songPlayedOn', { date })
  }
  const toggle = (e: LibraryEntry) => {
    setSure(false)
    setDraft(e.song.title)
    setOpen((o) => (o === e.song.id ? null : e.song.id))
  }
  const refresh = async () => setEntries(await library.list(settings.language))
  const rename = async (id: string) => {
    const before = entries.find((e) => e.song.id === id)?.song.title ?? ''
    await library.rename(id, draft)
    const now = await library.list(settings.language)
    setEntries(now)
    setOpen(null)
    const after = now.find((e) => e.song.id === id)?.song.title ?? ''
    if (after !== before)
      notify(t('noticeNamed', { name: after }), () => {
        void library.rename(id, before).then(refresh)
      })
    if (profile) void log.add(profile.id, { type: 'song_renamed', songId: id })
  }
  const refit = async (id: string, mode: FitMode) => {
    await library.refit(id, mode)
    setEntries(await library.list(settings.language))
  }
  const reeasy = async (id: string, easy: boolean) => {
    await library.setEasy(id, easy)
    setEntries(await library.list(settings.language))
  }
  const retranspose = async (id: string, by: number) => {
    await library.nudgeTranspose(id, by)
    setEntries(await library.list(settings.language))
  }
  const relevel = async (id: string, level: Level) => {
    await library.setLevel(id, level)
    setEntries(await library.list(settings.language))
  }
  const remove = async (id: string) => {
    if (!sure) return setSure(true)
    const gone = await library.remove(id)
    await refresh()
    setOpen(null)
    setSure(false)
    if (gone)
      notify(t('noticeSongRemoved', { name: gone.song.title }), () => {
        void library
          .restore(gone)
          .then(refresh)
          .then(() => notify(t('noticeBack')))
      })
    if (profile) void log.add(profile.id, { type: 'song_removed', songId: id })
  }

  /** Notes past the keyboard: the choice made when it was added, to change here. */
  const fitSection = (e: LibraryEntry) => {
    // Of the notes it plays: the easy version's, when it's played easy.
    const options = fitOptions(notesToFit(e.song))
    if (options.length === 0) return null
    const outside = options.find((o) => o.mode === 'dropNotes')?.dropped ?? 0
    return <FitChoice options={options} value={e.song.fit ?? options[0].mode} onChange={(m) => void refit(e.song.id, m)} outside={outside} />
  }

  const item = (e: LibraryEntry, editable: boolean) => {
    // The starter songs stand under their level; her own say it on the row.
    const p = progress.get(e.song.id)
    const pp = partsOf.get(e.song.id)
    return (
      <li key={e.song.id} className={styles.songRow}>
        <button type="button" className={styles.songItem} onClick={() => navigate({ name: 'play', songId: e.song.id })}>
          <span className={styles.songText}>
            <span className={styles.songTitle}>{e.song.title}</span>
            <SongFacts song={e.song} showLevel={editable} />
            {p && (
              <span className={styles.songProgress}>
                {p.bestStars !== null && (
                  <span className={styles.songStars} aria-label={t('songStars', { count: p.bestStars })}>
                    {'★'.repeat(p.bestStars)}
                    {'☆'.repeat(Math.max(0, 3 - p.bestStars))}
                  </span>
                )}
                <span>{when(p.lastPlayed)}</span>
              </span>
            )}
            {pp && (
              <span className={styles.songParts} data-all={pp.done === pp.total || undefined}>
                <span className={styles.songPartsBar} aria-hidden>
                  <span style={{ width: `${Math.round((pp.done / pp.total) * 100)}%` }} />
                </span>
                <span>{pp.done === pp.total ? t('songPartsAll', { total: pp.total }) : t('songParts', { done: pp.done, total: pp.total })}</span>
              </span>
            )}
          </span>
          <ChevronRight className={styles.songGo} size={18} aria-hidden />
        </button>
        {editable && (
          <button type="button" className={styles.songMoreButton} aria-expanded={open === e.song.id} aria-label={t('songMore', { title: e.song.title })} onClick={() => toggle(e)}>
            ⋯
          </button>
        )}
        {open === e.song.id && (
          <div className={styles.songMore}>
            <form
              className={styles.renameRow}
              onSubmit={(ev) => {
                ev.preventDefault()
                void rename(e.song.id)
              }}
            >
              <Field label={t('songTitle')} value={draft} maxLength={MAX_TITLE} onChange={(ev) => setDraft(ev.target.value)} />
              <Button type="submit" size="sm" disabled={!draft.trim()}>
                {t('songSaveTitle')}
              </Button>
            </form>
            <EasyPick easy={!!e.song.easy} suggested={suggestEasy(e.song)} onChange={(on) => void reeasy(e.song.id, on)} />
            <KeyPick transpose={e.song.transpose ?? 0} max={MAX_TRANSPOSE} onChange={(by) => void retranspose(e.song.id, by)} />
            <LevelPick level={levelOf(e.song)} rated={ratedLevel(e.song)} onChange={(l) => void relevel(e.song.id, l)} />
            {e.song.source && fitSection(e)}
            <div className={styles.actions}>
              <Button size="sm" variant={sure ? 'danger' : 'ghost'} onClick={() => void remove(e.song.id)}>
                {sure ? t('songRemoveSure') : t('songRemove')}
              </Button>
            </div>
            <p className={styles.hint}>{t('songRemoveHint')}</p>
          </div>
        )}
      </li>
    )
  }

  return (
    <main className={styles.screen}>
      <TopBar title={t('doorSongs')} />
      {/* Her own songs first: they are the ones she chose. */}
      {(own.length > 0 || !(filtering && isFiltering(filter))) && (
        <section className={styles.panel}>
          <div className={styles.listHead}>
            <h2 className={styles.h2}>{t('yourSongs')}</h2>
            <Button size="sm" variant="outline" onClick={() => navigate({ name: 'songImport' })}>
              <Plus className={styles.btnIcon} size={16} aria-hidden />
              {t('addSong')}
            </Button>
          </div>
          {own.length > 0 ? <ul className={styles.songList}>{own.map((e) => item(e, true))}</ul> : <p className={styles.hint}>{t('addSongHint')}</p>}
        </section>
      )}
      {filtering && (
        <section className={styles.filters} aria-label={t('songFilter')}>
          <div className={styles.search}>
            <Search size={18} aria-hidden />
            <input type="search" aria-label={t('songFind')} placeholder={t('songFind')} value={filter.text} onChange={(e) => setFilter({ ...filter, text: e.target.value })} maxLength={MAX_TITLE} />
          </div>
          <div className={styles.filterRow}>
            <SegmentedControl
              wrap
              size="sm"
              label={t('level')}
              value={String(filter.level)}
              onChange={(v) => setFilter({ ...filter, level: v === 'any' ? 'any' : (Number(v) as Level) })}
              options={[{ value: 'any', label: t('filterAnyLevel') }, ...([1, 2, 3] as const).map((l) => ({ value: String(l), label: t(LEVEL_NAME[l]) }))]}
            />
            <SegmentedControl
              wrap
              size="sm"
              label={t('hands')}
              value={String(filter.hands)}
              onChange={(v) => setFilter({ ...filter, hands: v === 'any' ? 'any' : (Number(v) as 1 | 2) })}
              options={[
                { value: 'any', label: t('filterAnyHands') },
                { value: '1', label: t('oneHand') },
                { value: '2', label: t('twoHands') },
              ]}
            />
          </div>
          {isFiltering(filter) && (
            <p className={styles.hint} role="status">
              {shown.length === 0 ? t('filterNone') : t('filterCount', { count: shown.length })}
              <button type="button" className={styles.filterClear} onClick={() => setFilter(NO_FILTER)}>
                {t('filterClear')}
              </button>
            </p>
          )}
        </section>
      )}
      {starters.length > 0 && (
        <section className={styles.panel}>
          <h2 className={styles.h2}>{t('starterSongs')}</h2>
          {([1, 2, 3] as const).map((l) => {
            const group = starters.filter((e) => levelOf(e.song) === l)
            if (group.length === 0) return null
            return (
              <div key={l}>
                <h3 className={styles.levelHead} data-level={l}>
                  {t(LEVEL_NAME[l])}
                </h3>
                <ul className={styles.songList}>{group.map((e) => item(e, false))}</ul>
              </div>
            )
          })}
        </section>
      )}
    </main>
  )
}
