import { useEffect, useState } from 'react'
import { Check, ChevronRight, Loader2, Lock, Save, Sun } from 'lucide-react'
import { ActionPrompt } from '../components/ActionPrompt'
import { Button } from '../components/Button'
import { Textarea } from '../components/Textarea'
import { Switch } from '../components/Switch'
import { Notice } from '../components/Notice'
import { SupportingNote } from '../components/SupportingNote'
import { Choices, Loading, PageHead, Part } from '../components/Page'
import { Leg } from '../components/Leg'
import { WeekFigure } from '../components/WeekFigure'
import { useSettings } from '../lib/settingsContext'
import { isConfigured, companionActive } from '../lib/settings'
import { CompanionHint, CompanionPanel } from '../components/CompanionPanel'
import { BuddyEmailButton } from '../components/BuddyEmailButton'
import { buildWeeklyCompanionPrompt } from '../lib/companion'
import { weeklyBuddyMail } from '../lib/buddyMail'
import { useActiveOdysseys, useUpdateTinyVersion } from '../lib/useActiveOdysseys'
import { useCheckins } from '../lib/useCheckins'
import { useReflections, useUpsertReflection } from '../lib/useReflections'
import { cycleState, weekIndexFromDay } from '../lib/checkins'
import { todayISO } from '../lib/charter'
import { isNetworkError } from '../lib/sync'
import {
  EMPTY_REFLECTION,
  FIT_OPTIONS,
  WEEKS,
  breakPointsRequired,
  canSubmit,
  daysDoneInWeek,
  reflectableWeeks,
  reflectionErrors,
  weekStatus,
  type ReflectionDraft,
} from '../lib/reflections'

const DAYS = Array.from({ length: 8 }, (_, n) => ({ value: n, label: String(n) }))
const TEMPERATURES = Array.from({ length: 10 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))
const FITS = FIT_OPTIONS.map((f) => ({ value: f, label: f }))

export function WeeklyPage({ navigate }: { navigate: (to: string) => void }) {
  const { settings } = useSettings()
  const active = useActiveOdysseys()
  const odyssey = active.data?.[0]
  const checkins = useCheckins(odyssey?.id)
  const reflections = useReflections(odyssey?.id)
  const upsert = useUpsertReflection(odyssey?.id)
  const updateTiny = useUpdateTinyVersion()

  const [selectedWeek, setSelectedWeek] = useState<number | null>(null)
  const [form, setForm] = useState<ReflectionDraft>(EMPTY_REFLECTION)
  // "Make this my new tiny version" — turns the weekly adjustment into a real change to the loop.
  const [applyTiny, setApplyTiny] = useState(false)
  const [newTiny, setNewTiny] = useState('')

  const dayIndex = odyssey?.startDate ? cycleState(odyssey.startDate).dayIndex : 0
  const reflectable = reflectableWeeks(dayIndex)
  const recordFor = (week: number) => reflections.data?.find((r) => r.weekIndex === week)

  // Default to the first due week without a reflection, else the latest reflectable week.
  useEffect(() => {
    if (selectedWeek != null || !reflections.data) return
    const due = reflectable.filter((w) => !recordFor(w))
    setSelectedWeek(due[0] ?? reflectable[reflectable.length - 1] ?? null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reflections.data, dayIndex])

  // Seed the form when the selected week (or its saved record) changes.
  useEffect(() => {
    if (selectedWeek == null) return
    const rec = recordFor(selectedWeek)
    if (rec) {
      setForm({
        daysDone: rec.daysDone,
        breakPoints: rec.breakPoints,
        fit: rec.fit,
        oneAdjustment: rec.oneAdjustment,
        riskPlan: rec.riskPlan,
        temperature: rec.temperature,
        buddyReflected: rec.buddyReflected,
      })
    } else {
      setForm({ ...EMPTY_REFLECTION, daysDone: daysDoneInWeek(checkins.data ?? [], selectedWeek) })
    }
    // Reset the "apply tiny version" control for the newly-selected week.
    setApplyTiny(false)
    setNewTiny(odyssey?.tinyVersion ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWeek, reflections.data, checkins.data])

  if (!isConfigured(settings)) {
    return <Notice title="Connect Notion first" body="Add your token and database links in Settings." actionLabel="Open Settings" onAction={() => navigate('/settings')} />
  }
  if (active.isPending) return <Loading />
  if (!odyssey) {
    return <Notice title="No Odyssey under way" body="Start one to begin its weekly reflections." actionLabel="Start an Odyssey" onAction={() => navigate('/charter')} />
  }

  const errors = reflectionErrors(form)
  const weekLines = (checkins.data ?? []).filter(
    (r) => selectedWeek != null && weekIndexFromDay(r.dayIndex) === selectedWeek && (r.oneLine.trim() || r.friction.trim()),
  )
  const selectedStatus = selectedWeek != null ? weekStatus(selectedWeek, dayIndex, Boolean(recordFor(selectedWeek))) : 'locked'
  const editable = selectedStatus !== 'locked'
  // Cross-prompt: while reflecting, nudge to log today if the daily check-in is still pending.
  const cycleActive = dayIndex >= 1 && dayIndex <= 42
  const todayLogged = checkins.data?.some((r) => r.date === todayISO()) ?? false

  const tinyChanged = applyTiny && newTiny.trim().length > 0 && newTiny.trim() !== (odyssey?.tinyVersion ?? '').trim()

  function save() {
    if (selectedWeek == null || !odyssey) return
    upsert.mutate({
      odysseyId: odyssey.id,
      odysseyNumber: odyssey.number ?? 1,
      weekIndex: selectedWeek,
      dateISO: todayISO(),
      existingId: recordFor(selectedWeek)?.id,
      draft: form,
    })
    // If asked, make the adjustment real: update the tiny version the daily loop reminds you of.
    if (tinyChanged) updateTiny.mutate({ odysseyId: odyssey.id, value: newTiny })
  }

  return (
    <div className="so-page">
      <PageHead label="Weekly reflection · the five questions" title="Read the week. Change one thing." />

      {cycleActive && !todayLogged && (
        <ActionPrompt icon={Sun} cta="Log today" onAction={() => navigate('/')}>
          Today isn’t logged yet — a minute is all it takes before you reflect.
        </ActionPrompt>
      )}

      {/* The six weeks, each by its figure */}
      <div className="so-weeks" role="group" aria-label="Week">
        {Array.from({ length: WEEKS }, (_, i) => {
          const week = i + 1
          const status = weekStatus(week, dayIndex, Boolean(recordFor(week)))
          return (
            <button
              key={week}
              type="button"
              disabled={status === 'locked'}
              aria-pressed={week === selectedWeek}
              aria-label={`Week ${week}, ${status === 'done' ? 'reflected' : status === 'due' ? 'ready to reflect on' : 'not finished yet'}`}
              data-status={status}
              onClick={() => setSelectedWeek(week)}
            >
              <WeekFigure week={week} />
              <span>
                {status === 'locked' && <Lock size={11} aria-hidden />}
                {status === 'done' && <Check size={13} aria-hidden />}
                {week}
              </span>
            </button>
          )
        })}
      </div>

      {!editable && (
        <Notice
          titleAs="h3"
          title="Not yet"
          body={
            reflectable.length === 0
              ? 'Your first weekly reflection unlocks at the end of week 1. Keep turning the daily loop until then.'
              : `Week ${selectedWeek} unlocks at the end of that week. Reflect on the weeks already complete.`
          }
        />
      )}

      {editable && selectedWeek != null && (
        <section className="so-page">
          <Leg week={selectedWeek} />
          {weekLines.length > 0 && (
            <details className="so-why">
              <summary>
                <ChevronRight size={14} aria-hidden />
                What you wrote that week
              </summary>
              <ol className="so-log mt-1">
                {weekLines.map((r) => (
                  <li key={r.id} className="py-3">
                    <span className="so-label block">
                      Day {r.dayIndex} · {r.done ? 'done' : 'not done'}
                    </span>
                    <span className="so-log-line block">{r.oneLine || '—'}</span>
                    {r.friction && <span className="so-log-friction block">Friction: {r.friction}</span>}
                  </li>
                ))}
              </ol>
            </details>
          )}
          {recordFor(selectedWeek) && (
            <p className="so-note">
              You’ve reflected on week {selectedWeek} — edits update it.
            </p>
          )}

          <Question n={1} title="The data" imperative="Count, don’t judge.">
            <p className="so-ask">How many of the seven days did the tiny version happen?</p>
            <Choices
              even
              label="Days the tiny version happened"
              options={DAYS}
              value={form.daysDone}
              onChange={(n) => setForm((f) => ({ ...f, daysDone: n }))}
            />
            {errors.daysDone && <p className="so-alert">{errors.daysDone}</p>}
          </Question>

          <Question n={2} title="The break points" imperative="Find the pattern beneath the miss.">
            <Textarea
              label="Where did it slip? What was the real cue or obstacle?"
              required={breakPointsRequired(form)}
              hint={breakPointsRequired(form) ? undefined : 'A clean week — optional this time.'}
              rows={2}
              value={form.breakPoints}
              onChange={(e) => setForm((f) => ({ ...f, breakPoints: e.target.value }))}
            />
            {errors.breakPoints && <p className="so-alert">{errors.breakPoints}</p>}
          </Question>

          <Question n={3} title="The fit" imperative="Size is a dial, not a failure.">
            <p className="so-ask">Was the behaviour…</p>
            <Choices
              label="Was the behaviour too big, too vague or about right"
              options={FITS}
              value={form.fit || null}
              onChange={(fit) => setForm((fm) => ({ ...fm, fit }))}
            />
            {errors.fit && <p className="so-alert">{errors.fit}</p>}
          </Question>

          <Question n={4} title="The adjustment" imperative="One lever only.">
            <Textarea
              label="Choose exactly one change for next week."
              required
              rows={2}
              value={form.oneAdjustment}
              onChange={(e) => setForm((f) => ({ ...f, oneAdjustment: e.target.value }))}
            />
            {errors.oneAdjustment && <p className="so-alert">{errors.oneAdjustment}</p>}
            <SupportingNote note="oneLever" />

            {/* Make the adjustment real: optionally update the tiny version the daily loop shows. */}
            <div className="so-stack mt-1">
              <Switch
                label="Make this my new tiny version"
                description="Update what the daily loop reminds you to do, from now on."
                checked={applyTiny}
                onCheckedChange={setApplyTiny}
              />
              {applyTiny && (
                <Textarea
                  label="New tiny version"
                  hint="Keep it laughably small — the kind you can’t fail on a bad day."
                  rows={2}
                  value={newTiny}
                  onChange={(e) => setNewTiny(e.target.value)}
                />
              )}
            </div>
          </Question>

          <Question n={5} title="The temperature" imperative="Track the shift toward automatic.">
            <p className="so-ask">How installed does this feel?</p>
            <Choices
              even
              label="How installed it feels, 1 to 10"
              options={TEMPERATURES}
              value={form.temperature || null}
              onChange={(t) => setForm((f) => ({ ...f, temperature: t }))}
            />
            <p className="so-ends" aria-hidden>
              <span>All effort</span>
              <span>Automatic</span>
            </p>
            {errors.temperature && <p className="so-alert">{errors.temperature}</p>}
            <SupportingNote note="temperature" />
          </Question>

          <Part title="The risk ahead" aside="optional">
            <Textarea
              label="Name the riskiest moment next week + your coping plan"
              rows={2}
              value={form.riskPlan}
              onChange={(e) => setForm((f) => ({ ...f, riskPlan: e.target.value }))}
            />
          </Part>

          <Switch
            label="Reflected with my buddy"
            description="A self-marked note — the app contacts no one."
            checked={form.buddyReflected}
            onCheckedChange={(v) => setForm((f) => ({ ...f, buddyReflected: v }))}
          />
          <div className="so-row">
            <BuddyEmailButton
              email={weeklyBuddyMail(
                settings.buddyName,
                settings.userName,
                odyssey,
                form,
                selectedWeek,
                tinyChanged ? newTiny : undefined,
              )}
              navigate={navigate}
            />
          </div>

          <SupportingNote note="weeklyReflect" />

          {/* Optional reflective companion — appears once the reflection has substance to mirror; a
              quiet hint before that so it's discoverable. */}
          {companionActive(settings) &&
            (form.oneAdjustment.trim() || form.breakPoints.trim() ? (
              <CompanionPanel prompt={buildWeeklyCompanionPrompt(odyssey, form, selectedWeek)} />
            ) : (
              <CompanionHint>Answer the questions above, then your companion can reflect on your week here.</CompanionHint>
            ))}

          <div className="so-row">
            <Button onClick={save} disabled={!canSubmit(form) || upsert.isPending}>
              {upsert.isPending ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Save size={18} aria-hidden />}
              {recordFor(selectedWeek) ? 'Update week ' + selectedWeek : 'Save week ' + selectedWeek}
            </Button>
            {upsert.isSuccess && !upsert.isPending && (
              <span className="so-note" role="status">
                {upsert.data?.queued ? 'Saved · will sync' : 'Saved.'}
                {updateTiny.isSuccess ? ' Tiny version updated.' : ''}
              </span>
            )}
          </div>

          {upsert.isError && <p role="alert" className="so-alert">{upsert.error.message}</p>}
          {updateTiny.isError && (
            <p role="alert" className="so-alert">
              Couldn’t update the tiny version: {updateTiny.error.message}
              {isNetworkError(updateTiny.error)
                ? ' Unlike the reflection itself, this doesn’t queue for later — re-apply it once you’re back online.'
                : ''}
            </p>
          )}
        </section>
      )}
    </div>
  )
}

function Question({ n, title, imperative, children }: { n: number; title: string; imperative: string; children: React.ReactNode }) {
  return (
    <Part n={n} title={title}>
      <p className="so-imperative">{imperative}</p>
      <div className="so-stack-tight">{children}</div>
    </Part>
  )
}
