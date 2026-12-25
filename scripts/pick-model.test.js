import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseHeader, topmostEligible, eligibleItems, chooseModel, ITEMS_PER_RUN, SONNET } from './pick-model.mjs';

const REPO = resolve(__dirname, '..');

const backlog = (...headers) => ['# Refactor backlog', '', ...headers, '', '## Proposed', ''].join('\n');

describe('topmostEligible', () => {
  it('takes the first open item in file order', () => {
    const md = backlog(
      '## R-001 — a · `refactor` · `done 2026-09-01`',
      '## R-002 — b · `modernise` · `open`',
      '## R-003 — c · `visual` · `open`',
    );
    expect(topmostEligible(md)).toEqual({ id: 'R-002', cls: 'modernise', state: 'open' });
  });

  it('passes over blocked, dropped and not-agent-executable items', () => {
    const md = backlog(
      '## R-001 — a · `modernise` · `blocked`',
      '## R-002 — b · `modernise` · `dropped`',
      '## R-003 — c · `refactor` · `open` — **not agent-executable, see below**',
      '## R-004 — d · `visual` · `open`',
    );
    expect(topmostEligible(md).id).toBe('R-004');
  });

  it('passes over an item an open PR has claimed', () => {
    const md = backlog('## P-001c — a · `visual` · `open`', '## R-008 — b · `modernise` · `open`');
    expect(topmostEligible(md, new Set(['P-001c'])).id).toBe('R-008');
  });

  it('still counts an open item that carries a progress note', () => {
    const md = backlog('## R-008 — deps · `modernise` · `open` — jsdom done, five to go');
    expect(topmostEligible(md).id).toBe('R-008');
  });

  it('never reaches into Proposed', () => {
    const md = ['## R-001 — a · `refactor` · `done`', '## Proposed', '## R-099 — x · `modernise` · `open`'].join('\n');
    expect(topmostEligible(md)).toBeNull();
  });

  it('is not thrown by a middle dot inside a title', () => {
    const md = backlog('## R-050 — one · two · three · `visual` · `open`');
    expect(topmostEligible(md)).toEqual({ id: 'R-050', cls: 'visual', state: 'open' });
  });

  it('reads the real backlog to an item with a known class, or finds it empty', () => {
    const md = readFileSync(resolve(REPO, 'REFACTOR_BACKLOG.md'), 'utf8');
    const item = topmostEligible(md);
    if (item === null) {
      // An empty queue is the goal, not a failure: confirm independently that
      // no main-list header (above `## Proposed`) is still open.
      const main = md.split(/^##\s+Proposed\b/m)[0];
      const open = main.split('\n').filter((l) => /^## [A-Z]+-\w+ .*`open`/.test(l) && !/not agent-executable/i.test(l));
      expect(open).toEqual([]);
      return;
    }
    expect(['refactor', 'modernise', 'qol', 'visual']).toContain(item.cls);
  });
  it('gives every item in the real backlog its own id', () => {
    // A Friday read once filed a new item as R-063, already taken (2026-12-25).
    const md = readFileSync(resolve(REPO, 'REFACTOR_BACKLOG.md'), 'utf8');
    const ids = [...md.matchAll(/^## ([A-Z]+-\d+)\b/gm)].map((m) => m[1]);
    const repeated = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(repeated).toEqual([]);
  });
});

describe('parseHeader', () => {
  it('ignores deeper headings and prose', () => {
    expect(parseHeader('### R-001 — a · `refactor` · `open`')).toBeNull();
    expect(parseHeader('Classes: `refactor` · `open`')).toBeNull();
  });
});

describe('chooseModel', () => {
  it('puts a modernise item on Sonnet and names it in the note', () => {
    const { model, note } = chooseModel({ id: 'R-029', cls: 'modernise' }, false);
    expect(model).toBe(SONNET);
    expect(note).toContain('R-029');
    expect(note).toMatch(/do not go on to another item/);
  });

  it('puts a refactor item on Sonnet too, naming its class', () => {
    const { model, note } = chooseModel({ id: 'R-031', cls: 'refactor' }, false);
    expect(model).toBe(SONNET);
    expect(note).toContain('`refactor`');
    expect(note).toMatch(/do not go on to another item/);
  });

  it('puts qol and visual items on Sonnet too, naming them (all-Sonnet since 2026-12-10)', () => {
    for (const cls of ['visual', 'qol']) {
      const r = chooseModel({ id: 'X-1', cls }, false);
      expect(r.model).toBe(SONNET);
      expect(r.note).toContain('X-1');
    }
  });

  it('puts a discovery run on Sonnet, with no items named', () => {
    expect(chooseModel({ id: 'R-029', cls: 'modernise' }, true)).toEqual({ model: SONNET, note: '' });
  });

  it('puts an empty queue on Sonnet — the agent falls back to discovery', () => {
    expect(chooseModel(null, false)).toEqual({ model: SONNET, note: '' });
  });
});

describe('two items a run', () => {
  it('takes two a run', () => {
    expect(ITEMS_PER_RUN).toBe(2);
  });

  it('takes the top two eligible items in file order, by the same four conditions', () => {
    const md = backlog(
      '## R-001 — a · `refactor` · `done 2026-09-01`',
      '## R-002 — b · `modernise` · `open`',
      '## R-003 — c · `refactor` · `open` — **not agent-executable**',
      '## R-004 — d · `visual` · `open`',
      '## R-005 — e · `refactor` · `open`',
    );
    expect(eligibleItems(md).map((i) => i.id)).toEqual(['R-002', 'R-004']);
    expect(eligibleItems(md, new Set(['R-002'])).map((i) => i.id)).toEqual(['R-004', 'R-005']);
  });

  it('takes what there is when fewer than two are eligible, and never reaches into Proposed', () => {
    const md = ['## R-001 — a · `refactor` · `open`', '## Proposed', '## R-099 — x · `modernise` · `open`'].join('\n');
    expect(eligibleItems(md).map((i) => i.id)).toEqual(['R-001']);
  });

  it('puts every two-item run on Sonnet and names both items', () => {
    const r = chooseModel([{ id: 'R-030', cls: 'refactor' }, { id: 'R-033', cls: 'modernise' }], false);
    expect(r.model).toBe(SONNET);
    expect(r.note).toContain('R-030');
    expect(r.note).toContain('R-033');
    expect(chooseModel([{ id: 'R-045', cls: 'modernise' }, { id: 'P-003', cls: 'qol' }], false).model).toBe(SONNET);
    expect(chooseModel([], false).model).toBe(SONNET);
  });
});

