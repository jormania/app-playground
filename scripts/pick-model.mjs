// Which model tonight's daily-refactor run gets, and which items it works.
//
// A run takes the ITEMS_PER_RUN topmost eligible items (two since 2026-11-18),
// each on its own branch and PR. Since 2026-12-10 every run is on Sonnet —
// item runs of any class and discovery alike — to keep the daily runs inside the
// weekly subscription limit (they hit it on 2026-12-07 and 12-08). Before that,
// a run with a `qol` or `visual` item, and discovery, went to Opus; OPUS stays
// exported so going back is a change to chooseModel alone. The workflow has to decide before the
// agent starts, because `--model` is fixed at launch, so it needs its own
// reading of "the topmost eligible items". That reading is here, beside the
// backlog counter in build-meta.js, so it can be tested rather than trusted.
//
// Eligible is the skill's four conditions and nothing else: in the main list
// (not under `## Proposed`), state `open`, not claimed by an open PR, and not
// marked "not agent-executable". Class is not a condition for eligibility —
// only for the model.
//
// Every path, the uncertain ones included, lands on Sonnet.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const OPUS = 'claude-opus-5-5';
export const SONNET = 'claude-sonnet-5-5';

/** How many backlog items one run works, each on its own branch and PR. */
export const ITEMS_PER_RUN = 2;

const CLASSES = new Set(['refactor', 'modernise', 'qol', 'visual', 'idea']);

/**
 * Read one backlog header into { id, cls, state }, or null if it isn't one.
 *
 * Found by the class-then-state pair (`· \`modernise\` · \`open\``) rather than
 * by splitting on `·` and counting, so a middle dot in a title can't shift
 * which segment is read as the state.
 */
export function parseHeader(line) {
  if (!line.startsWith('## ')) return null;
  const pair = /·\s*`([a-z]+)`\s*·\s*`([^`]+)`/g;
  for (const m of line.matchAll(pair)) {
    if (!CLASSES.has(m[1])) continue;
    const id = line.slice(3).split(' — ')[0].trim();
    return { id, cls: m[1], state: m[2].trim() };
  }
  return null;
}

/**
 * The items the agent will take tonight, top first, by the skill's own rule:
 * up to `n` eligible headers in file order. Empty when there are none.
 *
 * @param {string} md       REFACTOR_BACKLOG.md
 * @param {Set<string>} claimed  ids named on a `Backlog-Item:` line of an open PR
 * @param {number} n        how many to take
 */
export function eligibleItems(md, claimed = new Set(), n = ITEMS_PER_RUN) {
  const out = [];
  for (const line of md.split('\n')) {
    if (/^##\s+Proposed\b/.test(line)) break;
    const h = parseHeader(line);
    if (!h) continue;
    if (!/^open\b/.test(h.state)) continue;
    if (/not agent-executable/i.test(line)) continue;
    if (claimed.has(h.id)) continue;
    out.push(h);
    if (out.length >= n) break;
  }
  return out;
}

/** The topmost eligible item, or null. */
export function topmostEligible(md, claimed = new Set()) {
  return eligibleItems(md, claimed, 1)[0] ?? null;
}

/**
 * The model for a run, and a one-line note for the agent's prompt.
 *
 * Always Sonnet since 2026-12-10. An item run's note names tonight's items, so
 * the agent works those and no others; a discovery run (every Friday — the
 * workflow decides, by date) or an empty queue gets no note. Takes one item or
 * a list.
 */
export function chooseModel(items, discovery) {
  const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
  if (discovery || list.length === 0) {
    return { model: SONNET, note: '' };
  }
  const named = list.map((i) => `${i.id} (\`${i.cls}\`)`).join(' and ');
  return {
    model: SONNET,
    note:
      `Tonight's ${list.length === 1 ? 'item is' : 'items are'} ${named}. ` +
      `Work ${list.length === 1 ? 'that item' : 'those items'} only. If you have to mark one ` +
      '`dropped` or `blocked`, record that in the backlog and stop there — do ' +
      'not go on to another item.',
  };
}

// CLI: prints `model=`, `item=`, `class=` and `note=` lines for $GITHUB_OUTPUT;
// `item` and `class` are comma lists, top first. Never exits non-zero and never
// prints a partial set: any failure is Sonnet with no items named.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let out;
  try {
    // Anything but an explicit `false` counts as discovery.
    const i = process.argv.indexOf('--discovery');
    const discovery = !(i > -1 && process.argv[i + 1] === 'false');
    const claimed = new Set((process.env.CLAIMED || '').split(',').map((s) => s.trim()).filter(Boolean));
    const items = eligibleItems(readFileSync('REFACTOR_BACKLOG.md', 'utf8'), claimed);
    const { model, note } = chooseModel(items, discovery);
    out = { model, item: items.map((x) => x.id).join(','), cls: items.map((x) => x.cls).join(','), note };
  } catch (e) {
    out = { model: SONNET, item: '', cls: '', note: '' };
    console.error(`pick-model: ${e.message} — falling back to ${SONNET}`);
  }
  console.error(`pick-model: ${out.item || '(no eligible item)'} ${out.cls} -> ${out.model}`);
  process.stdout.write(`model=${out.model}\nitem=${out.item}\nclass=${out.cls}\nnote=${out.note}\n`);
}
