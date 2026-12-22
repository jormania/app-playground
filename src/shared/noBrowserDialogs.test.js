import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'

// "Are you sure?" is asked in each app's own dialog (useConfirm.ts), never the browser's
// plain box (the owner, 2026-12-22).
const files = ['src', 'public'].flatMap((dir) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && /\.(jsx?|tsx?|html)$/.test(e.name) && !/\.(test|live)\./.test(e.name))
  .map((e) => `${e.parentPath}/${e.name}`))

describe('no browser dialogs', () => {
  it('nothing calls window.confirm, alert or prompt', () => {
    const found = files.filter((f) => {
      const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '')
      return /\bwindow\.(confirm|alert|prompt)\s*\(/.test(code) || /(?<![\w.$])(alert|confirm)\s*\(\s*['"`]/.test(code)
    })
    expect(files.length).toBeGreaterThan(300)
    expect(found).toEqual([])
  })
})
