import { useMemo, useState } from 'react';
import { Compass } from 'lucide-react';
import { ReflectionRecord } from '../services/NotionService';
import { AVAILABLE_PASSIONS } from '../data/passions';
import { PartHead } from './Handbook';
import { Empty, Epigraph, Figure, Page, SampleButton, SampleNote, Tallies } from './Pages';
import InsightPeriodFilter from './InsightPeriodFilter';
import MentorPanel from './MentorPanel';
import { getInsightPeriodRange } from '../utils/insightPeriod';
import { getCycleInfo, formatCycleLabelCompact } from '../utils/date';
import { useInsightPeriod } from '../lib/useInsightPeriod';
import { useCommitments } from '../lib/useCommitments';
import { useMentorEnabled } from '../lib/useMentor';
import {
  Commitment,
  commitmentsInDayRange,
  ledgerStats,
  keptStreak,
} from '../lib/commitments';
import { buildPatternInterventionPrompt, type MentorPrompt } from '../lib/mentor';

interface CommitmentsDashboardProps {
  reflections: ReflectionRecord[];
  today: number;
  cycleStartDate: string;
  onClose: () => void;
  onGoToSettings: () => void;
}

// A small, self-contained sample so a brand-new practitioner (or anyone on day 3)
// can see what the ledger becomes — the same "Demo Mode" affordance the other
// dashboards offer. Never persisted; purely illustrative.
const DEMO_COMMITMENTS: Commitment[] = [
  { id: 'd1', text: 'Answer the difficult email before noon, without complaint', createdDay: 1, createdAt: '', status: 'kept', resolvedDay: 1, source: 'self' },
  { id: 'd2', text: 'Sit with the gym resistance for five minutes, then decide', createdDay: 2, createdAt: '', status: 'broken', resolvedDay: 2, note: 'Told myself I was too tired', source: 'self' },
  { id: 'd3', text: 'Say the hard truth to my colleague, kindly', createdDay: 3, createdAt: '', status: 'kept', resolvedDay: 3, source: 'mentor' },
  { id: 'd4', text: 'No phone for the first hour of the morning', createdDay: 4, createdAt: '', status: 'kept', resolvedDay: 4, source: 'self' },
  { id: 'd5', text: 'Finish the report I keep postponing', createdDay: 5, createdAt: '', status: 'broken', resolvedDay: 5, source: 'self' },
  { id: 'd6', text: 'Walk instead of scroll at lunch', createdDay: 6, createdAt: '', status: 'kept', resolvedDay: 6, source: 'self' },
];

const STATUS_LABELS: Record<Commitment['status'], string> = {
  kept: 'Kept',
  broken: 'Broken',
  open: 'Open',
};

export default function CommitmentsDashboard({
  reflections,
  today,
  cycleStartDate,
  onClose,
  onGoToSettings,
}: CommitmentsDashboardProps) {
  const [insightPeriod, setInsightPeriod] = useInsightPeriod();
  const [demoMode, setDemoMode] = useState(false);
  const { commitments } = useCommitments();
  const mentorEnabled = useMentorEnabled();

  const periodRange = useMemo(
    () => getInsightPeriodRange(insightPeriod, cycleStartDate, today),
    [insightPeriod, cycleStartDate, today],
  );

  const realScoped = useMemo(() => {
    const startDay = periodRange ? periodRange.startDay : 1;
    return commitmentsInDayRange(commitments, startDay, today);
  }, [commitments, periodRange, today]);

  const scoped = demoMode ? DEMO_COMMITMENTS : realScoped;
  const stats = useMemo(() => ledgerStats(scoped), [scoped]);
  const streak = useMemo(
    () => (demoMode ? 1 : keptStreak(commitments)),
    [demoMode, commitments],
  );
  const hasData = stats.kept + stats.broken > 0;

  // Newest-first history (by day made), for the timeline below.
  const history = useMemo(
    () => [...scoped].sort((a, b) => b.createdDay - a.createdDay),
    [scoped],
  );

  // Cross-reference: the passions the practitioner most often admits to in this
  // same span — so the mentor can tie a broken promise to the passion behind it.
  const topPassions = useMemo(() => {
    if (demoMode) {
      return [
        { label: 'Craving & Attachment', count: 4 },
        { label: 'Discontent & Self-Pity', count: 2 },
      ];
    }
    const counts: Record<string, number> = {};
    reflections.forEach((r) => {
      if (!r.date) return;
      if (periodRange && (r.date < periodRange.start || r.date > periodRange.end)) return;
      (r.passions || []).forEach((id) => {
        const label = AVAILABLE_PASSIONS.find((p) => p.id === id)?.label || id;
        counts[label] = (counts[label] || 0) + 1;
      });
    });
    return Object.entries(counts)
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [reflections, periodRange, demoMode]);

  const patternPrompt = useMemo<MentorPrompt | null>(() => {
    if (!hasData && topPassions.length === 0) return null;
    const recentBroken = history
      .filter((c) => c.status === 'broken')
      .slice(0, 3)
      .map((c) => c.text);
    return buildPatternInterventionPrompt({
      span: periodRange ? `the last ${periodRange.totalDays} days` : 'their whole practice',
      topPassions,
      keptRate: stats.keptRate,
      reckonedCount: stats.kept + stats.broken,
      recentBroken,
    });
  }, [hasData, topPassions, history, periodRange, stats]);

  return (
    <Page
      title="Commitments"
      sub="Promises made, and honestly reckoned."
      onClose={onClose}
      closeTitle="Close Commitments"
    >
      <Epigraph title="Of the nightly court" />

      <div className="hb-controls mt-8">
        <InsightPeriodFilter value={insightPeriod} onChange={setInsightPeriod} />
        <SampleNote on={demoMode} onLeave={() => setDemoMode(false)} />
      </div>

      {!hasData ? (
        <Empty
          title="No promises reckoned yet"
          actions={<SampleButton onClick={() => setDemoMode(true)}>See Demo Ledger</SampleButton>}
        >
          In the morning’s <strong>Prepare</strong> step, make one provable promise; in the
          evening’s <strong>Reflect</strong> step, reckon it kept or broken. Your ledger fills in from
          there.
        </Empty>
      ) : (
        <>
          <section className="hb-part">
            <PartHead numeral="I">Your word</PartHead>
            <Figure value={`${stats.keptRate}%`}>
              You kept <strong>{stats.kept}</strong> of the <strong>{stats.kept + stats.broken}</strong> promises
              you reckoned.
            </Figure>
            <div className="mt-6">
              <Tallies
                items={[
                  { label: 'Kept', value: stats.kept },
                  { label: 'Broken', value: stats.broken },
                  { label: 'Open', value: stats.open },
                  { label: 'Kept in a row', value: streak },
                ]}
              />
            </div>
          </section>

          {!demoMode && (
            <div className="hb-part">
              <MentorPanel
                title="The Mentor’s Read"
                intro="Let the mentor name the one pattern in your ledger that matters most — and turn it into a discipline for this week."
                cta="Read my pattern"
                prompt={patternPrompt}
                disabledHint="Reckon a few promises first, then ask the mentor."
                enabled={mentorEnabled}
                onGoToSettings={onGoToSettings}
                icon={Compass}
              />
            </div>
          )}

          <section className="hb-part">
            <PartHead numeral="II">The ledger</PartHead>
            <p className="hb-lede">Every promise, newest first. The record is only as useful as it is honest.</p>
            <ol className="hb-rows">
              {history.map((c) => (
                <li key={c.id} className="hb-row">
                  <div>
                    <p className={c.status === 'broken' ? 'hb-struck' : 'text-text-primary'}>{c.text}</p>
                    <p className="hb-meta">
                      {formatCycleLabelCompact(getCycleInfo(c.createdDay))}
                      {c.source === 'mentor' && ' · from the mentor'}
                    </p>
                    {c.note && <p className="hb-meta">“{c.note}”</p>}
                  </div>
                  <span className="hb-verdict" data-verdict={c.status}>{STATUS_LABELS[c.status]}</span>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </Page>
  );
}
