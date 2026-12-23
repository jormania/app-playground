import { CopyNotice } from '../../shared/NotionCopyPanel';
import { stoicCopy } from '../lib/copy';
import { useState } from 'react';
import { Button, Field } from '../../ds';
import { triggerHaptic } from '../../shared/haptics';
import { getLocalTodayStr, mostRecentMonday } from '../utils/date';
import { KeyBand } from './Handbook';
import Ornament from './Ornament';

interface OnboardingProps {
  onComplete: () => void;
}

export default function Onboarding({ onComplete }: OnboardingProps) {
  const [step, setStep] = useState(1);
  const [birthDate, setBirthDate] = useState(() => localStorage.getItem('daily-stoic:birthdate') || '');

  const handleNext = () => {
    triggerHaptic('light');
    if (step === 2) {
      if (birthDate) {
        localStorage.setItem('daily-stoic:birthdate', birthDate);
      }
      // Anchor the very first cycle at the current week's Monday, so a brand-new
      // user starts at Cycle 1 / Week 1. Without this the cycle start stays
      // empty and getCycleDay falls back to the raw day-of-year — showing a new
      // user something like "Cycle 7, Week 4" mid-year instead of Cycle 1.
      // Snapped to Monday to match resetCycleData's week-boundary invariant.
      // Guarded so re-running onboarding can never move an existing anchor.
      if (!localStorage.getItem('daily-stoic:cycle-start-date')) {
        localStorage.setItem('daily-stoic:cycle-start-date', getLocalTodayStr(mostRecentMonday()));
      }
      onComplete();
    } else {
      setStep(step + 1);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4">
      <div className="hb-page w-full max-w-md text-center">
        <KeyBand />
        {step === 1 && (
          <div className="animate-in fade-in duration-700">
            <header className="hb-day">
              <h2>Daily Stoic</h2>
              <p className="hb-day-date">A handbook, a page for every day.</p>
            </header>
            {/* A new device, connected from the Cabinet: the practice carried over, not begun again. */}
            <CopyNotice copy={stoicCopy} />
            <Ornament className="my-6" />
            <p className="hb-lede">
              Each morning a passage from Marcus Aurelius, Epictetus or Seneca, and one small thing to
              do. Each evening, a line about how it went.
            </p>
            <Button className="w-full" onClick={handleNext}>
              Begin Journey
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="animate-in fade-in duration-700">
            <header className="hb-day">
              <h2>Memento Mori</h2>
              <p className="hb-day-date">Your life, a stroke for every year.</p>
            </header>
            <p className="hb-lede">
              With your birth date, the page can show how much of eighty years is behind you.
            </p>
            <div className="mb-6 text-left">
              <Field
                label="Birth Date (Optional)"
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
              />
            </div>
            <Button className="w-full" onClick={handleNext}>
              {birthDate ? 'Save & Continue' : 'Skip for now'}
            </Button>
            <p className="hb-meta mt-4">
              Everything stays on this device unless you connect Notion in Settings.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
