import { useState, useMemo } from 'react';
import { ReflectionRecord } from '../services/NotionService';
import { AVAILABLE_PASSIONS } from '../data/passions';
import InsightPeriodFilter from './InsightPeriodFilter';
import { getInsightPeriodRange, INSIGHT_PERIOD_OPTIONS } from '../utils/insightPeriod';
import { useInsightPeriod } from '../lib/useInsightPeriod';
import { Button } from '../../ds';
import { PartHead } from './Handbook';
import { Empty, Epigraph, Fact, Loading, Page, SampleButton, SampleNote, Share } from './Pages';

interface PassionsAnalyticsProps {
  reflections: ReflectionRecord[];
  loading: boolean;
  today: number;
  cycleStartDate: string;
  onClose: () => void;
}

const VIRTUE_ADVICE: Record<string, { virtue: string; advice: string; /** Title of the reading under the advice (data/passages.ts). */ reading: string }> = {
  impatience: {
    virtue: 'Temperance (Sophrosyne)',
    reading: 'Of delay',
    advice: 'Practice the Pause of Reason. When irritation strikes, wait 10 seconds before reacting. Remind yourself that external triggers cannot control your assent.'
  },
  anxiety: {
    virtue: 'Courage (Andreia)',
    reading: 'Of now',
    advice: 'Practice Premeditatio Malorum. Write down the worst-case scenario and realize that even if it occurs, you have the inner resources to endure it.'
  },
  reputation: {
    virtue: 'Wisdom (Sophia)',
    reading: 'Of approval',
    advice: 'Focus on the Citadel of Self-Worth. Remember that other people\'s opinions are Not Up to Me. Your character and intent are your only true good.'
  },
  discontent: {
    virtue: 'Wisdom (Sophia)',
    reading: 'Of the thread',
    advice: 'Focus on Amor Fati. Reframe your complaints as necessary training conditions. Ask yourself: "How can I use this obstacle to practice virtue?"'
  },
  pride: {
    virtue: 'Justice (Dikaiosyne)',
    reading: 'Of seeming foolish',
    advice: 'Practice Intellectual Humility. Remind yourself that you know very little, check your desire to impress others or feel superior, and treat others with kindness.'
  },
  craving: {
    virtue: 'Temperance (Sophrosyne)',
    reading: 'Of wishing',
    advice: 'Focus on Non-Attachment. Practice voluntary discomfort (eating simple foods, wearing plain clothes) to break dependencies on external outcomes.'
  }
};

const DAYS_OF_WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function getTimeOfDayLabel(hour: number): string {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export default function PassionsAnalytics({ reflections, loading, today, cycleStartDate, onClose }: PassionsAnalyticsProps) {
  const [insightPeriod, setInsightPeriod] = useInsightPeriod();
  const [demoMode, setDemoMode] = useState(false);

  const periodRange = useMemo(
    () => getInsightPeriodRange(insightPeriod, cycleStartDate, today),
    [insightPeriod, cycleStartDate, today]
  );

  // 1. Filter and Calculate Real Data
  const stats = useMemo(() => {
    // Filter records in the selected period by actual calendar date
    const filteredRecords = reflections.filter(r => {
      if (!periodRange) return true;
      if (!r.date) return true; // include if no date available
      return r.date >= periodRange.start && r.date <= periodRange.end;
    });

    const passionsCount: Record<string, number> = {};
    AVAILABLE_PASSIONS.forEach(p => {
      passionsCount[p.id] = 0;
    });

    const timePatternCounts: Record<string, number> = {};
    let totalEntriesWithPassions = 0;

    filteredRecords.forEach(r => {
      if (r.passions && r.passions.length > 0) {
        totalEntriesWithPassions++;
        r.passions.forEach(pid => {
          if (pid in passionsCount) {
            passionsCount[pid]++;
          }
        });

        // Determine created time day and hour
        let dateObj: Date | null = null;
        if (r.createdTime) {
          dateObj = new Date(r.createdTime);
        } else if (r.date) {
          dateObj = new Date(r.date + 'T12:00:00'); // local noon fallback
        }

        if (dateObj && !isNaN(dateObj.getTime())) {
          const dayName = DAYS_OF_WEEK[dateObj.getDay()];
          const hour = dateObj.getHours();
          const timeLabel = getTimeOfDayLabel(hour);
          const patternKey = `${dayName} ${timeLabel}`;
          timePatternCounts[patternKey] = (timePatternCounts[patternKey] || 0) + 1;
        }
      }
    });

    // Find dominant passion
    let dominantPassionId = '';
    let maxPassionCount = 0;
    Object.entries(passionsCount).forEach(([pid, count]) => {
      if (count > maxPassionCount) {
        maxPassionCount = count;
        dominantPassionId = pid;
      }
    });

    // Find dominant temporal pattern
    let dominantPattern = '';
    let maxPatternCount = 0;
    Object.entries(timePatternCounts).forEach(([pattern, count]) => {
      if (count > maxPatternCount) {
        maxPatternCount = count;
        dominantPattern = pattern;
      }
    });

    return {
      passionsCount,
      totalEntries: filteredRecords.length,
      totalEntriesWithPassions,
      dominantPassionId,
      dominantPattern,
    };
  }, [reflections, periodRange]);

  // 2. Mock / Demo Data (matching user specs)
  const demoStats = useMemo(() => {
    const passionsCount: Record<string, number> = {
      impatience: 5,      // 42%
      reputation: 3,      // 25% (or 27% in user prompt example)
      anxiety: 2,         // 17%
      discontent: 1,      // 8%
      pride: 1,           // 8%
      craving: 0          // 0%
    };
    return {
      passionsCount,
      totalEntries: 12,
      totalEntriesWithPassions: 12,
      dominantPassionId: 'impatience',
      dominantPattern: 'Monday morning',
    };
  }, []);

  const activeStats = demoMode ? demoStats : stats;
  const hasData = activeStats.totalEntriesWithPassions > 0;

  // Process data for charts
  const listData = useMemo(() => {
    const list = AVAILABLE_PASSIONS.map(p => {
      const count = activeStats.passionsCount[p.id] || 0;
      const percentage = activeStats.totalEntriesWithPassions > 0 
        ? Math.round((count / activeStats.totalEntriesWithPassions) * 100)
        : 0;
      return {
        ...p,
        count,
        percentage
      };
    });
    // Sort descending by percentage
    return list.sort((a, b) => b.percentage - a.percentage);
  }, [activeStats]);

  const dominantPassionObj = AVAILABLE_PASSIONS.find(p => p.id === activeStats.dominantPassionId);
  const dominantVirtueObj = activeStats.dominantPassionId ? VIRTUE_ADVICE[activeStats.dominantPassionId] : null;

  const formattedTemporalPattern = useMemo(() => {
    if (!activeStats.dominantPattern) return '';
    // Format "Monday morning" to "Monday mornings"
    return `${activeStats.dominantPattern}s`;
  }, [activeStats.dominantPattern]);

  const periodPhrase =
    insightPeriod === 'all'
      ? 'your history'
      : INSIGHT_PERIOD_OPTIONS.find((o) => o.value === insightPeriod)!.label.toLowerCase();

  return (
    <Page
      title="Passions & Judgments"
      sub="What keeps coming back, and when."
      onClose={onClose}
      closeTitle="Close Passions"
    >
      {loading ? (
        <Loading />
      ) : (
        <>
          <Epigraph title="Of harsh appearances" />

          <div className="hb-controls mt-8">
            <InsightPeriodFilter value={insightPeriod} onChange={setInsightPeriod} />
            <SampleNote on={demoMode} onLeave={() => setDemoMode(false)} />
          </div>

          {!hasData ? (
            <Empty
              title="The Citadel of Mind is Clear"
              actions={
                <>
                  <SampleButton onClick={() => setDemoMode(true)}>See Demo Analytics</SampleButton>
                  <Button size="sm" variant="secondary" onClick={onClose}>Start Journaling</Button>
                </>
              }
            >
              No recurring passions or judgments have been recorded in the past {periodPhrase}.
            </Empty>
          ) : (
            <>
              {dominantPassionObj && dominantVirtueObj && (
                <section className="hb-part">
                  <PartHead numeral="I">The training ground</PartHead>
                  <h4 className="hb-week-title">Friction Point: {dominantPassionObj.label}</h4>
                  <p className="hb-lede mt-3">
                    Over the past {periodPhrase}, this is the judgment you met most often. The virtue that
                    answers it is <strong>{dominantVirtueObj.virtue}</strong>.
                  </p>
                  <p className="leading-relaxed text-text-primary">{dominantVirtueObj.advice}</p>
                  <Epigraph title={dominantVirtueObj.reading} aside />
                </section>
              )}

              <section className="hb-part">
                <PartHead numeral="II">The share of each</PartHead>
                <p className="hb-lede">
                  How many of the days that held a passion held this one. A day can hold several.
                </p>
                {listData.map((p) => (
                  <Share
                    key={p.id}
                    label={p.label}
                    value={`${p.percentage}% (${p.count})`}
                    percentage={p.percentage}
                    lead={p.id === activeStats.dominantPassionId}
                  />
                ))}
              </section>

              <section className="hb-part">
                <PartHead numeral="III">When they come</PartHead>
                <p className="hb-lede">
                  {formattedTemporalPattern ? (
                    <>Most often on <strong>{formattedTemporalPattern}</strong>, going by when the entries were first written.</>
                  ) : (
                    'Not enough timestamped entries to detect a pattern.'
                  )}
                </p>
                <Fact label="Total Logs">{activeStats.totalEntries}</Fact>
                <Fact label="Logs with Passions">
                  {`${activeStats.totalEntriesWithPassions} (${activeStats.totalEntries > 0 ? Math.round((activeStats.totalEntriesWithPassions / activeStats.totalEntries) * 100) : 0}%)`}
                </Fact>
              </section>
            </>
          )}
        </>
      )}
    </Page>
  );
}
