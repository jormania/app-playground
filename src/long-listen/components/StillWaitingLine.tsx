import { screenListeningOf } from '../curation/ownListening'
import { useLoad, useServices } from '../app/services'
import { keepFor } from '../app/kept'
import { href, workAnchor } from '../app/router'
import { Twisty } from './Twisty'
import { SectionLink } from './SectionLink'
import { stillWaiting } from '../domain/leftovers'
import { setAsideProgrammes } from '../domain/library'
import { curly } from '../domain/programmeStyle'
import s from '../styles/editorial.module.css'

/**
 * One quiet line on This week: the works from earlier weeks still waiting,
 * and the way to them — the Library's *Still to hear*. Never a badge or a
 * count to clear: said only when there is something, and gone when not.
 */
/** The works from earlier weeks never begun, newest first (domain/leftovers.ts). */
export function useStillWaiting() {
  const { repo, week } = useServices()
  const { data } = useLoad(async () => {
    const [programmes, events, comparisons, weeks, explorations, recordings] = await Promise.all([repo.programmes.all(), screenListeningOf(repo), repo.comparisons.all(), repo.weeks.all(), repo.explorations.all(), repo.recordings.all()])
    return stillWaiting(programmes, events, comparisons, setAsideProgrammes(weeks, explorations, programmes), week.key, new Map(recordings.map((r) => [r.id, r])))
  }, [week.key])
  return data ?? []
}

/**
 * Where next's *From earlier weeks* (26 December 2026, the owner's ask): the works never begun, one folded row like
 * the others, opening on the latest few, each landing on its place in its own week's programme.
 */
export function StillWaitingFold({ works }: { works: ReturnType<typeof useStillWaiting> }) {
  if (!works.length) return null
  const shown = works.slice(0, 6)
  return (
    <Twisty label="Works not yet heard" value={<>{curly(works[0].work)}{works.length > 1 ? ' and others' : ''}</>}>
      <ul className={s.waitingList}>
        {shown.map((w) => (
          <li key={w.workId}>
            <span className={s.faint}>{w.composer}</span>{' '}
            <SectionLink to={href({ name: 'programme', id: w.programmeId })} anchor={workAnchor(w.itemId)}><em>{curly(w.work)}</em></SectionLink>
          </li>
        ))}
      </ul>
      {works.length > shown.length && (
        <p className={s.quiet}><a href={href({ name: 'library' })} onClick={() => keepFor('library-view', 'tab', 'tohear')}>All of them, in Still to hear</a></p>
      )}
    </Twisty>
  )
}

export function StillWaitingLine({ where = 'week' }: { where?: 'week' | 'whereNext' } = {}) {
  const data = useStillWaiting()
  if (!data.length) return null
  const first = data[0]
  // Said without a number (LONG_LISTEN.md §1: no counts): what waits, and the latest of it by name.
  // Under Where next's More music (25 December 2026): not at the top of the week's programme, which looks forward,
  // but where more music is looked for, as one more way on.
  if (where === 'whereNext') {
    return (
      <p className={s.dirCardsHead}>
        Or something left from {data.length === 1 ? 'an earlier week' : 'earlier weeks'}: <em>{curly(first.work)}</em>{data.length > 1 ? ' and others' : ''}.{' '}
        <a href={href({ name: 'library' })} onClick={() => keepFor('library-view', 'tab', 'tohear')}>Still to hear</a>
      </p>
    )
  }
  return (
    <p className={s.stillWaiting} role="note">
      {data.length === 1 ? <>A work from an earlier week is still waiting: <em>{curly(first.work)}</em>.</> : <>Works from earlier weeks are still waiting, <em>{curly(first.work)}</em> the latest.</>}{' '}
      {/* The Library opens on Still to hear, as if the chip had been tapped there. */}
      <a href={href({ name: 'library' })} onClick={() => keepFor('library-view', 'tab', 'tohear')}>Still to hear</a>
    </p>
  )
}
