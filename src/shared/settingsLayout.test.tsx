// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import ts from 'typescript'
import { SettingsLayout } from './SettingsLayout'

afterEach(cleanup)

const all = (connected?: boolean) => (
  <SettingsLayout connected={connected} erase={<i>erase</i>} backup={<i>backup</i>} claude={<i>claude</i>} notion={<i>notion</i>} reminders={<i>reminders</i>}>
    <i>own</i>
  </SettingsLayout>
)
const order = (root: HTMLElement) => [...root.children].map((x) => x.textContent)
const USUAL = ['own', 'reminders', 'notion', 'claude', 'backup', 'erase']

describe('SettingsLayout', () => {
  it('keeps one order, however it is written, and adds no element of its own', () => {
    expect(order(render(all()).container)).toEqual(USUAL)
    expect(order(render(all(true)).container)).toEqual(USUAL)
  })

  it('leads with Notion while it isn’t connected, and doesn’t move it as it connects', () => {
    const { container, rerender } = render(all(false))
    const leading = ['notion', 'own', 'reminders', 'claude', 'backup', 'erase']
    expect(order(container)).toEqual(leading)
    rerender(all(true))
    expect(order(container)).toEqual(leading)
  })
})

// ── Every settings screen uses it, with each shared panel in its own slot ─────────────────────

/** ReminderSettings is WhereItWent's own wrapper around the panel. */
const SLOT: Record<string, string> = { ReminderPanel: 'reminders', NotionPanel: 'notion', ClaudePanel: 'claude', BackupPanel: 'backup', ReminderSettings: 'reminders' }
const src = resolve(import.meta.dirname, '..')
const files = (readdirSync(src, { recursive: true }) as string[])
  .filter((f) => /\.[jt]sx$/.test(f) && !/\.test\./.test(f) && !/^(shared|ds|cabinet)\//.test(f))
  .map((f) => ({ f, text: readFileSync(join(src, f), 'utf8') }))
const nameOf = (n: ts.Node) => (ts.isJsxElement(n) ? n.openingElement.tagName : ts.isJsxSelfClosingElement(n) ? n.tagName : null)?.getText()

/** Which slot each shared panel is written in: a slot's name, 'own' for the children, or '' outside.
 *  A panel kept in a constant (`const notion = …`) or a component is '' and is judged by its use. */
function placed(text: string, f: string) {
  const found: { panel: string; slot: string }[] = []
  let layouts = 0
  const walk = (n: ts.Node, slot: string) => {
    const name = nameOf(n)
    if (name === 'SettingsLayout') {
      layouts += 1
      const open = ts.isJsxElement(n) ? n.openingElement : (n as ts.JsxSelfClosingElement)
      open.attributes.properties.forEach((p) => walk(p, ts.isJsxAttribute(p) ? p.name.getText() : slot))
      if (ts.isJsxElement(n)) n.children.forEach((c) => walk(c, 'own'))
      return
    }
    if (name && SLOT[name]) found.push({ panel: name, slot })
    ts.forEachChild(n, (c) => walk(c, slot))
  }
  walk(ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, f.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.JSX), '')
  return { found, layouts }
}

const screens = files.filter(({ f, text }) => !f.endsWith('/ReminderSettings.jsx') && /<(Reminder|Notion|Claude|Backup)Panel\b/.test(text))

describe('every settings screen', () => {
  it('there are as many as there are apps with settings', () => {
    expect(screens.length).toBeGreaterThanOrEqual(20)
  })

  it.each(screens.map((s) => [s.f, s.text]))('%s', (f, text) => {
    const { found, layouts } = placed(text, f)
    expect(layouts, 'a shared settings panel belongs in <SettingsLayout>').toBe(1)
    for (const { panel, slot } of found) if (slot) expect(`${panel} in ${slot}`).toBe(`${panel} in ${SLOT[panel]}`)
  })
})
