import { Skull } from 'lucide-react';
import { Button } from '../../ds';
import { LIFETIME_YEARS, lifeProgress, questionForDay } from '../utils/lifetime';

interface MementoMoriBarProps {
  birthDateString: string;
  /** The app's cycle day — rotates the question underneath the bar. */
  dayOfYear: number;
  onGoToSettings: () => void;
}

/** Memento Mori as a ruler: eighty years, a stroke for each, inked up to this one.
 *  Under it a question that changes daily, and the weeks. Read-only by design — in
 *  Lite this stands between the reading and the writing, not as a step. */
export default function MementoMoriBar({ birthDateString, dayOfYear, onGoToSettings }: MementoMoriBarProps) {
  const progress = lifeProgress(birthDateString);

  if (!progress) {
    return (
      <section
        className="rounded-xl border border-tertiary border-dashed bg-background-secondary p-4 text-center"
        aria-label="Memento Mori"
      >
        <p className="text-sm text-text-secondary mb-3 flex items-center justify-center gap-2">
          <Skull size={16} aria-hidden="true" />
          Set your birth date to see your life in weeks.
        </p>
        <Button onClick={onGoToSettings} size="sm">Configure Birth Date</Button>
      </section>
    );
  }

  const { weeksLived, totalWeeks, percentage } = progress;
  // 52 weeks to a year here, as in LIFETIME_WEEKS, so ruler and count agree.
  const year = Math.min(LIFETIME_YEARS - 1, Math.floor(weeksLived / 52));

  return (
    <section aria-label="Memento Mori">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={totalWeeks}
        aria-valuenow={weeksLived}
        aria-label="Lifespan elapsed"
      >
        <svg className="hb-ruler" viewBox="0 0 320 42" aria-hidden="true">
          {Array.from({ length: LIFETIME_YEARS }, (_, i) => {
            const x = 2 + i * 4;
            const decade = i % 10 === 0;
            const now = i === year;
            return (
              <line
                key={i}
                className={now ? 'now' : i < year ? 'lived' : 'ahead'}
                x1={x} x2={x}
                y1={now ? 0 : decade ? 6 : 12} y2={26}
                strokeWidth={now ? 2.4 : 1.4}
              />
            );
          })}
          {[10, 20, 30, 40, 50, 60, 70].map((n) => (
            <text key={n} x={2 + n * 4} y={39} textAnchor="middle">{n}</text>
          ))}
        </svg>
      </div>

      <p className="hb-question">{questionForDay(dayOfYear)}</p>
      <p className="hb-measure-line">
        <strong>{weeksLived.toLocaleString()}</strong> of {totalWeeks.toLocaleString()} weeks lived
        <span> · {percentage.toFixed(1)}%</span>
      </p>
    </section>
  );
}
