import { Medallion } from '../../shared/Medallion';
import { EMOJI_ART } from './emojiArt';

/** With or without the U+FE0F that asks for the colour form: Notion sends either. */
const artFor = (emoji) => EMOJI_ART[String(emoji ?? '').replaceAll('\uFE0F', '')];

/**
 * An emoji, drawn. The emoji itself stays the value everywhere (it is what
 * Notion holds), and one with no drawing shows as itself, so any icon you pick
 * in Notion still works. `1em` across; `inline` sizes and spaces it to the
 * words that follow. Decorative: always beside the words it illustrates.
 */
export function Emoji({ of, inline }) {
  const art = artFor(of);
  if (!art) return <span aria-hidden="true">{of}{inline ? ' ' : null}</span>;
  return <Medallion ground={art[0]} inline={inline} data-emblem={of}>{art[1]}</Medallion>;
}

/** Words that begin with a drawn emoji ("🔁 Transfer"), with the emoji drawn. */
export function EmojiText({ children }) {
  const [, first, rest] = /^(\S+) (.+)$/su.exec(children ?? '') || [];
  return artFor(first) ? <><Emoji of={first} inline />{rest}</> : children;
}

/** A category's or an account's icon, in the fixed-width slot before its name. */
export function EmojiSlot({ of, size, style, ...props }) {
  const box = size + 6;
  const drawn = Boolean(artFor(of));
  return (
    <span
      aria-hidden="true"
      style={{
        fontSize: `${drawn ? box : size + 2}px`, width: `${box}px`, textAlign: 'center', flexShrink: 0,
        display: 'inline-block', lineHeight: drawn ? 0 : 1, verticalAlign: drawn ? 'middle' : undefined, ...style,
      }}
      {...props}
    >
      <Emoji of={of} />
    </span>
  );
}
