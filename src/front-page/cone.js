// The cone: the front page's hero, and a working index. One facet of ice per
// app, fanned out from a point. Everything here is pure (geometry and markup),
// so it is tested without a browser; index.html owns the events.
//
// The cone widens as the spell's does: at any distance it is as wide as that
// distance is long. It fits itself to however many apps the registry holds, so
// adding an app needs nothing here.
//
// It is drawn pointing right, in a 1000 × 1000 box with the point at (0, 500).
// On a narrow screen CSS turns the whole stage 90° so it points down, and turns
// each mark back upright.

import { appHue, markMarkup, monogram } from '../shared/appMarks.js'
import { escapeHtml } from './escape.js'

export const APEX = { x: 0, y: 500 }
const HALF_ANGLE = Math.atan(0.5)
const REACH = 985
const GAP = 7

/** How many facets each ring holds, inner to outer: always `n` in all, never
 *  fewer in a ring than in the one inside it. */
export function ringCounts(n) {
  if (n <= 0) return []
  // Ring i of a cone is naturally i facets wide. Start from two: a ring of one
  // would be a sliver too small to tap.
  let rings = 1
  for (let room = 2; room < n; room += rings + 1) rings++
  const weights = Array.from({ length: rings }, (_, i) => i + 2)
  const total = weights.reduce((a, b) => a + b, 0)
  const counts = weights.map((w) => Math.max(1, Math.floor((w * n) / total)))
  // Hand out the remainder from the outside in, where there is most room.
  let left = n - counts.reduce((a, b) => a + b, 0)
  for (let i = rings - 1; left > 0; i = i === 0 ? rings - 1 : i - 1, left--) counts[i]++
  return counts.sort((a, b) => a - b)
}

const at = (r, a) => [APEX.x + r * Math.cos(a), APEX.y + r * Math.sin(a)]
const pts = (list) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')

/** A steady 0–1 value per index: the outer edge is broken unevenly, but the same
 *  way on every visit. */
const rough = (i) => {
  const v = Math.sin((i + 1) * 12.9898) * 43758.5453
  return v - Math.floor(v)
}

/** The facets of an `n`-app cone, each with its outline (`left` and `right`
 *  halves, which are shaded differently), its centre, ring and angle. */
export function layoutCone(n) {
  const counts = ringCounts(n)
  if (!counts.length) return []
  // The first ring starts a ring and a half out, so its facets are full size.
  const depth = REACH / (counts.length + 1.35)
  const first = REACH - depth * counts.length
  const cells = []
  counts.forEach((count, ring) => {
    const outermost = ring === counts.length - 1
    const r0 = first + ring * depth
    const r1 = r0 + depth - GAP
    const sweep = (2 * HALF_ANGLE) / count
    for (let i = 0; i < count; i++) {
      const a0 = -HALF_ANGLE + i * sweep
      const a1 = a0 + sweep
      const mid = (a0 + a1) / 2
      const inner = GAP / 2 / r0
      const outer = GAP / 2 / r1
      // The last ring ends in broken points; the others are cut straight.
      const tip = outermost ? r1 - depth * 0.12 + rough(i) * depth * 0.2 : r1
      const shoulder = outermost ? r1 - depth * (0.16 + 0.14 * rough(i + 9)) : r1
      const A = at(r0, a0 + inner)
      const B = at(shoulder, a0 + outer)
      const C = at(tip, mid)
      const D = at(shoulder, a1 - outer)
      const E = at(r0, a1 - inner)
      const F = at(r0, mid)
      const [cx, cy] = at((r0 + (outermost ? shoulder : r1)) / 2, mid)
      cells.push({
        ring, angle: mid, cx, cy,
        size: Math.min(depth, 2 * r0 * Math.sin(sweep / 2)),
        outline: pts([A, B, C, D, E, F]),
        left: pts([A, B, C, F]),
        right: pts([F, C, D, E]),
      })
    }
  })
  return cells
}

/** Pairs apps with facets so colour runs across the fan in hue order, like light
 *  through ice, instead of being scattered. */
export function placeApps(apps) {
  const cells = layoutCone(apps.length).sort((a, b) => a.angle - b.angle || a.ring - b.ring)
  return apps
    .map((app) => ({ app, hue: appHue(app.iconBg) }))
    // Pinks and wine reds sit next to red rather than at the far end.
    .sort((a, b) => ((a.hue.h + 60) % 360) - ((b.hue.h + 60) % 360))
    .map((entry, i) => ({ ...entry, cell: cells[i] }))
}

function mark(app, { cx, cy, size }) {
  const scale = (size * 0.52) / 24
  const inner = markMarkup(app.file)
    || `<text x="12" y="19" text-anchor="middle" font-size="20" fill="currentColor">${escapeHtml(monogram(app.title))}</text>`
  return `<g class="facet-mark" style="transform-origin:${cx.toFixed(1)}px ${cy.toFixed(1)}px"><g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${scale.toFixed(2)}) translate(-12 -12)">${inner}</g></g>`
}

/** The facets as SVG links, inner ring first so Tab moves outwards. */
export function renderCone(apps) {
  return placeApps(apps)
    .sort((a, b) => a.cell.ring - b.cell.ring || a.cell.angle - b.cell.angle)
    .map(({ app, hue, cell }) => {
      const push = `--dx:${Math.cos(cell.angle).toFixed(3)};--dy:${Math.sin(cell.angle).toFixed(3)}`
      return `<a class="facet" href="/${escapeHtml(app.file)}" target="_blank" rel="noopener" data-file="${escapeHtml(app.file)}" data-ring="${cell.ring}" aria-label="${escapeHtml(app.title)} (opens in a new tab)" style="--app-h:${hue.h};--app-s:${hue.s};--ring:${cell.ring};${push}"><polygon class="facet-lit" points="${cell.left}"/><polygon class="facet-shade" points="${cell.right}"/><polygon class="facet-frost" points="${cell.outline}"/><polygon class="facet-edge" points="${cell.outline}"/>${mark(app, cell)}</a>`
    })
    .join('')
}
