// The repo root holds the app entry pages, config and docs, and nothing else. Screenshots, payload
// dumps and captured output keep landing there from working sessions (R-001 swept six in September;
// mcp-payloads.json and eighteen redesign screenshots followed in December) and the repo is public,
// so this fails on the next one instead of waiting for a sweep. Before/after screenshots belong on
// the never-merged claude/shots branch (DAILY_REFACTOR.md); scratch output belongs outside the repo.
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import { resolve } from 'path';

const REPO = resolve(__dirname, '..');

// Root files of these kinds that something actually reads. Add one only with the reader named.
const ALLOWED = new Set([
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'vercel.json',
  'sgb-words.txt', // scripts/curate-lexi5-dictionary.mjs
]);

const STRAY = /\.(png|jpe?g|gif|webp|avif|bmp|svg|json|txt|csv|log|zip|har)$/i;

/** Tracked files directly at the root that look like leftovers, not part of the repo. */
export function strayRootFiles(paths) {
  return paths.filter((p) => !p.includes('/') && STRAY.test(p) && !ALLOWED.has(p));
}

describe('strayRootFiles', () => {
  it('flags screenshots and dumps at the root', () => {
    expect(strayRootFiles(['ba-stats.png', 'mcp-payloads.json', 'lint-output.txt', 'shot.JPG']))
      .toEqual(['ba-stats.png', 'mcp-payloads.json', 'lint-output.txt', 'shot.JPG']);
  });

  it('leaves the allowed files, pages, docs and anything in a folder alone', () => {
    expect(strayRootFiles([
      'package.json', 'sgb-words.txt', 'index.html', 'README.md', 'vite.config.js',
      'public/coneofcold-icon-192.png', 'src/inflow/data/demo.json',
    ])).toEqual([]);
  });
});

describe('the repo root', () => {
  it('has no stray screenshots, payloads or captured output', () => {
    const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: REPO, encoding: 'utf8' })
      .split('\0').filter(Boolean);
    expect(strayRootFiles(tracked)).toEqual([]);
  });
});
