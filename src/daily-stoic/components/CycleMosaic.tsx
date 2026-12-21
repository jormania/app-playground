import { useState } from 'react';
import type { ReflectionRecord } from '../services/NotionService';
import { WEEK_VIRTUES, cycleDayToDateStr, getCycleInfo, getQuoteForDay } from '../utils/date';
import { hasContent } from '../utils/logged';
import { normalizeFateInput } from '../utils/amorFati';
import { triggerHaptic } from '../../shared/haptics';

interface CycleMosaicProps {
  dayOfYear: number;
  records: ReflectionRecord[];
  todayLogged: boolean;
  /** Today's words from the editor, so the stone reads back what was just saved. */
  todayText: string;
  cycleStartDate: string;
}

// Four courses in one palette: the accent, let down a little further each week.
export const STONES = [100, 82, 66, 52].map(
  (n) => `color-mix(in srgb, var(--color-accent) ${n}%, var(--color-background-tertiary))`
);

/** What was written, without the question headers a Full day carries. */
export function plainText(text: string | undefined): string {
  return (text || '')
    .split('\n')
    .filter((l) => l.trim() && !l.trim().startsWith('###'))
    .join(' ')
    .trim();
}

/** The 28 days as a floor of stones, one for each day with something in it. It says
 *  nothing about how many: no count, no rate, and an empty place is only a place.
 *  Touch a day to read it back. */
export default function CycleMosaic({ dayOfYear, records, todayLogged, todayText, cycleStartDate }: CycleMosaicProps) {
  const [open, setOpen] = useState<number | null>(null);
  const { cycle, week } = getCycleInfo(dayOfYear);
  const first = (cycle - 1) * 28 + 1;
  const byDay = new Map(records.map((r) => [r.quoteId, r]));

  const nameOf = (day: number) =>
    new Date(`${cycleDayToDateStr(day, cycleStartDate)}T12:00:00`).toLocaleDateString('en-GB', {
      weekday: 'long', day: 'numeric', month: 'long',
    });

  const record = open === null ? undefined : byDay.get(open);
  const reading = open === null ? null : getQuoteForDay(open);
  const written = open === dayOfYear
    ? plainText(todayText)
    : plainText(record?.text) || normalizeFateInput(record?.fateInput || '');
  const mood = open === dayOfYear ? '' : record?.mood;

  return (
    <div>
      <div className="hb-mosaic" role="group" aria-label="The days of this cycle">
        {WEEK_VIRTUES.map((virtue, w) => (
          <div className="hb-course" key={virtue} data-current={w + 1 === week}>
            <span className="hb-course-name">{virtue}</span>
            {Array.from({ length: 7 }, (_, d) => {
              const day = first + w * 7 + d;
              const isToday = day === dayOfYear;
              const laid = isToday ? todayLogged : hasContent(byDay.get(day));
              return (
                <button
                  key={day}
                  type="button"
                  className="hb-stone"
                  data-tile={day - first + 1}
                  data-laid={laid}
                  data-today={isToday}
                  disabled={day > dayOfYear}
                  aria-pressed={open === day}
                  aria-label={`${nameOf(day)}${laid ? ', written' : ''}`}
                  style={{ '--stone': STONES[w], '--cut': `${150 + ((day * 67) % 60)}deg` } as React.CSSProperties}
                  onClick={() => {
                    triggerHaptic('light');
                    setOpen(open === day ? null : day);
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>

      {open !== null && reading && (
        <div className="hb-stone-page" aria-live="polite">
          <p className="hb-label">{nameOf(open)}</p>
          <p>{written || (mood ? `It left you ${mood.toLowerCase()}.` : 'Nothing written.')}</p>
          <p className="said">
            “{reading.quote}” <span style={{ whiteSpace: 'nowrap' }}>{reading.author}</span>
          </p>
        </div>
      )}
    </div>
  );
}
