import { useState, useMemo, useEffect } from 'react';
import { PartHead } from './Handbook';
import { Empty, Epigraph, Figure, Loading, Page, SampleButton, SampleNote } from './Pages';
import InsightPeriodFilter from './InsightPeriodFilter';
import { getInsightPeriodRange } from '../utils/insightPeriod';
import { useInsightPeriod } from '../lib/useInsightPeriod';

interface Worry {
  id: string;
  text: string;
  category: 'unassigned' | 'up-to-me' | 'not-up-to-me';
  isResolved?: boolean;
  createdAt?: string;
}

const STOP_WORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and', 'any', 'are', 'as', 'at', 
  'be', 'because', 'been', 'before', 'being', 'below', 'between', 'both', 'but', 'by', 'can', 'cannot', 
  'could', 'did', 'do', 'does', 'doing', 'down', 'during', 'each', 'few', 'for', 'from', 'further', 
  'had', 'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'himself', 'his', 'how', 'i', 'if', 'in', 
  'into', 'is', 'it', 'its', 'itself', 'me', 'more', 'most', 'my', 'myself', 'no', 'nor', 'not', 'of', 
  'off', 'on', 'once', 'only', 'or', 'other', 'our', 'ours', 'ourselves', 'out', 'over', 'own', 'same', 
  'she', 'should', 'so', 'some', 'such', 'than', 'that', 'the', 'their', 'theirs', 'them', 'themselves', 
  'then', 'there', 'these', 'they', 'this', 'those', 'through', 'to', 'too', 'under', 'until', 'up', 
  'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'while', 'who', 'whom', 'why', 'with', 
  'would', 'you', 'your', 'yours', 'yourself', 'yourselves'
]);

function extractKeywords(texts: string[]): { text: string; value: number }[] {
  const counts: Record<string, number> = {};
  
  texts.forEach(text => {
    const words = text
      .toLowerCase()
      .replace(/[.,/#!$%^&*;:{}=\-_`~()?\n]/g, '')
      .split(/\s+/);
      
    words.forEach(word => {
      const trimmed = word.trim();
      if (trimmed.length > 2 && !STOP_WORDS.has(trimmed)) {
        counts[trimmed] = (counts[trimmed] || 0) + 1;
      }
    });
  });

  return Object.entries(counts)
    .map(([text, value]) => ({ text, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 15); // Top 15 keywords
}

interface DichotomyOfControlProps {
  today: number;
  cycleStartDate: string;
  onClose?: () => void;
  worries?: Worry[];
  loading?: boolean;
}

export function DichotomyOfControl({ today, cycleStartDate, onClose, worries: propWorries, loading }: DichotomyOfControlProps) {
  const [insightPeriod, setInsightPeriod] = useInsightPeriod();
  const [demoMode, setDemoMode] = useState(false);
  const [localWorries, setLocalWorries] = useState<Worry[]>([]);

  // Load from localStorage only when no prop worries are provided (offline mode)
  useEffect(() => {
    if (!propWorries) {
      const saved = localStorage.getItem('daily-stoic:dichotomy');
      if (saved) {
        try {
          setLocalWorries(JSON.parse(saved));
        } catch (e) {
          console.error('Failed to parse dichotomy worries:', e);
        }
      }
    }
  }, [propWorries]);

  // Use Notion-sourced prop worries when available, localStorage otherwise
  const worries = propWorries ?? localWorries;

  const periodRange = useMemo(
    () => getInsightPeriodRange(insightPeriod, cycleStartDate, today),
    [insightPeriod, cycleStartDate, today]
  );

  // Calculate Real Data
  const stats = useMemo(() => {
    const filtered = worries.filter(w => {
      if (!periodRange) return true;
      if (!w.createdAt) return true; // Include unsaved timestamps as general entries
      return w.createdAt >= periodRange.start && w.createdAt <= periodRange.end;
    });

    const upToMe = filtered.filter(w => w.category === 'up-to-me');
    const notUpToMe = filtered.filter(w => w.category === 'not-up-to-me');

    const total = upToMe.length + notUpToMe.length;
    const upToMePercentage = total > 0 ? Math.round((upToMe.length / total) * 100) : 0;
    const notUpToMePercentage = total > 0 ? Math.round((notUpToMe.length / total) * 100) : 0;

    const resolvedUpToMe = upToMe.filter(w => w.isResolved).length;
    const resolutionRate = upToMe.length > 0 ? Math.round((resolvedUpToMe / upToMe.length) * 100) : 0;

    // Keywords
    const upToMeKeywords = extractKeywords(upToMe.map(w => w.text));
    const notUpToMeKeywords = extractKeywords(notUpToMe.map(w => w.text));

    return {
      upToMe,
      notUpToMe,
      total,
      upToMePercentage,
      notUpToMePercentage,
      resolutionRate,
      resolvedUpToMe,
      upToMeKeywords,
      notUpToMeKeywords
    };
  }, [worries, periodRange]);

  // Demo Mock Data
  const demoStats = useMemo(() => {
    const upToMeKeywords = [
      { text: 'reaction', value: 8 },
      { text: 'schedule', value: 6 },
      { text: 'effort', value: 5 },
      { text: 'focus', value: 4 },
      { text: 'exercise', value: 3 },
      { text: 'temper', value: 3 },
      { text: 'preparation', value: 2 },
      { text: 'diet', value: 2 },
      { text: 'response', value: 2 }
    ];

    const notUpToMeKeywords = [
      { text: 'traffic', value: 9 },
      { text: 'weather', value: 7 },
      { text: 'boss', value: 6 },
      { text: 'opinions', value: 5 },
      { text: 'delays', value: 4 },
      { text: 'market', value: 3 },
      { text: 'comments', value: 3 },
      { text: 'outcome', value: 2 },
      { text: 'criticism', value: 2 }
    ];

    return {
      upToMe: new Array(6),
      notUpToMe: new Array(4),
      total: 10,
      upToMePercentage: 60,
      notUpToMePercentage: 40,
      resolutionRate: 75,
      resolvedUpToMe: 4,
      upToMeKeywords,
      notUpToMeKeywords
    };
  }, []);

  const activeStats = demoMode ? demoStats : stats;
  const hasData = activeStats.total > 0;

  // Which way the page leans, and one thing to do about it.
  const advice = useMemo(() => {
    if (!hasData) return null;
    if (activeStats.notUpToMePercentage > activeStats.upToMePercentage) {
      return {
        title: 'Most of it is not yours to move',
        text: 'More of what you write down lies outside your control than within it. Epictetus found the start of anxiety and blame there. Say it plainly, “this is not up to me,” and go back to the part that is.',
        exercise: 'For every external concern you record, write one small act of your own that touches it.',
      };
    }
    return {
      title: 'Most of it is yours to act on',
      text: 'What you write down is mainly your own doing: effort, schedule, reactions. That is the right place to spend a worry, as long as it ends in an act.',
      exercise: 'Look at the concerns still open under Up to Me and give the simplest one ten minutes today.',
    };
  }, [activeStats, hasData]);

  const words = (keywords: { text: string; value: number }[]) => {
    if (keywords.length === 0) return <p className="hb-meta">Not enough written yet to draw words from.</p>;
    const max = Math.max(...keywords.map((k) => k.value));
    return (
      <ul className="hb-words">
        {keywords.map((k) => (
          <li key={k.text} title={`Written ${k.value} times`} style={{ fontSize: `${1 + (k.value / max) * 0.9}rem` }}>
            {k.text}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <Page
      title="Spheres of Choice"
      sub="What was up to you, and what never was."
      onClose={onClose}
      closeTitle="Close Dashboard"
    >
      {loading ? (
        <Loading />
      ) : (
        <>
          <Epigraph title="Of what is ours" />

          <div className="hb-controls mt-8">
            <InsightPeriodFilter value={insightPeriod} onChange={setInsightPeriod} />
            <SampleNote on={demoMode} onLeave={() => setDemoMode(false)} />
          </div>

          {!hasData ? (
            <Empty
              title="No Worries Logged"
              actions={<SampleButton onClick={() => setDemoMode(true)}>See Demo Analytics</SampleButton>}
            >
              Write a worry down in the morning’s <strong>Prepare</strong> step, sort it, and it is
              weighed here.
            </Empty>
          ) : (
            <>
              <section className="hb-part">
                <PartHead numeral="I">The balance</PartHead>
                <div className="hb-balance-names">
                  <span>Up to Me ({activeStats.upToMePercentage}%)</span>
                  <span className="text-right">Not Up to Me ({activeStats.notUpToMePercentage}%)</span>
                </div>
                <div className="hb-balance" aria-hidden="true">
                  <i style={{ width: `${activeStats.upToMePercentage}%` }} />
                  <i style={{ width: `${activeStats.notUpToMePercentage}%` }} />
                </div>
                {advice && (
                  <div className="mt-6">
                    <h4 className="hb-week-title">{advice.title}</h4>
                    <p className="hb-lede mt-2">{advice.text}</p>
                    <p className="leading-relaxed text-text-primary"><strong>Today:</strong> {advice.exercise}</p>
                  </div>
                )}
              </section>

              <section className="hb-part">
                <PartHead numeral="II">Acted on</PartHead>
                <Figure value={`${activeStats.resolutionRate}%`}>
                  You resolved <strong>{activeStats.resolvedUpToMe}</strong> of
                  the <strong>{activeStats.upToMe.length}</strong> concerns that were yours.
                </Figure>
              </section>

              <section className="hb-part">
                <PartHead numeral="III">The words you use</PartHead>
                <h4 className="hb-sub">For what is up to you</h4>
                {words(activeStats.upToMeKeywords)}
                <h4 className="hb-sub mt-6">For what is not</h4>
                {words(activeStats.notUpToMeKeywords)}
              </section>
            </>
          )}
        </>
      )}
    </Page>
  );
}
