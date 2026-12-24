import { priceText } from './priceText'

// Titles, developers and Steam-derived strings go into the report as text: a stray
// "<" broke the table, and markup in a title would have run when it was opened.
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

function download(content, type, filename) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// Every field the app reads from Notion. journalRich keeps Notion's formatting;
// `journal` is the plain reading of it.
const FIELDS = ['id', 'title', 'year', 'developer', 'status', 'rating', 'tags', 'journal', 'coverUrl', 'price', 'initialPrice',
  'discountPercent', 'appId', 'createdTime', 'completedAt', 'lengthHours', 'playNext', 'abandonReason', 'abandonedAt', 'journalRich', 'releaseStatus', 'releasedAt',
  'releaseDate', 'priceUpdatedAt', 'steamReviewPercent', 'steamReviewDesc', 'steamReviewCount', 'reviewCheckedAt']

export const gamesToJson = (games) => JSON.stringify(games.map(g => Object.fromEntries(FIELDS.map(f => [f, g[f]]))), null, 2)

export function gamesToHtml(games, query = []) {
  const cells = (g) => [g.title, g.year || 'N/A', g.developer || 'N/A', g.status, g.rating ? `${g.rating}★` : 'N/A',
    priceText(g.price)?.toUpperCase() ?? 'N/A', g.lengthHours != null ? `${g.lengthHours}h` : 'N/A', g.completedAt || 'N/A']
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Click Deck Export</title>
<style>
body { font-family: monospace; background: #111; color: #00e5ff; padding: 20px; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #00e5ff; padding: 8px; text-align: left; }
th { background: rgba(0, 229, 255, 0.2); }
</style>
</head>
<body>
<h2>Click Deck - Filtered Export</h2>
<p>${[`${games.length} entries`, ...query, `exported ${new Date().toLocaleString()}`].map(escapeHtml).join(' · ')}</p>
<table>
<thead><tr>${['Name', 'Year', 'Developer', 'Status', 'Rating', 'Price', 'Length', 'Completed'].map(h => `<th>${h}</th>`).join('')}</tr></thead>
<tbody>
${games.map(g => `<tr>${cells(g).map(c => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('\n')}
</tbody>
</table>
</body>
</html>`
}

export const downloadJson = (games) => download(gamesToJson(games), 'application/json', 'click_deck_export.json')
export const downloadHtml = (games, query) => download(gamesToHtml(games, query), 'text/html', 'click_deck_export.html')
