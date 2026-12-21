import { useState, useMemo } from 'react';
import { ReflectionRecord } from '../services/NotionService';
import InsightPeriodFilter from './InsightPeriodFilter';
import { getInsightPeriodRange } from '../utils/insightPeriod';
import { useInsightPeriod } from '../lib/useInsightPeriod';
import { longDate } from '../utils/date';
import { PartHead } from './Handbook';
import { Empty, Epigraph, Figure, Loading, Page, SampleButton, SampleNote, Share } from './Pages';

interface AmorFatiDashboardProps {
  reflections: ReflectionRecord[];
  loading: boolean;
  today: number;
  cycleStartDate: string;
  onClose: () => void;
}

const TAG_INFO: Record<string, { label: string; desc: string; advice: string; /** Title of the reading under the advice (data/passages.ts). */ reading: string }> = {
  Situation: {
    label: 'Situation / Events',
    desc: 'External crises, accidents, unexpected disruptions, or physical obstacles.',
    advice: 'Practice the Reserve Clause (Hypothesis). Accept that you planned to succeed, but fate intervened. Reframe the setback as the raw material for a new path.',
    reading: 'Of obstacles',
  },
  Outcome: {
    label: 'Outcome / Results',
    desc: 'Failures, rejections, losses, or results not matching your desires.',
    advice: 'Focus on the Internal Goal. Your duty was to play the hand as well as possible. The actual outcome is Not Up to You. Embrace the reality of the score.',
    reading: 'Of wishing',
  },
  People: {
    label: 'People / Frictions',
    desc: 'Difficult conversations, rude remarks, toxic colleagues, or conflicts.',
    advice: 'Practice Marcus Aurelius\'s Morning Precept. Remind yourself that people act out of ignorance of what is good. Do not be angry or hate them; they are partners in nature.',
    reading: 'Of the morning’s crowd',
  },
  Time: {
    label: 'Time / Delays',
    desc: 'Delays, wasted time, rush hours, waiting lines, or schedule conflicts.',
    advice: 'Practice Active Patience. Reframe waiting time as voluntary meditation or space to practice mindfulness. Nothing is a waste of time unless you allow it to sour your temper.',
    reading: 'Of single days',
  },
  Limitation: {
    label: 'Limitation / Constraints',
    desc: 'Lack of resources, energy, illness, physical injury, or systemic constraints.',
    advice: 'Practice Resource Re-framing. Ask yourself: "What strengths can this constraint help me develop?" (e.g. sickness develops endurance, constraints develop creativity).',
    reading: 'Of hindrances',
  }
};

const ALL_TAGS = ['Situation', 'Outcome', 'People', 'Time', 'Limitation'];

export default function AmorFatiDashboard({ reflections, loading, today, cycleStartDate, onClose }: AmorFatiDashboardProps) {
  const [insightPeriod, setInsightPeriod] = useInsightPeriod();
  const [demoMode, setDemoMode] = useState(false);

  const periodRange = useMemo(
    () => getInsightPeriodRange(insightPeriod, cycleStartDate, today),
    [insightPeriod, cycleStartDate, today]
  );

  // 1. Calculate Real Statistics
  const stats = useMemo(() => {
    const now = new Date();

    const filtered = reflections.filter(r => {
      if (!periodRange) return true;
      if (!r.date) return true;
      return r.date >= periodRange.start && r.date <= periodRange.end;
    });

    const reframedLogs = filtered.filter(r => r.fateInput && r.fateInput.trim().length > 0);

    const tagCounts: Record<string, number> = {};
    ALL_TAGS.forEach(tag => {
      tagCounts[tag] = 0;
    });

    filtered.forEach(r => {
      if (r.acceptanceTags) {
        r.acceptanceTags.forEach(tag => {
          if (tag in tagCounts) {
            tagCounts[tag]++;
          }
        });
      }
    });

    // Find dominant tag
    let dominantTag = '';
    let maxTagCount = 0;
    Object.entries(tagCounts).forEach(([tag, count]) => {
      if (count > maxTagCount) {
        maxTagCount = count;
        dominantTag = tag;
      }
    });

    // Extract historical obstacles (at least 7 days ago, sorted by date)
    const pastObstacles = reflections
      .filter(r => r.fateInput && r.fateInput.trim().length > 0)
      .filter(r => {
        if (!r.date) return false;
        const recordDate = new Date(r.date + 'T00:00:00');
        const diffDays = (now.getTime() - recordDate.getTime()) / (1000 * 60 * 60 * 24);
        return diffDays >= 7; // Only show things older than 7 days
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()) // Newest first
      .slice(0, 5);

    return {
      totalLogs: filtered.length,
      reframedLogs: reframedLogs.length,
      reframeRate: filtered.length > 0 ? Math.round((reframedLogs.length / filtered.length) * 100) : 0,
      tagCounts,
      dominantTag,
      pastObstacles
    };
  }, [reflections, periodRange]);

  // 2. Demo Mock Data
  const demoStats = useMemo(() => {
    const tagCounts: Record<string, number> = {
      Situation: 5,
      Outcome: 3,
      People: 4,
      Time: 2,
      Limitation: 1
    };

    // Prepopulated retro obstacles for demonstration
    const pastObstacles = [
      {
        quoteId: 132,
        date: '2026-06-12', // exactly 30 days ago
        text: 'Thoughts...',
        fateInput: 'Major flight delay caused me to miss the opening presentation at the conferences.',
        acceptanceTags: ['Situation', 'Time']
      },
      {
        quoteId: 72,
        date: '2026-04-12', // exactly 90 days ago
        text: 'Thoughts...',
        fateInput: 'Our project proposal was rejected by the executive committee after weeks of work.',
        acceptanceTags: ['Outcome']
      }
    ];

    return {
      totalLogs: 22,
      reframedLogs: 15,
      reframeRate: 68,
      tagCounts,
      dominantTag: 'Situation',
      pastObstacles
    };
  }, []);

  const activeStats = demoMode ? demoStats : stats;
  const hasData = activeStats.reframedLogs > 0;

  // Process chart data
  const chartData = useMemo(() => {
    const list = ALL_TAGS.map(tag => {
      const count = activeStats.tagCounts[tag] || 0;
      const percentage = activeStats.reframedLogs > 0
        ? Math.round((count / activeStats.reframedLogs) * 100)
        : 0;
      return { tag, count, percentage };
    });
    return list.sort((a, b) => b.percentage - a.percentage);
  }, [activeStats]);

  // Dominant Tag advice mapping
  const dominantTagInfo = activeStats.dominantTag ? TAG_INFO[activeStats.dominantTag] : null;

  return (
    <Page
      title="Amor Fati"
      sub="What stood in the way, and what you made of it."
      onClose={onClose}
      closeTitle="Close Amor Fati"
    >
      {loading ? (
        <Loading />
      ) : (
        <>
          <Epigraph title="Of the thread" />

          <div className="hb-controls mt-8">
            <InsightPeriodFilter value={insightPeriod} onChange={setInsightPeriod} />
            <SampleNote on={demoMode} onLeave={() => setDemoMode(false)} />
          </div>

          {!hasData ? (
            <Empty
              title="No Obstacles Reframed"
              actions={<SampleButton onClick={() => setDemoMode(true)}>See Demo Analytics</SampleButton>}
            >
              Name what feels forced or heavy under <strong>Amor Fati</strong> on the daily page, and it
              gathers here.
            </Empty>
          ) : (
            <>
              <section className="hb-part">
                <PartHead numeral="I">Met, not fought</PartHead>
                <Figure value={`${activeStats.reframeRate}%`}>
                  You named an obstacle in <strong>{activeStats.reframedLogs}</strong> out of
                  your <strong>{activeStats.totalLogs}</strong> logged days.
                </Figure>
              </section>

              <section className="hb-part">
                <PartHead numeral="II">What kind they were</PartHead>
                {chartData.map((t) => (
                  <Share
                    key={t.tag}
                    label={TAG_INFO[t.tag]?.label || t.tag}
                    value={`${t.percentage}% (${t.count})`}
                    percentage={t.percentage}
                    lead={t.tag === activeStats.dominantTag}
                  />
                ))}
                {dominantTagInfo && (
                  <div className="mt-6">
                    <h4 className="hb-week-title">{dominantTagInfo.label}</h4>
                    <p className="hb-lede mt-1">{dominantTagInfo.desc}</p>
                    <p className="leading-relaxed text-text-primary">{dominantTagInfo.advice}</p>
                    <Epigraph title={dominantTagInfo.reading} aside />
                  </div>
                )}
              </section>

              {activeStats.pastObstacles.length > 0 && (
                <section className="hb-part">
                  <PartHead numeral="III">Seen from here</PartHead>
                  <p className="hb-lede">
                    Each of these was heavy on its day. How much of you does it still own?
                  </p>
                  <ol className="hb-rows">
                    {activeStats.pastObstacles.map((w) => (
                      <li key={w.quoteId}>
                        <p className="hb-meta">
                          {longDate(w.date)}
                          {w.acceptanceTags && w.acceptanceTags.length > 0 && ` · ${w.acceptanceTags.join(', ')}`}
                        </p>
                        <p className="hb-week-title">{w.fateInput}</p>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
            </>
          )}
        </>
      )}
    </Page>
  );
}
