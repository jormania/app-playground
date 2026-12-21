import { useState } from 'react';
import { Modal, Button } from '../../ds';
import { AVAILABLE_PASSIONS } from '../data/passions';
import { getPassionWisdom } from '../lib/curriculum';
import { triggerHaptic } from '../../shared/haptics';
import { PartHead } from './Handbook';
import { Epigraph } from './Pages';

interface PauseDrillProps {
  open: boolean;
  onClose: () => void;
}

// Enhance 3 — the in-the-moment Pause. A ~60-second walk-through for when a
// passion flares in real life: name it, separate what's up to you, withhold
// assent from the impression, and meet it with the right ancient maxim. Fully
// offline, nothing persisted — it is a reset, not a record.
export default function PauseDrill({ open, onClose }: PauseDrillProps) {
  const [step, setStep] = useState(0);
  const [passionId, setPassionId] = useState<string | null>(null);

  const passion = AVAILABLE_PASSIONS.find((p) => p.id === passionId) || null;
  const wisdom = passionId ? getPassionWisdom(passionId) : null;

  const reset = () => {
    setStep(0);
    setPassionId(null);
  };

  const close = () => {
    reset();
    onClose();
  };

  const next = () => {
    triggerHaptic('light');
    setStep((s) => s + 1);
  };

  return (
    <Modal open={open} onClose={close} title="Pause">
      <span className="hb-breath" aria-hidden="true" />

      {step === 0 && (
        <div className="animate-in fade-in duration-300">
          <p className="hb-question mb-4 text-center">Take one breath with the circle. Then name what has stirred.</p>
          <div className="hb-rows">
            {AVAILABLE_PASSIONS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="hb-pick"
                onClick={() => {
                  setPassionId(p.id);
                  triggerHaptic('light');
                  setStep(1);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 1 && passion && (
        <div className="mt-4 animate-in fade-in duration-300">
          <PartHead numeral="I">Separate it</PartHead>
          <p className="hb-lede">
            <strong>{passion.label}</strong> has taken hold. What part of this is up to you: your
            judgement, your next choice, your effort? What part isn’t?
          </p>
          <p className="hb-question">
            Give back the part that is not yours. Spend nothing on it. Keep what your own will can move.
          </p>
          <div className="mt-6 flex justify-end"><Button size="sm" onClick={next}>Next</Button></div>
        </div>
      )}

      {step === 2 && passion && (
        <div className="mt-4 animate-in fade-in duration-300">
          <PartHead numeral="II">Withhold assent</PartHead>
          <p className="hb-lede">
            “This is unbearable.” “They did it on purpose.” “I must have it.” These are verdicts you are
            adding, and you haven’t agreed to them yet. Say to the first one that comes:
          </p>
          <Epigraph title="Of harsh appearances" aside />
          <div className="mt-6 flex justify-end"><Button size="sm" onClick={next}>Next</Button></div>
        </div>
      )}

      {step === 3 && passion && (
        <div className="mt-4 animate-in fade-in duration-300">
          <PartHead numeral="III">Return</PartHead>
          <p className="hb-lede">
            You have your judgement back. Act now as the person you are practising to become.
          </p>
          {wisdom && (
            <blockquote className="hb-aside">
              <p>{wisdom.maxim}</p>
              <cite className="hb-cite">{wisdom.author}</cite>
            </blockquote>
          )}
          <div className="mt-6 flex items-center justify-between gap-3">
            <button type="button" className="hb-sample" onClick={reset}>Another passion</button>
            <Button size="sm" onClick={close}>I’m ready</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
