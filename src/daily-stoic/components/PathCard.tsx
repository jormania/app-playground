import VirtueEmblem from './VirtueEmblem';
import { getWeekCurriculum } from '../lib/curriculum';
import { DISCIPLINE_SUMMARY } from '../data/curriculum';

interface PathCardProps {
  week: number;
}

/** Enhance 2 — "This week on the Path". Overlays the cycle's virtue-week with
 *  its Stoic discipline (Desire / Action / Assent), a short teaching, the week's
 *  concrete practice, and a focus question to carry. Pure/offline. */
export default function PathCard({ week }: PathCardProps) {
  const c = getWeekCurriculum(week);
  const disc = DISCIPLINE_SUMMARY[c.discipline];

  return (
    <section>
      <div className="hb-week">
        <VirtueEmblem virtue={c.virtue} />
        <div>
          <p className="hb-label">
            {c.virtue} · week {((Math.floor(week) - 1) % 4 + 4) % 4 + 1} of 4
          </p>
          <h4 className="hb-week-title">{c.title}</h4>
          <p className="hb-week-line">
            The discipline of {c.discipline.toLowerCase()} (<i>{disc.greek}</i>): {disc.gloss}.
          </p>
        </div>
      </div>
      <p className="mt-5 leading-relaxed text-text-primary">{c.teaching}</p>
      <p className="mt-3 leading-relaxed text-text-primary">
        <strong>All week:</strong> {c.practice}
      </p>
      <p className="hb-question">{c.focusQuestion}</p>
    </section>
  );
}
