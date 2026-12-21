import { VirtueWeekStats } from '../utils/stats';
import { moodForScore } from '../data/moods';
import { PartHead } from './Handbook';
import VirtueEmblem from './VirtueEmblem';

interface VirtueWeekBreakdownProps {
  stats: VirtueWeekStats[];
}

// Pure numbers only — no "focus on X" advice. That framing belongs on the
// dashboards (Amor Fati, Passions, Spheres of Choice); Stats just reports.
export default function VirtueWeekBreakdown({ stats }: VirtueWeekBreakdownProps) {
  return (
    <section className="hb-part">
      <PartHead>The four weeks</PartHead>
      <p className="hb-lede">
        Each week of the cycle carries one of the four virtues, in fixed order. This is how you kept
        those weeks, across every cycle. It is not the virtue you pick in the evening.
      </p>
      {/* No min-width: the table has to fit a phone, so favourites step aside on a
          narrow screen (Stats has an all-time tally of its own). */}
      <table className="hb-table">
        <thead>
          <tr>
            <th>Week</th>
            <th>Days written</th>
            <th>Mood</th>
            <th className="hidden sm:table-cell">Favorites</th>
          </tr>
        </thead>
        <tbody>
          {stats.map((s) => {
            const mood = s.avgMood === null ? null : moodForScore(s.avgMood);
            return (
              <tr key={s.virtue}>
                <td>
                  <span className="flex items-center gap-3">
                    <VirtueEmblem virtue={s.virtue} />
                    <span className="font-display text-base">{s.virtue}</span>
                  </span>
                </td>
                <td>
                  {s.consistencyRate}%{' '}
                  <small>({s.loggedDays}/{s.totalDays})</small>
                </td>
                {/* The same five faces as the mood row, so an average reads at a
                    glance. The exact number stays in the label. */}
                <td>
                  {mood ? (
                    <span
                      className="inline-flex"
                      title={`${mood.value} — ${s.avgMood} / 5 average`}
                      aria-label={`Average mood ${mood.value}, ${s.avgMood} out of 5`}
                      role="img"
                    >
                      <mood.Icon size={20} />
                    </span>
                  ) : '—'}
                </td>
                <td className="hidden sm:table-cell">{s.favoritesCount}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
