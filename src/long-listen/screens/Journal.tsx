import { MarginSection } from '../components/MarginSection'
import { screenListeningOf } from '../curation/ownListening'
import { Fragment } from 'react'
import type { Concert, ListeningState, Programme, ProgrammeItem, ProgrammeOption, ProposedRecording } from '../domain/types'
import { curly } from '../domain/programmeStyle'
import { listeningState, reactionLabel, shownState } from '../domain/listening'
import { heardAs, itemFeedback, playedProposed, standInPlayersOf, standInsOf } from '../domain/standIns'
import { displaySurname } from '../domain/identity'
import { firstWeekKey, isoDateIn, journeyWeekNumber, weekFromKey, weekOfDate } from '../domain/week'
import { useLoad, useServices } from '../app/services'
import { Landmark } from 'lucide-react'
import { season, seasonName, seasonNumberAt } from '../domain/season'
import { journalWeek } from '../domain/journalWeek'
import { href } from '../app/router'
import { Empty, Problem, Waiting, dateWords, madeWords } from '../components/common'
import { ConcertEntry } from '../components/ConcertEntry'
import { PageCard, PageCards } from '../components/PageCards'
import { StatsCard } from '../components/StatsCard'
import { ShapeKey, ShapeStrip } from '../components/ShapeStrip'
import { PartHead } from '../components/PartHead'
import { programmeWord, shapeOf } from '../domain/shape'
import s from '../styles/editorial.module.css'
import { StateTag } from '../components/WorkRows'
import { performerLine } from '../components/Credits'
import { EveningMark, eveningWords } from '../components/Evening'
import { isOwnEvening, threadMembers } from '../domain/evenings'

// 'offered' says nothing the heading doesn't: a direction still on offer gets no tag.
const OPTION_WORD: Record<ProgrammeOption['status'], string> = {
  offered: '',
  chosen: 'chosen',
  open: 'left open',
  'taken-later': 'taken later',
  'set-aside': 'begun, then set aside',
  reworked: 'reworked for new settings',
}

/** A work as the Journal lists it: where it stands, who played, what was said. */
interface Listened {
  key: string
  item: ProgrammeItem
  state: ListeningState
  played: ProposedRecording
  said: ReturnType<typeof itemFeedback>
}

/**
 * The journal: every week so far, newest first — the three directions offered,
 * the one followed, and what was heard and said. Deliberately no totals, no time
 * listened, no streak: this page is memory, and the figures are on Stats (screens/Stats.tsx).
 */
export function JournalScreen() {
  const { repo, journey, settings, week, room } = useServices()
  const { data, error, retry } = useLoad(async () => {
    const [weeks, options, events, feedback, programmes, comparisons, concerts, explorations] = await Promise.all([
      repo.weeks.all(), repo.options.all(), screenListeningOf(repo), repo.feedback.all(), repo.programmes.all(), repo.comparisons.all(), repo.concerts.all(), repo.explorations.all(),
    ])
    // Evenings of their own stand in the week's timeline beside its programme, not under it (domain/evenings.ts).
    const members = threadMembers(explorations)
    const own = (p: Programme) => isOwnEvening(p, members)
    // Concerts stand in the week they happened, with the hall's mark: live, not the week's programme.
    // One still to come wasn't heard: it waits on Live in Bucharest, not here.
    const today = isoDateIn(new Date(), settings.timeZone)
    const concertsIn = new Map<string, Concert[]>()
    for (const c of [...concerts].filter((x) => x.date <= today).sort((a, b) => a.date.localeCompare(b.date))) {
      // A concert's date is already a calendar date: its week follows from it, whatever the time zone.
      const [y, m, d] = c.date.split('-').map(Number)
      const wk = weekOfDate({ year: y, month: m, day: d }).key
      concertsIn.set(wk, [...(concertsIn.get(wk) ?? []), c])
    }

    // A work stays in the week of the programme that offered it, however long
    // after it was played or spoken of: the week is when it was met. In running
    // order, where it stands now, a stand-in read as its item (domain/standIns.ts).
    const standIns = standInsOf(comparisons)
    const players = standInPlayersOf(comparisons)
    const listened = (p: Programme): Listened[] => p.sections.flatMap((x) => x.items).flatMap((item) => {
      const ids = heardAs(item, p.id, standIns)
      const said = itemFeedback(feedback, ids, item.workId)
      const state = shownState(listeningState(events, ids), said.reaction)
      if (state === 'not-started' || (settings.hideSkipped && state === 'skipped')) return []
      return [{ key: `${p.id}:${item.id}`, item, state, played: playedProposed(item, p.id, players, events, feedback), said }]
    })

    const programmeById = new Map(programmes.map((p) => [p.id, p]))
    // "More of this theme" and a sitting beside the theme, after the programme they continue.
    const companionsOf = new Map<string, Programme[]>()
    for (const p of [...programmes].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
      if (p.extends && !own(p)) companionsOf.set(p.extends, [...(companionsOf.get(p.extends) ?? []), p])
    }
    const withCompanions = (p: Programme) => [p, ...(companionsOf.get(p.id) ?? [])]
    const optionById = new Map(options.map((o) => [o.id, o]))
    const keys = [...new Set([...weeks.map((w) => w.weekKey), ...concertsIn.keys()])].sort((a, b) => b.localeCompare(a))
    return {
      // Weeks count from the journey's first (2026-11-10), not the calendar's.
      first: firstWeekKey(weeks.map((w) => w.weekKey), week.key),
      entries: keys.map((key) => {
        const w = weeks.find((x) => x.weekKey === key)
        const { others, choice } = journalWeek(w, optionById, programmes)
        const main = w?.programmeId ? programmeById.get(w.programmeId) : undefined
        const setAside = (w?.setAsideProgrammeIds ?? []).map((id) => programmeById.get(id)).filter((p): p is Programme => Boolean(p))
        // The week's evenings of their own, in the order they came: a day each, whatever its programme became.
        const evenings = programmes.filter((p) => p.weekKey === key && own(p)).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        const all = [...(main ? withCompanions(main) : []), ...setAside.flatMap(withCompanions), ...evenings]
        // One line a work: a work in both a programme set aside and the one that replaced it is listed once.
        const works = new Set<string>()
        const once = (xs: Listened[]) => xs.filter(({ item }) => !works.has(item.workId) && Boolean(works.add(item.workId)))
        // What was heard, by programme (26 December 2026): the week's theme first (with "more of this theme" and anything
        // set aside), then each evening, beside the theme or of its own, as a section of the same week, in the order they came.
        const isEvening = (p: Programme) => Boolean(p.sitting) && p.id !== main?.id
        const eveningList = all.filter(isEvening).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        const eveningIds = new Set(eveningList.map((p) => p.id))
        // A work offered by both is placed where it was last heard: the programme its latest listening was made from.
        const placed = new Map<string, Listened[]>()
        for (const p of [...all.filter((x) => !isEvening(x)), ...eveningList]) {
          for (const l of once(listened(p))) {
            const ids = heardAs(l.item, p.id, standIns)
            const last = events.filter((ev) => ids.includes(ev.recordingId)).sort((x, y) => y.at.localeCompare(x.at))[0]
            const home = last?.programmeId && eveningIds.has(last.programmeId) ? last.programmeId : isEvening(p) ? p.id : ''
            placed.set(home, [...(placed.get(home) ?? []), l])
          }
        }
        const themeHeard = placed.get('') ?? []
        const eveningsHeard = eveningList.map((p) => ({ programme: p, own: own(p), listened: placed.get(p.id) ?? [] })).filter((g) => g.listened.length > 0)
        const heard = [...themeHeard, ...eveningsHeard.flatMap((g) => g.listened)]
        // The week's shape: a mark a work of its programmes, in running order, as far as it got (no count: a picture).
        const shape = shapeOf(all, events, feedback, standIns)
        return { key, main, setAside, evenings, others, choice, listened: heard, themeHeard, eveningsHeard, shape, concerts: concertsIn.get(key) ?? [] }
      }).filter((e) => e.main || e.setAside.length || e.evenings.length || e.others.length || e.concerts.length),
      feedback, companionsOf, seasons: await journey.seasons(),
      // The concerts card: the latest heard, or the next to come.
      lastConcert: [...concerts].filter((c) => c.date <= today).sort((a, b) => b.date.localeCompare(a.date))[0],
      nextConcert: [...concerts].filter((c) => c.date > today).sort((a, b) => a.date.localeCompare(b.date))[0],
    }
  }, [settings.timeZone, settings.hideSkipped, week.key])

  if (error) return <Problem error={error} onRetry={retry} />
  if (!data) return <Waiting>Opening the journal…</Waiting>

  /** A programme of the week as a link, with the listener's last word on it as a whole. */
  const programmeLine = (p: Programme, lead: string, className: string) => {
    const said = programmeWord(data.feedback, p.id)
    return (
      <Fragment key={p.id}>
        <p className={`${className} ${s.flush}`}>
          {lead}<a href={href({ name: 'programme', id: p.id })} className={s.quietLink}>{p.title}</a>
        </p>
        {said && <p className={`${s.said} ${s.flush}`}><q>{said}</q></p>}
      </Fragment>
    )
  }
  const companions = (p: Programme, className: string) =>
    (data.companionsOf.get(p.id) ?? []).map((x) => programmeLine(x, x.sitting ? `${eveningWords(madeWords(x.createdAt, settings.timeZone), false, x.weekKey === week.key)}: ` : 'More of this theme: ', className))

  const concertLine = (c: Concert, word: string) => `${word}: ${c.orchestra ? `${c.orchestra}, ` : ''}${c.hall ?? c.venue}, ${dateWords(`${c.date}T12:00:00Z`, 'UTC').replace(/ \d{4}$/, '')}`
  // The weeks in seasons, newest first (domain/season.ts): the season under way open, earlier ones a line a week.
  const nowSeason = data.first ? seasonNumberAt(data.first, week.key) : 1
  const seasonsShown: { n: number; entries: typeof data.entries }[] = []
  for (const e of data.entries) {
    const n = data.first ? seasonNumberAt(data.first, e.key) : 1
    const last = seasonsShown[seasonsShown.length - 1]
    if (last?.n === n) last.entries.push(e)
    else seasonsShown.push({ n, entries: [e] })
  }

  /** One line a work, like a concert's: who wrote it, what, who played; then where it stands and what was said. */
  const listenedList = (xs: Listened[]) => (
    <ul className={`${s.concertWorkList} ${s.listenedList}`}>
      {xs.map(({ key: k, item, state, played, said }) => {
        // Commas inside the line: it already sits after a " · ".
        const who = performerLine(played, ', ', item.proposed.composer)
        return (
          <li key={k}>
            <a href={href({ name: 'composer', composer: item.proposed.composer })} className={s.composerLink}>{displaySurname(item.proposed.composer)}</a>, <em>{curly(item.proposed.work)}</em>
            {who && <span className={s.faint}> · {who}</span>}{' '}
            {/* Their own line in the stage look (26 December 2026): beside a long orchestra's name they wrapped apart. */}
            <span className={s.listenedTags}>
              <StateTag state={state} />
              {said.reaction && <>{' '}<span className={s.tag}>{reactionLabel(said.reaction)}</span></>}
            </span>
            {said.notes.map((note, i) => <p key={i} className={s.said}><q>{note}</q></p>)}
          </li>
        )
      })}
    </ul>
  )

  const weekView = (e: (typeof data.entries)[number], folded: boolean) => {
    const { key, main, setAside, evenings, others, choice, listened, themeHeard, eveningsHeard, shape, concerts } = e
    const wk = weekFromKey(key)
    // Counted from the journey's first week; one before it (a concert entered from earlier) has its dates only.
    const n = journeyWeekNumber(data.first, key)
    const current = key === week.key
    const head = (
      <>
        <h3 className={s.weekHead}>{wk.label}{current && <> <span className={s.tag}>still going</span></>}</h3>
        {main && programmeLine(main, '', s.entryTitle)}
        {main && companions(main, s.quiet)}
        {setAside.map((p) => (
          <Fragment key={p.id}>
            {programmeLine(p, 'set aside: ', s.faint)}
            {companions(p, s.faint)}
          </Fragment>
        ))}
        {/* Evenings of their own: siblings of the programme in the week's timeline, each with its day and mark. */}
        {evenings.map((p) => (
          <Fragment key={p.id}>
            <p className={`${s.quiet} ${s.flush} ${s.mt3xs}`}>
              <EveningMark /> {eveningWords(madeWords(p.createdAt, settings.timeZone), true)}: <a href={href({ name: 'programme', id: p.id })} className={s.quietLink}>{p.title}</a>
              {/* What was asked for: the evening's reason, since it isn't the week's theme. */}
              {p.sitting?.request && <span className={s.faint}> — asked for as “{p.sitting.request}”</span>}
            </p>
            {programmeWord(data.feedback, p.id) && <p className={`${s.said} ${s.flush}`}><q>{programmeWord(data.feedback, p.id)}</q></p>}
          </Fragment>
        ))}
        {choice && choice.kind !== 'chosen' && (
          <p className={`${s.faint} ${s.flush} ${s.mt3xs}`}>
            {choice.kind === 'path' ? `Took a path from the week of ${weekFromKey(choice.fromWeek).label}` : 'A sitting for tonight'}
          </p>
        )}
        {/* The marks sum a week up where nothing else does: folded, or the week under way. An open week's list says it. */}
        {(folded || current) && <ShapeStrip marks={shape} />}
      </>
    )
    // What was heard and said first; what else was offered last, in a line. The week under way stops at its head: This week has the rest.
    const body = !current && (
      <>
        {listened.length > 0 && (
          <div className={s.journalPart}>
            <PartHead>What you listened to</PartHead>
            {eveningsHeard.length === 0 ? listenedList(listened) : (
              <>
                {themeHeard.length > 0 && <>{main && <p className={s.listenedGroup}>{main.title}</p>}{listenedList(themeHeard)}</>}
                {eveningsHeard.map(({ programme: p, own: ofItsOwn, listened: xs }) => (
                  <Fragment key={p.id}>
                    <p className={s.listenedGroup}>
                      <EveningMark /> {eveningWords(madeWords(p.createdAt, settings.timeZone), ofItsOwn, false)}: <a href={href({ name: 'programme', id: p.id })} className={s.quietLink}>{p.title}</a>
                    </p>
                    {listenedList(xs)}
                  </Fragment>
                ))}
              </>
            )}
          </div>
        )}
        {concerts.length > 0 && (
          <div className={s.journalPart}>
            <PartHead><Landmark size={15} strokeWidth={1.6} aria-hidden="true" className={s.hallMark} /> Heard live</PartHead>
            {concerts.map((c) => <ConcertEntry key={c.id} concert={c} />)}
          </div>
        )}
        {others.length > 0 && (
          <div className={`${s.journalPart} ${s.journalOffered}`}>
            <PartHead>{choice?.kind === 'chosen' ? 'Also offered' : 'Offered'}</PartHead>
            <ul className={s.offeredList} aria-label={choice?.kind === 'chosen' ? 'Also offered this week' : 'Offered this week'}>
              {others.map((o) => (
                <li key={o.id}>
                  <span className={s.quiet}>{o.title}</span>{' '}
                  {OPTION_WORD[o.status] && (
                    <span className={s.offeredSide}>
                      {/* A record, not an offer (26 December 2026): a path left open is taken from This week or Where next. */}
                      <span className={s.tag}>{OPTION_WORD[o.status]}</span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </>
    )
    return (
      // The week's number in the margin, a rule running down to the next: the journal reads as a timeline, not a feed.
      <MarginSection key={key} numbering="arabic" value={n || undefined} word="Week" always label={n ? `Week ${n}, ${wk.label}` : wk.label}>
        {folded && body
          ? <details className={s.weekFold}><summary>{head}</summary>{body}</details>
          : <>{head}{body}</>}
      </MarginSection>
    )
  }

  return (
    <div className={s.recordPage}>
      <p className={s.eyebrow}>Journal</p>
      <h1 className={s.title}>The weeks so far</h1>
      <p className={s.dek}>What was offered, which way you went, and what stayed with you.</p>

      {/* Beyond the weeks: Stats, and (in the main hall) concerts, as two cards of the journal's own (25 December 2026). */}
      <PageCards label="Beyond the weeks">
        <StatsCard />
        {/* Concerts stay with the main hall (app/room.ts). */}
        {room === 'journal' && (
          <PageCard icon={<Landmark size={16} strokeWidth={1.6} aria-hidden="true" />} head="Concerts" href={href({ name: 'concerts' })}
            line={data.nextConcert ? concertLine(data.nextConcert, 'Next') : data.lastConcert ? concertLine(data.lastConcert, 'Last') : 'What you hear live, kept here too'}
            action={<a href={href({ name: 'concert', id: 'new' })} className={s.textButton}>Add a concert</a>} />
        )}
      </PageCards>

      {data.entries.length === 0 && <Empty link={{ href: href({ name: 'week' }), label: 'This week' }}>Nothing here yet. Your first week begins on This week.</Empty>}

      {seasonsShown.map(({ n, entries }, i) => {
        const review = room === 'journal' ? data.seasons.find((x) => x.number === n) : undefined
        const label = data.first ? season(data.first, n, week.key).label : ''
        return (
          <section key={n} className={s.journalSeason} aria-label={seasonName(n)}>
            <h2 className={s.seasonHead}>
              <span>{seasonName(n)}</span>{label && <span className={s.seasonDates}>{label}</span>}
            </h2>
            {/* What the weeks' marks mean, once, under the first season's heading. */}
            {i === 0 && <ShapeKey />}
            {/* The season in review, kept with its season (journal only). */}
            {review && <p className={s.seasonReview}><a href={href({ name: 'season', n: review.number })} className={s.textButton}>{seasonName(review.number)} in review</a></p>}
            {entries.map((e) => weekView(e, n !== nowSeason))}
          </section>
        )
      })}
    </div>
  )
}
