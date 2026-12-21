import { useEffect, useState } from 'react'
import { Loader2, Save } from 'lucide-react'
import { Notice } from '../components/Notice'
import { SupportingNote } from '../components/SupportingNote'
import { Sparkline } from '../components/Sparkline'
import { Modal } from '../components/Modal'
import { Switch } from '../components/Switch'
import { Textarea } from '../components/Textarea'
import { Button } from '../components/Button'
import { useSettings } from '../lib/settingsContext'
import { isConfigured } from '../lib/settings'
import { useActiveOdysseys } from '../lib/useActiveOdysseys'
import { useCheckins, useUpsertCheckin } from '../lib/useCheckins'
import { useReflections } from '../lib/useReflections'
import { CYCLE_DAYS, isoAddDays, todayISO } from '../lib/charter'
import {
  bestStreak,
  canSaveCheckin,
  currentStreak,
  cycleState,
  shouldWarnDontSkipTwice,
  EMPTY_CHECKIN,
  type CheckinDraft,
} from '../lib/checkins'
import { shortDate, longDate } from '../lib/dates'
import { Callout, Loading, PageHead, Part } from '../components/Page'
import { ChartKey, StarChart } from '../components/StarChart'
import { Sky } from '../components/Sky'
import { Star } from '../components/Star'

/** How many log entries show before you ask for the rest. */
const LOG_FIRST = 7

export function TrackerPage({ navigate }: { navigate: (to: string) => void }) {
  const { settings } = useSettings()
  const active = useActiveOdysseys()
  const odyssey = active.data?.[0]
  const checkins = useCheckins(odyssey?.id)
  const reflections = useReflections(odyssey?.id)
  const upsert = useUpsertCheckin(odyssey?.id)
  const [openDay, setOpenDay] = useState<number | null>(null)
  const [wholeLog, setWholeLog] = useState(false)
  const [form, setForm] = useState<CheckinDraft>(EMPTY_CHECKIN)

  // Seed the editor when a day is opened. Declared here — before the early
  // returns below — so the hook order stays stable across loading/loaded
  // renders (a conditionally-called hook would crash on that transition).
  const seedStart = odyssey?.startDate
  const seedRec =
    openDay != null && seedStart
      ? (checkins.data ?? []).find((r) => r.date === isoAddDays(seedStart, openDay - 1))
      : undefined
  useEffect(() => {
    if (openDay == null) return
    setForm(
      seedRec
        ? { done: seedRec.done, oneLine: seedRec.oneLine, friction: seedRec.friction, sentToBuddy: seedRec.sentToBuddy }
        : EMPTY_CHECKIN,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openDay, seedRec?.id])

  if (!isConfigured(settings)) {
    return <Notice title="Connect Notion first" body="Add your token and database links in Settings." actionLabel="Open Settings" onAction={() => navigate('/settings')} />
  }
  if (active.isPending) return <Loading />
  if (!odyssey || !odyssey.startDate) {
    return <Notice title="No Odyssey under way" body="Start one to see its tracker." actionLabel="Start an Odyssey" onAction={() => navigate('/charter')} />
  }

  const start = odyssey.startDate
  const records = checkins.data ?? []
  const cycle = cycleState(start)
  const today = todayISO()

  const current = currentStreak(records, today)
  const best = bestStreak(records)
  const warn = cycle.phase === 'active' && shouldWarnDontSkipTwice(records, today)
  const toSummit = Math.max(0, CYCLE_DAYS - Math.max(0, Math.min(cycle.dayIndex, CYCLE_DAYS)))
  const temps = (reflections.data ?? [])
    .filter((r) => r.temperature >= 1)
    .map((r) => ({ week: r.weekIndex, temperature: r.temperature }))

  const openDate = openDay != null ? isoAddDays(start, openDay - 1) : ''
  const openRec = openDay != null ? records.find((r) => r.date === openDate) : undefined

  function saveDay() {
    if (openDay == null || !odyssey) return
    const isToday = openDate === today
    upsert.mutate(
      {
        odysseyId: odyssey.id,
        odysseyNumber: odyssey.number ?? 1,
        dateISO: openDate,
        dayIndex: openDay,
        existingId: openRec?.id,
        // Mark a back-filled past day as logged-late (keep an existing marker if there is one).
        draft: { ...form, loggedLate: openRec ? openRec.loggedLate : !isToday },
      },
      { onSuccess: () => setOpenDay(null) },
    )
  }

  const label =
    cycle.phase === 'before'
      ? `Starts in ${cycle.daysUntilStart} day${cycle.daysUntilStart === 1 ? '' : 's'}`
      : cycle.phase === 'after'
        ? '42 days complete'
        : toSummit === 0
          ? 'Day 42 · the summit'
          : `${toSummit} day${toSummit === 1 ? '' : 's'} to the summit`
  const written = [...records].reverse().filter((r) => r.oneLine.trim() || r.friction.trim())
  const shown = wholeLog ? written : written.slice(0, LOG_FIRST)

  return (
    <div className="so-page">
      <PageHead label={label} title="Tracker" />

      <Sky bare>
        <StarChart startISO={start} records={records} todayIndex={cycle.dayIndex} onOpen={setOpenDay} />
        <ChartKey />
      </Sky>

      {warn && (
        <Callout tone="caution" role="status">
          Yesterday slipped — no harm done. The one rule of the chart is simple: never skip two days
          running. A small step today keeps the groove.
        </Callout>
      )}

      <div className="so-figures">
        <Streak label="Current streak" value={current} />
        <Streak label="Best streak" value={best} />
      </div>

      <div>
        <SupportingNote note="trackerLegend" />
        <SupportingNote note="flexibleStreak" />
        <SupportingNote note="selfCompassion" />
      </div>

      {temps.length > 0 && (
        <Part title="Temperature" aside="how installed it feels">
          {temps.length === 1 ? (
            <p className="so-say">
              Week {temps[0].week}: {temps[0].temperature} out of 10.{' '}
              <span className="text-text-secondary">The line appears from week 2.</span>
            </p>
          ) : (
            <Sparkline points={temps} />
          )}
        </Part>
      )}

      {written.length > 0 && (
        <Part title="The log so far">
          <ol className="so-log">
            {shown.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setOpenDay(r.dayIndex)}>
                  <span className="so-log-mark">
                    {r.done ? <Star size={13} /> : <span className="so-log-ring" />}
                    <span className="sr-only">{r.done ? 'Done' : 'Not done'}</span>
                  </span>
                  <span className="so-label">
                    Day {r.dayIndex} · {shortDate(r.date)}
                    {r.loggedLate ? ' · logged late' : ''}
                  </span>
                  <span className="so-log-line">{r.oneLine || r.friction}</span>
                  {r.oneLine && r.friction && <span className="so-log-friction">Friction: {r.friction}</span>}
                </button>
              </li>
            ))}
          </ol>
          {written.length > LOG_FIRST && (
            <Button variant="ghost" size="sm" className="-ml-3 mt-1" onClick={() => setWholeLog((v) => !v)}>
              {wholeLog ? 'Show the latest only' : `Read all ${written.length} days`}
            </Button>
          )}
        </Part>
      )}

      <Modal open={openDay != null} onClose={() => setOpenDay(null)} title={`Day ${openDay ?? ''}`}>
        <div className="so-stack">
          {openDate && openDate !== today && (
            <p className="so-label">
              {longDate(openDate)} · catching up on a past day{openRec?.loggedLate ? ' · logged late' : ''}
            </p>
          )}
          <Switch
            label="Did the tiny version"
            checked={form.done}
            onCheckedChange={(v) => setForm((f) => ({ ...f, done: v }))}
          />
          <Textarea
            label="One line"
            required
            placeholder="What happened, or what you noticed."
            rows={2}
            value={form.oneLine}
            onChange={(e) => setForm((f) => ({ ...f, oneLine: e.target.value }))}
          />
          <Textarea
            label="Friction (optional)"
            rows={2}
            value={form.friction}
            onChange={(e) => setForm((f) => ({ ...f, friction: e.target.value }))}
          />
          <Switch
            label="Sent to my buddy"
            checked={form.sentToBuddy}
            onCheckedChange={(v) => setForm((f) => ({ ...f, sentToBuddy: v }))}
          />
          {upsert.isError && <p role="alert" className="so-alert">{upsert.error.message}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpenDay(null)} disabled={upsert.isPending}>
              Cancel
            </Button>
            <Button onClick={saveDay} disabled={!canSaveCheckin(form) || upsert.isPending}>
              {upsert.isPending ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Save size={18} aria-hidden />}
              {openRec ? 'Update day' : 'Save day'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function Streak({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <b>
        {value} <small>{value === 1 ? 'day' : 'days'}</small>
      </b>
      <span className="so-label">{label}</span>
    </div>
  )
}
