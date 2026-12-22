// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { cleanup, render, screen } from '@testing-library/react'
import { ApiSpend } from './ApiSpend'
import { createUsageLedger } from './apiUsage'
import { MODEL_HAIKU, MODEL_SONNET, PRICES } from './models.js'

const ledger = createUsageLedger({ app: 'demo', key: 'demo:usage', since: '2026-12-22', categories: [{ label: 'Finds', ops: ['find'] }] })
beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('ApiSpend', () => {
  it('shows nothing without a key or a request', () => {
    const { container } = render(<ApiSpend ledger={ledger} hasKey={false} />)
    expect(container.innerHTML).toBe('')
  })

  it('says what this month cost, what for, on which model, and what came before', () => {
    const million = { input_tokens: 1_000_000 }
    ledger.recordUsage(MODEL_SONNET, million, new Date(), 'find')
    ledger.recordUsage(MODEL_HAIKU, million, new Date())
    ledger.recordUsage(MODEL_HAIKU, million, new Date(2025, 4, 10), 'find')
    render(<ApiSpend ledger={ledger} hasKey={false} />)
    const text = screen.getByRole('region', { name: 'What it has cost' }).textContent!
    expect(text).toContain('About $2.10 this month')
    expect(text).toContain('Finds 1 requestabout $2.00')
    expect(text).toContain('Not sorted 1 request')
    expect(text).toContain('Sonnet 5.5')
    expect(text).toContain('May 2025')
    expect(text).toContain('Counted on this device from 22 December 2026')
  })

  it('counts a key test from its reply, and survives one with no body', async () => {
    await ledger.recordReply(MODEL_HAIKU, new Response('{"usage":{"input_tokens":8}}'), 'ping')
    await ledger.recordReply(MODEL_HAIKU, new Response(''), 'ping')
    expect(ledger.usageSummary().requests).toBe(1)
  })
})

describe('the static Touch Grass pages', () => {
  // They can't import models.js, so they carry the price; this keeps the two alike.
  it.each(['touch-grass', 'touch-grass-vio', 'touch-grass-nora'])('%s prices its Sonnet calls as models.js does', (page) => {
    const html = readFileSync(`public/${page}.html`, 'utf8')
    expect(html).toContain(MODEL_SONNET)
    const p = PRICES[MODEL_SONNET]
    expect(html).toContain(`PRICE={input:${p.input},output:${p.output}}`)
  })
})

describe('every app that calls Claude', () => {
  const read = (dir: string): string =>
    readdirSync(dir, { withFileTypes: true })
      .map((e) => (e.isDirectory() ? read(`${dir}/${e.name}`) : /\.(jsx?|tsx?)$/.test(e.name) && !/\.test\./.test(e.name) ? readFileSync(`${dir}/${e.name}`, 'utf8') : ''))
      .join('\n')
  const callers = readdirSync('src', { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== 'shared' && /requestAnthropic\(|ANTHROPIC_ENDPOINT,|api\.anthropic\.com\/v1\/messages/.test(read(`src/${e.name}`)))
    .map((e) => e.name)

  it('is found', () => expect(callers).toContain('daily-stoic'))
  it.each(callers)('%s shows what it has cost', (app) => {
    const code = read(`src/${app}`)
    expect(code).toContain('<ClaudePanel ') // the key and its cost, together
    expect(code).toMatch(/recordUsage\(/)
  })
})
