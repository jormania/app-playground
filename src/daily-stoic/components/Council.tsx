import { useMemo } from 'react';
import { Users, Telescope } from 'lucide-react';
import { ReflectionRecord } from '../services/NotionService';
import { AVAILABLE_PASSIONS } from '../data/passions';
import { getCycleInfo } from '../utils/date';
import { getWeekCurriculum } from '../lib/curriculum';
import { DISCIPLINE_SUMMARY } from '../data/curriculum';
import { useCommitments } from '../lib/useCommitments';
import { useMentorEnabled } from '../lib/useMentor';
import { commitmentsInDayRange, ledgerStats } from '../lib/commitments';
import {
  buildCouncilPrompt,
  buildCharacterArcPrompt,
  type MentorPrompt,
  type PatternPassion,
} from '../lib/mentor';
import { hasContent } from '../utils/logged';
import { PartHead } from './Handbook';
import { Loading, Page, Tallies } from './Pages';
import PathCard from './PathCard';
import MentorPanel from './MentorPanel';

interface CouncilProps {
  reflections: ReflectionRecord[];
  today: number;
  cycleStartDate: string;
  loading: boolean;
  onClose: () => void;
  onGoToSettings: () => void;
}

function passionCounts(reflections: ReflectionRecord[]): PatternPassion[] {
  const counts: Record<string, number> = {};
  reflections.forEach((r) => {
    (r.passions || []).forEach((id) => {
      const label = AVAILABLE_PASSIONS.find((p) => p.id === id)?.label || id;
      counts[label] = (counts[label] || 0) + 1;
    });
  });
  return Object.entries(counts)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

export default function Council({ reflections, today, cycleStartDate: _cycleStartDate, loading, onClose, onGoToSettings }: CouncilProps) {
  const { commitments } = useCommitments();
  const mentorEnabled = useMentorEnabled();

  const info = useMemo(() => getCycleInfo(today), [today]);
  const curriculum = getWeekCurriculum(info.week);
  const disc = DISCIPLINE_SUMMARY[curriculum.discipline];

  // The current cycle-week's absolute day span (partial until the week closes).
  const week = useMemo(() => {
    const startDay = (info.cycle - 1) * 28 + (info.week - 1) * 7 + 1;
    const endDay = Math.min(startDay + 6, today);
    const inWeek = reflections.filter((r) => r.quoteId >= startDay && r.quoteId <= endDay);
    const daysLogged = new Set(inWeek.filter(hasContent).map((r) => r.quoteId)).size;
    const ledger = ledgerStats(commitmentsInDayRange(commitments, startDay, endDay));
    const broken = commitmentsInDayRange(commitments, startDay, endDay)
      .filter((c) => c.status === 'broken')
      .map((c) => c.text);
    const passions = passionCounts(inWeek).slice(0, 3);
    const moods: Record<string, number> = {};
    inWeek.forEach((r) => {
      if (r.mood) moods[r.mood] = (moods[r.mood] || 0) + 1;
    });
    const dominantMood = Object.entries(moods).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    return { startDay, endDay, daysInSpan: endDay - startDay + 1, daysLogged, ledger, broken, passions, dominantMood };
  }, [info, today, reflections, commitments]);

  const councilPrompt = useMemo<MentorPrompt | null>(() => {
    const hasMaterial = week.daysLogged > 0 || week.ledger.total > 0;
    if (!hasMaterial) return null;
    return buildCouncilPrompt({
      cycle: info.cycle,
      week: info.week,
      virtue: curriculum.virtue,
      discipline: curriculum.discipline,
      disciplineGloss: disc.gloss,
      focusQuestion: curriculum.focusQuestion,
      daysLogged: week.daysLogged,
      daysInSpan: week.daysInSpan,
      keptRate: week.ledger.keptRate,
      reckonedCount: week.ledger.kept + week.ledger.broken,
      brokenPromises: week.broken,
      topPassions: week.passions,
      dominantMood: week.dominantMood,
    });
  }, [info, curriculum, disc, week]);

  const arcPrompt = useMemo<MentorPrompt | null>(() => {
    const allLedger = ledgerStats(commitments);
    const recurring = passionCounts(reflections).slice(0, 3);
    const daysPracticed = new Set(
      reflections.filter(hasContent).map((r) => r.quoteId),
    ).size;
    const cyclesCompleted = info.cycle - 1;
    // The character arc needs a real span to be worth summoning.
    if (daysPracticed < 5 && allLedger.total === 0) return null;
    const virtues: Record<string, number> = {};
    reflections.forEach((r) => {
      if (r.virtue) virtues[r.virtue] = (virtues[r.virtue] || 0) + 1;
    });
    const strongestVirtue = Object.entries(virtues).sort((a, b) => b[1] - a[1])[0]?.[0] || undefined;
    return buildCharacterArcPrompt({
      span: cyclesCompleted > 0 ? `${cyclesCompleted} completed cycle${cyclesCompleted === 1 ? '' : 's'}` : 'their practice so far',
      cyclesCompleted,
      daysPracticed,
      keptRate: allLedger.keptRate,
      reckonedCount: allLedger.kept + allLedger.broken,
      recurringPassions: recurring,
      strongestVirtue,
    });
  }, [reflections, commitments, info]);

  const reckoned = week.ledger.kept + week.ledger.broken;

  return (
    <Page
      title="The Council"
      sub={<>The week, heard on its own evidence. Cycle {info.cycle}, Week {info.week}.</>}
      onClose={onClose}
      closeTitle="Close the Council"
    >
      {loading ? (
        <Loading />
      ) : (
        <>
          <div className="mt-5"><PathCard week={info.week} /></div>

          <section className="hb-part">
            <PartHead numeral="I">The week’s evidence</PartHead>
            <Tallies
              items={[
                { label: 'Days journaled', value: `${week.daysLogged}/${week.daysInSpan}` },
                { label: 'Promises kept', value: reckoned > 0 ? `${week.ledger.keptRate}%` : '—' },
                { label: 'Prevailing mood', value: week.dominantMood || '—' },
                { label: 'Loudest passion', value: week.passions[0]?.label?.split(' ')[0] || '—' },
              ]}
            />
            {week.broken.length > 0 && (
              <div className="mt-6">
                <h4 className="hb-sub">Promises broken this week</h4>
                <ul className="hb-rows">
                  {week.broken.map((t, i) => <li key={i}>{t}</li>)}
                </ul>
              </div>
            )}
            {week.broken.length === 0 && week.ledger.kept > 0 && (
              <p className="mt-5 text-text-primary">Every promise you reckoned this week, you kept.</p>
            )}
          </section>

          <div className="hb-part">
            <MentorPanel
              title="The Council’s Verdict"
              intro="Let the mentor convene this week’s evidence, name the one truth in it, and charge you for the week ahead."
              cta="Convene the Council"
              prompt={councilPrompt}
              disabledHint="Journal a few days or reckon a promise this week, then convene the Council."
              enabled={mentorEnabled}
              onGoToSettings={onGoToSettings}
              icon={Users}
            />
          </div>

          <div className="hb-part">
            <MentorPanel
              title="The Long View"
              intro="Step back from the week. Let the mentor read the arc of who you are becoming across your whole practice — and name the work still ahead."
              cta="Take the long view"
              prompt={arcPrompt}
              disabledHint="A few more days of practice, and the long view becomes worth taking."
              enabled={mentorEnabled}
              onGoToSettings={onGoToSettings}
              icon={Telescope}
            />
          </div>
        </>
      )}
    </Page>
  );
}
