// Pure parsing/validation logic for the link-preview branch of
// notion-photo-proxy.js, split out so it's testable without a real network
// call (same "handler stays a thin HTTP wrapper" split as the clickdeck
// _lib modules).

// A page fetched for its metadata is a genuinely arbitrary URL (whatever a
// reader pasted), unlike the signed Notion URLs the proxy's default mode
// relays — so this is the one place in the repo that fetches a hostname it
// doesn't already trust, and it's guarded accordingly.
//
// Three layers, because each one alone has a hole:
//   1. `isPrivateHost` — the hostname as written. Cheap, and catches the
//      obvious (`localhost`, `10.0.0.5`, `[::1]`) before any DNS is asked.
//      WHATWG URL parsing has already normalised the odd IPv4 spellings
//      (`2130706433`, `0x7f.1`, `0177.0.0.1` all arrive here as `127.0.0.1`)
//      and IPv4-mapped IPv6 (`[::ffff:127.0.0.1]` arrives as
//      `[::ffff:7f00:1]`), so classification works on the canonical form.
//   2. `isPrivateAddress` over every address the name resolves to — a public
//      name pointing at 127.0.0.1 or 169.254.169.254 (a cloud metadata
//      endpoint) is the classic way round layer 1.
//   3. The redirect chain is walked by hand (`redirect: 'manual'` in the
//      handler) and every hop goes through 1 and 2 again — `redirect:
//      'follow'` let a public page 302 straight to an internal address,
//      which made the first two layers decorative.
//
// Residual risk, stated rather than hidden: the fetch itself resolves the
// name again, so a DNS answer that changes between the check and the
// connection (rebinding with a ~0 TTL) is not closed by this. Closing it
// needs a pinned-address dispatcher, which Node's built-in fetch does not
// expose without an extra dependency; the response is also never relayed —
// only parsed Open Graph fields leave the function — which bounds what a
// successful rebind could read.

/** Hostnames that are private by name, before any address is involved. */
const PRIVATE_NAME_PATTERNS = [
  /^localhost$/i,
  /\.localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /\.lan$/i,
  /\.home\.arpa$/i,
  /^metadata(\.google\.internal)?$/i,
]

/** IPv4 dotted quad to a 32-bit number, or null when it is not one. */
function ipv4ToInt(address) {
  const parts = String(address).split('.')
  if (parts.length !== 4) return null
  let n = 0
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const v = Number(part)
    if (v > 255) return null
    n = n * 256 + v
  }
  return n
}

/** Ranges that are never a public web page (RFC 6890 and friends). */
const PRIVATE_V4 = [
  ['0.0.0.0', 8], // "this network"
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8],
  ['169.254.0.0', 16], // link-local, incl. cloud metadata
  ['172.16.0.0', 12],
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // TEST-NET-1
  ['192.88.99.0', 24], // 6to4 relay anycast
  ['192.168.0.0', 16],
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // TEST-NET-2
  ['203.0.113.0', 24], // TEST-NET-3
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, incl. broadcast
].map(([base, bits]) => [ipv4ToInt(base), bits])

function isPrivateV4(address) {
  const n = ipv4ToInt(address)
  if (n === null) return false
  return PRIVATE_V4.some(([base, bits]) => {
    const size = 2 ** (32 - bits)
    return n >= base && n < base + size
  })
}

/** Expands an IPv6 literal to eight 16-bit groups, or null. Accepts an
 *  embedded dotted IPv4 tail (`::ffff:1.2.3.4`). */
function ipv6Groups(address) {
  let a = String(address).replace(/^\[|\]$/g, '').toLowerCase()
  const zone = a.indexOf('%')
  if (zone >= 0) a = a.slice(0, zone)
  if (!a.includes(':')) return null
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(a)
  if (tail) {
    const n = ipv4ToInt(tail[1])
    if (n === null) return null
    a = a.slice(0, -tail[1].length) + ((n >>> 16) & 0xffff).toString(16) + ':' + (n & 0xffff).toString(16)
  }
  const halves = a.split('::')
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(':') : []
  const rest = halves.length === 2 && halves[1] ? halves[1].split(':') : []
  const missing = 8 - head.length - rest.length
  if (halves.length === 1 ? head.length !== 8 : missing < 0) return null
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill('0'), ...rest]
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null
  return groups.map((g) => parseInt(g, 16))
}

function isPrivateV6(address) {
  const g = ipv6Groups(address)
  if (!g) return false
  const allZero = (from, to) => g.slice(from, to).every((x) => x === 0)
  if (allZero(0, 8)) return true // ::
  if (allZero(0, 7) && g[7] === 1) return true // ::1
  // An IPv4 address carried inside IPv6 is judged as the IPv4 it is:
  // mapped (::ffff:a.b.c.d), compatible (::a.b.c.d), NAT64 (64:ff9b::/96).
  const embedded = () => `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`
  if (allZero(0, 5) && g[5] === 0xffff) return isPrivateV4(embedded())
  if (allZero(0, 6)) return isPrivateV4(embedded())
  if (g[0] === 0x64 && g[1] === 0xff9b && allZero(2, 6)) return isPrivateV4(embedded())
  if ((g[0] & 0xfe00) === 0xfc00) return true // fc00::/7 unique local
  if ((g[0] & 0xffc0) === 0xfe80) return true // fe80::/10 link-local
  if ((g[0] & 0xffc0) === 0xfec0) return true // fec0::/10 site-local (deprecated)
  if ((g[0] & 0xff00) === 0xff00) return true // multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true // documentation
  if (g[0] === 0x0100 && allZero(1, 4)) return true // discard-only 100::/64
  return false
}

/** True for any IPv4 or IPv6 address that is not a public unicast one. */
export function isPrivateAddress(address) {
  return isPrivateV4(address) || isPrivateV6(address)
}

export function isPrivateHost(hostname) {
  const host = String(hostname || '').replace(/\.$/, '')
  if (!host) return true
  if (PRIVATE_NAME_PATTERNS.some((re) => re.test(host))) return true
  // A bare, dotless name is a machine on someone's network, not a website.
  if (!host.includes('.') && !host.includes(':')) return true
  return isPrivateAddress(host)
}

/** True when the host is an IP literal rather than a name to resolve. */
export function isIpLiteral(hostname) {
  return ipv4ToInt(hostname) !== null || ipv6Groups(hostname) !== null
}

/**
 * Resolves `hostname` and refuses when *any* answer is private — a name
 * with one public and one private address is treated as private, because
 * the fetch may connect to either. `lookup` is `dns.promises.lookup`'s
 * shape (`{ all: true }` → `[{ address, family }]`), injected for tests.
 */
export async function assertPublicHost(hostname, lookup) {
  if (isPrivateHost(hostname)) throw new Error('private host')
  if (isIpLiteral(hostname)) return
  const answers = await lookup(hostname.replace(/^\[|\]$/g, ''), { all: true, verbatim: true })
  const list = Array.isArray(answers) ? answers : [answers]
  if (list.length === 0) throw new Error('no address')
  for (const answer of list) {
    if (!answer || isPrivateAddress(answer.address)) throw new Error('private address')
  }
}

export function emptyPreview(url) {
  return {
    title: null,
    description: null,
    image: null,
    siteName: url.hostname,
    author: null,
    publishedYear: null,
    favicon: null,
    url: url.href,
  }
}

const NAMED_ENTITIES = {
  quot: '"', apos: "'", lt: '<', gt: '>', nbsp: '\u00a0',
  lsquo: '\u2018', rsquo: '\u2019', ldquo: '\u201c', rdquo: '\u201d',
  ndash: '\u2013', mdash: '\u2014', hellip: '\u2026', middot: '\u00b7',
}

function codePoint(n) {
  return Number.isInteger(n) && n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff)
    ? String.fromCodePoint(n)
    : null
}

/**
 * Meta content as text. `&amp;` goes first, so a double-encoded entity —
 * WordPress writes `&amp;#8220;` into og:description, which used to reach
 * the screen as a literal "&#8220;" — decodes all the way to its character.
 * Numeric entities in decimal and hex, and the named ones publishers
 * actually put in titles and standfirsts; anything else is left as written.
 */
export function decodeEntities(s) {
  return s
    .replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, (m, d) => codePoint(Number(d)) ?? m)
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => codePoint(parseInt(h, 16)) ?? m)
    .replace(/&([a-z]+);/gi, (m, name) => NAMED_ENTITIES[name.toLowerCase()] ?? m)
}

export function metaTags(html) {
  const tags = new Map()
  const tagRe = /<meta\s+[^>]*>/gi
  let match
  while ((match = tagRe.exec(html))) {
    const tag = match[0]
    const key = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]
    const content = /content\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1]
    if (key && content !== undefined && !tags.has(key.toLowerCase())) {
      tags.set(key.toLowerCase(), decodeEntities(content))
    }
  }
  return tags
}

// `article:author` is as often a Facebook profile URL as a byline — several
// CMSs emit nothing else — and a URL is not a person's name. Anything that
// reads as a link is dropped rather than printed on a specimen label.
function byline(tags) {
  const raw = tags.get('article:author') || tags.get('author') || tags.get('twitter:creator') || ''
  const name = raw.trim().replace(/^@/, '')
  if (!name || /^https?:\/\//i.test(name) || name.length > 80) return null
  return name
}

// Only the year. A full ISO timestamp is precision nobody reading a
// specimen label wants, and `Locator` is a human-legible line ("chapter,
// page, timestamp"), not a date column.
function publishedYear(tags) {
  const raw = tags.get('article:published_time') || tags.get('article:modified_time') || tags.get('date') || ''
  const year = /(\d{4})/.exec(raw.trim())?.[1]
  if (!year) return null
  const n = Number(year)
  // A plausible publication year, so a stray four-digit number in some other
  // field can't put "3021" on a label.
  return n >= 1400 && n <= new Date().getFullYear() + 1 ? year : null
}

/** The page's own icon: the largest declared `<link rel="icon">` (or
 *  apple-touch-icon), resolved against the page, falling back to the
 *  origin's conventional `/favicon.ico`. Only http(s) results are returned —
 *  a `data:` icon would bloat the device cache for a 16px glyph. */
export function pageFavicon(html, pageUrl) {
  const linkRe = /<link\s+[^>]*>/gi
  let best = null
  let bestSize = -1
  let match
  while ((match = linkRe.exec(html))) {
    const tag = match[0]
    const rel = /rel\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase() || ''
    if (!/(^|\s)(icon|shortcut icon|apple-touch-icon)(\s|$)/.test(rel) && rel !== 'shortcut icon') continue
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]
    if (!href) continue
    const sizes = /sizes\s*=\s*["'](\d+)x\d+["']/i.exec(tag)?.[1]
    const size = sizes ? Number(sizes) : rel.includes('apple') ? 180 : 32
    if (size > bestSize) {
      best = href
      bestSize = size
    }
  }
  try {
    const resolved = new URL(best ? decodeEntities(best) : '/favicon.ico', pageUrl)
    return resolved.protocol === 'https:' || resolved.protocol === 'http:' ? resolved.href : null
  } catch {
    return null
  }
}

export function parsePreview(html, pageUrl) {
  const tags = metaTags(html)
  const titleTag = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]

  const title = tags.get('og:title') || tags.get('twitter:title') || (titleTag ? decodeEntities(titleTag).trim() : null)
  const description = tags.get('og:description') || tags.get('twitter:description') || tags.get('description') || null
  const siteName = tags.get('og:site_name') || pageUrl.hostname

  let image = tags.get('og:image') || tags.get('og:image:url') || tags.get('twitter:image') || null
  if (image) {
    try {
      image = new URL(image, pageUrl).href
    } catch {
      image = null
    }
  }

  return {
    title: title || null,
    description: description || null,
    image,
    siteName,
    author: byline(tags),
    publishedYear: publishedYear(tags),
    favicon: pageFavicon(html, pageUrl),
    url: pageUrl.href,
  }
}
