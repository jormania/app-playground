import { Medallion } from '../../shared/Medallion';

const GROUND = ['#dc7f99', '#6a2650'];

/**
 * Nora, as a small avatar rather than the 👧 emoji.
 *
 * The emoji renders dark-haired and toddler-proportioned in every major emoji
 * font, which simply isn't her. Drawn instead of borrowed so it can be right:
 * blonde, long-haired, early-teen proportions. Since 2026-12-21 it is in the
 * style of KeyPath's avatars: flat shapes on a round ground, lit from the
 * upper left.
 *
 * Purely decorative — it always sits next to the word "Nora", so it carries no
 * information a screen reader needs and stays out of the accessibility tree.
 * Sized in `em` by default so it tracks whatever text it sits beside.
 */
export default function NoraAvatar({ size = '1.7em' }) {
  return (
    <span style={{ display: 'inline-flex', flex: 'none', fontSize: size, lineHeight: 1, verticalAlign: '-0.25em' }}>
      <Medallion ground={GROUND}>
        {/* Long hair, behind everything. */}
        <path d="M51 11 C27 10 18 28 19 48 C20 67 15 84 9 102 H91 C85 84 80 67 81 48 C82 28 74 12 51 11Z" fill="#c98a2b" />
        {/* Neck and shoulders. */}
        <path d="M18 102 Q21 86 42 80 L50 86 L58 80 Q79 86 82 102Z" fill="#5f8de0" />
        <path d="M50 86 L58 80 Q79 86 82 102 H50Z" fill="#3f68bd" opacity="0.6" />
        <path d="M42.5 62 H57.5 V80 Q50 91 42.5 80Z" fill="#f3c6a2" />
        <path d="M42.5 68 Q50 77 57.5 68 V74 Q50 82 42.5 74Z" fill="#d99f7a" />
        {/* Face: a longer oval than a small child's. */}
        <path d="M50 23 Q70 24 69.5 46 Q68 62 57 70 Q50 75 43 70 Q32 62 30.5 46 Q30 24 50 23Z" fill="#fbdcc0" />
        <path d="M50 23 Q70 24 69.5 46 Q68 62 57 70 Q53.5 72.5 50 73Z" fill="#0b0d24" opacity="0.06" />
        <circle cx="37.5" cy="57.5" r="3.8" fill="#f0957f" opacity="0.4" />
        <circle cx="62.5" cy="57.5" r="3.8" fill="#f0957f" opacity="0.4" />
        {[41, 59].map((x) => (
          <g key={x}>
            <ellipse cx={x} cy="49.5" rx="3.7" ry="4.3" fill="#3f7fc0" />
            <circle cx={x} cy="50" r="2.2" fill="#12142b" />
            <circle cx={x - 1.2} cy="47.9" r="1.2" fill="#fff" />
            <path d={`M${x - 5} 47.5 Q${x} 42.5 ${x + 5} 47.500`} fill="none" stroke="#4a2f22" strokeWidth="1.8" strokeLinecap="round" />
            <path d={`M${x - 5} 40.5 Q${x} 37.8 ${x + 5} 40.500`} fill="none" stroke="#b27a2c" strokeWidth="1.7" strokeLinecap="round" />
          </g>
        ))}
        <path d="M49 57 Q50.5 58.3 52 57" fill="none" stroke="#d99f7a" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M44.5 63 Q50 68 55.5 63" fill="none" stroke="#b1534b" strokeWidth="2" strokeLinecap="round" />
        {/* Front hair, parted to one side, falling over the shoulders. */}
        <path d="M59 15 C36 10 22 27 23 50 C24 68 19 84 18 102 H32 C35 86 33 68 30.5 53 C31 42 50 38 59 15Z" fill="#f7cd62" />
        <path d="M59 15 C75 18 78 34 77 51 C76 68 81 84 82 102 H68 C65 86 67 68 69.5 53 C70 40 63 30 59 15Z" fill="#e5b040" />
        <path d="M50 19 C35 21 27 34 27.5 50 M27 62 C27 76 24 88 24 100 M66 25 C72 33 73 43 72.5 52 M73 64 C73 76 76 88 76 100" fill="none" stroke="#fff0bd" strokeWidth="1.7" strokeLinecap="round" opacity="0.6" />
      </Medallion>
    </span>
  );
}
