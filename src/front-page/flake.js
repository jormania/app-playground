// A snowflake for every app, grown from the app's own mark: the mark and its
// mirror image repeated around six arms, with the mark itself at the centre. No
// artwork to draw or keep, and no two alike, because no two marks are.

import { markMarkup, monogram } from '../shared/appMarks.js'
import { escapeHtml } from './escape.js'

const TURNS = [0, 60, 120, 180, 240, 300]

/** The lace needs only the mark's shape; an app with no mark gets bare arms. */
export function renderFlake(app, id) {
  const inner = markMarkup(app.file)
  const centre = inner
    ? `<g transform="scale(1.75) translate(-12 -12)">${inner}</g>`
    : `<text y="11" text-anchor="middle" font-size="34" fill="currentColor">${escapeHtml(monogram(app.title))}</text>`
  const grown = inner
    ? `<g id="${id}-m" transform="translate(-12 -12)">${inner}</g>`
    : ''
  const pair = (d, s) => inner
    ? `<use href="#${id}-m" transform="translate(0 ${-d}) scale(${s})"/><use href="#${id}-m" transform="translate(0 ${-d}) scale(${-s} ${s})"/>`
    : ''
  // Six long arms with the mark opened along them, six short ones between.
  const arm = `<path d="M0-24V-106M0-94l-8-8M0-94l8-8M0-78l-10-10M0-78l10-10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>${pair(54, 1.5)}`
  const spur = `<path d="M0-24V-62M0-60l-7-7M0-60l7-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>${pair(82, 0.85)}`
  return `<svg class="flake" viewBox="-110 -110 220 220" aria-hidden="true" focusable="false"><defs>${grown}<g id="${id}-arm">${arm}<g transform="rotate(30)">${spur}</g></g></defs><g class="flake-lace">${TURNS.map((t) => `<use href="#${id}-arm" transform="rotate(${t})"/>`).join('')}</g><g class="flake-core">${centre}</g></svg>`
}
