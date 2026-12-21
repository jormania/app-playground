import { Button, GuideNote } from '../../ds';
import { useShowGuides } from '../lib/useShowGuides';
import { LIFETIME_YEARS, lifeProgress } from '../utils/lifetime';
import { Empty, Epigraph, Figure, Page } from './Pages';

interface MementoMoriProps {
  birthDateString: string;
  onGoToSettings: () => void;
  onClose?: () => void;
}

const STEP = 6; // one week, its gap included
const CELL = 4.7;
const LEFT = 20; // room for the decades

/** Weeks `from` up to `to` as one path. A life is 4,160 squares; as elements they
 *  were 4,160 nodes on a phone, as three paths they are three. */
function squares(from: number, to: number): string {
  let d = '';
  for (let i = from; i < to; i++) {
    d += `M${LEFT + (i % 52) * STEP} ${Math.floor(i / 52) * STEP}h${CELL}v${CELL}h-${CELL}z`;
  }
  return d;
}

export default function MementoMori({ birthDateString, onGoToSettings, onClose }: MementoMoriProps) {
  const showGuides = useShowGuides();
  const progress = lifeProgress(birthDateString);

  const guide = (
    <GuideNote hidden={!showGuides} summary="Why meditate on mortality?">
      <p>
        <strong>Memento Mori</strong> isn’t morbid. It makes the day urgent, and it makes most
        arguments small.
      </p>
    </GuideNote>
  );

  if (!progress) {
    return (
      <Page title="Memento Mori" sub="Your life, a square for every week." onClose={onClose} closeTitle="Close Memento Mori">
        <Empty title="When did it begin?" actions={<Button onClick={onGoToSettings}>Go to Settings</Button>}>
          Set your birth date and the weeks are drawn from there.
        </Empty>
        <div className="mt-8">{guide}</div>
      </Page>
    );
  }

  const { weeksLived, totalWeeks, percentage } = progress;
  const now = Math.min(weeksLived, totalWeeks - 1);

  return (
    <Page title="Memento Mori" sub="Your life, a square for every week." onClose={onClose} closeTitle="Close Memento Mori">
      <Epigraph title="Of ten thousand years" />

      <div className="mt-10">
        <Figure value={weeksLived.toLocaleString()}>
          weeks lived of <strong>{totalWeeks.toLocaleString()}</strong>, which is <strong>{percentage.toFixed(1)}%</strong> of
          eighty years. This one is marked.
        </Figure>
      </div>

      <svg
        className="hb-weeks mt-8"
        viewBox={`0 0 ${LEFT + 52 * STEP} ${LIFETIME_YEARS * STEP}`}
        role="img"
        aria-label={`${weeksLived} of ${totalWeeks} weeks lived`}
      >
        <path className="lived" d={squares(0, now)} />
        <path className="now" d={squares(now, now + 1)} />
        <path className="ahead" d={squares(now + 1, totalWeeks)} />
        {[10, 20, 30, 40, 50, 60, 70].map((year) => (
          <text key={year} x={LEFT - 6} y={year * STEP + 5} textAnchor="end">{year}</text>
        ))}
      </svg>

      <p className="hb-meta mt-4 text-center">A row is a year. The numbers are your age.</p>

      <p className="hb-question mt-8 text-center">If this week were worth remembering, what would make it so?</p>
      <div className="mt-8">{guide}</div>
    </Page>
  );
}
