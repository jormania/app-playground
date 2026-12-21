import { useMemo } from 'react';
import { PartHead } from './Handbook';
import { Fact, Loading, Page, Tallies } from './Pages';
import MoodGraph from './MoodGraph';
import WeekdayChart from './WeekdayChart';
import VirtueWeekBreakdown from './VirtueWeekBreakdown';
import CycleHeatmap from './CycleHeatmap';
import InsightPeriodFilter from './InsightPeriodFilter';
import { ReflectionRecord } from '../services/NotionService';
import { getCycleInfo } from '../utils/date';
import { calculateLongestStreak } from '../utils/streak';
import { hasContent } from '../utils/logged';
import { computeVirtueWeekStats, computeWeekdayStats, computeCurrentCycleHeatmap } from '../utils/stats';
import { getInsightPeriodRange } from '../utils/insightPeriod';
import { useInsightPeriod } from '../lib/useInsightPeriod';
import { useCommitments } from '../lib/useCommitments';
import { commitmentsInDayRange, ledgerStats } from '../lib/commitments';

interface StatsProps {
  /** Lite writes no Premeditatio Malorum and can't reckon promises, so those
   *  two rows are dropped when the selected period holds none — a period with
   *  real numbers from Full days still reports them. */
  lite?: boolean;
  streak: number;
  today: number;
  cycleStartDate: string;
  reflections: ReflectionRecord[];
  loading: boolean;
  onClose: () => void;
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

export default function Stats({ lite = false, streak, today, cycleStartDate, reflections, loading, onClose }: StatsProps) {
  const [insightPeriod, setInsightPeriod] = useInsightPeriod();
  const { commitments } = useCommitments();

  const periodRange = useMemo(
    () => getInsightPeriodRange(insightPeriod, cycleStartDate, today),
    [insightPeriod, cycleStartDate, today]
  );

  // Ledger, scoped to the same period as the totals below.
  const periodLedger = useMemo(() => {
    const startDay = periodRange ? periodRange.startDay : 1;
    return ledgerStats(commitmentsInDayRange(commitments, startDay, today));
  }, [commitments, periodRange, today]);

  // Filter reflections to the selected period, by actual calendar date
  const filteredReflections = useMemo(() => {
    if (!periodRange) return reflections;
    return reflections.filter((r) => r.date >= periodRange.start && r.date <= periodRange.end);
  }, [reflections, periodRange]);

  // Period totals — plain counts and rates, no interpretation. Amor Fati,
  // Passions & Judgments, and Spheres of Choice each own the "here's what it
  // means" framing for their own data; this screen only reports numbers.
  const totals = useMemo(() => {
    const periodDays = periodRange ? periodRange.totalDays : today;

    let words = 0;
    let premeditatioCount = 0;
    const moods: Record<string, number> = {};

    filteredReflections.forEach(r => {
      if (r.text) words += r.text.trim().split(/\s+/).length;
      if (r.mood) moods[r.mood] = (moods[r.mood] || 0) + 1;
      if (r.morningIntentions && r.morningIntentions.trim()) premeditatioCount++;
    });

    const dominantMood = Object.entries(moods).sort((a, b) => b[1] - a[1])[0]?.[0] || 'None';
    // Days journaled, not days touched: favouriting the maxim writes a record
    // too, and a bookmark is not an entry (see utils/logged).
    const count = filteredReflections.filter(hasContent).length;

    return {
      words,
      dominantMood,
      count,
      periodDays,
      premeditatioCount,
      premeditatioRate: count > 0 ? Math.round((premeditatioCount / count) * 100) : 0,
    };
  }, [filteredReflections, periodRange, today]);

  // Practised days only: a day that was just favourited used to stretch the longest
  // streak past what the current one could ever count.
  // The rest of these are all-time (not period-scoped) — they're about the
  // whole history, the same way "Cycles Completed" wouldn't make sense
  // limited to the last 30 days.
  const longestStreak = useMemo(
    () => calculateLongestStreak(new Set(reflections.filter(hasContent).map((r) => r.quoteId))),
    [reflections]
  );
  const currentCycle = useMemo(() => getCycleInfo(today).cycle, [today]);
  const cyclesCompleted = currentCycle - 1;
  const totalFavorites = useMemo(() => reflections.filter((r) => r.favorite).length, [reflections]);
  const virtueWeekStats = useMemo(() => computeVirtueWeekStats(reflections, today), [reflections, today]);
  const weekdayStats = useMemo(() => computeWeekdayStats(filteredReflections), [filteredReflections]);
  const currentCycleHeatmap = useMemo(
    () => computeCurrentCycleHeatmap(reflections, today),
    [reflections, today]
  );

  const reckoned = periodLedger.kept + periodLedger.broken;

  return (
    <Page title="Stats" sub="Counts, and nothing made of them." onClose={onClose} closeTitle="Close Stats">
      {loading ? (
        <Loading />
      ) : (
        <>
          <Tallies
            items={[
              { label: 'Current Streak', value: days(streak) },
              { label: 'Longest Streak', value: days(longestStreak) },
              { label: 'Cycles Completed', value: cyclesCompleted },
              { label: 'Favorited Quotes', value: totalFavorites },
            ]}
          />

          <section className="hb-part">
            <PartHead>The period</PartHead>
            <InsightPeriodFilter value={insightPeriod} onChange={setInsightPeriod} />
            <div className="mt-2">
              <Fact label="Days Journaled">{totals.count} / {totals.periodDays}</Fact>
              <Fact label="Dominant Mood">{totals.dominantMood}</Fact>
              {(!lite || totals.premeditatioCount > 0) && (
                <Fact label="Premeditatio Malorum">
                  {`${totals.premeditatioRate}% (${totals.premeditatioCount}/${totals.count})`}
                </Fact>
              )}
              <Fact label="Words Written">{totals.words.toLocaleString()}</Fact>
              {(!lite || reckoned > 0) && (
                <Fact label="Promises Kept">
                  {reckoned > 0 ? `${periodLedger.keptRate}% (${periodLedger.kept}/${reckoned})` : '—'}
                </Fact>
              )}
            </div>
          </section>

          <WeekdayChart stats={weekdayStats} />
          <MoodGraph records={filteredReflections} />
          <VirtueWeekBreakdown stats={virtueWeekStats} />
          <CycleHeatmap days={currentCycleHeatmap} cycle={currentCycle} />
        </>
      )}
    </Page>
  );
}
