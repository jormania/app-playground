import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Two rules of the page (DAILY_STOIC.md, "The page") that nothing else would catch.
const ROOT = join(process.cwd(), 'src/daily-stoic');
const files = readdirSync(ROOT, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))
  .map((f) => ({ f, text: readFileSync(join(ROOT, f), 'utf8') }));

describe('the handbook', () => {
  it('uses no Tailwind opacity modifier on a palette colour, since it prints nothing', () => {
    const dead = /\b(?:text|bg|border|ring|fill|decoration|from|to)-(?:accent|energy|success|caution|primary|secondary|tertiary|text|background|border)[a-z-]*\/\d+/;
    expect(files.filter(({ text }) => dead.test(text)).map(({ f }) => f)).toEqual([]);
  });

  it('sets no emoji: the marks are drawn, or lucide', () => {
    const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{231B}\u{23F3}]/u;
    expect(files.filter(({ text }) => emoji.test(text)).map(({ f }) => f)).toEqual([]);
  });
});
