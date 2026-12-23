import { Field } from '../../ds';
import { useRef } from 'react';
import { ENTRY_SEPARATOR, splitEntries } from '../utils/amorFati';
import { 
  Globe, 
  Award, 
  Users, 
  Clock, 
  Lock,
  Plus,
  X
} from 'lucide-react';
import { PartHead } from './Handbook';
import { triggerHaptic } from '../../shared/haptics';
import { showToast } from './Toast';

interface AmorFatiControlProps {
  fateInput: string;
  onFateInputChange: (val: string) => void;
  acceptanceTags: string[];
  onAcceptanceTagsChange: (tags: string[]) => void;
  /** Lite: one tap for the challenge type (single-select, with its hint), and
   *  the day's obstacles kept as a short list in the same FateInput string —
   *  see ENTRY_SEPARATOR. Same two Notion properties either way, so Full still
   *  reads a Lite day back. */
  lite?: boolean;
}

const AVAILABLE_TAGS = ['Situation', 'Outcome', 'People', 'Time', 'Limitation'];

const TAG_ICONS: Record<string, any> = {
  Situation: Globe,
  Outcome: Award,
  People: Users,
  Time: Clock,
  Limitation: Lock,
};

const TAG_HINTS: Record<string, string> = {
  Situation: 'Situation (Events): An external crisis, accident, or unexpected disruption that unfolded outside your wishes.',
  Outcome: 'Outcome (Results): A failure, rejection, loss, or result that did not match your expectations.',
  People: 'People (Frictions): A difficult conversation, rude remark, conflict, or tension with others.',
  Time: 'Time (Delays): A delay, wasted hour, rush, waiting line, or schedule conflict beyond your control.',
  Limitation: 'Limitation (Constraints): A lack of resources, energy, illness, physical boundary, or systemic constraint.',
};

export default function AmorFatiControl({
  fateInput,
  onFateInputChange,
  acceptanceTags,
  onAcceptanceTagsChange,
  lite = false,
}: AmorFatiControlProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { previous, current } = splitEntries(fateInput);
  const latest = useRef(fateInput);
  latest.current = fateInput;

  /** Commit what's in the box and open an empty one after it. */
  const addAnother = () => {
    if (!current.trim()) return;
    onFateInputChange([...previous, current.trim(), ''].join(ENTRY_SEPARATOR));
    triggerHaptic('light');
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const removeEntry = (index: number) => {
    const kept = previous.filter((_, i) => i !== index);
    onFateInputChange([...kept, current].join(ENTRY_SEPARATOR));
    triggerHaptic('light');
    const gone = previous[index];
    showToast('Removed.', 'info', undefined, {
      label: 'Undo',
      run: () => {
        // Into the list as it stands by then: more may have been written since.
        const now = splitEntries(latest.current);
        onFateInputChange([...now.previous.slice(0, index), gone, ...now.previous.slice(index), now.current].join(ENTRY_SEPARATOR));
      },
    });
  };

  const handleTagToggle = (tag: string) => {
    triggerHaptic('light');
    if (acceptanceTags.includes(tag)) {
      onAcceptanceTagsChange(acceptanceTags.filter((t) => t !== tag));
    } else if (lite) {
      onAcceptanceTagsChange([tag]);
    } else {
      onAcceptanceTagsChange([...acceptanceTags, tag]);
    }
  };

  // In Lite this lives inside the Reflection card, so it drops its own card
  // chrome and heading weight — a card nested in a card reads as clutter, and
  // the practice keeps its name either way.
  return (
    <section
      className={lite ? 'pt-1' : undefined}
    >
      {lite ? <h3 className="hb-sub">Amor Fati</h3> : <PartHead>Amor Fati</PartHead>}
      <p className="hb-lede">
        {lite
          ? 'Name what you are fighting, then stop fighting it. Any hour of the day.'
          : "Frame today's resistances as necessary constraints to be embraced rather than fought."}
      </p>

      <div className="flex flex-col gap-4">
        {/* Lite: everything already named today, above the box you're typing
            in. One day can hold several — you come back, you add another. */}
        {lite && previous.length > 0 && (
          <ul className="flex flex-col gap-1.5 -mb-1">
            {previous.map((entry, i) => (
              <li
                key={`${entry}-${i}`}
                className="flex items-start gap-2 border-b border-secondary py-2 text-text-primary"
              >
                <span className="flex-1 leading-6">{entry}</span>
                <button
                  type="button"
                  onClick={() => removeEntry(i)}
                  className="shrink-0 rounded p-1 text-text-secondary hover:text-text-primary hover:bg-background-secondary transition-colors"
                  aria-label={`Remove “${entry}”`}
                  title="Remove"
                >
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <Field
          ref={lite ? inputRef : undefined}
          label={
            lite
              ? previous.length > 0
                ? 'And what else?'
                : 'What feels forced or heavy?'
              : 'What part of today feels forced or heavy?'
          }
          type="text"
          value={lite ? current : fateInput}
          onChange={(e) =>
            onFateInputChange(lite ? [...previous, e.target.value].join(ENTRY_SEPARATOR) : e.target.value)
          }
          onKeyDown={lite ? (e: React.KeyboardEvent<HTMLInputElement>) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addAnother();
            }
          } : undefined}
          placeholder="e.g. Flight delay, difficult conversation, unexpected chore..."
         
        />

        {lite && current.trim().length > 0 && (
          <button
            type="button"
            onClick={addAnother}
            className="self-start -mt-2 flex items-center gap-1.5 text-xs text-text-secondary underline underline-offset-4 hover:text-text-primary transition-colors"
          >
            <Plus size={13} aria-hidden="true" />
            Add another
          </button>
        )}

        <div>
          <p className="hb-meta mb-2">
            {lite ? 'What kind? Optional, one tap.' : 'What kind was it? Choose any that fit.'}
          </p>
          <div className="hb-chips">
            {AVAILABLE_TAGS.map((tag) => {
              const active = acceptanceTags.includes(tag);
              const Icon = TAG_ICONS[tag] || Globe;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleTagToggle(tag)}
                  title={TAG_HINTS[tag]}
                  className="hb-chip"
                  aria-pressed={active}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{tag}</span>
                </button>
              );
            })}
          </div>
          {acceptanceTags.length > 0 && (
            <div className="mt-3 space-y-1">
              {acceptanceTags.filter(t => TAG_HINTS[t]).map(tag => (
                <p key={tag} className="hb-meta">
                  {TAG_HINTS[tag]}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
