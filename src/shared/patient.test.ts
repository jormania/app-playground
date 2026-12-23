import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { patientFetch, patientProxy } from './patient'

const reply = (status: number, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers })
const fetcher = vi.fn<typeof fetch>()

beforeEach(() => { vi.useFakeTimers(); fetcher.mockReset(); vi.stubGlobal('fetch', fetcher) })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('patientProxy', () => {
  it('waits and asks again when Notion says to slow down', async () => {
    fetcher.mockResolvedValueOnce(reply(429)).mockResolvedValueOnce(reply(429)).mockResolvedValueOnce(reply(200, { id: 'a' }))
    const answer = patientProxy('t', 'pages', 'POST')
    await vi.runAllTimersAsync()
    expect(await answer).toEqual({ id: 'a' })
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it('asks once when the answer is anything else', async () => {
    fetcher.mockResolvedValue(reply(401, { message: 'no' }))
    await expect(patientProxy('t', 'pages', 'POST')).rejects.toThrow('no')
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('gives up in the end, with Notion’s own words', async () => {
    fetcher.mockImplementation(async () => reply(429, { message: 'slow down' }))
    const answer = expect(patientProxy('t', 'pages', 'POST')).rejects.toMatchObject({ message: 'slow down', status: 429 })
    await vi.runAllTimersAsync()
    await answer
    expect(fetcher).toHaveBeenCalledTimes(4)
  })
})

describe('patientFetch', () => {
  it('waits as long as it was told to', async () => {
    fetcher.mockResolvedValueOnce(reply(429, {}, { 'retry-after': '20' })).mockResolvedValueOnce(reply(200))
    const answer = patientFetch('/api/notion', {})
    await vi.advanceTimersByTimeAsync(19_000)
    expect(fetcher).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1_000)
    expect((await answer).status).toBe(200)
  })

  it('hands back the last refusal, and never swallows a dropped connection', async () => {
    fetcher.mockImplementation(async () => reply(429))
    const answer = patientFetch('/api/notion', {})
    await vi.runAllTimersAsync()
    expect((await answer).status).toBe(429)
    await expect(patientFetch('/api/notion', {}, () => Promise.reject(new Error('offline')))).rejects.toThrow('offline')
  })
})
