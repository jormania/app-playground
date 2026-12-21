import { CycleRetrospective } from '../utils/retrospective';
import { Fact, Figure } from './Pages';

interface CycleRetrospectiveCardProps {
  retrospective: CycleRetrospective;
  /** Lite writes no worries and no passions, so those two tiles can only read
   *  zero for a cycle practised in Lite. They're dropped only when the cycle
   *  actually holds nothing — a cycle with real numbers still shows them,
   *  which keeps the Digest honest about history written in Full. */
  lite?: boolean;
}

// The figures used both by App.tsx's end-of-cycle celebration
// screen and the Digest's per-cycle entries — see computeCycleRetrospective
// in utils/retrospective.ts for how the numbers are derived.
export default function CycleRetrospectiveCard({ retrospective, lite = false }: CycleRetrospectiveCardProps) {
  const { loggedCount, consistencyRate, reframingsCount, passionsCount, worriesStats } = retrospective;

  const showWorries = !lite || worriesStats.total > 0;
  const showPassions = !lite || passionsCount > 0;

  return (
    <div className="text-left">
      <Figure value={`${consistencyRate}%`}>
        <span>{loggedCount} of 28 days logged</span>
      </Figure>
      <div className="mt-5">
        <Fact label="Amor Fati Reframes">{reframingsCount}</Fact>
        {showWorries && (
          <Fact label="Concerns Resolved">
            <b className="block font-medium">{worriesStats.rate}%</b>
            <small className="hb-meta block font-normal">{worriesStats.resolved} of {worriesStats.total} worries cleared</small>
          </Fact>
        )}
        {showPassions && <Fact label="Citadel Vigilance">{passionsCount}</Fact>}
      </div>
    </div>
  );
}
