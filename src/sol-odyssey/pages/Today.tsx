import { useEffect, useState } from 'react'
import { CheckCircle2, Loader2, NotebookPen, Save, Sprout } from 'lucide-react'
import { ActionPrompt } from '../components/ActionPrompt'
import { Button } from '../components/Button'
import { Switch } from '../components/Switch'
import { Textarea } from '../components/Textarea'
import { Notice } from '../components/Notice'
import { SupportingNote } from '../components/SupportingNote'
import { StateCheckin } from '../components/StateCheckin'
import { useSettings } from '../lib/settingsContext'
import { isConfigured, companionActive } from '../lib/settings'
import { CompanionHint, CompanionPanel } from '../components/CompanionPanel'
import { CommitmentCard } from '../components/CommitmentCard'
import { BuddyEmailButton } from '../components/BuddyEmailButton'
import { buildDailyCompanionPrompt, buildLapseCompanionPrompt } from '../lib/companion'
import { dailyBuddyMail, kickoffBuddyMail } from '../lib/buddyMail'
import { useActiveOdysseys, useUpdateTinyVersion } from '../lib/useActiveOdysseys'
import { useNextOdysseyNumber } from '../lib/useNextOdysseyNumber'
import type { OdysseyDetail } from '../lib/notion'
import { usePlanningOdyssey } from '../lib/usePlanningOdyssey'
import { PlannedOdysseyCard, PlannedOdysseyStrip } from '../components/PlannedOdyssey'
import { useCheckins, useUpsertCheckin } from '../lib/useCheckins'
import { useReflections } from '../lib/useReflections'
import { CYCLE_DAYS, todayISO } from '../lib/charter'
import { canSaveCheckin, checkinErrors, cycleState, forfeitDue, shouldWarnDontSkipTwice, weekIndexFromDay, EMPTY_CHECKIN, type CheckinDraft } from '../lib/checkins'
import { reflectableWeeks } from '../lib/reflections'
import { chartDays, type ChartDay } from '../lib/chart'
import { dayAndDate, longDate } from '../lib/dates'
import { bearingFor } from '../content/voyage'
import { Callout, CourseScale, Loading, PageHead, Part } from '../components/Page'
import { ChartWeek, StarChart } from '../components/StarChart'
import { Leg } from '../components/Leg'
import { PageLink } from '../components/PageLink'
import { Sky } from '../components/Sky'
import { Star } from '../components/Star'

export function TodayPage({ navigate }: { navigate: (to: string) => void }) {
  const { settings } = useSettings()
  const active = useActiveOdysseys()
  const odyssey = active.data?.[0]
  const planning = usePlanningOdyssey()
  const draft = planning.data ?? null
  const checkins = useCheckins(odyssey?.id)
  const reflections = useReflections(odyssey?.id)
  const history = useNextOdysseyNumber()
  const upsert = useUpsertCheckin(odyssey?.id)

  // Re-derived on tab focus/visibility (not just at mount) so a PWA left open across midnight
  // doesn't keep writing yesterday's check-in after the calendar date has actually turned over.
  const [today, setToday] = useState(todayISO)
  useEffect(() => {
    const refresh = () => setToday((t) => (document.hidden ? t : todayISO()))
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  const todayRecord = checkins.data?.find((r) => r.date === today)

  const [form, setForm] = useState<CheckinDraft>(EMPTY_CHECKIN)
  const [celebrate, setCelebrate] = useState(false)

  // Guards the reseed effect below against a background sync clobbering unsaved edits: once a
  // queued offline check-in flushes, its optimistic `local:<date>` id flips to the real Notion id,
  // which would otherwise re-fire the seed effect and overwrite anything typed in between.
  const [dirty, setDirty] = useState(false)
  function updateForm(patch: Partial<CheckinDraft> | ((f: CheckinDraft) => CheckinDraft)) {
    setDirty(true)
    setForm((f) => (typeof patch === 'function' ? patch(f) : { ...f, ...patch }))
  }

  // A new day or a different Odyssey always starts fresh — drop any stale guard so the day's
  // record (or a blank form) loads normally.
  useEffect(() => setDirty(false), [odyssey?.id, today])

  // Seed the form from today's saved check-in on load / after a save (keyed on its id so we
  // don't clobber what the user is typing between refetches), skipped while dirty.
  useEffect(() => {
    if (dirty) return
    if (todayRecord) {
      setForm({
        done: todayRecord.done,
        oneLine: todayRecord.oneLine,
        friction: todayRecord.friction,
        sentToBuddy: todayRecord.sentToBuddy,
      })
    } else {
      setForm(EMPTY_CHECKIN)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [odyssey?.id, todayRecord?.id, dirty])

  if (!isConfigured(settings)) {
    return (
      <Notice
        title="Connect Notion first"
        body="Add your token and database links so Sol Odyssey can hold your Odyssey."
        actionLabel="Open Settings"
        onAction={() => navigate('/settings')}
      />
    )
  }
  if (active.isPending) return <Loading />
  if (active.isError) {
    return <Notice title="Couldn’t load your Odyssey" body={active.error.message} actionLabel="Open Settings" onAction={() => navigate('/settings')} />
  }
  if (!odyssey) {
    // A draft is prepared but nothing is running yet → offer to begin/edit it.
    if (draft) return <PlannedOdysseyCard draft={draft} navigate={navigate} />
    const hasPrior = history.data?.hasPrior ?? false
    const nextNumber = history.data?.nextNumber ?? 1
    return (
      <Notice
        title="No Odyssey under way"
        body={
          hasPrior
            ? 'Your last Odyssey is closed out. When you’re ready, point the same machine at the next thing.'
            : 'When you’re ready, write a charter and begin your first six-week Odyssey.'
        }
        actionLabel={hasPrior ? `Begin Odyssey ${nextNumber}` : 'Start your first Odyssey'}
        onAction={() => navigate('/charter')}
      />
    )
  }

  const cycle = odyssey.startDate ? cycleState(odyssey.startDate) : null

  // ── Pre-start ──
  if (cycle?.phase === 'before') {
    const out = cycle.daysUntilStart
    return (
      <div className="so-page">
        <PageHead label={`Starts in ${out} day${out === 1 ? '' : 's'} · ${longDate(odyssey.startDate)}`} title={odyssey.title} />
        <CourseScale day={0} />
        <Notice
          titleAs="h3"
          title="Not yet — and that’s right"
          body="Your Odyssey hasn’t begun. Rig the system, tell your buddy, and rest until Day 1. The departure is fixed; nothing to perform yet."
        />
        {odyssey.tinyVersion && (
          <Part title="What you’ll do">
            <p className="so-bearing">{odyssey.tinyVersion}</p>
            {odyssey.anchor && <p className="so-note mt-2">{odyssey.anchor}</p>}
          </Part>
        )}
        <Part title="The first week">
          <Leg week={1} />
        </Part>
        <div className="so-row">
          <BuddyEmailButton email={kickoffBuddyMail(settings.buddyName, settings.userName, odyssey)} navigate={navigate} />
        </div>
        <CommitmentCard odyssey={odyssey} cycleActive={false} />
      </div>
    )
  }

  // ── Past day 42 ──
  if (cycle?.phase === 'after') {
    return (
      <div className="so-page">
        <PageHead label="Your 42 days are complete" title={odyssey.title} />
        <Sky bare>
          <StarChart startISO={odyssey.startDate} records={checkins.data ?? []} todayIndex={cycle.dayIndex} />
          <h3 className="so-tiny" data-length="medium">You reached the summit</h3>
          <div className="so-lede">
            The cycle is done. Harvest what installed — name it, decide keep / grow / retire — and
            choose what comes next.
          </div>
          <button type="button" className="so-sky-action" onClick={() => navigate('/harvest')}>
            <Sprout size={18} aria-hidden />
            Harvest this Odyssey
          </button>
        </Sky>
        {draft && <PlannedOdysseyStrip draft={draft} navigate={navigate} />}
      </div>
    )
  }

  // ── Active day ──
  const dayIndex = cycle?.dayIndex ?? 1
  const weekIndex = weekIndexFromDay(dayIndex)
  const pendingWeek = reflectableWeeks(dayIndex).find(
    (w) => !(reflections.data?.some((r) => r.weekIndex === w)),
  )

  // A real lapse (two missed days after the practice was under way) → a gentle recovery card. A
  // single fresh gap → a preventive nudge. The commitment pledge, if any, rides along.
  const records = checkins.data ?? []
  const week = chartDays(odyssey.startDate, records, dayIndex).slice((weekIndex - 1) * 7, weekIndex * 7)
  const hasContract = odyssey.commitment.trim().length > 0
  const inLapse = forfeitDue(records, today)
  const oneGap = !inLapse && shouldWarnDontSkipTwice(records, today)

  function save() {
    const wasDone = todayRecord?.done ?? false
    upsert.mutate(
      {
        odysseyId: odyssey!.id,
        odysseyNumber: odyssey!.number ?? 1,
        dateISO: today,
        dayIndex,
        existingId: todayRecord?.id,
        draft: form,
      },
      {
        onSuccess: () => {
          if (form.done && !wasDone) {
            setCelebrate(true)
            window.setTimeout(() => setCelebrate(false), 2400)
          }
        },
      },
    )
  }

  return (
    <div className="so-page">
      <PageHead label={`Day ${dayIndex} of ${CYCLE_DAYS} · ${dayAndDate(today)}`} title={odyssey.title} />
      <CourseScale day={dayIndex} />

      {dayIndex >= CYCLE_DAYS && (
        <ActionPrompt icon={Sprout} cta="Harvest" onAction={() => navigate('/harvest')}>
          You’ve reached the summit — name what installed and choose what’s next.
        </ActionPrompt>
      )}

      {pendingWeek && (
        <ActionPrompt icon={NotebookPen} cta="Reflect" onAction={() => navigate('/weekly')}>
          Week {pendingWeek} is complete — time to reflect and adjust.
        </ActionPrompt>
      )}

      {/* A real lapse — meet it with a way back, not a scolding. */}
      {inLapse && (
        <LapseRecovery
          odyssey={odyssey}
          hasContract={hasContract}
          showCompanion={companionActive(settings)}
        />
      )}
      {oneGap && (
        <Callout tone="caution" role="status">
          A day slipped — close the gap before a second forms.{' '}
          {hasContract ? (
            <>
              You set this line: <strong>“{odyssey.commitment}”</strong>. Don’t let it come due — do
              the tiny version now.
            </>
          ) : (
            'Do the tiny version now — one gap is an accident, two in a row is a new habit.'
          )}
        </Callout>
      )}

      <TodaySky
        tiny={odyssey.tinyVersion}
        anchor={odyssey.anchor}
        days={week}
        week={weekIndex}
        done={todayRecord?.done ?? false}
        lit={celebrate}
        dayIndex={dayIndex}
        onChart={() => navigate('/tracker')}
      />

      {settings.showGuidance && <p className="so-bearing">{bearingFor(dayIndex)}</p>}

      {settings.stateCheckinEnabled && <StateCheckin key={today} />}

      <Part title="Today’s log">
       <div className="so-stack">
        <div className="so-did">
        <Switch
          label="I did the tiny version today"
          description="Done counts. Perfect is irrelevant."
          checked={form.done}
          onCheckedChange={(v) => updateForm({ done: v })}
        />
        </div>
        <div className="so-stack-tight">
          <Textarea
            label="One line"
            required
            placeholder="What happened, or what you noticed."
            rows={2}
            value={form.oneLine}
            onChange={(e) => updateForm({ oneLine: e.target.value })}
          />
          {checkinErrors(form).oneLine && (
            <p className="so-alert">{checkinErrors(form).oneLine}</p>
          )}
          <SupportingNote note="selfMonitor" />
        </div>
        <Textarea
          label="Friction (optional)"
          placeholder="What got in the way, if anything."
          rows={2}
          value={form.friction}
          onChange={(e) => updateForm({ friction: e.target.value })}
        />
        <div className="flex flex-col gap-3">
          <Switch
            label="Sent to my buddy"
            description="A self-marked note that you reached out — the app sends nothing."
            checked={form.sentToBuddy}
            onCheckedChange={(v) => updateForm({ sentToBuddy: v })}
          />
          <div className="so-row">
            <BuddyEmailButton
              email={dailyBuddyMail(settings.buddyName, settings.userName, odyssey, form, dayIndex)}
              navigate={navigate}
            />
          </div>
        </div>
        <SupportingNote note="sentToBuddy" />

        <div className="so-row">
          <Button onClick={save} disabled={!canSaveCheckin(form) || upsert.isPending}>
            {upsert.isPending ? (
              <Loader2 size={18} className="animate-spin" aria-hidden />
            ) : todayRecord ? (
              <CheckCircle2 size={18} aria-hidden />
            ) : (
              <Save size={18} aria-hidden />
            )}
            {todayRecord ? 'Update today' : 'Save today'}
          </Button>
          {upsert.isSuccess && !upsert.isPending && (
            <span className="so-note" role="status">
              {upsert.data?.queued ? 'Saved · will sync' : 'Saved.'}
            </span>
          )}
        </div>

        {upsert.isError && (
          <p role="alert" className="so-alert">
            {upsert.error.message}
          </p>
        )}
       </div>
      </Part>

      {/* Optional reflective companion — appears once today's check-in has words to reflect on; a
          quiet hint before that so it's discoverable. */}
      {companionActive(settings) &&
        (todayRecord?.oneLine?.trim() ? (
          <CompanionPanel prompt={buildDailyCompanionPrompt(odyssey, todayRecord)} />
        ) : (
          <CompanionHint>Log today’s check-in above, then your companion can reflect on it here.</CompanionHint>
        ))}

      <Part title="This week">
        <Leg week={weekIndex} />
      </Part>

      {draft && <PlannedOdysseyStrip draft={draft} navigate={navigate} />}
    </div>
  )
}

/** A real multi-day lapse, met with a gentle way back: shrink the tiny version and just do that. */
function LapseRecovery({
  odyssey,
  hasContract,
  showCompanion,
}: {
  odyssey: OdysseyDetail
  hasContract: boolean
  showCompanion: boolean
}) {
  const updateTiny = useUpdateTinyVersion()
  const [shrink, setShrink] = useState<string | null>(null)
  return (
    <Part title="It’s been a couple of days">
     <div className="so-stack">
      <p className="so-bearing">Come back gently.</p>
      <p className="so-note">
        No catching up to do, and no shame. Shrink today’s version until it’s impossible to miss, then
        just do that one small thing. The ship is still sailing.
      </p>
      {hasContract && (
        <Callout>
          You set this line: <strong>“{odyssey.commitment}”</strong>
        </Callout>
      )}
      {shrink == null ? (
        <div>
          <Button variant="secondary" onClick={() => setShrink(odyssey.tinyVersion)}>
            Make the tiny version smaller
          </Button>
        </div>
      ) : (
        <div className="so-stack-tight">
          <Textarea
            label="A smaller tiny version"
            hint="Halve it again if you’re unsure — make it laughably easy."
            rows={2}
            value={shrink}
            onChange={(e) => setShrink(e.target.value)}
          />
          <div className="flex gap-2">
            <Button
              onClick={() => updateTiny.mutate({ odysseyId: odyssey.id, value: shrink }, { onSuccess: () => setShrink(null) })}
              disabled={!shrink.trim() || updateTiny.isPending}
            >
              {updateTiny.isPending ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Save size={18} aria-hidden />}
              Apply
            </Button>
            <Button variant="ghost" onClick={() => setShrink(null)} disabled={updateTiny.isPending}>
              Cancel
            </Button>
          </div>
          {updateTiny.isError && <p role="alert" className="so-alert">{updateTiny.error.message}</p>}
        </div>
      )}
      {showCompanion && <CompanionPanel prompt={buildLapseCompanionPrompt(odyssey, odyssey.commitment)} />}
     </div>
    </Part>
  )
}

/** The day's one job, large, over the week's seven stars. */
function TodaySky({
  tiny,
  anchor,
  days,
  week,
  done,
  lit,
  dayIndex,
  onChart,
}: {
  tiny: string
  anchor: string
  days: ChartDay[]
  week: number
  done: boolean
  /** True for the moment after the day is first marked done: its star rises. */
  lit: boolean
  dayIndex: number
  onChart: () => void
}) {
  const length = tiny.length <= 44 ? 'short' : tiny.length <= 110 ? 'medium' : 'long'
  return (
    <Sky bare className={lit ? 'so-lit' : undefined}>
      <p className="so-label">Today’s tiny version</p>
      <p className="so-tiny" data-length={length}>{tiny || 'The smallest honest version'}</p>
      {anchor && <p className="so-tiny-anchor">{anchor}</p>}
      <div className="so-tiny-week">
        <ChartWeek days={days} week={week} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4" aria-live="polite">
        {done ? (
          <p className="so-tiny-said" style={{ margin: 0 }}>
            <Star size={14} />
            Day {dayIndex}, done. That’s the whole job today.
          </p>
        ) : (
          <p className="so-label">Week {week}</p>
        )}
        <PageLink label="The whole chart" to="/tracker" navigate={onChart} />
      </div>
    </Sky>
  )
}
