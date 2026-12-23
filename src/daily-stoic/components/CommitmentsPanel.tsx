import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { Button } from '../../ds';
import { useCommitments } from '../lib/useCommitments';
import { showToast } from './Toast';
import {
  Commitment,
  commitmentsCreatedOn,
  commitmentsResolvedOn,
  dueCommitments,
} from '../lib/commitments';
import { triggerHaptic } from '../../shared/haptics';
import { PartHead } from './Handbook';

interface CommitmentsPanelProps {
  today: number;
  mode: 'prepare' | 'reckon';
}

function ageLabel(created: number, today: number): string {
  const age = today - created;
  if (age <= 0) return 'today';
  return `${age} day${age === 1 ? '' : 's'} owed`;
}

/** The Commitments ledger UI — the accountability spine, usable with no AI key.
 *  In "prepare" it takes the morning's promise and surfaces unpaid debts; in
 *  "reckon" it collects on every promise now due, kept or broken. */
export default function CommitmentsPanel({ today, mode }: CommitmentsPanelProps) {
  const { commitments, add, resolve, reopen, remove } = useCommitments();
  const [draft, setDraft] = useState('');

  const madeToday = commitmentsCreatedOn(commitments, today).filter((c) => c.status === 'open');
  const carriedDebts = dueCommitments(commitments, today).filter((c) => c.createdDay < today);
  const due = dueCommitments(commitments, today); // open, createdDay <= today
  const reckonedToday = commitmentsResolvedOn(commitments, today);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    add({ text, createdDay: today, source: 'self' });
    setDraft('');
    triggerHaptic('light');
  };

  const handleReckon = (id: string, status: 'kept' | 'broken') => {
    resolve(id, status, today);
    triggerHaptic(status === 'kept' ? 'success' : 'light');
  };

  const renderReckonRow = (c: Commitment) => (
    <li key={c.id}>
      <p className="text-text-primary">{c.text}</p>
      {c.createdDay < today && <p className="hb-meta">{ageLabel(c.createdDay, today)}</p>}
      <div className="hb-chips mt-2">
        <button type="button" className="hb-chip" onClick={() => handleReckon(c.id, 'kept')}>
          <Check size={15} aria-hidden="true" /> Kept
        </button>
        <button type="button" className="hb-chip" onClick={() => handleReckon(c.id, 'broken')}>
          <X size={15} aria-hidden="true" /> Broke it
        </button>
      </div>
    </li>
  );

  return (
    <section>
      <PartHead>{mode === 'prepare' ? 'The Day’s Commitment' : 'Reckoning'}</PartHead>

      {mode === 'prepare' ? (
        <>
          <p className="hb-lede">
            A promise is only Stoic if it is provable. Name one thing you <em>will</em> do today —
            small enough to be certain, real enough to cost something. Tonight you will reckon it.
          </p>

          <form onSubmit={handleAdd} className="flex gap-2 mb-4 min-w-0">
            <span className="hidden sm:flex items-center font-display text-lg text-text-primary shrink-0">
              I will
            </span>
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="…answer the hard email before noon, without complaint."
              className="hb-input flex-1"
            />
            <Button type="submit" disabled={!draft.trim()} className="shrink-0">
              Commit
            </Button>
          </form>

          {madeToday.length > 0 && (
            <ul className="hb-rows mb-4">
              {madeToday.map((c) => (
                <li
                  key={c.id}
                  className="hb-row"
                >
                  <span className="text-text-primary">{c.text}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const undo = remove(c.id);
                      showToast('Withdrawn.', 'info', undefined, { label: 'Undo', run: undo });
                      triggerHaptic('light');
                    }}
                    className="hb-icon -my-2.5"
                    title="Withdraw this commitment"
                    aria-label="Withdraw this commitment"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {carriedDebts.length > 0 && (
            <div className="hb-notice">
              <h4 className="hb-sub">Unreckoned promises</h4>
              <p className="hb-meta">
                You made these earlier and never closed the books. Settle them.
              </p>
              <ul className="hb-rows">{carriedDebts.map(renderReckonRow)}</ul>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="hb-lede">
            Balance the books. For each promise you made, tell the truth: kept, or broken.
          </p>

          {due.length === 0 && reckonedToday.length === 0 && (
            <p className="hb-meta">
                No promise to reckon. Make one in the morning’s <strong>Prepare</strong> step and it
                will be waiting here tonight.
              </p>
          )}

          {due.length > 0 && <ul className="hb-rows mb-4">{due.map(renderReckonRow)}</ul>}

          {reckonedToday.length > 0 && (
            <div className="mt-2">
              <h4 className="hb-sub">Reckoned tonight</h4>
              <ul className="hb-rows">
                {reckonedToday.map((c) => (
                  <li key={c.id} className="hb-row">
                    <span>
                      <span className={c.status === 'broken' ? 'hb-struck' : 'text-text-primary'}>{c.text}</span>
                      <span className="hb-verdict block" data-verdict={c.status}>{c.status === 'kept' ? 'Kept' : 'Broken'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        reopen(c.id);
                        triggerHaptic('light');
                      }}
                      className="hb-sample shrink-0"
                      title="Undo this reckoning"
                    >
                      Undo
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
