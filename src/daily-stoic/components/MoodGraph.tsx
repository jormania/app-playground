import { MOODS } from '../data/moods';
import { PartHead } from './Handbook';
import { Share } from './Pages';

interface MoodGraphProps {
  records: Array<{ mood?: string }>;
}

export default function MoodGraph({ records }: MoodGraphProps) {
  // One vocabulary of faces — see data/moods.ts.
  const counts = MOODS.map((m) => ({ ...m, count: records.filter((r) => r.mood === m.value).length }));
  const total = counts.reduce((sum, m) => sum + m.count, 0);
  const most = Math.max(...counts.map((m) => m.count));

  return (
    <section className="hb-part">
      <PartHead>How the days left you</PartHead>
      {total === 0 ? (
        <>
          <p className="hb-lede"><strong>Your mood chart is empty.</strong></p>
          <p className="hb-lede">Choose a face at the end of a day and it is counted here.</p>
        </>
      ) : (
        <>
          <p className="hb-lede">Mood distribution ({total} total logged)</p>
          {counts.map(({ value, Icon, count }) => {
            const percentage = Math.round((count / total) * 100);
            return (
              <Share
                key={value}
                label={<><Icon size={18} aria-hidden="true" /> <span>{value}</span></>}
                value={`${count} (${percentage}%)`}
                percentage={percentage}
                lead={count === most}
              />
            );
          })}
        </>
      )}
    </section>
  );
}
