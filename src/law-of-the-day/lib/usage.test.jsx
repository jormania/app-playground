// @vitest-environment happy-dom
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import laws from '../data/laws.json'
import { MODEL_HAIKU } from '../../shared/models.js'
import { ApiSpend } from '../../shared/ApiSpend'
import { generateFresh, testKey } from './generate'
import { usage as ledger } from './usage'

const { recordUsage, usageSummary } = ledger

const law = laws[0]
const good = {
  scenarioText: 'A junior analyst rewrites the director’s keynote overnight and tells the whole floor it was mostly her work.',
  explanationText: 'Making a superior look small invites resentment; the law warns against it. Let those above you feel clever.',
}
const usage = { input_tokens: 1000, output_tokens: 1000 } // $0.0006 on Haiku at list prices
const reply = (value, stop_reason = 'end_turn') =>
  new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(value) }], stop_reason, usage }), { status: 200 })

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('what the scenarios have cost', () => {
  it('counts every draft that was paid for, the rejected one too', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(reply({ ...good, explanationText: 'Short.' })).mockResolvedValueOnce(reply(good))
    expect(await generateFresh('sk-ant-x', law, laws, { fetchImpl })).toBeTruthy()
    const month = usageSummary()
    expect(month.byCategory).toEqual([{ label: 'Daily scenarios', requests: 2, dollars: expect.closeTo(0.0012, 6) }])
  })

  it('counts a refusal, but not a request Anthropic turned away', async () => {
    await generateFresh('sk-ant-x', law, laws, { fetchImpl: vi.fn().mockResolvedValue(reply(good, 'refusal')) })
    await generateFresh('sk-ant-x', law, laws, { fetchImpl: vi.fn().mockResolvedValue(new Response('{}', { status: 401 })) })
    expect(usageSummary().requests).toBe(1)
  })

  it('files a key test apart from the scenarios', async () => {
    expect(await testKey('sk-ant-x', { fetchImpl: vi.fn().mockResolvedValue(reply('ready')) })).toBe('ok')
    expect(usageSummary().byCategory[0].label).toBe('Key tests')
  })
})

describe('Settings → What it has cost', () => {
  it('says when there is nothing yet', () => {
    render(<ApiSpend ledger={ledger} hasKey />)
    expect(screen.getByText('Nothing spent this month.')).toBeTruthy()
    expect(screen.queryByText('Earlier months')).toBeNull()
  })

  it('shows this month by what it was for, and earlier months with a total', () => {
    const million = { input_tokens: 20_000_000 } // $2
    recordUsage(MODEL_HAIKU, million, new Date(), 'scenario')
    recordUsage(MODEL_HAIKU, million, new Date(2025, 4, 10), 'scenario')
    render(<ApiSpend ledger={ledger} hasKey />)
    expect(screen.getByText(/Daily scenarios/)).toBeTruthy()
    expect(screen.getByText(/May 2025/)).toBeTruthy()
    expect(screen.getByText('about $4.00')).toBeTruthy()
  })
})
