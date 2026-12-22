import { readFileSync, existsSync } from 'node:fs'
import { globSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Every app's Settings ends the same way: its guide, and the way back to the Cabinet.
const users = globSync('src/**/*.{jsx,tsx}').filter((f) => !f.includes('.test.') && /<AppLinks\b/.test(readFileSync(f, 'utf8')))
const APPS = ['click-deck', 'daily-stoic', 'fit-check', 'inflow', 'journal', 'keypath', 'law-of-the-day', 'lexi5', 'long-listen', 'loom', 'marquee', 'mat-days', 'radar-b', 'silva', 'sol-odyssey', 'tempo', 'touch-grass', 'wanderlist', 'where-it-went', 'yoru']

describe('the last row of Settings', () => {
  it.each(APPS)('%s has it, once', (app) => {
    expect(users.filter((f) => f.startsWith(`src/${app}/`))).toHaveLength(1)
  })
  it('points at guides that exist', () => {
    for (const f of users) {
      for (const [, guide] of readFileSync(f, 'utf8').matchAll(/<AppLinks[^>]*guide="(\/[^"]+)"/g)) expect(existsSync(`public${guide}`), `${f}: ${guide}`).toBe(true)
    }
  })
})
