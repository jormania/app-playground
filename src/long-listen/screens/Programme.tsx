import { screenListeningOf } from '../curation/ownListening'
import { SECTION, SectionLink } from '../components/SectionLink'
import { scrollMotion } from '../app/motion'
import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ComposerLink } from './Composer'
import { GoingCards, GoingToggle, useGoings } from '../components/Going'
import { Gloss } from '../components/Gloss'
import { Check, Printer } from 'lucide-react'
import type {
  Comparison, Explanation, Feedback, ListeningEvent, Programme, ProgrammeItem, ProgrammeOption, Recording, Resource, Theme, ThemeExploration, WeekRecord, Work,
} from '../domain/types'
import { latestFeedback, listeningState } from '../domain/listening'
import { useKept } from '../app/kept'
import { isoDateIn, sinceWords, weekFromKey } from '../domain/week'
import { INTERVAL_MINUTES, clockWords, intervalBefore, parseClock, sittingLengthWords, startTimes } from '../domain/sittings'
import { catalogueLine, whatAndWhen } from '../domain/workFacts'
import { sectionTitle } from '../domain/sections'
import { movementTitles, primeMinutes, roman, curly } from '../domain/programmeStyle'
import { programmeCreditRows } from '../components/Credits'
import { liveEvents, liveMatches, venueShort, whatIsOnAt, type LiveConcert } from '../live/live'
import type { Repo } from '../store/repo'
import { useLoad, useServices } from '../app/services'
import { currentRoom, roomPreferences } from '../app/room'
import { go, href, workAnchor } from '../app/router'
import { isLookingFor, onLookingChange, standInPass } from '../spotify/standInPass'
import { ifThereIsTime, usualWorksReached } from '../domain/pace'
import { resourcesByWork } from '../domain/resourceWorks'
import { setAsideProgrammes } from '../domain/library'
import { aboutDuration, isConfirmed, keepPlaylistCurrent, playedBy, saveProgrammePlaylist, spotifyCandidates, needsLook, verifyProgramme, type PlaylistMark } from '../spotify/verify'
import { onPlayerReading, pauseIfSounding, positionOf, usePlayerState } from '../app/playback'
import { playbackOf } from '../spotify/client'
import { useOnline } from '../../shared/useOnline'
import { RecordingBlock } from '../components/RecordingBlock'
import { FeedbackPanel, workTargets } from '../components/FeedbackPanel'
import { SkipWhy } from '../components/SkipWhy'
import { NeedsKey, Paragraphs, Problem, Waiting, messageOf, madeWords, webUrl } from '../components/common'
import { SittingCard } from '../components/SittingCard'
import { OpenPaths } from '../components/OpenPaths'
import { openPathsOf } from '../domain/openPaths'
import { Twisty } from '../components/Twisty'
import { ChoiceChips, ChoiceGroup, ConfirmModal, HintedAction } from '../../ds'
import { archiveNotebook } from '../notion/mirror'
import { WishForNextWeek } from '../components/WishForNextWeek'
import { ListeningRow, MoreContextRow, OnDemandRow, type StateChoice } from '../components/WorkRows'
import { heardAs, standInPlayersOf, standInsOf } from '../domain/standIns'
import { BackupNudge } from '../components/BackupNudge'
import { EveningMark, eveningWords, weeksTheme } from '../components/Evening'
import { eveningSeed, isOwnEvening, threadMembers } from '../domain/evenings'
import { useFollow } from '../app/follow'
import { ShapeNextWeek } from '../components/ShapeNextWeek'
import { shapeOpen, whereNextMoment } from '../domain/shaping'
import { AskForm } from '../components/AskForm'
import { StillWaitingFold, useStillWaiting } from '../components/StillWaitingLine'
import s from '../styles/editorial.module.css'
import { useTitle } from '../app/title'
import { whenWords } from '../domain/going'
import { passing } from '../curation/api'
import { WEEK_FORMS, inLanguage } from '../domain/types'
import { creditLine, displaySurname } from '../domain/identity'
import { ScoreMark } from '../components/ScoreMark'

interface Bundle {
  programme: Programme
  theme?: Theme
  exploration?: ThemeExploration
  firstExploration?: ThemeExploration
  week?: WeekRecord
  otherOptions: ProgrammeOption[]
  comparisons: Comparison[]
  /** Each item's stand-in, where Spotify lacked the curator's recording (domain/standIns.ts). */
  standIns: Map<string, string>
  recordings: Map<string, Recording>
  works: Map<string, Work>
  events: ListeningEvent[]
  feedback: Feedback[]
  resources: Resource[]
  resourcesSearched: boolean
  explanations: Map<string, Explanation>
  playlist?: PlaylistMark
  /** The week's main programme when this one is "more of this theme" or a sitting. */
  root?: Programme
  /** The thread's members (domain/evenings.ts): a sitting outside them is an evening of its own. */
  members: Set<string>
  /** "More of this theme" programmes made for the week's programme. */
  extensions: Programme[]
  /** Paths offered in earlier weeks and still open, newest first. */
  openPaths: ProgrammeOption[]
  /** The last few works, past what the listener usually reaches in a week: "if there's time" (domain/pace.ts). */
  ifTime: Set<string>
  /** Side-by-side pairs are the listener's choice (Settings → Same work, two perspectives). */
  pairs: boolean
}

async function loadBundle(repo: Repo, id: string): Promise<Bundle> {
  const programme = await repo.programmes.require(id)
  const [theme, exploration, week, events, feedback, allResources, searched, playlistMark] = await Promise.all([
    repo.themes.get(programme.themeId),
    repo.explorations.get(programme.explorationId),
    repo.weeks.get(programme.weekKey),
    screenListeningOf(repo),
    repo.feedback.all(),
    repo.resources.all(),
    repo.marks.get(`resources:${id}`),
    repo.marks.get(`playlist:${id}`),
  ])
  const items = programme.sections.flatMap((x) => x.items)
  const onRequest = await repo.comparisons.many(items.map((i) => `cmp:${id}:${i.id}`))
  const comparisons = [...(await repo.comparisons.many(programme.comparisonIds)), ...onRequest]
  const recIds = [...items.map((i) => i.recordingId), ...comparisons.flatMap((c) => c.perspectives.map((p) => p.recordingId))]
  const recordings = new Map((await repo.recordings.many(recIds)).map((r) => [r.id, r]))
  const works = new Map((await repo.works.many([...new Set(items.map((i) => i.workId))])).map((w) => [w.id, w]))
  // Written in another language than the curator writes in now: left out, so "More context" offers it afresh.
  const { language } = await repo.preferences()
  const explanations = new Map((await repo.explanations.many(items.map((i) => `${id}:${i.id}`))).filter((e) => inLanguage(e, language)).map((e) => [e.id.split(':').pop()!, e]))
  const explorations = theme ? await repo.explorations.many(theme.explorationIds) : []
  // The week's other directions — the latest three and any asked for before them, which were dropped
  // from view here once three new ones came, though they were still open.
  const otherOptions = week
    ? (await repo.options.many([...week.optionIds, ...(week.earlierOptionIds ?? [])])).filter((o) => o.id !== week.chosenOptionId && (o.status === 'offered' || o.status === 'open'))
    : []
  const rootId = programme.extends ?? programme.id
  const allProgrammes = await repo.programmes.all()
  const root = programme.extends ? allProgrammes.find((x) => x.id === programme.extends) : undefined
  const extensions = allProgrammes.filter((x) => x.extends === rootId).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  // The same paths, in the same order, as This week lists them.
  const weekOptions = week ? await repo.options.many([...week.optionIds, ...(week.earlierOptionIds ?? []), ...(week.chosenOptionId ? [week.chosenOptionId] : [])]) : []
  const openPaths = openPathsOf(await repo.options.all(), programme.weekKey, [programme.title, ...(theme ? [theme.title] : []), ...weekOptions.map((o) => o.title)])
  return {
    programme, theme, exploration, week, otherOptions, comparisons, standIns: standInsOf(comparisons), recordings, works, events, feedback,
    firstExploration: explorations.sort((a, b) => a.weekKey.localeCompare(b.weekKey))[0],
    resources: allResources.filter((r) => r.programmeId === id),
    resourcesSearched: Boolean(searched),
    explanations,
    playlist: playlistMark?.value as PlaylistMark | undefined,
    root,
    extensions,
    members: threadMembers(exploration ? [exploration] : []),
    openPaths,
    ifTime: ifThereIsTime(programme, usualWorksReached(allProgrammes, events, await repo.comparisons.all(), programme.weekKey, setAsideProgrammes(await repo.weeks.all(), await repo.explorations.all(), allProgrammes))),
    pairs: roomPreferences(await repo.preferences(), currentRoom()).pairs,
  }
}

export function ProgrammeScreen({ id, asThisWeek = false }: { id: string; asThisWeek?: boolean }) {
  const { repo } = useServices()
  const { data, error, loading, retry } = useLoad(() => loadBundle(repo, id), [id])
  useTitle(asThisWeek ? 'This week' : data?.programme.title)
  // Shown as This week itself, a link to "This week" would only lead back here: point to the Journal instead.
  const notFound = asThisWeek
    ? { text: 'This week’s programme can’t be found — perhaps it was cleared. The Journal keeps every week.', link: { href: href({ name: 'journal' }), label: 'Journal' } }
    : { text: 'There’s no such programme — perhaps an old link, or one from a journey started afresh.', link: { href: href({ name: 'week' }), label: 'This week' } }
  if (error) return <Problem error={error} onRetry={retry} notFound={notFound} />
  if (!data) return loading ? <Waiting>Opening the programme…</Waiting> : null
  return <ProgrammeView b={data} key={id} />
}

/**
 * What each kind of section is for, in the programme's sequence — the curator
 * names the role, the heading is its own; this line says where you are. A
 * sitting is one evening, so its guides say "evening" where a week's say "week".
 */
const ROLE_GUIDE: Record<string, (span: string) => string> = {
  start: (span) => `Where the ${span} begins: the piece the rest is heard against.`,
  then: () => 'The next step on from there.',
  context: () => 'Background: music that shows where the rest came from.',
  contrast: () => 'A change of light, chosen to push against what came before.',
  compare: () => 'The same idea from another angle.',
  deeper: () => 'Further in, for when the first pieces have settled.',
  coda: (span) => `A close to the ${span}.`,
}
const PAIR_GUIDE = 'One work in two recordings, side by side. Hear both: the difference between them is the point.'
const FURTHER_GUIDE = 'Optional: notes, essays, talks and filmed performances found for this programme.'

function stageWords(stage: number): string {
  return ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth'][stage] ?? `${stage}th`
}

export function ProgrammeView({ b }: { b: Bundle }) {
  const { journey, spotify, repo, bump, say, week, curatorReady, settings, room } = useServices()
  const [writingBackground, setWritingBackground] = useState(false)
  async function writeBackground() {
    setWritingBackground(true)
    try { await journey.background(b.programme.id); bump() } catch (e) { say(messageOf(e), 'danger') } finally { setWritingBackground(false) }
  }
  const look = settings.look
  const { programme: p } = b
  // With "hide what I skip" on, skipped works step out of the page — shown again, for now, on request.
  const [showSkipped, setShowSkipped] = useState(false)
  const skippedIds = new Set(p.sections.flatMap((x) => x.items).filter((i) => listeningState(b.events, itemRecordingIds(b, i)) === 'skipped').map((i) => i.id))
  const hiding = settings.hideSkipped && !showSkipped
  const shown = (item: ProgrammeItem) => !hiding || !skippedIds.has(item.id)
  // Skipped on this visit: asked why, once, where the work stood (it may just have stepped out of the page).
  const [askingWhy, setAskingWhy] = useState<ReadonlySet<string>>(new Set())
  const askWhy = (id: string, on: boolean) => setAskingWhy((was) => { const next = new Set(was); if (on) next.add(id); else next.delete(id); return next })
  const asked = (item: ProgrammeItem) => skippedIds.has(item.id) && askingWhy.has(item.id)
  const clock = useEveningClock(b, shown)
  // This week's programme — or "more of this theme" made for it.
  const isCurrent = p.weekKey === week.key && (b.week?.programmeId === p.id || (Boolean(p.extends) && b.week?.programmeId === p.extends))
  const setAside = b.week?.setAsideProgrammeIds.includes(p.id)
  // Confirm the programme's recordings on Spotify, quietly, a few at a time, and give every work Spotify
  // lacks its stand-in at once (spotify/standInPass.ts) — not only when it comes into view.
  // Then, once, the listening companion's notes for what's confirmed (the cheaper model, one call).
  const online = useOnline()
  useEffect(() => {
    // Stand-ins (a curator call each) only for this week's music, never for browsing an old or set-aside programme.
    const playing = p.weekKey === week.key && !setAside
    void (curatorReady && online && playing ? standInPass(repo, spotify, journey, b.programme.id, bump) : verifyProgramme(repo, spotify, b.programme.id, bump))
      .then(() => (curatorReady ? journey.companion(b.programme.id) : 0))
      .then((n) => { if (n) bump() })
      .catch(() => {})
  }, [b.programme.id, b.comparisons.length, spotify, repo, bump, curatorReady, journey, online, p.weekKey, week.key, setAside])

  // Further reading is a web search, the dearest thing the app used to do unasked: only its button starts it.
  const [searching, setSearching] = useState(false)

  const own = isOwnEvening(p, b.members)
  const first = b.firstExploration
  // An evening of its own is no visit to the thread: it isn't told as a return to it.
  const returning = !own && p.stage > 1 && first
  const shownItems = p.sections.flatMap((x) => x.items).filter(shown)
  // With two works or more the running order heads the music and says how long it runs; with one, the tools line does.
  const ordered = shownItems.length >= 2
  const length = lengthOf(b, shownItems)
  // The plate's figure: Spotify's lengths where confirmed, the curator's usual ones where not ("c." then).
  const plateMinutes = shownItems.reduce((n, item) => n + (lengthMs(b, item) ?? 0), 0)
  // Heard through: every work of it heard, or set aside, and at least one heard — said once, in its heading.
  const allStates = p.sections.flatMap((x) => x.items).map((item) => listeningState(b.events, itemRecordingIds(b, item)))
  const heardThrough = allStates.includes('heard') && allStates.every((st) => st === 'heard' || st === 'skipped')
  const heardWords = allStates.every((st) => st === 'heard') ? 'heard in full' : 'heard through, the rest skipped'
  const needsSpotify = needsSpotifyNote(b, spotify.connected)
  // Which part each shown work sits in, for the running head: "II · Where it leads".
  // A concert-shaped evening takes its interval before its last part (domain/sittings.ts).
  const shownSections = p.sections.filter((section) => section.items.some(shown))
  const intervalPart = intervalBefore(p.sitting?.shape, shownSections.map((x) => x.items.filter(shown).length)) >= 0 ? shownSections.length - 1 : -1
  const partOf = new Map(p.sections.filter((section) => section.items.some(shown)).flatMap((section, i) =>
    section.items.map((item) => [item.id, `${roman(i + 1)} · ${sectionTitle(section)}`] as [string, string])))

  // What the page is, over its title. This week's own programme says nothing: the tab above already names it
  // (26 December 2026, the owner's ask). The masthead dates this week; an earlier week's programme says which it was.
  const kind = [
    p.sitting && p.extends
      ? `${p.sitting.offRecord ? 'Off the record' : own ? 'An evening of its own' : `A sitting beside ${weeksTheme(p.weekKey === week.key)}`} · ${sittingLengthWords(p.sitting)} · ${madeWords(p.createdAt, settings.timeZone)}`
      : p.sitting ? `A sitting for tonight · ${sittingLengthWords(p.sitting)} · ${madeWords(p.createdAt, settings.timeZone)}`
        : p.extends ? 'More of this week’s theme' : isCurrent ? '' : setAside ? 'Set aside' : 'From the journal',
    p.weekKey !== week.key ? weekFromKey(p.weekKey).label : '',
  ].filter(Boolean).join(' · ')

  return (
    // One page however it was reached ("#/" as This week, "#/p/<id>" from the Journal): the folds opened on it are kept under this name.
    <article data-page={`programme:${p.id}`}>
      {/* The week's plate (the stage look, 25 December 2026): its eyebrow, title and dek on a field of the room's
          colour, with the week's figures and its drawing. In the classic look the wrapper draws nothing. */}
      <header className={s.plate}>
      {(kind || heardThrough) && (
        <p className={s.eyebrow}>
          {own && <><EveningMark />{' '}</>}
          {kind}
          {heardThrough && <span className={s.heardMark}>{kind ? ' · ' : ''}<Check size={14} strokeWidth={2} aria-hidden="true" className={s.hallMark} /> {heardWords}</span>}
        </p>
      )}
      {b.root && (p.sitting
        ? <EveningPlace p={p} root={b.root} own={own} current={p.weekKey === week.key} />
        : <p className={s.quiet}>Continues <a href={href({ name: 'programme', id: b.root.id })}>{b.root.title}</a>.</p>)}
      <h1 className={s.title}>{p.title}</h1>
      {p.dek && <p className={s.dek}>{p.dek}</p>}
      {look === 'stage' && shownItems.length > 0 && (
        <>
          <ScoreMark tone="plate" height={44} seed={p.id} parts={shownItems.map((item) => ({ title: item.proposed.work, ms: lengthMs(b, item) }))}
            states={shownItems.map((item) => listeningState(b.events, itemRecordingIds(b, item)))} className={s.plateScore} />
          <p className={s.plateFacts}>
            <span><b>{shownItems.length}</b> {shownItems.length === 1 ? 'work' : 'works'}</span>
            {plateMinutes > 0 && <span><b>{length.all ? '' : 'c. '}{hoursWords(plateMinutes)}</b> of music</span>}
            <ProgrammeTools b={b} showLength={false} onPlate />
          </p>
        </>
      )}
      </header>
      {/* The playlist is this evening's, so it sits with its title, before the week's other evenings are listed. */}
      {!(look === 'stage' && shownItems.length > 0) && <ProgrammeTools b={b} showLength={!ordered} />}
      <AlsoThisWeek extensions={b.extensions} members={b.members} current={p.id} isCurrent={isCurrent} timeZone={settings.timeZone} />
      {isCurrent && !p.extends && <BackupNudge />}

      {returning && (
        <div className={s.continuity}>
          <p className={s.eyebrow}>A returning thread · {stageWords(p.stage)} visit · first explored {sinceWords(first.weekKey, p.weekKey)}</p>
          {p.continuityNote && <p className={s.flush}>{p.continuityNote}</p>}
          {/* Where the earlier visits are told: the thread's own entry, its questions and where it could go. */}
          <p className={`${s.faint} ${s.mtSm} ${s.mb0}`}><a href={href({ name: 'threads' })} className={s.quietLink}>The thread so far</a></p>
        </div>
      )}

      {/* Concerts and Live in Bucharest are the journal's: the side room's music isn't played in those halls. */}
      {isCurrent && room === 'journal' && <LiveLine b={b} skip={settings.hideSkipped ? skippedIds : undefined} />}
      {/* A sitting always has its running order: one work or several, the evening is timed there. */}
      {ordered || clock ? <RunningOrder b={b} shown={shown} clock={clock} spotifyNote={needsSpotify} isCurrent={isCurrent} weekly={!p.extends} /> : needsSpotify && <SpotifyNote />}
      {settings.hideSkipped && skippedIds.size > 0 && (
        <p className={s.faint}>
          {showSkipped ? `Showing ${skippedIds.size} skipped ${skippedIds.size === 1 ? 'work' : 'works'}. ` : `${skippedIds.size} skipped ${skippedIds.size === 1 ? 'work' : 'works'} hidden. `}
          <button className={s.textButton} onClick={() => setShowSkipped(!showSkipped)}>{showSkipped ? 'Hide again' : 'Show'}</button>
        </p>
      )}

      <hr className={s.rule} />
      <Paragraphs text={p.introduction} className={s.lede} />

      {/* Read once: open the first time this programme is opened, folded on every visit after,
          so the running order isn't pushed down by what's already been read. */}
      {/* Written when opened (journey.background), as More context is; a programme from before has it already. */}
      {!(p.whyNow || p.historicalPlace || p.howTheyRelate) && curatorReady && (
        <OnDemandRow label="The background" writing={writingBackground} onAsk={() => void writeBackground()} />
      )}
      {(p.whyNow || p.historicalPlace || p.howTheyRelate) && (
        <Twisty label="The background" value="why now · where it sits · how they connect" readOnce={`background:${p.id}`}>
          <div className={s.asides}>
            {p.whyNow && <div className={s.aside}><h2 className={s.h3}>Why this, now</h2><p>{p.whyNow}</p></div>}
            {p.historicalPlace && <div className={s.aside}><h2 className={s.h3}>Where it sits</h2><p>{p.historicalPlace}</p></div>}
            {p.howTheyRelate && <div className={s.aside}><h2 className={s.h3}>How they connect</h2><p>{p.howTheyRelate}</p></div>}
          </div>
        </Twisty>
      )}

      <PinnedWork items={shownItems} parts={partOf} />
      {p.sections.filter((section) => section.items.some((x) => shown(x) || asked(x))).map((section, i) => {
        const items = section.items.filter((x) => shown(x) || asked(x))
        // A pulled line only where a part runs to two works or more: taken from the first work's
        // notes and set after that work, so it echoes from a distance, never beside its own sentence.
        return (
        <section key={section.id} aria-label={sectionTitle(section)} className={s.part}>
          {/* Between parts, a fleuron: the one place the page asks for a pause. */}
          {i > 0 && (i === intervalPart
            ? <p className={s.interval}>Interval{clock?.interval != null ? ` · ${clockWords(clock.interval)}` : ''}</p>
            : <p className={s.fleuron} aria-hidden="true"><span /></p>)}
          {/* Each part is named as a programme names its movements: a numeral, then the title. */}
          <h2 className={`${s.sectionHead} ${s.partHead}`}><span className={s.partNumeral}>{roman(i + 1)}</span>{sectionTitle(section)}</h2>
          {/* What the part is for; its place ("the second of three") is the numeral's job, and the running order's. */}
          {ROLE_GUIDE[section.role] && <p className={s.sectionGuide}>{ROLE_GUIDE[section.role](p.sitting ? 'evening' : 'week')}</p>}
          {section.note && <p className={s.sectionNote}>{section.note}</p>}
          {items.map((item) => !shown(item) ? (
            <aside key={item.id} ref={broughtIntoView} tabIndex={-1} className={s.landed} aria-label={`Skipped: ${item.proposed.work}`}>
              <p className={s.landedLead}>Skipped: {item.proposed.composer}’s {curly(item.proposed.work)}.</p>
              <SkipWhy workId={item.workId} programmeId={p.id} ids={itemRecordingIds(b, item)} events={b.events} feedback={b.feedback} onSaid={() => { askWhy(item.id, false); say('Noted.', 'success') }} />
              <button className={s.textButton} onClick={() => askWhy(item.id, false)}>Not now</button>
            </aside>
          ) : (
            <Fragment key={item.id}>
              <ItemView
                item={item}
                number={shownItems.findIndex((i) => i.id === item.id) + 1}
                at={clock?.starts.get(item.id) ?? null}
                b={b}
                comparison={b.comparisons.find((c) => c.id === `cmp:${p.id}:${item.id}`)}
                askingWhy={askingWhy.has(item.id)}
                onSkipped={() => askWhy(item.id, true)}
              />
              {/* One line of the part set large, as a booklet pulls a quotation: a landing place on a
                  long page. It repeats the notes above, so a screen reader skips it. */}
            </Fragment>
          ))}
        </section>
        )
      })}

      {b.comparisons.filter((c) => c.origin === 'programme').map((c) => (
        <section key={c.id} aria-label="Two perspectives">
          <h2 className={s.sectionHead}>Same work, two perspectives</h2>
          <p className={s.sectionGuide}>{PAIR_GUIDE}</p>
          <ComparisonView c={c} b={b} />
        </section>
      ))}

      {/* The music ends here: an ornament and one line close it, as a printed programme closes on its
          last work. What follows — further reading, where next — is the back of the booklet. */}
      {shownItems.length > 0 && (
        <p className={s.musicClose}>
          That’s the {p.sitting ? 'evening' : 'week'}: {shownItems.length} {shownItems.length === 1 ? 'work' : 'works'}{length.all ? `, ${aboutDuration(length.total)}` : ''}.
        </p>
      )}
      {p.sitting && p.closingNote && <p className={s.closingNote}>{p.closingNote}</p>}
      {shownItems.length > 0 && <Colophon b={b} items={shownItems} own={own} />}

      <ResourcesView b={b} searching={searching} onSearch={async () => {
        setSearching(true)
        try { await journey.resources(p.id, { again: b.resourcesSearched }); bump() } catch (e) { say(messageOf(e), 'danger') } finally { setSearching(false) }
      }} />

      <WhereNext b={b} isCurrent={Boolean(isCurrent)} own={own} />
    </article>
  )
}

/** A work's recordings as listening knows them: the curator's, and the stand-in that plays where Spotify lacks it. */
const itemRecordingIds = (b: Bundle, item: ProgrammeItem): string[] => heardAs(item, b.programme.id, b.standIns)

/**
 * The recording that plays for an item: the curator's, once Spotify has
 * confirmed it; otherwise its stand-in's, if that is confirmed; otherwise none.
 * The programme's length, its playlist and "the music runs" count this.
 */
function playableOf(b: Bundle, item: ProgrammeItem): Recording | undefined {
  return itemRecordingIds(b, item).map((id) => b.recordings.get(id)).find(isConfirmed)
}

/**
 * Spotify has none of the work's recordings: each one, the curator's and any stand-in's, looked for and not found.
 * Unchecked (Spotify not connected, or still looking) is not "none".
 */
function offSpotify(b: Bundle, item: ProgrammeItem): boolean {
  const ids = itemRecordingIds(b, item)
  return !playableOf(b, item) && ids.length > 0 && ids.every((id) => b.recordings.get(id)?.verification === 'not-found')
}

/** How long a work runs, as it plays (playableOf); undefined until Spotify has confirmed a recording of it. */
const durationOf = (b: Bundle, item: ProgrammeItem): number | undefined => playableOf(b, item)?.spotify?.durationMs || undefined

/** Minutes after midnight now, in the listener's zone. */
function minutesNowIn(timeZone: string, now = new Date()): number {
  const [h, m] = now.toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).split(':').map(Number)
  return h * 60 + m
}

/**
 * A sitting's clock (11 December 2026, the owner's ask: the whole picture, as a printed programme gives it):
 * given when the evening begins, when each work starts, the interval, and when it ends. Lengths are the
 * recordings' own once Spotify has them, and the work's usual length (the curator's) until then, so every work
 * has its time. While one of the works is sounding, it and the rest are timed from where the music is.
 */
interface EveningClock {
  startText: string
  setStart: (text: string) => void
  starts: Map<string, number | null>
  interval: number | null
  /** The work the interval comes before, by its place in the evening; -1 for none. */
  breakAt: number
  ends: number | null
  /** Some length is a usual one, not yet the recording's. */
  estimated: boolean
  /** Timed from the music sounding now. */
  live: boolean
}

function useEveningClock(b: Bundle, shown: (item: ProgrammeItem) => boolean): EveningClock | null {
  const { settings } = useServices()
  const player = usePlayerState()
  const [startText, setStart] = useKept(`sitting-start:${b.programme.id}`, 'device')
  const sitting = b.programme.sitting
  if (!sitting) return null
  const sections = b.programme.sections.filter((section) => section.items.some(shown))
  const items = sections.flatMap((section) => section.items.filter(shown))
  const breakAt = intervalBefore(sitting.shape, sections.map((section) => section.items.filter(shown).length))
  const start = parseClock(startText)
  const empty: EveningClock = { startText, setStart, starts: new Map(), interval: null, breakAt, ends: null, estimated: false, live: false }
  if (start === null) return empty
  let estimated = false
  const lengths = items.map((item) => {
    const own = durationOf(b, item)
    if (own) return own
    if (item.usualMinutes) { estimated = true; return item.usualMinutes * 60000 }
    return undefined
  })
  // The work sounding now: when it began, from how far into it the music is.
  let anchor: { index: number; at: number } | undefined
  items.forEach((item, index) => {
    const r = playableOf(b, item)
    if (anchor || !isConfirmed(r) || !player.np?.isPlaying) return
    const pos = positionOf(player.np, r.spotify.trackIds)
    if (!pos) return
    const before = (r.spotify.trackDurationsMs ?? []).slice(0, pos.index).reduce((n, ms) => n + (ms ?? 0), 0)
    let now = minutesNowIn(settings.timeZone)
    if (now < start - 720) now += 1440
    anchor = { index, at: now - (before + player.np.progressMs) / 60000 }
  })
  const { starts, interval, ends } = startTimes(start, lengths, breakAt, anchor)
  return { ...empty, starts: new Map(items.map((item, i) => [item.id, starts[i]])), interval, ends, estimated, live: Boolean(anchor) }
}

/** The next five minutes from now, as a clock time: "Now" on an evening about to begin. */
function soonClock(timeZone: string): string {
  return clockWords(Math.ceil(minutesNowIn(timeZone) / 5) * 5)
}

/** How long these works run together: the total of those known, how many are known, and whether that is all of them. */
/** A work's length for the stage's drawings: Spotify's where confirmed, else the curator's usual length. */
const lengthMs = (b: Bundle, item: ProgrammeItem): number | null => durationOf(b, item) ?? (item.usualMinutes ? item.usualMinutes * 60000 : null)


/** "1 h 22′", "48′": a figure for the plate, never wrapped. */
function hoursWords(ms: number): string {
  const min = Math.round(ms / 60000)
  return min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}′` : `${min}′`
}

function lengthOf(b: Bundle, items: ProgrammeItem[]): { total: number; known: number; all: boolean } {
  const known = items.map((i) => durationOf(b, i)).filter((ms): ms is number => Boolean(ms))
  return { total: known.reduce((n, ms) => n + ms, 0), known: known.length, all: known.length > 0 && known.length === items.length }
}

/**
 * Without Spotify, no recording on the page can be confirmed: said once, under
 * the running order, rather than under every work. Only while some recording
 * is still waiting for that — one Spotify has a near match for, or lacks, has
 * its own word in its block.
 */
function needsSpotifyNote(b: Bundle, connected: boolean): boolean {
  if (connected) return false
  return [...b.recordings.values()].some((r) => !isConfirmed(r) && r.verification !== 'not-found' && !(r.verification === 'unconfirmed' && r.spotify))
}

function SpotifyNote() {
  return <p className={s.note}>Connect Spotify in <SectionLink to={href({ name: 'settings' })} anchor={SECTION.spotify}>Settings</SectionLink> to confirm the exact recordings.</p>
}

/**
 * A slim line pinned to the top of the screen while you read inside a work
 * whose header has scrolled away: "6 · Arnold Bax — Tintagel". A long work
 * runs to several screens of notes, panels and pairs, and without it the
 * middle of one looks like the middle of any other. Tapping it goes back to
 * the work's start. Gone between works and above the first.
 */
function PinnedWork({ items, parts }: { items: ProgrammeItem[]; parts: Map<string, string> }) {
  const [current, setCurrent] = useState<number>(-1)
  const ids = items.map((i) => i.id).join('|')
  useEffect(() => {
    let frame = 0
    const check = () => {
      frame = 0
      setCurrent(items.findIndex((item) => {
        const el = document.getElementById(workAnchor(item.id))
        const head = el?.querySelector('[data-work-head]')
        // The header is above the screen and enough of the work is still on it to be "in" it.
        return Boolean(el && head && head.getBoundingClientRect().bottom < 0 && el.getBoundingClientRect().bottom > 72)
      }))
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(check) }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    check()
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids])
  const item = items[current]
  if (!item) return null
  return (
    <button
      type="button"
      className={s.pinnedWork}
      onClick={() => document.getElementById(workAnchor(item.id))?.scrollIntoView({ behavior: scrollMotion(), block: 'start' })}
      aria-label={`Back to the start of ${item.proposed.work}`}
    >
      {/* A running head, as a booklet's page carries one: the part above, the work beneath. */}
      {parts.get(item.id) && <span className={s.pinnedPart}>{parts.get(item.id)}</span>}
      <span className={s.pinnedInner}>
        <span className={s.pinnedNo}>{current + 1}</span>
        <span className={s.pinnedText}>{item.proposed.composer} — <em>{curly(item.proposed.work)}</em></span>
      </span>
    </button>
  )
}

/**
 * The back page: who wrote the notes and for which week, then the recordings,
 * one to a line, as a printed programme closes on its credits. Each is the
 * recording that plays — a stand-in's, where Spotify lacked the curator's.
 */
function Colophon({ b, items, own }: { b: Bundle; items: ProgrammeItem[]; own: boolean }) {
  const p = b.programme
  const players = standInPlayersOf(b.comparisons)
  const performers = (item: ProgrammeItem) => {
    const playing = playableOf(b, item)
    const proposed = playing && playing.id !== item.recordingId ? players.get(`cmp:${p.id}:${item.id}`)?.proposed ?? item.proposed : item.proposed
    return programmeCreditRows(proposed, item.proposed.composer).map(([name]) => name).join(', ')
  }
  return (
    <footer className={s.colophon} aria-label="Colophon">
      <p className={s.colophonLine}>Programme notes by the curator · {p.sitting ? `${own ? 'an evening of its own' : 'a sitting'}, ` : ''}{weekFromKey(p.weekKey).label}</p>
      <p className={s.colophonHead}>The recordings</p>
      <ol className={s.colophonList}>
        {items.map((item) => (
          <li key={item.id}><em>{curly(item.proposed.work)}</em>{performers(item) ? ` — ${performers(item)}` : ''}</li>
        ))}
      </ol>
    </footer>
  )
}

const STATE_TAG: Record<string, string> = { listening: 'started', heard: 'heard', skipped: 'skipped' }

/**
 * The week's music at a glance, before the essay: every work in order, with
 * when it was written, how long it runs, and where you stand with it. On a phone the essay is two screens long, and this
 * is what makes the music findable without scrolling past it. Each line jumps
 * to its work (by scrolling — the URL hash belongs to the router).
 */
function RunningOrder({ b, shown, clock, spotifyNote, isCurrent, weekly }: { b: Bundle; shown: (item: ProgrammeItem) => boolean; clock: EveningClock | null; spotifyNote: boolean; isCurrent: boolean; weekly: boolean }) {
  const player = usePlayerState()
  const { settings, week } = useServices()
  const rows = b.programme.sections.flatMap((section) => section.items.filter(shown).map((item) => ({ item, section })))
  // The part's numeral, counted as the page counts its parts: only those with a work shown.
  const parts = b.programme.sections.filter((section) => section.items.some(shown)).map((section) => section.id)
  const partNo = (id: string) => parts.indexOf(id) + 1
  // How long it runs is said here, once (the tools line keeps it only when there is no running order).
  // Partly known, it says how many it counts: a total of two works must not read as the week's.
  const length = lengthOf(b, rows.map(({ item }) => item))
  const lengthWords = length.known === 0 ? '' : length.all ? ` · ${aboutDuration(length.total)}` : ` · ${aboutDuration(length.total)} for the ${length.known} confirmed`
  const jump = (id: string) => document.getElementById(workAnchor(id))?.scrollIntoView({ behavior: scrollMotion(), block: 'start' })
  // A sitting is one evening: given when it begins, each work gets its time, as a hall's programme prints it, a
  // concert-shaped evening its interval, and the evening its end (useEveningClock). Kept on this device only.
  const { settings: { timeZone } } = useServices()
  const breakAt = clock?.breakAt ?? -1
  // The work Spotify is on now, if it's one of these, is marked in the list.
  const onNow = (rid: string) => {
    const r = b.recordings.get(rid)
    return isConfirmed(r) ? positionOf(player.np, r.spotify.trackIds) : null
  }
  // Where you are mid-week: once something has been begun, the first work not yet heard (nor skipped, nor
  // sounding now) is marked "next" — the place to pick up from, found at a glance on a long page.
  const states = rows.map(({ item }) => listeningState(b.events, itemRecordingIds(b, item)))
  // Not to be heard here, most likely (26 December 2026, the owner's ask): Spotify has none of its recordings, the
  // curator's or a stand-in's. A work already begun, heard or skipped keeps its state.
  const off = rows.map(({ item }, n) => states[n] === 'not-started' && offSpotify(b, item))
  const begun = states.some((st) => st !== 'not-started')
  const nextAt = begun ? rows.findIndex(({ item }, n) => (states[n] === 'not-started' || states[n] === 'listening') && !off[n] && !itemRecordingIds(b, item).some((rid) => onNow(rid))) : -1
  // The week's last days, said once and only on the week's own programme: Saturday "ends tomorrow", Sunday "ends tonight".
  // A sitting or more of the theme is one evening's music; the week's end is not its business.
  const today = isoDateIn(new Date(), settings.timeZone)
  const endsSoon = isCurrent && weekly && states.some((st) => st === 'not-started' || st === 'listening')
    ? (today === week.endsOn ? 'The week ends tonight' : addDays(today, 1) === week.endsOn ? 'The week ends tomorrow' : null)
    : null
  return (
    <nav className={s.runningOrder} aria-label="This week’s music">
      {/* In the stage look the plate above says this (works, length): the line is for the classic look and print. */}
      <p className={`${s.panelHead} ${s.roHead}`}>
        {`The music · ${rows.length} works${lengthWords}`}
      </p>
      {spotifyNote && <SpotifyNote />}
      {clock && (
        <p className={s.startRow}>
          <label htmlFor={`start-${b.programme.id}`}>Begins at</label>
          <input id={`start-${b.programme.id}`} className={s.input} type="time" value={clock.startText} onChange={(e) => clock.setStart(e.target.value)} />
          <button type="button" className={`${s.textButton} ${s.quietButton}`} onClick={() => clock.setStart(soonClock(timeZone))}>Now</button>
        </p>
      )}
      {clock?.live && <p className={s.faint}>Timed from the music playing now.</p>}
      {/* Grouped by section, each under its heading: the part of the week a
          work belongs to is said once above it, not in the space a state tag
          needs — where it used to vanish as soon as each work had a state. */}
      <ol className={s.roList}>
        {rows.map(({ item, section }, n) => {
          const state = listeningState(b.events, itemRecordingIds(b, item))
          const now = itemRecordingIds(b, item).map(onNow).find(Boolean) ?? null
          const firstOfSection = n === 0 || rows[n - 1].section.id !== section.id
          // When it was written (the curator's date for the work) and how long it runs, where known.
          const meta = [b.works.get(item.workId)?.composed?.trim(), primeMinutes(durationOf(b, item) ?? (item.usualMinutes ? item.usualMinutes * 60000 : undefined))].filter(Boolean).join(' · ')
          const at = clock?.starts.get(item.id)
          return (
            <li key={item.id} aria-current={now ? 'true' : undefined}>
              {n === breakAt && <p className={s.interval}>Interval{clock?.interval != null ? ` · ${clockWords(clock.interval)}` : ''} · {INTERVAL_MINUTES} minutes</p>}
              {firstOfSection && <p className={s.roGroup}><span className={s.partNumeral}>{roman(partNo(section.id))}</span>{sectionTitle(section)}</p>}
              <button type="button" className={off[n] ? `${s.roRow} ${s.roOff}` : s.roRow} onClick={() => jump(item.id)}>
                <span className={s.roNo}>{n + 1}</span>
                <span className={s.roText}>
                  <span className={s.roComposer}>{item.proposed.composer}</span>
                  <span className={s.roWork}>{curly(item.proposed.work)}</span>
                  {(meta || at != null) && <span className={s.roMeta}>{at != null && <span className={s.roClock}>{clockWords(at)}</span>}{at != null && meta ? ' · ' : ''}{meta}</span>}
                  {b.ifTime.has(item.id) && <span className={s.roIfTime}>if there’s time</span>}
                </span>
                <span className={s.roSide}>
                  {now
                    ? <span className={`${s.tag} ${s.tagOn}`}>{now.playing ? 'playing' : 'paused'}</span>
                    : n === nextAt
                    ? <span className={`${s.tag} ${s.tagNext}`}>{state === 'listening' ? 'pick up' : 'next'}</span>
                    : off[n]
                    ? <span className={`${s.tag} ${s.tagSkipped}`}>not on Spotify</span>
                    : STATE_TAG[state]
                    ? <span className={`${s.tag} ${state === 'heard' ? s.tagOn : ''}`}>{STATE_TAG[state]}</span>
                    : null}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {/* The evening's end, as a programme prints it after the last work: said only when every length is known. */}
      {clock?.ends != null && (
        <p className={s.roEnd}>
          Ends about <span className={s.roClock}>{clockWords(clock.ends)}</span>
          {clock.estimated && <span className={s.faint}> · from usual lengths, until Spotify confirms each recording</span>}
        </p>
      )}
      {clock && clock.startText && clock.ends == null && <p className={s.faint}>Some works have no length yet: their times follow once Spotify confirms the recordings.</p>}
      {/* The week's last days, said once. The ways on are at the foot of the page, reached as a programme is: by reading down to them. */}
      {isCurrent && weekly && endsSoon && <p className={s.roFoot}>{endsSoon} — what isn’t heard stays in the Journal.</p>}
    </nav>
  )
}


function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** The work above it has just folded away, a screen or two tall: the question it left is brought to where the listener was looking. */
function broughtIntoView(el: HTMLElement | null) {
  el?.focus({ preventScroll: true })
  el?.scrollIntoView({ block: 'center' })
}

function ItemView({ item, number, at = null, b, comparison, askingWhy = false, onSkipped }: {
  item: ProgrammeItem; number: number; at?: number | null; b: Bundle; comparison?: Comparison
  /** Skipped a moment ago: its row stays open on the reason. */
  askingWhy?: boolean
  onSkipped?: () => void
}) {
  const { journey, bump, say, spotify, curatorReady } = useServices()
  const pid = b.programme.id
  const state = listeningState(b.events, itemRecordingIds(b, item))
  const recording = b.recordings.get(item.recordingId)
  const [explaining, setExplaining] = useState(false)
  const [comparing, setComparing] = useState(false)
  const explanation = b.explanations.get(item.id)
  const work = b.works.get(item.workId)
  // What it is and when, in words; the catalogue number translated beneath it. The year itself only where no
  // running order above already gives it (a programme of one work).
  const listed = b.programme.sections.reduce((n, x) => n + x.items.length, 0) >= 2
  // An album keeps its year, always (28 December 2026, the owner's ask): "Album · made 1972, about 55 years ago".
  const whatWhen = whatAndWhen(work?.form, work?.composed, new Date(), !listed || Boolean(item.proposed.album), item.proposed.album ? 'made' : 'written')
  const catalogue = catalogueLine(work?.catalogue ?? item.proposed.catalogue, item.proposed.composer)
  // How long it runs, as a programme prints it, and its movements — both only once Spotify has confirmed the recording that plays.
  // The recording's length, or until Spotify has it the work's usual one (both read "c.").
  const duration = primeMinutes(durationOf(b, item) ?? (item.usualMinutes ? item.usualMinutes * 60000 : undefined))
  const movements = movementTitles(playableOf(b, item)?.spotify?.trackNames)

  // Sounding on Spotify while nothing at all is recorded of it (resumed, or started in Spotify itself):
  // what is playing is the truth — recorded once as begun, as a tap on Play would have. Only from a real
  // reading (never the state shown the moment Play is tapped, which Play itself records), and never over
  // anything the listener said: a "Not started" they chose stands.
  const sounding = playableOf(b, item)
  const nothingRecorded = !b.events.some((e) => itemRecordingIds(b, item).includes(e.recordingId))
  const notedStart = useRef(false)
  const latestStart = useRef({ sounding, nothingRecorded })
  latestStart.current = { sounding, nothingRecorded }
  useEffect(() => onPlayerReading((np) => {
    const { sounding: rec, nothingRecorded: fresh } = latestStart.current
    if (!rec?.spotify || !fresh || notedStart.current || !playbackOf(np, rec.spotify.trackIds)?.playing) return
    notedStart.current = true
    void journey.markListening({ recordingId: rec.id, workId: item.workId }, 'play-started', pid, 'app').then(bump, () => {})
  }), [journey, item.workId, pid, bump])

  // Once per tap, like "I’ve heard it" in the listening view: a ref, since two
  // taps in one frame both see the state as it was before either was kept.
  const writing = useRef(false)
  async function once(write: () => Promise<unknown>) {
    if (writing.current) return
    writing.current = true
    try {
      await write()
      bump()
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      writing.current = false
    }
  }

  function mark(to: StateChoice) {
    // Tapping where you already are says nothing new: recording it again would
    // add a second "heard" (or a reset) to the listening the curator reads.
    if (to.value === state) return
    return once(async () => {
      await journey.markListening({ ...item, recordingId: playedId }, to.kind, pid)
      if (to.value === 'skipped') onSkipped?.()
      // Skipped while it sounds: it stops (app/playback.ts).
      if (to.value === 'skipped') await pauseIfSounding(spotify, b.recordings.get(playedId)?.spotify?.trackIds)
    })
  }

  const knewIt = Boolean(latestFeedback(b.feedback, item.workId).known)
  const toggleKnown = () => once(() => journey.markKnown(item.workId, !knewIt, pid))

  async function explain() {
    setExplaining(true)
    try { await journey.explain(pid, item.id); bump() } catch (e) { say(messageOf(e), 'danger') } finally { setExplaining(false) }
  }

  /** True once the curator has been asked and answered (or Spotify truly has nothing, or asking again would fail the same way); false when a later try may succeed. */
  async function compare(mustBeOnSpotify = false, quiet = false): Promise<boolean> {
    setComparing(true)
    try {
      // Whether Spotify has the work at all, asked in code: the curator never sees what Spotify has (Developer Policy III.14).
      const candidates = mustBeOnSpotify && spotify.connected ? await spotifyCandidates(spotify, item.proposed, 1) : undefined
      if (mustBeOnSpotify && candidates && candidates.length === 0) {
        if (!quiet) say('Spotify has no recording of this work that the app could find.')
        return true
      }
      await journey.compare(pid, item.id, { mustBeOnSpotify })
      bump()
      return true
    } catch (e) {
      if (!quiet) say(messageOf(e), 'danger')
      return !passing(e)
    } finally {
      setComparing(false)
    }
  }

  // Where Spotify truly lacks the curator's recording. Its stand-in is chosen by the page's pass, for every
  // work at once (spotify/standInPass.ts); here only the waiting line while one is looked for.
  const missing = recording?.verification === 'not-found' && !needsLook(recording)
  const lookingNow = useSyncExternalStore(onLookingChange, () => isLookingFor(pid, item.id))
  const standIn = comparison?.standIn ? comparison : undefined
  // What is reacted to is the recording that plays: the stand-in's own, where Spotify lacks the curator's.
  const playedId = standIn && !isConfirmed(recording) && standIn.perspectives[1] ? standIn.perspectives[1].recordingId : item.recordingId
  // Heard, and nothing said yet about the recording that played: the question is put, open.
  const feedbackPending = state === 'heard' && !b.feedback.some((f) => f.target.id === playedId)

  const standInShown = Boolean(standIn) && !isConfirmed(recording)
  // Only where the work has no list of its own: written for the same music, the stand-in's line said again
  // what the list already says, in other words ("recedes at the close" under "the close, where everything retreats").
  const standInListenFor = standInShown && !item.listenFor.length ? standIn?.perspectives[1]?.listenFor : undefined
  // The way most listening happens: the work on a screen of its own, while it plays — set like
  // Play (the same shape and height), outlined so Play stays first, and plainly a way to another screen.
  // It sits straight under the Play that plays: the stand-in's, where there is one.
  // Only once there is a recording to follow (28 November 2026): beside "isn't on Spotify" it promised a listening
  // with nothing to play. Without Spotify connected at all it stays, for the notes and questions alone.
  const playable = Boolean(playableOf(b, item))
  // Beside Play as twin pills, for the curator's recording and a stand-in alike (15 December 2026: the stand-in's
  // sat on a row of its own under a narrow Play).
  const listenAlong = spotify.connected && !playable ? undefined : { href: href({ name: 'listen', programmeId: pid, itemId: item.id }), playable }

  return (
    <div className={s.item} id={workAnchor(item.id)}>
      <header className={s.workHead} data-work-head="">
        {/* The duration where a programme prints it: at the end of the line, across from the composer. */}
        <p className={`${s.composer} ${s.workHeadLine}`}>
          <span className={s.workHeadWho}><span className={s.itemNo}>{number}</span><ComposerLink name={item.proposed.composer} /></span>
          {/* On an evening with its start set, the time the work begins, as on the running order. */}
          {(duration || at != null) && <span className={s.workDuration}>{at != null && <span className={s.roClock}>{clockWords(at)}</span>}{at != null && duration ? ' · ' : ''}{duration}</span>}
        </p>
        <h3 className={s.work}>{curly(item.proposed.work)}</h3>
        {whatWhen && <p className={s.workMeta}>{whatWhen}</p>}
        {/* Past what the week usually holds for you: to hear if the week allows, not owed. */}
        {b.ifTime.has(item.id) && <p className={s.workIfTime}>If there’s time — past what a week usually holds for you</p>}
        {catalogue && <p className={s.workCatalogue}>{catalogue}</p>}
        {/* The movements, as the programme lists them under the title — this recording's own, as its album divides them. */}
        {movements.length > 0 && (
          <ol className={s.workMovements} aria-label="Movements">
            {movements.map((m, i) => <li key={i}><span className={s.movementNumeral}>{m.numeral}.</span> <em>{m.title}</em></li>)}
          </ol>
        )}
        {/* The stage look's drawing of the work: a cluster per movement, as long as the movement. */}
        <ScoreMark seed={item.workId} className={s.workScore}
          parts={movements.length > 0 ? movements.map((m, i) => ({ title: m.title, ms: playableOf(b, item)?.spotify?.trackDurationsMs?.[i] ?? null })) : [{ title: item.proposed.work, ms: null }]}
          labels={movements.length > 1 ? movements.map((m) => m.numeral) : undefined} />
      </header>

      {/* A work in parts, each under a small heading and a hairline (29 October 2026, variant A):
          the work, its recording, what to listen for, and the listener's own. */}
      <section className={`${s.workPart} ${s.workPartFirst}`}>
        <p className={s.workPartHead}>The work</p>
        {/* The notes open as a booklet's essays do: their first line in small capitals. */}
        <div className={`${s.prose} ${s.workWhy}`}><p><Gloss text={item.why} /></p></div>
        {item.revisitReason && <p className={`${s.continuity} ${s.flush} ${s.mtSm}`}>{item.revisitReason}</p>}
      </section>

      <section className={s.workPart}>
      <RecordingBlock
        label={null}
        head="The recording"
        proposed={item.proposed}
        recording={recording}
        onOpened={(how) => { notedStart.current = true; void journey.markListening(item, how, pid, 'app').then(bump, (e: unknown) => say(messageOf(e), 'danger')) }}
        onFindAlternative={comparison?.standIn || comparing ? undefined : () => void compare(true)}
        standInBelow={Boolean(standIn)}
        durationAbove={Boolean(duration) && Boolean(isConfirmed(recording))}
        listenAlong={standInShown && standIn?.perspectives[1] ? undefined : listenAlong}
      />
      {(comparing || lookingNow) && missing && <Waiting inline>Finding a recording of this work that Spotify has…</Waiting>}
      {standInShown && standIn && <StandInView c={standIn} b={b} itemId={item.id} listenAlong={listenAlong} />}
      {/* Read once: open the first time, then one line that still says who and why. */}
      {/* About the curator's recording: while a stand-in plays in its place, the stand-in's own framing speaks instead. */}
      {/* When Spotify credits other performers than the curator named, the reason was written for the curator's
          choice, not for what plays (27 December 2026 audit: "Järvi's Paris reading" over the Scottish orchestra):
          said so in its name and its first words. */}
      {item.whyThisRecording && !standInShown && !noChoice(item.whyThisRecording) && (() => {
        const other = recording ? playedBy(item.proposed, recording).instead.length > 0 : false
        return (
          <Twisty label={other ? 'Why the curator’s choice' : 'Why this recording'} value={item.whyThisRecording} preview readOnce={`why-recording:${pid}:${item.id}`}>
            {other && <p className={s.faint}>Written for {creditLine(item.proposed)}, not the recording Spotify plays.</p>}
            <p>{item.whyThisRecording}</p>
          </Twisty>
        )
      })()}
      </section>

      {/* One "Listen for": the work's list, or — only where it has none — the one thing the curator wrote
          for the stand-in (two headings stood one above the other, 1 November 2026). */}
      {(item.listenFor.length > 0 || standInListenFor) && (
        <section className={s.workPart}>
          <p className={s.workPartHead}>Listen for</p>
          <ul className={s.listenFor}>
            {item.listenFor.map((l, i) => <li key={i}><Gloss text={l} /></li>)}
            {standInListenFor && <li><em>In this recording:</em> <Gloss text={standInListenFor} /></li>}
          </ul>
        </section>
      )}

      {/* The work closes on one quiet line, as a printed programme would end on
          the music: where you stand with it, folded to a word, and the ways on as
          plain links. The choices open in place; while a hearing waits for a word
          on how it landed, the fold stays open, as the box it replaced did. */}
      <div className={`${s.workPart} ${s.workClose}`}>
        <p className={s.workPartHead}>Yours</p>
        <ListeningRow work={item.proposed.work} state={state} open={feedbackPending || (askingWhy && state === 'skipped')} onPick={(to) => { void mark(to) }}>
          {state === 'skipped' && (
            <div className={s.workFeedback}>
              <SkipWhy workId={item.workId} programmeId={pid} ids={itemRecordingIds(b, item)} events={b.events} feedback={b.feedback} />
            </div>
          )}
          {/* Skipped, the same is one of the reasons above. */}
          {state !== 'skipped' && <div className={s.switchRow}>
            <div>
              <label htmlFor={`knew-${item.id}`} className={s.settingLabel}>I knew this one already</label>
              {knewIt && <p className={s.settingHint}>The curator won’t count it as a discovery.</p>}
            </div>
            <input id={`knew-${item.id}`} type="checkbox" role="switch" className={s.switch} checked={knewIt} onChange={() => void toggleKnown()} />
          </div>}
          {(state === 'heard' || state === 'listening' || b.feedback.some((f) => (f.reaction || f.note) && (f.target.id === playedId || f.target.id === item.workId))) && (
            <div className={s.workFeedback}>
              <FeedbackPanel
                key={`${item.id}-${state}`}
                programmeId={pid}
                feedback={b.feedback}
                startOpen={feedbackPending}
                targets={workTargets(item, playedId)}
              />
            </div>
          )}
        </ListeningRow>

        {/* Asked for, read once (open the time it arrives), then folded to its heading — a row like the one above. */}
        <MoreContextRow explanation={explanation} readKey={`context:${pid}:${item.id}`} writing={explaining} canAsk={curatorReady} onAsk={() => void explain()} />
        {!comparison && b.pairs && curatorReady && (
        <nav className={s.goFurther} aria-label={`Go further with ${item.proposed.work}`}>
          <button className={`${s.textButton} ${s.quietButton}`} onClick={() => void compare()} disabled={comparing}>
            {comparing ? 'Choosing a second recording…' : 'Another perspective'}
          </button>
        </nav>
        )}
      </div>

      {comparison && !standIn && <ComparisonView c={comparison} b={b} />}

    </div>
  )
}


/**
 * Where a sitting stands: in the week of its programme, on its own terms or
 * beside the theme — and the one tap that moves it (Journey.placeEvening). An
 * evening of its own can also be followed: three directions from it, and only
 * then a thread.
 */
function EveningPlace({ p, root, own, current }: { p: Programme; root: Programme; own: boolean; current: boolean }) {
  const { journey, bump, say, curatorReady, room, elsewhere, switchRoom, notion } = useServices()
  const [asking, setAsking] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [moving, setMoving] = useState(false)
  // Gone for good (Journey.removeSitting), and its page in the notebook to Notion's trash.
  // Only a sitting for tonight has it (Journey.removeSitting refuses the rest); asked twice, never at one tap.
  async function remove() {
    setRemoving(false)
    setMoving(true)
    try {
      const row = notion ? await journey.repo.notion.get(`programme:${p.id}`) : undefined
      await journey.removeSitting(p.id)
      if (notion && row) await archiveNotebook(notion.call, journey.repo, [row]).then(() => journey.repo.notion.delete(row.key)).catch(() => {})
      say('Evening removed.', 'success')
      bump()
      go({ name: 'programme', id: root.id })
    } catch (e) {
      say(messageOf(e), 'danger')
      setMoving(false)
    }
  }
  const removeLink = <><span className={s.dotSep}>{' · '}</span><button className={`${s.textButton} ${s.quietButton}`} onClick={() => setRemoving(true)} disabled={moving}>Remove this evening</button></>
  const removeConfirm = (
    <ConfirmModal
      isOpen={removing}
      title="Remove this evening for good?"
      variant="danger"
      cancelText="Keep it"
      message={`This can’t be undone. “${p.title}” goes from the week, the Journal, the Library and your Notion notebook (to Notion’s trash), with what you heard and said of it. ${p.sitting?.offRecord ? 'It was off the record, so the curator never read it.' : 'What the curator has already read of it stays read.'}`}
      confirmText="Remove it"
      onConfirm={() => void remove()}
      onCancel={() => setRemoving(false)}
    />
  )
  // Into the side room (curation/moveEvening.ts): the evening leaves the journal whole, and opens there.
  async function moveToSide() {
    setAsking(false)
    setMoving(true)
    try {
      const moved = await journey.moveEvening(p.id, elsewhere.journey)
      // Its row in the main hall's notebook goes to Notion's trash: the side room's notebook writes its own.
      if (notion) {
        const row = await journey.repo.notion.get(`programme:${p.id}`)
        if (row) await archiveNotebook(notion.call, journey.repo, [row]).then(() => journey.repo.notion.delete(row.key)).catch(() => {})
      }
      say('Moved to the side room, on the record there: what you say of it now teaches the side room.', 'success')
      history.replaceState(history.state, '', `${window.location.pathname}${window.location.search}${href({ name: 'programme', id: moved.id })}`)
      switchRoom(elsewhere.room, { here: true })
    } catch (e) {
      say(messageOf(e), 'danger')
      setMoving(false)
    }
  }
  const { following, follow } = useFollow()
  async function place(withTheme: boolean) {
    setMoving(true)
    try {
      await journey.placeEvening(p.id, withTheme)
      bump()
      say(withTheme ? `Now with “${root.title}”, in its thread.` : 'Now an evening of its own: in the week’s timeline, outside the thread.', 'success')
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setMoving(false)
    }
  }
  const seed = eveningSeed(p)
  async function setOff(off: boolean) {
    setMoving(true)
    try {
      await journey.setOffRecord(p.id, off)
      bump()
      say(off ? 'Off the record: nothing said of this evening reaches the curator.' : 'Back on the record: what you said of it is read into your taste.', 'success')
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setMoving(false)
    }
  }
  // Off the record, said first and in the accent: the one thing about this evening not to forget.
  if (p.sitting?.offRecord) {
    return (
      <>
      <p className={s.offRecordNote}>
        Off the record: what you say about this evening stays out of your taste profile and everything the curator reads.{' '}
        <button className={`${s.textButton} ${s.quietButton}`} onClick={() => void setOff(false)} disabled={moving}>Put it on the record</button>
        {/* An evening that belongs to the side room's music can go there, and teach it instead (app/room.ts). */}
        {room === 'journal' && <><span className={s.dotSep}>{' · '}</span><button className={`${s.textButton} ${s.quietButton}`} onClick={() => setAsking(true)} disabled={moving}>Move it to the side room</button></>}
        {removeLink}
      </p>
      {removeConfirm}
      <ConfirmModal
          isOpen={asking}
          title="Move this evening to the side room?"
          message="It leaves the main hall, with what you heard and said of it, and goes on the record in the side room: there, what you said teaches the side room’s taste. The main hall’s curator never reads it."
          confirmText="Move it"
          onConfirm={() => void moveToSide()}
          onCancel={() => setAsking(false)}
        />
      </>
    )
  }
  return (
    <>
    <p className={s.quiet}>
      {own ? 'In the week of ' : 'Beside '}<a href={href({ name: 'programme', id: root.id })}>{root.title}</a>{own ? ', on its own terms.' : ', in its thread.'}{' '}
      <button className={`${s.textButton} ${s.quietButton}`} onClick={() => void place(own)} disabled={moving}>
        {own ? `Belongs with ${weeksTheme(current)}` : 'Make it an evening of its own'}
      </button>
      {own && curatorReady && (
        <><span className={s.dotSep}>{' · '}</span><button className={`${s.textButton} ${s.quietButton}`} onClick={() => void follow(seed)} disabled={following !== null}>{following === seed ? 'The curator is finding three…' : 'Ask for three directions from this evening'}</button></>
      )}
      <span className={s.dotSep}>{' · '}</span><button className={`${s.textButton} ${s.quietButton}`} onClick={() => void setOff(true)} disabled={moving}>Keep it off the record</button>
      {removeLink}
    </p>
    {removeConfirm}
    </>
  )
}

/**
 * What was made beside this programme: a sitting for tonight, or more of its
 * theme. They are programmes of their own, joined to this one's thread, and used
 * to be found only in a fold at the very foot of the page ("More of this theme ·
 * 1 so far") — so an evening asked for in the morning was gone by the evening.
 * Said at the top instead, in the order they were made, each with what it is and when.
 */
function AlsoThisWeek({ extensions, members, current, isCurrent, timeZone }: { extensions: Programme[]; members: Set<string>; current: string; isCurrent: boolean; timeZone: string }) {
  const others = extensions.filter((x) => x.id !== current).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  if (!others.length) return null
  return (
    <nav className={s.alsoThisWeek} aria-label={isCurrent ? 'Also this week' : 'Also that week'}>
      <p className={`${s.eyebrow} ${s.flush}`}>{isCurrent ? 'Also this week' : 'Also that week'}</p>
      <ul>
        {others.map((x) => (
          <li key={x.id}>
            {isOwnEvening(x, members) && <><EveningMark />{' '}</>}
            <a href={href({ name: 'programme', id: x.id })}>{x.title}</a>
            <span className={s.faint}>
              {' · '}
              {x.sitting
                ? `${eveningWords(madeWords(x.createdAt, timeZone), isOwnEvening(x, members), isCurrent)}, ${sittingLengthWords(x.sitting)}${x.sitting.offRecord ? ', off the record' : ''}${x.sitting.request ? ` — “${x.sitting.request}”` : ''}`
                : `${madeWords(x.createdAt, timeZone)} · more of this theme`}
            </span>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * The recording that takes the place of one Spotify doesn't have. The
 * curator's original choice stays above it, as written; this is the one to
 * press play on, chosen from Spotify's own list of recordings of the work.
 */
function StandInView({ c, b, itemId, listenAlong }: { c: Comparison; b: Bundle; itemId: string; listenAlong?: { href: string; playable: boolean } }) {
  const { journey, bump, say, repo, spotify, curatorReady } = useServices()
  const [asking, setAsking] = useState(false)
  const pv = c.perspectives[1]
  if (!pv) return null
  const rec = b.recordings.get(pv.recordingId)
  // Every stand-in missed: the curator is asked afresh, with each one tried ruled out (21 December 2026),
  // and the new list is looked up on Spotify as the first one was.
  async function askAgain() {
    setAsking(true)
    try {
      await journey.compare(b.programme.id, itemId, { mustBeOnSpotify: true, fresh: true })
      bump()
      await standInPass(repo, spotify, journey, b.programme.id, bump)
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setAsking(false)
      bump()
    }
  }
  const missed = rec?.verification === 'not-found'  && curatorReady && spotify.connected
  return (
    <div className={`${s.block} ${s.standInBlock}`}>
      <RecordingBlock
        // "On Spotify instead" only once Spotify has it (26 December 2026: it headed a stand-in Spotify doesn't carry either).
        label={isConfirmed(rec) ? 'On Spotify instead' : 'Suggested instead'}
        proposed={pv.proposed}
        recording={rec}
        character={pv.character}
        listenAlong={listenAlong}
        notFound={{ note: asking ? 'The curator is choosing again…' : 'Spotify doesn’t carry this one either.', ask: 'Ask the curator again' }}
        onFindAlternative={missed && !asking ? () => void askAgain() : undefined}
        onOpened={(how) => { void journey.markListening({ recordingId: pv.recordingId, workId: c.workId }, how, b.programme.id, 'app').then(bump, (e: unknown) => say(messageOf(e), 'danger')) }}
      />
      {/* Its line, about this recording alone. An older stand-in's framing compared it with the curator's,
          "the two recordings", while only one plays: it shows none (13 November 2026). */}
      {c.standInNote && <p className={`${s.quiet} ${s.flush}`}>{c.standInNote}</p>}
      {/* Its own thing to listen for joins the work's list below, under the one "Listen for" heading. */}
    </div>
  )
}

/**
 * The programme's own tools, quiet under the title: playlist, print, and the
 * length when there is no running order to say it.
 * Saving the playlist is a one-time choice; after that it keeps itself
 * current — rewritten whenever the confirmed recordings change.
 */
function ProgrammeTools({ b, showLength, onPlate = false }: { b: Bundle; showLength: boolean; onPlate?: boolean }) {
  const { spotify, repo, bump, say, week, settings } = useServices()
  const [saving, setSaving] = useState(false)
  const items = b.programme.sections.flatMap((x) => x.items)
  // Each work as it plays: the curator's recording, or the stand-in where Spotify lacks it.
  const playable = items.map((i) => playableOf(b, i)).filter((r): r is NonNullable<ReturnType<typeof playableOf>> => Boolean(r))
  const total = playable.reduce((n, r) => n + (r.spotify?.durationMs ?? 0), 0)

  // Each time the programme's data changes (a confirmation, a swap, a stand-in),
  // bring a saved playlist into line. Quiet on success; a failure waits for the next change.
  const syncing = useRef(false)
  // A change that arrives mid-sync (the last confirmations often do) is kept, and synced once the current run ends.
  const again = useRef(false)
  const pid = b.programme.id
  const hasPlaylist = Boolean(b.playlist)
  useEffect(() => {
    if (!hasPlaylist || !spotify.connected) return
    if (syncing.current) { again.current = true; return }
    const run = (): void => {
      syncing.current = true
      again.current = false
      keepPlaylistCurrent(repo, spotify, pid, week.label, { hideSkipped: settings.hideSkipped })
        .then((wrote) => { if (wrote) bump() })
        .catch(() => {})
        .finally(() => { syncing.current = false; if (again.current) run() })
    }
    run()
  }, [b, hasPlaylist, pid, repo, spotify, week.label, bump, settings.hideSkipped])

  async function savePlaylist() {
    setSaving(true)
    try {
      await saveProgrammePlaylist(repo, spotify, b.programme.id, week.label, { hideSkipped: settings.hideSkipped })
      bump()
      // Not opened by itself after the save (27 December 2026): a phone's browser blocks a window opened once a
      // request has come back. Spotify's icon on the plate opens it now, at a tap.
      say('Saved to your Spotify as a private playlist, kept up to date from here. Spotify’s icon opens it.', 'success')
    } catch (e) {
      say(e instanceof Error && !('reason' in e) ? e.message : messageOf(e), 'danger')
    } finally {
      setSaving(false)
    }
  }

  // On the stage's plate (25 December 2026, the owner's ask): two quiet icons beside the figures, Spotify's own mark
  // for the playlist and a printer, each named for a screen reader and on hover.
  if (onPlate) {
    const url = b.playlist && webUrl(b.playlist.url)
    return (
      <span className={s.plateTools}>
        {url && <a className={s.plateTool} href={url} target="_blank" rel="noopener noreferrer" aria-label="Open the playlist in Spotify" title="Open the playlist in Spotify"><span className={s.spotifyMark} aria-hidden="true" /></a>}
        {!b.playlist && spotify.connected && playable.length > 0 && (
          <button type="button" className={s.plateTool} onClick={savePlaylist} disabled={saving} aria-busy={saving} aria-label={saving ? 'Saving the playlist…' : 'Save as a Spotify playlist'} title="Save as a Spotify playlist">
            <span className={s.spotifyMark} aria-hidden="true" />
          </button>
        )}
        <button type="button" className={s.plateTool} onClick={() => window.print()} aria-label="Print" title="Print"><Printer size={18} strokeWidth={1.6} aria-hidden="true" /></button>
      </span>
    )
  }
  return (
    <div className={`${s.actions} ${s.mtMd}`}>
      {showLength && total > 0 && <span className={s.faint}>{playable.length === items.length ? 'The music runs' : 'What’s confirmed so far runs'} {aboutDuration(total)}</span>}
      {b.playlist && webUrl(b.playlist.url) && (
        <a href={webUrl(b.playlist.url)} target="_blank" rel="noopener noreferrer">Open the playlist</a>
      )}
      {!b.playlist && spotify.connected && playable.length > 0 && (
        <button className={`${s.outlineButton} ${s.smallButton}`} onClick={savePlaylist} disabled={saving}>
          {saving ? 'Saving…' : 'Save as a Spotify playlist'}
        </button>
      )}
      <button className={`${s.textButton} ${s.printButton}`} onClick={() => window.print()}>Print</button>
    </div>
  )
}

/**
 * Live in Bucharest: a concert at the Ateneu or Sala Radio with a work, a
 * performer or a composer from this programme — one quiet line a concert, the
 * closest match first; the rest behind it. Then the cards for concerts marked
 * as going, leaving out those a line here already leads to.
 */
function LiveLine({ b, skip }: { b: Bundle; skip?: Set<string> }) {
  const { repo, settings } = useServices()
  const [concerts, setConcerts] = useState<LiveConcert[]>([])
  useEffect(() => {
    let live = true
    liveEvents(repo.marks)
      .then((events) => { if (live) setConcerts(liveMatches(b.programme, events, isoDateIn(new Date(), settings.timeZone))) })
      .catch(() => {})
    return () => { live = false }
  }, [repo, b.programme, settings.timeZone])
  // Marked as going: a preparation in the week before it, the entry pre-filled after (components/Going).
  const goings = useGoings()
  const today = isoDateIn(new Date(), settings.timeZone)
  // A skipped work steps out of its concert's line, and a concert left with nothing of the programme steps out too.
  // One marked as going comes first, so its way to the preparation isn't folded away.
  const kept = concerts
    .map((c) => ({ ...c, matches: c.matches.filter((m) => !skip?.has(m.item.id)) }))
    .filter((c) => c.matches.length)
    .sort((x, y) => Number(goings.some((g) => g.key === y.key)) - Number(goings.some((g) => g.key === x.key)))
  const cards = <GoingCards skip={new Set(kept.map((c) => c.key))} />
  if (!kept.length) return cards
  const line = (c: LiveConcert) => (
    <>
      {/* Said as every upcoming concert is said (the Concerts page, the cards): "at the Ateneu on Thursday". */}
      {whatIsOnAt(c)} at {venueShort(c.event.venue)} {whenWords(c.event.date, today, c.event.time)}
      {c.event.link && webUrl(c.event.link) && <> · <a href={webUrl(c.event.link)} target="_blank" rel="noopener noreferrer">{c.event.title}</a></>}
      {' '}<GoingToggle event={c.event} goings={goings} />
    </>
  )
  const [first, ...rest] = kept
  return (
    <>
      <div className={s.liveLine}>
        <p className={s.liveLead}><span className={s.label}>Live in Bucharest</span> {line(first)}</p>
        {rest.length > 0 && (
          <Twisty label="Also live" value={`${rest.length} more ${rest.length === 1 ? 'concert' : 'concerts'}`}>
            <ul className={s.bullets}>{rest.map((c) => <li key={c.key}>{line(c)}</li>)}</ul>
          </Twisty>
        )}
      </div>
      {cards}
    </>
  )
}

function ComparisonView({ c, b }: { c: Comparison; b: Bundle }) {
  const { journey, bump, say } = useServices()
  return (
    <div className={s.comparison}>
      <p className={`${s.quiet} ${s.flush}`}>{c.framing}</p>
      <div className={s.perspectives}>
        {c.perspectives.map((pv) => (
          <div key={pv.recordingId} className={s.perspective}>
            <RecordingBlock
              label="Perspective"
              proposed={pv.proposed}
              recording={b.recordings.get(pv.recordingId)}
              character={pv.character}
              onOpened={(how) => { void journey.markListening({ recordingId: pv.recordingId, workId: c.workId }, how, b.programme.id, 'app').then(bump, (e: unknown) => say(messageOf(e), 'danger')) }}
            />
            {pv.listenFor && <p className={s.flush}><span className={s.label}>Listen for</span><br />{pv.listenFor}</p>}
            <FeedbackPanel
              prompt="Which way did it speak to you?"
              programmeId={b.programme.id}
              feedback={b.feedback}
              targets={[{ type: 'interpretation', id: pv.recordingId, label: 'This interpretation' }]}
            />
          </div>
        ))}
      </div>
      {c.whyBoth && <p className={s.whyBoth}>{c.whyBoth}</p>}
    </div>
  )
}

const KIND_TITLE = { listen: 'Listen', read: 'Read', watch: 'Watch' } as const

function ResourcesView({ b, searching, onSearch }: { b: Bundle; searching: boolean; onSearch: () => void }) {
  const { curatorReady } = useServices()
  const groups = (['listen', 'read', 'watch'] as const).map((k) => ({ k, list: b.resources.filter((r) => r.kind === k) })).filter((g) => g.list.length)
  return (
    <section aria-label="Further listening and reading">
      <h2 className={s.sectionHead}>Further listening and reading</h2>
      <p className={s.sectionGuide}>{FURTHER_GUIDE}</p>
      {groups.length === 0 && searching && <Waiting>Looking for good reading and listening…</Waiting>}
      {groups.length === 0 && !searching && (
        <>
          <p className={s.quiet}>{b.resourcesSearched ? 'Nothing trustworthy turned up this time.' : `Programme notes, essays and talks to go with this ${b.programme.sitting ? 'evening' : 'week'}.`}</p>
          <div className={s.actions}>
            <button className={`${s.outlineButton} ${s.smallButton}`} onClick={onSearch} disabled={!curatorReady}>{b.resourcesSearched ? 'Look again' : 'Ask the curator for some'}</button>
          </div>
          {!curatorReady && <NeedsKey />}
        </>
      )}
      {/* The links are optional and outside the app: open the time they're found, folded after. */}
      {groups.length > 0 && (
        <Twisty
          label="The links"
          value={groups.map(({ k, list }) => `${list.length} to ${k}`).join(' · ')}
          readOnce={`further:${b.programme.id}:${b.resources.length}`}
        >
          {/* Under the work each is about, in running order — the composer and the title as the running order
              sets them, then the links — and the week's own last (December 2026: a list of titles from four
              publications didn't say which article went with which work). */}
          {resourcesByWork(b.programme.sections.flatMap((x) => x.items), b.resources).map(({ item, resources }) => (
            <div key={item?.id ?? 'week'} className={s.resourceGroup}>
              {item ? (
                <h3 className={s.resourceWork}>
                  <span className={s.resourceComposer}>{item.proposed.composer}</span>
                  <a href={`#${workAnchor(item.id)}`} onClick={(e) => { e.preventDefault(); document.getElementById(workAnchor(item.id))?.scrollIntoView({ behavior: scrollMotion(), block: 'start' }) }} className={s.resourceWorkTitle}>{curly(item.proposed.work)}</a>
                </h3>
              ) : (
                <h3 className={s.resourceWork}><span className={s.resourceComposer}>{b.programme.sitting ? 'The evening as a whole' : 'The week as a whole'}</span></h3>
              )}
              <ul className={s.resources}>
                {resources.map((r) => (
                  <li key={r.id} className={s.resource}>
                    <span className={s.resourceKind}>{KIND_TITLE[r.kind]}</span>{' '}
                    {webUrl(r.url) ? <a href={webUrl(r.url)} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}
                    <p>{r.source}{r.purpose ? ` — ${r.purpose}` : ''}</p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Twisty>
      )}
    </section>
  )
}

/**
 * The end of the week's programme: where to go next. Several honest answers,
 * none required — more on this theme, another direction this week, a path
 * left open earlier, a word to the curator, a wish for next week. One clearly
 * labelled section, so the last page of the week always has a way on.
 */
/** Starting points for three new directions: how the rest of the week should feel, as "This week, differently" says it. */
const DIRECTION_STARTS = ['shorter', 'quieter', 'wider', 'more familiar', 'somewhere new']

/**
 * "The composer's own album, the only recording": no choice of recording was made, so nothing to explain (26 December
 * 2026; the side room's brief now leaves it empty). Kept from older programmes, it isn't shown.
 */
export function noChoice(why: string): boolean {
  return why.length < 100 && /\b(only (recording|release|version)|composer['’]s own (album|recording)|original (release|album|recording))\b/i.test(why)
}

function WhereNext({ b, isCurrent, own }: { b: Bundle; isCurrent: boolean; own: boolean }) {
  const { journey, bump, say, curatorReady, week, settings, room } = useServices()
  const p = b.programme
  const rootId = p.extends ?? p.id
  const [wish, setWish] = useState('')
  const [moreSize, setMoreSize] = useState<'half' | 'full'>('half')
  const [directionWish, setDirectionWish] = useState('')
  const stillWaitingWorks = useStillWaiting()
  // "More of this theme" lists what was made for the theme — not the week's sittings, which have their own line at the top.
  const themeMore = b.extensions.filter((x) => !x.sitting)
  // Starting points for more of the theme, from this programme itself: further into one of its composers, or around it.
  const moreStarts = [
    ...[...new Set(p.sections.flatMap((x) => x.items.map((i) => i.proposed.composer)))].slice(0, 4).map((c) => ({ value: `further into ${c}`, label: `further into ${displaySurname(c)}` })),
    ...['what came before', 'what came after', 'a contrast'].map((w) => ({ value: w, label: w })),
  ]
  // One request at a time from here, whichever it is: each of these asks the
  // curator for this week's music, and two at once would race to rewrite the
  // week (another direction taken while three new ones are being found).
  // 'more', 'directions', 'sitting', or the id of the direction (or open path) being taken.
  const [busy, setBusy] = useState<string | null>(null)
  const extending = busy === 'more'
  const asking = busy === 'directions'
  // Every request here asks the curator: without a key, none can be made (said once, under the heading).
  const held = busy !== null || !curatorReady

  async function more() {
    setBusy('more')
    try {
      const x = await journey.extendProgramme(rootId, wish, moreSize)
      bump()
      go({ name: 'programme', id: x.id })
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setBusy(null)
    }
  }

  async function newDirections() {
    setBusy('directions')
    try {
      await journey.moreDirections(directionWish)
      setDirectionWish('')
      bump()
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setBusy(null)
    }
  }

  async function take(o: ProgrammeOption) {
    setBusy(o.id)
    try {
      const x = await journey.changeDirection(o.id)
      bump()
      go({ name: 'programme', id: x.id })
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setBusy(null)
    }
  }

  const feedbackBody = (
    <>
      <p className={s.quiet}>A sentence is worth more than a button: what stayed with you, what didn’t. The next directions are shaped by it.</p>
      <FeedbackPanel
        prompt={p.sitting ? 'How did the evening land?' : 'How did this week land?'}
        programmeId={p.id}
        feedback={b.feedback}
        // An evening of its own isn't the week's theme: a word on it is about the evening alone.
        targets={[{ type: 'programme', id: p.id, label: p.sitting ? 'This evening' : 'This programme' }, ...(b.theme && !own ? [{ type: 'theme' as const, id: b.theme.id, label: 'The theme itself' }] : [])]}
      />
    </>
  )

  if (!isCurrent) {
    return (
      <section aria-label="This week" className={s.whereNext}>
        <h2 className={s.sectionHead}>Looking back</h2>
        <p className={s.sectionGuide}>This programme’s week is over or set aside; it stays here as it was. A word on how it landed still reaches the curator.</p>
        <div className={s.nextCard}>
          <h3 className={s.nextTitle}>How it landed</h3>
          {feedbackBody}
        </div>
      </section>
    )
  }

  // An evening — a sitting, or more of the theme — ends with itself. The ways on are the week's,
  // and live on the week's programme alone: one place to go from, not one per evening.
  if (p.extends) {
    const root = b.root
    // Once the evening's music has all been heard and nothing has been said of it, the word on it is asked for, open.
    const states = p.sections.flatMap((x) => x.items).map((item) => listeningState(b.events, itemRecordingIds(b, item)))
    const allHeard = states.includes('heard') && states.every((st) => st === 'heard' || st === 'skipped')
    const unsaid = !b.feedback.some((f) => f.target.type === 'programme' && f.target.id === p.id)
    return (
      <section aria-label="The end of the evening" className={s.whereNext}>
        <h2 className={s.sectionHead}>The end of the evening</h2>
        <p className={s.sectionGuide}>
          {root
            ? <>For anything more, Where next on the week’s programme is the way on: <SectionLink to={href({ name: 'programme', id: root.id })} anchor={SECTION.whereNext}>{root.title}</SectionLink>.</>
            : 'For anything more, the week’s programme is the way on.'}
        </p>
        <div className={s.twistyRun}>
          <Twisty label="How it landed" value={allHeard && unsaid ? 'all heard: a sentence to the curator' : 'a sentence to the curator'} open={allHeard && unsaid}>{feedbackBody}</Twisty>
          {/* After an evening, another: like this one, or its opposite, among the card's starting points. */}
          {p.sitting && <SittingCard folded joinsThread from={p} label="Another evening" keyHint={false} />}
        </div>
      </section>
    )
  }

  const weekUnsaid = !b.feedback.some((f) => f.target.type === 'programme' && f.target.id === p.id)
  // Where the week stands decides the order (25 December 2026): early, more music first; most of it heard,
  // closing the week first; all of it heard with days left, more music first again, said so.
  const states = p.sections.flatMap((x) => x.items).map((item) => listeningState(b.events, itemRecordingIds(b, item)))
  const today = isoDateIn(new Date(), settings.timeZone)
  const moment = whereNextMoment(states, today, week.endsOn)
  // Shape next week opens once two thirds of the week is heard (or on its last day, with something heard).
  const shaping = shapeOpen(states, today, week.endsOn)
  const lead = moment.kind === 'outOfMusic'
    ? `All of this week is heard, with ${moment.daysLeft === 1 ? 'a day' : `${moment.daysLeft} days`} left.`
    : moment.kind === 'closing' ? 'Most of the week is heard: two things to close it.' : null

  const moreMusic = (
    <div key="music">
      <h3 className={s.groupLabel}>More music</h3>
      <div className={s.twistyRun}>
        <Twisty label="More of this theme" value={themeMore.length ? `${themeMore.length} so far` : 'another set, on the same theme'} open={extending}>
          <p className={s.quiet}>Another set of works on the same theme, none of them heard yet this week: other composers, other periods, the connections this one pointed to.</p>
          {themeMore.length > 0 && (
            <ul className={s.bullets}>
              {themeMore.map((x) => (
                <li key={x.id}>{x.id === p.id ? <strong>{x.title}</strong> : <a href={href({ name: 'programme', id: x.id })}>{x.title}</a>}</li>
              ))}
            </ul>
          )}
          <AskForm id="more-wish" label="Anything in particular?" speakLabel="Speak anything in particular" placeholder="Anything in particular? (optional)" value={wish} onChange={setWish} starts={moreStarts} disabled={busy !== null} onSubmit={() => { if (!held) void more() }}>
            <ChoiceGroup heading="How much">
              <ChoiceChips
                mode="one"
                label="How much"
                options={[
                  { value: 'half', label: 'a shorter set', hint: 'About half a week’s works, in one or two parts.' },
                  { value: 'full', label: 'a whole set', hint: 'As many works as a week’s programme, in two to four parts.' },
                ]}
                value={moreSize}
                onChange={setMoreSize}
                disabled={busy !== null}
              />
            </ChoiceGroup>
            <HintedAction hint="The curator writes it beside this programme, in the theme’s thread; it opens when it’s ready.">
              <button type="submit" className={s.outlineButton} disabled={held}>{extending ? 'The curator is building it…' : themeMore.length ? 'Ask for more again' : 'Ask for more'}</button>
            </HintedAction>
          </AskForm>
        </Twisty>

        <SittingCard folded joinsThread from={p.sitting ? p : undefined} busy={busy !== null && busy !== 'sitting'} onMaking={(on) => setBusy(on ? 'sitting' : null)} keyHint={false} />

      </div>

    </div>
  )

  // Another direction, one section (26 December 2026, the owner's ask): the week's other two in sight, then a work
  // left from earlier weeks, then three new or one left open, folded. Before, the cards and the line sat loose
  // between More music and To the curator.
  const another = (
    <div key="another">
      <h3 className={s.groupLabel}>Another direction</h3>
      {/* The week's other directions in sight, not behind a fold: the most interesting thing here. */}
      {b.otherOptions.length > 0 && (
        <>
          <ul className={s.dirCards} aria-label="This week’s other directions">
            {b.otherOptions.map((o) => (
              <li key={o.id} className={s.dirCard}>
                <h4 className={s.nextOption}>{o.title}</h4>
                {o.form && o.form !== 'theme' && <p className={s.faint}>{WEEK_FORMS[o.form]}</p>}
                <p className={s.quiet}>{o.pitch}</p>
                <button className={`${s.outlineButton} ${s.smallButton}`} onClick={() => void take(o)} disabled={held}>
                  {busy === o.id ? 'The curator is building it…' : 'Take this direction instead'}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className={s.twistyRun}>
        <Twisty
          label="Three new directions"
          value="for the rest of the week"
          open={asking}
        >
          <p className={s.quiet}>Take another direction for the rest of the week. This programme stays in your journal as it is; only what you’ve heard of it counts towards its thread.</p>
          <AskForm id="direction-wish" label="What are you in the mood for?" speakLabel="Speak what you’re in the mood for" placeholder="What are you in the mood for? (optional)" value={directionWish} onChange={setDirectionWish} starts={DIRECTION_STARTS.map((w) => ({ value: w, label: w }))} startsLabel="Directions start from" disabled={busy !== null} onSubmit={() => { if (!held) void newDirections() }}>
            <HintedAction hint="Three new directions for the rest of the week, each a title and a pitch. Nothing changes until you take one.">
              <button type="submit" className={s.outlineButton} disabled={held}>{asking ? 'The curator is finding three…' : 'Ask for three new directions'}</button>
            </HintedAction>
          </AskForm>
        </Twisty>
      </div>
    </div>
  )

  // From earlier weeks, a section of its own (26 December 2026, the owner's ask): the directions left open and the
  // works never begun, each a folded row; there only when something is left.
  const leftOpen = b.openPaths
  const waitingWorks = p.sitting ? [] : stillWaitingWorks
  const earlier = leftOpen.length || waitingWorks.length ? (
    <div key="earlier">
      <h3 className={s.groupLabel}>From earlier weeks</h3>
      <div className={s.twistyRun}>
        {leftOpen.length > 0 && (
          <Twisty label="Directions left open" value={`${leftOpen.length} from earlier weeks`} open={leftOpen.some((o) => o.id === busy)}>
            <p className={s.quiet}>Offered and not taken. Any of them can be this week’s instead.</p>
            <OpenPaths paths={leftOpen} nowKey={week.key} busy={busy !== null && !leftOpen.some((o) => o.id === busy)} onTaking={setBusy} keyHint={false} />
          </Twisty>
        )}
        <StillWaitingFold works={waitingWorks} />
      </div>
    </div>
  ) : null

  const toCurator = (
    <div key="curator">
      <h3 className={s.groupLabel}>To the curator</h3>
      <div className={s.twistyRun}>
        {/* Once most of the week is heard and nothing has been said of it, the word on it is asked for, open. */}
        <Twisty label="How it landed" value={shaping && weekUnsaid ? 'most of it heard: a sentence to the curator' : 'a sentence to the curator'} open={shaping && weekUnsaid}>{feedbackBody}</Twisty>

        {/* Once most of the week is heard, next week can be shaped here; before that, a wish is planted here. */}
        {shaping ? (
          <ShapeNextWeek />
        ) : (
          <Twisty label="A wish for next week" value={`${room === 'back' ? 'a band' : 'a composer'}, a mood, a question`}>
            <p className={s.quiet}>Plant an idea for the next three directions — {room === 'back' ? 'a band' : 'a composer'}, a mood, a question. It’s read once, when next week’s directions are written. Once most of this week is heard, you can shape next week here.</p>
            <WishForNextWeek />
          </Twisty>
        )}
      </div>
    </div>
  )

  // The programme ends where the music does: every way on is one folded line saying what it offers, opened
  // only when wanted, and none of them required. In the stage look its head is the programme's last plate.
  return (
    <section id={SECTION.whereNext} aria-label="Where next" className={s.whereNext}>
      <header className={s.nextPlate}>
        <h2 className={s.sectionHead}>Where next</h2>
        {lead && <p className={s.sectionGuide}>{lead}</p>}
      </header>
      {!curatorReady && <NeedsKey to="ask the curator for any of these" />}
      {moment.kind === 'closing' ? [toCurator, moreMusic, another, earlier] : [moreMusic, another, earlier, toCurator]}
    </section>
  )
}
