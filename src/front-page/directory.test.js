import { describe, expect, it } from 'vitest'
import { APPS, TAGS } from '../apps-registry.js'
import {
  escapeHtml, filterApps, filterRowTags, filterStateToSearch, latestDeployedDate,
  parseDeployed, readFilterState, renderCard, visibleRowTags,
} from './directory.js'

const A = {
  file: 'alpha.html', title: 'Alpha', subtitle: 'first sub', description: 'Counts sheep',
  features: ['Offline mode'], tags: ['fitness', 'react'], tech: 'React + Vite',
  deployed: 'Mar 2026', version: 'v2', ds: true, iconBg: '#336699',
}
const B = {
  file: 'beta.html', title: 'Beta', subtitle: '', description: 'Plays music',
  features: [], tags: ['music'], tech: 'Vanilla JS', deployed: 'Nov 2025', ds: false,
}

describe('escapeHtml', () => {
  it('escapes markup and both quote kinds', () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`))
      .toBe('&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;')
  })
  it('treats null and undefined as empty', () => {
    expect(escapeHtml(null)).toBe('')
    expect(escapeHtml(undefined)).toBe('')
    expect(escapeHtml(42)).toBe('42')
  })
})

describe('filterApps', () => {
  const apps = [A, B]
  it.each([
    ['alpha', 'title'], ['first sub', 'subtitle'], ['sheep', 'description'],
    ['offline', 'features'], ['fitn', 'tags'], ['react + vite', 'tech'],
  ])('matches %s in %s', (q) => {
    expect(filterApps(apps, { query: q })).toEqual([A])
  })
  it('is case- and whitespace-insensitive', () => {
    expect(filterApps(apps, { query: '  SHEEP ' })).toEqual([A])
  })
  it('narrows by tag, and by tag plus query', () => {
    expect(filterApps(apps, { tag: 'music' })).toEqual([B])
    expect(filterApps(apps, { tag: 'music', query: 'sheep' })).toEqual([])
  })
  it('returns everything with no filter', () => {
    expect(filterApps(apps)).toEqual(apps)
  })
})

describe('tag row', () => {
  it('follows the taxonomy order and keeps only tags in use', () => {
    expect(filterRowTags([B, A], { music: '', yoga: '', fitness: '', react: '' }))
      .toEqual(['music', 'fitness', 'react'])
    expect(filterRowTags(APPS, TAGS)).toEqual(Object.keys(TAGS))
  })
  it('keeps a hidden active tag visible while collapsed', () => {
    const all = ['a', 'b', 'c', 'd']
    expect(visibleRowTags(all, { expanded: false, activeTag: '', count: 2 })).toEqual(['a', 'b'])
    expect(visibleRowTags(all, { expanded: false, activeTag: 'd', count: 2 })).toEqual(['a', 'b', 'd'])
    expect(visibleRowTags(all, { expanded: false, activeTag: 'b', count: 2 })).toEqual(['a', 'b'])
    expect(visibleRowTags(all, { expanded: false, activeTag: 'zzz', count: 2 })).toEqual(['a', 'b'])
    expect(visibleRowTags(all, { expanded: true, activeTag: '', count: 2 })).toEqual(all)
  })
})

describe('URL state', () => {
  it('round-trips query and tag', () => {
    const qs = filterStateToSearch({ query: ' night & day ', tag: 'p&l' })
    expect(readFilterState(qs)).toEqual({ query: 'night & day', tag: 'p&l' })
  })
  it('is empty when nothing is filtered', () => {
    expect(filterStateToSearch({ query: '  ', tag: '' })).toBe('')
    expect(readFilterState('')).toEqual({ query: '', tag: '' })
  })
})

describe('dates', () => {
  it('parses registry months', () => {
    expect(parseDeployed('Nov 2026')).toEqual({ y: 2026, m: 10 })
    expect(parseDeployed('September 2025')).toEqual({ y: 2025, m: 8 })
    expect(parseDeployed('soon')).toBeNull()
    expect(parseDeployed(undefined)).toBeNull()
  })
  it('finds the newest deployed month', () => {
    expect(latestDeployedDate([B, A, { deployed: 'bad' }])).toEqual({ y: 2026, m: 2 })
    expect(latestDeployedDate([])).toBeNull()
  })
})

describe('renderCard', () => {
  it('escapes every registry value', () => {
    const evil = { ...A, title: '<img src=x onerror=1>', description: '"><script>', tags: ['a"b'], features: ['<i>'] }
    const html = renderCard(evil)
    expect(html).not.toContain('<img')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<i>')
    expect(html).toContain('data-tag="a&quot;b"')
  })

  it('marks the latest app and the active tag', () => {
    const html = renderCard(A, { isLatest: true, activeTag: 'fitness', tagRules: { fitness: 'Body "work"' } })
    expect(html).toContain('class="card is-latest"')
    expect(html).toContain('meta-latest')
    expect(html).toContain('class="card-tag is-active" data-tag="fitness" aria-pressed="true" title="Body &quot;work&quot;"')
    expect(html).toContain('class="card-tag" data-tag="react" aria-pressed="false">')
  })

  it('shows version, guide and legacy only when present', () => {
    const a = renderCard(A)
    expect(a).toContain('<span class="meta-mono">v2</span>')
    expect(a).not.toContain('card-guide')
    expect(a).not.toContain('>legacy<')
    const b = renderCard({ ...B, guide: 'beta-guide.html' })
    expect(b).toContain('href="/beta-guide.html"')
    expect(b).toContain('>legacy<')
    expect(b).not.toContain('meta-mono')
    expect(b).not.toContain('card-details') // no features
    expect(b).not.toContain('card-subtitle') // empty subtitle
  })

  it('links Launch and QR to the app file', () => {
    const html = renderCard(A)
    expect(html).toContain('class="btn-launch" href="/alpha.html" target="_blank" rel="noopener"')
    expect(html).toContain('class="btn-qr" data-file="alpha.html"')
    expect(html).toContain('aria-labelledby="app-alpha-html"')
    expect(html).toContain('id="app-alpha-html"')
  })

  it('renders every registry app with a unique heading id', () => {
    const ids = APPS.map((app, i) => {
      const html = renderCard(app, { isLatest: i === 0, tagRules: TAGS })
      expect(html).toContain(`href="/${app.file}"`)
      return html.match(/id="([^"]+)"/)[1]
    })
    expect(new Set(ids).size).toBe(APPS.length)
  })
})
