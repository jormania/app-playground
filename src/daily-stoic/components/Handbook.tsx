import { useId, type ReactNode } from 'react';
import { Heart, Share2 } from 'lucide-react';
import type { Reading } from '../utils/date';
import type { Exercise } from '../data/exercises';
import { romanDate } from '../utils/romanDate';

// The pieces the daily page is set from. Lite and Full compose the same ones, so the
// two journals read as one book. Styles: styles/handbook.css.

/** The Greek key that heads the page. */
export function KeyBand() {
  const id = useId();
  return (
    <svg className="hb-key" aria-hidden="true">
      <defs>
        <pattern id={id} width="16" height="15" patternUnits="userSpaceOnUse">
          <path d="M0 12.5H2.5V2.5H13.5V9.5H6.5V6H10M13.5 12.5H16M2.5 12.5H13.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </pattern>
      </defs>
      <rect width="100%" height="15" fill={`url(#${id})`} />
    </svg>
  );
}

/** The day as a title page: weekday, date, and the date as Seneca would have written it. */
export function DayHeading({ date, label }: { date: Date; label: string }) {
  return (
    <header className="hb-day">
      <p className="hb-label">{label}</p>
      <h2>{date.toLocaleDateString('en-GB', { weekday: 'long' })}</h2>
      <p className="hb-day-date">
        {date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}
        <span aria-hidden="true"> · </span>
        <span className="hb-day-roman" lang="la" title="The same day in the Roman calendar">{romanDate(date)}</span>
      </p>
    </header>
  );
}

export function PartHead({ numeral, children }: { numeral?: string; children: ReactNode }) {
  return (
    <h3 className="hb-part-head">
      {numeral && <span className="hb-numeral" aria-hidden="true">{numeral}</span>}
      <span>{children}</span>
    </h3>
  );
}

export function lengthOf(text: string): 'short' | 'medium' | 'long' {
  if (text.length <= 80) return 'short';
  return text.length <= 185 ? 'medium' : 'long';
}

export function Cite({ reading }: { reading: Reading }) {
  return (
    <cite className="hb-cite">
      <strong>{reading.author}</strong>
      <i>{reading.source}</i>
      {reading.translator && <>, <span style={{ whiteSpace: 'nowrap' }}>tr. {reading.translator}</span></>}
    </cite>
  );
}

interface ReadingBlockProps {
  reading: Reading;
  favorited: boolean;
  busy: boolean;
  onFavorite: () => void;
  sharing: boolean;
  onShare: () => void;
}

export function ReadingBlock({ reading, favorited, busy, onFavorite, sharing, onShare }: ReadingBlockProps) {
  return (
    <blockquote className="hb-reading">
      {reading.title && <p className="hb-reading-title">{reading.title}</p>}
      <p className="hb-reading-text" data-length={lengthOf(reading.quote)}>{reading.quote}</p>
      <div className="hb-reading-foot">
        <Cite reading={reading} />
        <div className="hb-actions">
          <button type="button" className="hb-icon" onClick={onShare} disabled={sharing} title="Save as an image" aria-label="Share quote as image">
            <Share2 size={18} />
          </button>
          <button
            type="button"
            className="hb-icon"
            data-on={favorited}
            onClick={onFavorite}
            disabled={busy}
            aria-label={favorited ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Heart size={19} fill={favorited ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>
    </blockquote>
  );
}

export function ExerciseBlock({ exercise }: { exercise: Exercise }) {
  return (
    <div className="hb-exercise">
      <h4>{exercise.title}</h4>
      <p>{exercise.text}</p>
      {exercise.after && <p className="hb-after">After <i>{exercise.after}</i></p>}
    </div>
  );
}

/** Two laurel sprays, for the end of a day that has something in it. */
export function Laurel() {
  const leaves = [
    [20, 33, -62], [14, 26, -38], [11.5, 17.5, -14], [13, 9, 12],
    [27, 31, -100], [21, 23, -76], [18.5, 15.5, -50],
  ];
  const spray = (
    <>
      <path d="M46 37C30 37 16 28 15.5 6" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      {leaves.map(([x, y, r]) => (
        <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="2.1" ry="5.2" transform={`rotate(${r} ${x} ${y})`} fill="currentColor" />
      ))}
    </>
  );
  return (
    <svg viewBox="0 0 96 42" aria-hidden="true">
      {spray}
      <g transform="translate(96 0) scale(-1 1)">{spray}</g>
    </svg>
  );
}
