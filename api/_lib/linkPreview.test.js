import { test, expect, describe } from 'vitest'
import { isPrivateHost, isPrivateAddress, assertPublicHost, pageFavicon, emptyPreview, decodeEntities, metaTags, parsePreview } from './linkPreview.js'

describe('isPrivateHost', () => {
  test('rejects loopback, private, and link-local hosts', () => {
    for (const host of ['localhost', 'myserver.local', '127.0.0.1', '10.0.0.5', '192.168.1.1', '169.254.1.1', '172.16.0.1', '172.31.255.255', '0.0.0.0', '::1', 'fc00::1', 'fe80::1']) {
      expect(isPrivateHost(host)).toBe(true)
    }
  })

  test('allows an ordinary public host', () => {
    for (const host of ['example.com', 'en.wikipedia.org', '172.15.0.1', '172.32.0.1', '8.8.8.8']) {
      expect(isPrivateHost(host)).toBe(false)
    }
  })
})

describe('isPrivateAddress', () => {
  test.each([
    '0.1.2.3', '10.255.0.1', '100.64.0.1', '100.127.255.255', '127.0.0.1', '169.254.169.254',
    '172.16.0.1', '192.0.0.8', '192.0.2.1', '192.168.0.1', '198.18.0.1', '198.51.100.7',
    '203.0.113.9', '224.0.0.1', '255.255.255.255',
    '::', '::1', '[::1]', 'fc00::1', 'fd12:3456::1', 'fe80::1%eth0', 'ff02::1', '2001:db8::1',
    '::ffff:127.0.0.1', '::ffff:7f00:1', '[::ffff:a9fe:a9fe]', '::127.0.0.1', '64:ff9b::a00:1',
  ])('%s is private', (address) => {
    expect(isPrivateAddress(address)).toBe(true)
  })

  test.each(['8.8.8.8', '93.184.215.14', '100.63.255.255', '100.128.0.0', '172.15.0.1', '172.32.0.1',
    '2606:4700::1111', '::ffff:8.8.8.8', '64:ff9b::808:808'])('%s is public', (address) => {
    expect(isPrivateAddress(address)).toBe(false)
  })

  test('garbage is neither (and isPrivateHost treats a dotless name as private)', () => {
    expect(isPrivateAddress('example.com')).toBe(false)
    expect(isPrivateAddress('1.2.3')).toBe(false)
    expect(isPrivateHost('intranet')).toBe(true)
    expect(isPrivateHost('')).toBe(true)
  })
})

describe('assertPublicHost', () => {
  const answers = (...addresses) => async () => addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }))

  test('passes a name whose every answer is public', async () => {
    await expect(assertPublicHost('example.com', answers('93.184.215.14', '2606:2800::1'))).resolves.toBeUndefined()
  })

  test('refuses a name with any private answer', async () => {
    await expect(assertPublicHost('example.com', answers('93.184.215.14', '10.0.0.1'))).rejects.toThrow()
  })

  test('refuses an empty answer', async () => {
    await expect(assertPublicHost('example.com', answers())).rejects.toThrow()
  })

  test('does not resolve an IP literal, and still refuses a private one', async () => {
    let asked = false
    const lookup = async () => { asked = true; return [] }
    await expect(assertPublicHost('8.8.8.8', lookup)).resolves.toBeUndefined()
    await expect(assertPublicHost('127.0.0.1', lookup)).rejects.toThrow()
    expect(asked).toBe(false)
  })
})

describe('pageFavicon', () => {
  const page = new URL('https://example.com/a/b')

  test('prefers the largest declared icon, resolved against the page', () => {
    const html = '<link rel="icon" href="/s.png" sizes="16x16"><link rel="icon" href="big.png" sizes="96x96">'
    expect(pageFavicon(html, page)).toBe('https://example.com/a/big.png')
  })

  test('reads apple-touch-icon and shortcut icon', () => {
    expect(pageFavicon('<link rel="apple-touch-icon" href="/apple.png">', page)).toBe('https://example.com/apple.png')
    expect(pageFavicon('<link rel="shortcut icon" href="/fav.ico">', page)).toBe('https://example.com/fav.ico')
  })

  test('falls back to /favicon.ico and refuses data: icons', () => {
    expect(pageFavicon('<title>x</title>', page)).toBe('https://example.com/favicon.ico')
    expect(pageFavicon('<link rel="icon" href="data:image/png;base64,AAA">', page)).toBeNull()
  })
})

describe('emptyPreview', () => {
  test('carries the hostname and href with everything else null', () => {
    expect(emptyPreview(new URL('https://example.com/a/b'))).toEqual({
      title: null, description: null, image: null, siteName: 'example.com',
      author: null, publishedYear: null, favicon: null, url: 'https://example.com/a/b',
    })
  })
})

describe('decodeEntities', () => {
  test('decodes the handful of entities meta content actually uses', () => {
    expect(decodeEntities('Tom &amp; Jerry &#39;s Big &quot;Day&quot; &lt;3&gt;')).toBe('Tom & Jerry \'s Big "Day" <3>')
  })

  // The Marginalian's og:description reached the screen as
  // "&#8220;An act of pure attention…&#8221;".
  test('decodes numeric entities, including double-encoded ones', () => {
    expect(decodeEntities('&amp;#8220;An act of pure attention&amp;#8221;')).toBe('\u201cAn act of pure attention\u201d')
    expect(decodeEntities('&#8216;x&#x2019; &#039;y&#39;')).toBe('\u2018x\u2019 \'y\'')
  })

  test('decodes the typographic named entities and leaves unknown ones alone', () => {
    expect(decodeEntities('A &mdash; B &hellip; &ldquo;C&rdquo; &bogus;')).toBe('A \u2014 B \u2026 \u201cC\u201d &bogus;')
    expect(decodeEntities('&#0; &#xD800;')).toBe('&#0; &#xD800;')
  })
})

describe('metaTags', () => {
  test('reads property/content and name/content pairs regardless of attribute order', () => {
    const html = `
      <meta property="og:title" content="A Title">
      <meta content="Reordered" name="twitter:title">
    `
    const tags = metaTags(html)
    expect(tags.get('og:title')).toBe('A Title')
    expect(tags.get('twitter:title')).toBe('Reordered')
  })

  test('the first occurrence of a key wins, matching how browsers read og tags', () => {
    const html = `<meta property="og:title" content="First"><meta property="og:title" content="Second">`
    expect(metaTags(html).get('og:title')).toBe('First')
  })
})

describe('parsePreview', () => {
  const url = new URL('https://example.com/article')

  test('prefers og tags, falling back to <title> when there is no og:title', () => {
    const html = `<html><head><title>Fallback Title</title></head></html>`
    expect(parsePreview(html, url).title).toBe('Fallback Title')
  })

  test('og:title wins over <title>', () => {
    const html = `<html><head><title>Page Title</title><meta property="og:title" content="OG Title"></head></html>`
    expect(parsePreview(html, url).title).toBe('OG Title')
  })

  test('resolves a relative og:image against the page URL', () => {
    const html = `<meta property="og:image" content="/images/cover.png">`
    expect(parsePreview(html, url).image).toBe('https://example.com/images/cover.png')
  })

  test('never throws on a malformed og:image — resolves what it can, or leaves it null', () => {
    const html = `<meta property="og:image" content="ht!tp://[not a url">`
    expect(() => parsePreview(html, url)).not.toThrow()
  })

  test('falls back to the plain meta description', () => {
    const html = `<meta name="description" content="A plain description.">`
    expect(parsePreview(html, url).description).toBe('A plain description.')
  })

  test('a page with no metadata at all still returns a well-formed shape', () => {
    expect(parsePreview('<html><body>Nothing here.</body></html>', url)).toEqual({
      title: null, description: null, image: null, siteName: 'example.com',
      author: null, publishedYear: null, favicon: 'https://example.com/favicon.ico', url: 'https://example.com/article',
    })
  })

  test('decodes entities in the title', () => {
    const html = `<meta property="og:title" content="Rock &amp; Roll">`
    expect(parsePreview(html, url).title).toBe('Rock & Roll')
  })
})

// Silva puts these on a Link thing's specimen label ("Anne-Laure Le Cunff ·
// 2021") when it has no locator of its own — facts printed on the page, not
// a guess about what the piece meant.
describe('parsePreview — byline and year', () => {
  const url = new URL('https://example.com/article')

  test('reads a byline and the publication year', () => {
    const html = `
      <meta property="article:author" content="Anne-Laure Le Cunff">
      <meta property="article:published_time" content="2021-03-14T09:00:00.000Z">`
    expect(parsePreview(html, url)).toMatchObject({ author: 'Anne-Laure Le Cunff', publishedYear: '2021' })
  })

  test('falls back to author and twitter:creator, dropping the @', () => {
    expect(parsePreview('<meta name="author" content="Maria Popova">', url).author).toBe('Maria Popova')
    expect(parsePreview('<meta name="twitter:creator" content="@brainpicker">', url).author).toBe('brainpicker')
  })

  // Several CMSs put a Facebook profile in article:author. A URL is not a
  // name, and has no business on a printed label.
  test('refuses a byline that is a URL, or absurdly long', () => {
    expect(parsePreview('<meta property="article:author" content="https://facebook.com/someone">', url).author).toBeNull()
    expect(parsePreview(`<meta name="author" content="${'a'.repeat(81)}">`, url).author).toBeNull()
  })

  test('refuses an implausible year, so a stray number cannot date a thing', () => {
    expect(parsePreview('<meta property="article:published_time" content="3021-01-01">', url).publishedYear).toBeNull()
    expect(parsePreview('<meta property="article:published_time" content="not a date">', url).publishedYear).toBeNull()
  })

  test('leaves both null on a page that says nothing', () => {
    expect(parsePreview('<html><head><title>A page</title></head></html>', url)).toMatchObject({
      author: null,
      publishedYear: null,
    })
  })
})
