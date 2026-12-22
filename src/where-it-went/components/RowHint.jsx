import { useState } from 'react';
import { Button } from '../../ds/components/Button';
import { readJson, writeJson } from '../lib/storage';
import styles from './RowHint.module.css';

const KEY = 'whereItWent_row_hint_seen';

/**
 * What a ledger row answers to, shown until it is dismissed once. Repeat, Split
 * and choosing several rows are gestures, and nothing on the row spells them out.
 * The idea is Loom's (its FirstRunHint).
 */
export default function RowHint({ swipe }) {
  const [open, setOpen] = useState(() => readJson(KEY, false) !== true);
  if (!open) return null;
  return (
    <aside className={`card-container stagger-2 ${styles.card}`} aria-label="What a row does">
      <ul className={styles.list}>
        <li><b>Tap</b> a row to edit or delete it.</li>
        {swipe && <li><b>Swipe right</b> to repeat it, <b>left</b> to split it.</li>}
        <li><b>Hold</b> to choose several at once.</li>
      </ul>
      <Button size="sm" variant="secondary" onClick={() => { writeJson(KEY, true); setOpen(false); }}>Got it</Button>
    </aside>
  );
}
