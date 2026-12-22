import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { mirrored, refresh } from './refresh-skill-mirror.mjs'

const REPO = join(import.meta.dirname, '..')
const url = 'https://cdn.jsdelivr.net/gh/jormania/app-playground@main/.claude/skills/x/SKILL.md'
const res = (body, ok = true) => ({ ok, status: ok ? 200 : 503, text: async () => body })
const quiet = { pause: 0, log: () => {} }

describe('the skills Claude reads from the mirror', () => {
  it('are the ones the pointers name, and each is there', () => {
    const list = mirrored()
    expect(list.map((m) => m.path)).toContain('.claude/skills/recommend-in-bucharest/SKILL.md')
    for (const { path } of list) expect(existsSync(join(REPO, path)), path).toBe(true)
  })
  it('the workflow runs when a skill changes on main', () => {
    const yml = readFileSync(join(REPO, '.github/workflows/refresh-skills.yml'), 'utf8')
    expect(yml).toMatch(/branches: \[main\]/)
    expect(yml).toContain("'.claude/skills/**'")
    expect(yml).toContain('scripts/refresh-skill-mirror.mjs')
  })
})

describe('refreshing one', () => {
  it('asks the mirror to drop its copy, then waits for the new text', async () => {
    const served = ['old', 'old', 'new']
    const fetchImpl = vi.fn(async (u) => (u.includes('//purge.') ? res('{}') : res(served.shift())))
    expect(await refresh({ url, text: 'new', fetchImpl, ...quiet })).toBe(true)
    expect(fetchImpl.mock.calls[0][0]).toBe(url.replace('cdn.', 'purge.'))
    expect(served).toEqual([])
  })
  it('gives up saying so when the old text stays, or the mirror doesn’t answer', async () => {
    expect(await refresh({ url, text: 'new', fetchImpl: async () => res('old'), tries: 5, ...quiet })).toBe(false)
    expect(await refresh({ url, text: 'new', fetchImpl: async () => { throw new Error('down') }, tries: 2, ...quiet })).toBe(false)
    expect(await refresh({ url, text: 'new', fetchImpl: async () => res('new', false), tries: 2, ...quiet })).toBe(false)
  })
})
