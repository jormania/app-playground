// @vitest-environment jsdom
// One descriptor per app (`joins` in apps-registry.js), and everything shared held to it. A new app
// that isn't in the one backup, the one theme or Spending fails here, with its name.
import { existsSync, globSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { APPS } from './apps-registry.js'
import { PARTS } from './cabinet/lib/allBackups'
import { THEMED } from './cabinet/lib/appThemes'
import { LEDGERS } from './cabinet/lib/ledgers'

const apps = APPS.filter((a) => a.kind === 'react-vite')
const where = (test) => apps.filter(test).map((a) => a.src).sort()
const code = Object.fromEntries(apps.map(({ src }) => [src,
  globSync(`src/${src}/**/*.{jsx,tsx}`).filter((f) => !f.includes('.test.')).map((f) => readFileSync(f, 'utf8')).join('\n')]))
const using = (panel) => where((a) => code[a.src].includes(`<${panel}`))

describe('what each app joins', () => {
  it('is said by every app, for every folder with an entry of its own', () => {
    const folders = globSync('src/*/main.{jsx,tsx}').map((f) => f.split('/')[1]).filter((f) => !['cabinet', 'ds'].includes(f)).sort()
    expect(where(() => true)).toEqual(folders)
    for (const { title, joins } of apps) {
      expect(Object.keys(joins ?? {}).sort(), title).toEqual(['claude', 'data', 'guide', 'reminders', 'theme'])
      expect(joins.data.every((d) => d === 'notion' || d === 'device'), title).toBe(true)
    }
  })

  it('is what the app’s own Settings offer', () => {
    // An app that works from the device and keeps a copy in Notion shows NotionCopyPanel, which draws the same panel.
    expect([...using('NotionPanel'), ...using('NotionCopyPanel')].sort()).toEqual(where((a) => a.joins.data.includes('notion')))
    expect(using('BackupPanel')).toEqual(where((a) => a.joins.data.includes('device')))
    expect(using('ClaudePanel')).toEqual(where((a) => a.joins.claude))
    expect(using('ReminderPanel')).toEqual(where((a) => a.joins.reminders === true))
    expect(where((a) => a.joins.reminders === 'email')).toEqual(['wanderlist'])
  })

  it('agrees with its tags', () => {
    // A copy kept in Notion (NotionCopyPanel) isn't what an app is for, so it brings no tag.
    expect(where((a) => a.tags.includes('notion'))).toEqual(using('NotionPanel'))
    for (const a of apps.filter((x) => x.tags.includes('ai'))) expect(a.joins.claude, a.title).toBe(true)
  })
})

describe('the Cabinet has them all', () => {
  it('in the one backup: every app that keeps its data here, by its own name', () => {
    // The Cabinet itself, Spending and The Long Listen's second room are parts, not apps.
    const parts = PARTS.filter((p) => !['cabinet', 'spending', 'long-listen-side', 'long-listen-back'].includes(p.id))
    expect(parts.map((p) => p.id).sort()).toEqual(where((a) => a.joins.data.includes('device')))
    for (const p of parts) expect(p.title).toBe(apps.find((a) => a.src === p.id).title)
  })

  it('in the one theme: every app with light and dark', () => {
    expect(THEMED.map((t) => t.title).sort()).toEqual(apps.filter((a) => a.joins.theme).map((a) => a.title).sort())
  })

  it('in Spending: every app that asks Claude', () => {
    // A ledger is named after its page; the two static Touch Grass pages have one each.
    const pages = LEDGERS.map((l) => l.app).filter((a) => a.endsWith('-react')).sort()
    expect(pages).toEqual(apps.filter((a) => a.joins.claude).map((a) => a.file.replace('.html', '')).sort())
  })
})

// Every app with a guide opens it from its own screen, by an icon or a menu line: not only from a
// first-visit card, which goes away, nor from the Notion panel, which hides its link once connected.
describe('the way to each guide', () => {
  const guided = apps.filter((a) => a.joins.guide)
  it.each(guided.map((a) => [a.title, a.src, ...a.joins.guide]))('%s has one', (_title, src, file, link) => {
    const text = readFileSync(`src/${src}/${file}`, 'utf8')
    // A settings screen names its guide in the Notion panel too, so there it has to be the way in itself.
    if (/Settings\.\w+$/.test(file)) expect(text).toMatch(new RegExp(`(<GuideLink|className="fc-guide-link")\\s+href="${link}"`))
    else expect(text).toContain(link)
  })
  it('covers every guide there is', () => {
    const listed = guided.map((a) => a.joins.guide[1]).filter((l) => l.endsWith('.html')).sort()
    expect(globSync('public/*-guide.html').map((f) => f.replace('public', '')).sort()).toEqual(listed)
    for (const g of listed) expect(existsSync(`public${g}`)).toBe(true)
  })
})
