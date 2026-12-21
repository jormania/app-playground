import { InsightPeriod, INSIGHT_PERIOD_OPTIONS } from '../utils/insightPeriod';

interface InsightPeriodFilterProps {
  value: InsightPeriod;
  onChange: (period: InsightPeriod) => void;
}

// Shared by Stats, Amor Fati, Passions & Judgments, Spheres of Choice and
// Commitments: four words, the chosen one underlined.
export default function InsightPeriodFilter({ value, onChange }: InsightPeriodFilterProps) {
  return (
    <div className="hb-periods" role="group" aria-label="Period">
      {INSIGHT_PERIOD_OPTIONS.map((opt) => (
        <button key={opt.value} type="button" aria-pressed={value === opt.value} onClick={() => onChange(opt.value)}>
          {opt.label}
        </button>
      ))}
    </div>
  );
}
