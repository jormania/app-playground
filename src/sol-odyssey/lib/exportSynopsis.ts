// Builds a self-contained HTML keepsake of completed Odysseys — the *essence* of each, in the
// app's Deep Indigo style: who you became, what you practised, why it mattered, the benefit you
// pictured, and what installed. No run-time mechanics, no metrics, no blame. `buildSynopsisHtml`
// is pure (no DOM) and unit-tested; `downloadSynopsis` is the thin browser wrapper.

import type { OdysseyDetail } from './notion'
import { identitySentence } from './charter'
import { journeyPoints } from './chart'

export const SYNOPSIS_FILENAME = 'sol-odyssey-synopsis.html'

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
function esc(value: string): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ESC[c])
}

/** A labelled line, omitted entirely when the value is empty. */
function row(label: string, value: string): string {
  const v = (value ?? '').trim()
  if (!v) return ''
  return `<div class="row"><dt>${esc(label)}</dt><dd>${esc(v)}</dd></div>`
}

function odysseySection(o: OdysseyDetail): string {
  const tag = o.outcome ? ` · <b>${esc(o.outcome)}</b>` : ''
  const identity = o.identity.trim() ? identitySentence(o.identity) : o.behaviour.trim()
  const lines = [
    row('Practised', o.tinyVersion || o.behaviour),
    row('Why it mattered', o.whyValue),
    row('Pictured', o.outcomePicture),
    row('What installed', o.notes),
  ].join('')

  return `<section class="odyssey">
      <p class="eyebrow">${esc(o.title)}${tag}</p>
      ${identity ? `<p class="identity">${esc(identity)}</p>` : ''}
      <dl>${lines}</dl>
    </section>`
}

/** A star for each journey, joined in order: the same drawing as the Stats screen. */
function journeySky(count: number): string {
  const pts = journeyPoints(count)
  const stars = pts
    .map((p) => `<path transform="translate(${p.x} ${p.y})" fill="currentColor" d="M0 -11 1.9 -1.9 11 0 1.9 1.9 0 11 -1.9 1.9 -11 0 -1.9 -1.9Z" />`)
    .join('')
  const line = `<polyline fill="none" stroke="currentColor" stroke-opacity="0.55" points="${pts.map((p) => `${p.x},${p.y}`).join(' ')}" />`
  return `<svg viewBox="0 0 400 110" aria-hidden="true">${line}${stars}</svg>`
}

/** Full self-contained HTML keepsake for the given (completed) Odysseys, oldest first. */
export function buildSynopsisHtml(odysseys: OdysseyDetail[]): string {
  const ordered = [...odysseys].sort((a, b) => (a.number ?? 0) - (b.number ?? 0))
  const count = ordered.length
  const sections = ordered.map(odysseySection).join('\n')
  const subtitle = count === 1 ? '1 Odyssey' : `${count} Odysseys`

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Sol Odyssey — Synopsis</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,ital,wght@9..144,0,400;9..144,0,600;9..144,1,400&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
<style>
  :root {
    --bg: #F7F7FC; --ink: #1F1B4D; --muted: #5C5891; --accent: #4B45C6;
    --rule: rgb(92 88 145 / 0.26); --sky: #1B1850; --sky-low: #322C82; --star: #FFDE9A; --sky-muted: #BDB8EC;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; background: var(--bg); color: var(--ink);
    font-family: "Inter", system-ui, sans-serif; line-height: 1.6;
    -webkit-font-smoothing: antialiased; -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .sky { padding: 64px max(24px, calc(50vw - 316px)) 40px; color: #F4F2FF; background: linear-gradient(var(--sky) 30%, var(--sky-low)); }
  .sky svg { display: block; width: 100%; max-height: 150px; margin-top: 28px; color: var(--star); }
  .sky .eyebrow, .sky .lede { color: var(--sky-muted); }
  .wrap { max-width: 680px; margin: 0 auto; padding: 8px 24px 72px; }
  h1 { font-family: "Fraunces", Georgia, serif; font-weight: 500; line-height: 1.05; letter-spacing: -0.03em; font-size: clamp(2.5rem, 10vw, 3.75rem); margin: 6px 0 0; }
  .eyebrow { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 0.8rem; margin: 0; color: var(--muted); }
  .eyebrow b { font-weight: 400; color: var(--accent); }
  .lede { margin: 12px 0 0; }
  .odyssey { padding: 44px 0 36px; }
  .odyssey + .odyssey { border-top: 1px solid var(--rule); }
  .identity { font-family: "Fraunces", Georgia, serif; font-size: clamp(1.6rem, 6vw, 2.1rem); font-weight: 500; line-height: 1.2; letter-spacing: -0.015em; margin: 8px 0 20px; text-wrap: balance; }
  dl { margin: 0; }
  .row { padding: 12px 0; border-top: 1px solid var(--rule); }
  .row:first-child { border-top: 0; }
  .row dt { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 0.78rem; color: var(--muted); }
  .row dd { margin: 2px 0 0; font-family: "Fraunces", Georgia, serif; font-size: 1.1rem; line-height: 1.45; }
  footer { padding-top: 28px; border-top: 1px solid var(--rule); color: var(--muted); font-size: 0.85rem; text-align: center; }
  @media print { body { background: #fff; } .sky { padding: 32px 24px; } .odyssey { break-inside: avoid; } }
</style>
</head>
<body>
  <header class="sky">
    <p class="eyebrow">Sol Odyssey</p>
    <h1>Who you've become</h1>
    <p class="lede">${subtitle} — what you practised into being, and why it mattered.</p>
    ${journeySky(count)}
  </header>
  <div class="wrap">
    ${sections}
    <footer>One behaviour · 42 days · witnessed.</footer>
  </div>
</body>
</html>`
}

/** Build the keepsake and download it as a self-contained file. */
export function downloadSynopsis(odysseys: OdysseyDetail[]): void {
  if (typeof document === 'undefined') return
  const blob = new Blob([buildSynopsisHtml(odysseys)], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = SYNOPSIS_FILENAME
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
