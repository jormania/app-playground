import { existsSync, globSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Every app with a guide opens it from its own screen, by an icon or a menu line: not only from a
// first-visit card, which goes away, nor from the Notion panel, which hides its link once connected.
// The file named here is where that way in lives; moving it means changing this list.
const WAY_IN = {
  'click-deck': ['App.jsx', '/click-deck-guide.html'],
  'daily-stoic': ['App.tsx', '/daily-stoic-guide.html'],
  'fit-check': ['components/Settings.tsx', '/fit-check-guide.html'],
  inflow: ['App.tsx', '#/manual'],
  journal: ['MenuBar.jsx', '/journal-of-delights-guide.html'],
  keypath: ['app/screens/Home.tsx', 'GUIDE_URL'],
  'law-of-the-day': ['App.jsx', '/law-of-the-day-guide.html'],
  lexi5: ['components/HowToPlay.jsx', '/lexi5-guide.html'],
  'long-listen': ['App.tsx', 'GUIDE_URL'],
  loom: ['components/Toolbar.jsx', '/loom-guide.html'],
  marquee: ['App.jsx', '/marquee-guide.html'],
  'radar-b': ['App.jsx', '/radar-b-guide.html'],
  silva: ['App.tsx', '/silva-guide.html'],
  'sol-odyssey': ['App.tsx', '/sol-odyssey-guide.html'],
  tempo: ['components/ModePicker.jsx', '/tempo-guide.html'],
  'touch-grass': ['App.jsx', '/touch-grass-react-guide.html'],
  wanderlist: ['MenuBar.jsx', '/wanderlist-guide.html'],
  'where-it-went': ['components/Settings.jsx', 'GuideLink href="/where-it-went-guide.html"'],
  yoru: ['components/Settings.jsx', 'GuideLink href="/yoru-guide.html"'],
}

describe('the way to each guide', () => {
  it.each(Object.entries(WAY_IN))('%s has one', (app, [file, link]) => {
    expect(readFileSync(`src/${app}/${file}`, 'utf8')).toContain(link)
  })
  it('covers every guide there is', () => {
    const listed = Object.values(WAY_IN).map(([, link]) => link.match(/\/[\w-]+-guide\.html/)?.[0]).filter(Boolean).sort()
    expect(globSync('public/*-guide.html').map((f) => f.replace('public', '')).sort()).toEqual(listed)
    for (const g of listed) expect(existsSync(`public${g}`)).toBe(true)
  })
})
