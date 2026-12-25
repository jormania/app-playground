import { useMemo } from 'react'
import { ComposerLink } from './Composer'
import { filingLetter } from '../domain/library'
import { useLoad, useServices } from '../app/services'
import { href } from '../app/router'
import { useKept } from '../app/kept'
import { Empty, Problem, Waiting } from '../components/common'
import { LibraryWorks, loadLibrary } from '../components/LibraryEntries'
import { searchLibrary } from '../domain/librarySearch'
import { LIBRARY_VIEWS, viewLibrary, type LibraryView } from '../domain/library'
import { ChoiceChips } from '../../ds'
import { MarginSection } from '../components/MarginSection'
import { useLook } from '../app/look'
import s from '../styles/editorial.module.css'

/** The composers as the card catalogue files them, a run to each guide letter, in the order given. */
function byLetter<T extends { composer: string }>(entries: T[]): [string, T[]][] {
  const out: [string, T[]][] = []
  for (const e of entries) {
    const letter = filingLetter(e.composer)
    const last = out[out.length - 1]
    if (last && last[0] === letter) last[1].push(e)
    else out.push([letter, [e]])
  }
  return out
}

/**
 * Everything met so far, as a library: composers by surname, their works, and
 * every recording of each — the curator's choice and any second perspective —
 * with where it stands and what you said. Explore, without a feed.
 */
export function LibraryScreen() {
  const { repo, settings, week, room } = useServices()
  const look = useLook()
  // The search stays as it was left: back from a composer's page, the same list, the same place in it.
  const [q, setQ] = useKept('library-search', 'tab')
  const { data, error, retry } = useLoad(() => loadLibrary(repo, settings), [settings.hideSkipped, settings.timeZone])

  // Four ways to look: everything met (A–Z), what was heard (A–Z), what is still to hear (newest first), or the most recently met first.
  const [viewKept, setView] = useKept('library-view', 'tab')
  const view: LibraryView = LIBRARY_VIEWS.some((v) => v.value === viewKept) ? (viewKept as LibraryView) : 'all'
  const shown = useMemo(() => (data ? viewLibrary(searchLibrary(data, q), view, week.key) : []), [data, q, view, week.key])

  if (error) return <Problem error={error} onRetry={retry} />
  if (!data) return <Waiting>Opening the library…</Waiting>

  return (
    <div className={s.recordPage}>
      <p className={s.eyebrow}>Library</p>
      <h1 className={s.title}>Everything met so far</h1>
      <p className={s.dek}>Composers, their works, every recording you’ve been offered, and what you heard live.</p>
      {/* Nothing to search until something has been met. */}
      {data.length > 0 && (
        <>
          <label className={s.visuallyHidden} htmlFor="lib-q">Search the library</label>
          <input id="lib-q" className={s.search} type="search" placeholder="A composer, a work, a conductor, what you said…" value={q} onChange={(e) => setQ(e.target.value)} />
          <ChoiceChips mode="one" label="What the library shows" options={LIBRARY_VIEWS} value={view} onChange={(v) => setView(v === 'all' ? '' : v)} />
        </>
      )}

      {data.length === 0 && <Empty link={{ href: href({ name: 'week' }), label: 'This week' }}>{room === 'side' ? 'Nothing yet. Each work you’re offered is filed here.' : 'Nothing yet. Each work you’re offered, and each concert you keep, is filed here.'}</Empty>}
      {data.length > 0 && shown.length === 0 && <p className={s.quiet}>{q.trim() ? <>Nothing here matches “{q}”{view === 'heard' ? ' among what you’ve heard' : view === 'tohear' ? ' among what’s still to hear' : ''}.</> : view === 'tohear' ? 'Nothing left waiting: every work offered has been begun.' : 'Nothing heard yet — what you hear is filed here as you go.'}</p>}

      {look === 'stage' && view !== 'recent' && view !== 'tohear'
        // On the stage the letter is a section of its own, its mark in the margin as the Journal's weeks and the
        // Notebook's parts are (MarginSection, 26 December 2026); the composers filed under it sit beside it.
        ? byLetter(shown).map(([letter, entries]) => (
          <MarginSection key={letter} numbering="letter" value={letter} label={`Composers under ${letter}`}>
            {entries.map((e) => (
              <div key={e.composer} className={s.libraryComposer}>
                <h2 className={s.h2}><ComposerLink name={e.composer} /></h2>
                <LibraryWorks works={e.works} />
              </div>
            ))}
          </MarginSection>
        ))
        : shown.map((e, i) => {
        // A card catalogue's guide letter wherever the surnames move on to a new one.
        const letter = filingLetter(e.composer)
        // Not in "recent": the order is time there, and letters would only interrupt it.
        const newLetter = view !== 'recent' && view !== 'tohear' && (i === 0 || filingLetter(shown[i - 1].composer) !== letter)
        return (
          <section key={e.composer} className={s.journalWeek}>
            {newLetter && <p className={s.indexLetter} aria-hidden="true">{letter}</p>}
            <h2 className={s.h2}><ComposerLink name={e.composer} /></h2>
            <LibraryWorks works={e.works} />
          </section>
        )
      })}
    </div>
  )
}
