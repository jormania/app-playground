// How every email of Wanderlist's looks: the evening one, Marquee's part of it, and the morning one.
// A part has a title; under it, headings that say what kind of news it is; under those, one row per
// thing: its name, when that is and how far off, where, and what to open. Pure strings, no dates here.

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

const QUIET = 'color:#6b6150;font-size:0.9em'
const a = (url, label) => `<a href="${esc(url)}">${esc(label)}</a>`

/** A row: `{ title, link, when, soon, where, note, links: [[label, url]] }`, all but the title optional. */
function rowText(r) {
  return [`• ${r.title}`, [r.when, r.soon && (r.when ? `(${r.soon})` : r.soon)].filter(Boolean).join(' '), r.where, r.note, r.link, ...(r.links ?? []).map(([l, u]) => `${l}: ${u}`)].filter(Boolean).join('\n  ')
}
function rowHtml(r) {
  const lines = [
    `<b>${r.link ? a(r.link, r.title) : esc(r.title)}</b>`,
    [r.when && esc(r.when), r.soon && `<b>${esc(r.soon)}</b>`].filter(Boolean).join(' · '),
    r.where && `<span style="${QUIET}">${esc(r.where)}</span>`,
    r.note && esc(r.note),
    r.links?.length && `<span style="font-size:0.9em">${r.links.map(([l, u]) => a(u, l)).join(' · ')}</span>`,
  ]
  return `<p style="margin:0 0 14px;line-height:1.45">${lines.filter(Boolean).join('<br>')}</p>`
}

/** One part: `groups` are `{ heading, rows }`, `warnings` sentences, `foot` a quiet last line with an optional link. */
export function part({ title = '', groups = [], warnings = [], foot = '', footLink = null }) {
  const shown = groups.filter((g) => g.rows.length)
  return {
    text: [
      title,
      ...shown.map((g) => [g.heading && g.heading.toUpperCase(), ...g.rows.map(rowText)].filter(Boolean).join('\n\n')),
      ...warnings.map((l) => `⚠ ${l}`),
      foot,
      footLink && `${footLink[0]}: ${footLink[1]}`,
    ].filter(Boolean).join('\n\n'),
    html: (title ? `<p style="margin:22px 0 4px"><b>${esc(title)}</b></p>` : '') +
      shown.map((g) => (g.heading ? `<p style="margin:14px 0 6px;${QUIET}">${esc(g.heading)}</p>` : '') + g.rows.map(rowHtml).join('')).join('') +
      warnings.map((l) => `<p style="margin:6px 0;color:#a8442a">⚠ ${esc(l)}</p>`).join('') +
      (foot || footLink ? `<p style="margin:14px 0 6px;${QUIET}">${esc(foot)}${footLink ? ` ${a(footLink[1], footLink[0])}` : ''}</p>` : ''),
  }
}

/** The whole email: a greeting, the parts that have something to say, one signature. */
export function letter(greeting, parts) {
  const said = parts.filter((p) => p?.text)
  return {
    text: [greeting, ...said.map((p) => p.text), '— Wanderlist'].join('\n\n'),
    html: `<div style="font-family:system-ui,sans-serif;color:#2b2417;line-height:1.6"><p>${esc(greeting)}</p>${said.map((p) => p.html).join('')}<p style="margin-top:22px;${QUIET}">— Wanderlist</p></div>`,
  }
}
