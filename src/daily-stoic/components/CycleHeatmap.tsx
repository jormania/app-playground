import { Star } from 'lucide-react';
import { CycleHeatmapDay } from '../utils/stats';
import { WEEK_VIRTUES } from '../utils/date';
import { PartHead } from './Handbook';
import { STONES } from './CycleMosaic';

interface CycleHeatmapProps {
  days: CycleHeatmapDay[];
  cycle: number;
}

/** The daily page's mosaic with its favourites starred, for reading, not opening. */
export default function CycleHeatmap({ days, cycle }: CycleHeatmapProps) {
  return (
    <section className="hb-part">
      <PartHead>The mosaic</PartHead>
      <p className="hb-lede">Cycle {cycle}'s 28 days at a glance</p>

      <div className="hb-mosaic">
        {WEEK_VIRTUES.map((virtue, w) => (
          <div className="hb-course" key={virtue}>
            <span className="hb-course-name">{virtue}</span>
            {days.slice(w * 7, w * 7 + 7).map((d) => (
              <div
                key={d.day}
                title={`Day ${d.day} — ${d.isFuture ? 'upcoming' : d.logged ? 'logged' : 'not logged'}`}
                className="hb-stone"
                data-laid={!d.isFuture && d.logged}
                data-future={d.isFuture}
                style={{ '--stone': STONES[w], '--cut': `${150 + ((d.day * 67) % 60)}deg` } as React.CSSProperties}
              >
                {d.favorited && <Star size={12} fill="currentColor" aria-label="favourite" />}
              </div>
            ))}
          </div>
        ))}
      </div>

      <ul className="hb-key-list">
        <li><i className="hb-stone" data-laid="true" style={{ '--stone': STONES[0], '--cut': '170deg' } as React.CSSProperties} /> <span>Logged</span></li>
        <li><i className="hb-stone" /> <span>Not logged</span></li>
        <li><i className="hb-stone" data-future="true" /> <span>Upcoming</span></li>
      </ul>
    </section>
  );
}
