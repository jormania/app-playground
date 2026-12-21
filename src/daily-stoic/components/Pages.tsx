import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { Button } from '../../ds';
import { passageByTitle, TRANSLATORS } from '../data/passages';
import { triggerHaptic } from '../../shared/haptics';
import Ornament from './Ornament';
import { KeyBand } from './Handbook';

// What every screen past the daily page is built from. Styles: styles/handbook.css.

interface PageProps {
  title: string;
  /** One line under the title, saying what the page holds. */
  sub?: ReactNode;
  onClose?: () => void;
  closeTitle?: string;
  onTitleClick?: () => void;
  children: ReactNode;
}

/** A page of the book: the key band, the way home, a title. */
export function Page({ title, sub, onClose, closeTitle, onTitleClick, children }: PageProps) {
  return (
    <div className="hb-page animate-in fade-in duration-500">
      <KeyBand />
      {onClose && (
        <button type="button" className="hb-back" onClick={onClose} title={closeTitle}>
          <ChevronLeft size={16} aria-hidden="true" /> Today
        </button>
      )}
      <header className="hb-day">
        <h2 onClick={onTitleClick}>{title}</h2>
        {sub && <p className="hb-day-date">{sub}</p>}
      </header>
      {children}
    </div>
  );
}

/** One of the checked readings, set over a page (or, `aside`, inside a part). */
export function Epigraph({ title, aside = false }: { title: string; aside?: boolean }) {
  const p = passageByTitle(title);
  return (
    <blockquote className={aside ? 'hb-aside' : 'hb-epigraph'}>
      <p>{p.text}</p>
      <cite className="hb-cite">
        {p.author}, <i>{p.source}</i>{!aside && `, tr. ${TRANSLATORS[p.author]}`}
      </cite>
    </blockquote>
  );
}

export function Loading() {
  return <p className="hb-wait" role="status">Loading your full history…</p>;
}

export function Empty({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="hb-empty">
      <Ornament />
      <h3>{title}</h3>
      <p>{children}</p>
      {actions && <div className="hb-empty-actions">{actions}</div>}
    </div>
  );
}

/** The empty page's offer to show itself filled in. */
export function SampleButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return <Button size="sm" onClick={onClick}>{children}</Button>;
}

/** Shown only while the page holds invented figures, with the way back out. */
export function SampleNote({ on, onLeave }: { on: boolean; onLeave: () => void }) {
  if (!on) return null;
  return (
    <button
      type="button"
      className="hb-sample"
      onClick={() => {
        triggerHaptic('light');
        onLeave();
      }}
    >
      Sample figures. Show mine
    </button>
  );
}

export function Figure({ value, children }: { value: ReactNode; children: ReactNode }) {
  return (
    <div className="hb-figure">
      <b>{value}</b>
      <p>{children}</p>
    </div>
  );
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="hb-fact">
      <span>{label}</span>
      <span>{children}</span>
    </div>
  );
}

export function Tallies({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <div className="hb-tallies" data-count={items.length}>
      {items.map((t) => (
        <div className="hb-tally" key={t.label}>
          <span>{t.label}</span>
          <span data-word={typeof t.value === 'string' && /^[A-Za-z]/.test(t.value)}>{t.value}</span>
        </div>
      ))}
    </div>
  );
}

interface ShareProps {
  label: ReactNode;
  value: string;
  /** 0–100. The rule is inked to exactly this, never scaled to the longest one. */
  percentage: number;
  lead?: boolean;
}

export function Share({ label, value, percentage, lead = false }: ShareProps) {
  return (
    <div className="hb-share" data-lead={lead}>
      <div className="hb-share-head">
        <span>{label}</span>
        <span>{value}</span>
      </div>
      <div className="hb-share-rule" aria-hidden="true"><i style={{ width: `${Math.min(100, percentage)}%` }} /></div>
    </div>
  );
}

export function Notice({ tone = 'bad', children }: { tone?: 'good' | 'bad'; children: ReactNode }) {
  return (
    <div className="hb-notice" data-tone={tone} role={tone === 'bad' ? 'alert' : 'status'}>{children}</div>
  );
}
