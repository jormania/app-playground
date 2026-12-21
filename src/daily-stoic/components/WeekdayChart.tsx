import { WeekdayStat } from '../utils/stats';
import { PartHead } from './Handbook';

interface WeekdayChartProps {
  stats: WeekdayStat[];
}

/** The week as a colonnade. The tallest day sets the height of the hall and the
 *  others are measured against it; the share itself is printed over each column. */
export default function WeekdayChart({ stats }: WeekdayChartProps) {
  // Counted from Sunday, shown from Monday, like the cycle's own weeks.
  const week = [...stats.slice(1), ...stats.slice(0, 1)];
  const total = stats.reduce((sum, s) => sum + s.count, 0);
  const most = Math.max(1, ...stats.map((s) => s.count));

  return (
    <section className="hb-part">
      <PartHead>The days you write on</PartHead>
      {total === 0 ? (
        <p className="hb-lede">No entries in this period yet.</p>
      ) : (
        <>
          <p className="hb-lede">Which weekdays you log on most ({total} total in this period)</p>
          <div className="hb-colonnade">
            {week.map((s) => (
              <div className="hb-colonnade-day" key={s.label}>
                <span className="hb-colonnade-value"><b>{s.count}</b><span>{s.percentage}%</span></span>
                <span
                  className="hb-column"
                  data-empty={s.count === 0}
                  style={{ height: `${(s.count / most) * 130}px` }}
                  aria-hidden="true"
                />
                <span className="hb-colonnade-name">{s.label}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
