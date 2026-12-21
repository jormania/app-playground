// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Emoji, EmojiText, EmojiSlot } from './Emoji';
import { EMOJI_ART } from './emojiArt';
import { CATEGORY_EMOJIS, CategoryIcon } from './CategoryIcon';
import { AccountIcon } from './AccountIcon';
import { DEMO_CATEGORIES, DEMO_ACCOUNTS } from '../models/demoData';

const drawn = (container) => container.querySelector('svg[data-emblem]');

describe('drawn emoji', () => {
  // The icons on the live Notion pages (2026-12-21), beside the app's own fallbacks.
  const live = ['💻', '📦', '📈', '🏛️', '🏢', '❤️', '🛍️', '🎮', '👧', '✈️', '🚗', '🍽️', '🛒', '💡', '🏠', '🏦', '🎁', '🔑', '💰', '📱', '💶', '💳', '💵'];
  const demo = [...DEMO_CATEGORIES, ...DEMO_ACCOUNTS].map((x) => x.icon).filter(Boolean);

  it.each([...new Set([...live, ...demo, ...Object.values(CATEGORY_EMOJIS)])])('%s has a drawing', (emoji) => {
    expect(drawn(render(<Emoji of={emoji} />).container)).not.toBeNull();
  });

  it('has no key that could never be looked up', () => {
    expect(Object.keys(EMOJI_ART).filter((k) => k.includes('\uFE0F'))).toEqual([]);
  });

  it('finds the drawing with or without the variation selector', () => {
    expect(drawn(render(<Emoji of="✈" />).container)).not.toBeNull();
    expect(drawn(render(<Emoji of={'✈\uFE0F'} />).container)).not.toBeNull();
  });

  it('shows an emoji it has no drawing for as itself', () => {
    const { container } = render(<EmojiSlot of="🦖" size={14} />);
    expect(container.textContent).toBe('🦖');
    expect(drawn(container)).toBeNull();
  });

  it('draws the emoji a label begins with, and leaves other words alone', () => {
    const { container } = render(<EmojiText>🔁 Transfer</EmojiText>);
    expect(container.textContent).toBe('Transfer');
    expect(drawn(container).dataset.emblem).toBe('🔁');
    expect(render(<EmojiText>Mon, Dec 21, 2026</EmojiText>).container.textContent).toBe('Mon, Dec 21, 2026');
  });

  it('draws the page icon from Notion before the fallback for the name', () => {
    expect(drawn(render(<CategoryIcon category={{ name: 'Leisure', icon: '🎮' }} />).container).dataset.emblem).toBe('🎮');
    expect(drawn(render(<CategoryIcon category={{ name: 'Leisure' }} />).container).dataset.emblem).toBe('🍿');
    expect(drawn(render(<AccountIcon account={{ name: 'Revolut (EUR)', icon: '💶' }} />).container).dataset.emblem).toBe('💶');
    expect(drawn(render(<AccountIcon account={{ name: 'Savings' }} />).container).dataset.emblem).toBe('🐷');
  });
});
