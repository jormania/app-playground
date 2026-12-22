// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addedSince, BY_HAND, currentRun, endRun, getLink, looksLikeTask, RUN_MINUTES, setLink, startRun } from './run.js'

beforeEach(() => localStorage.clear())
const answer = (status, body) => vi.fn(async () => ({ ok: status < 400, status, json: async () => body }))

describe('the Check button', () => {
  it('knows a Fire URL from anything else pasted', () => {
    for (const good of ['trig_01Abc234', 'https://api.anthropic.com/v1/claude_code/routines/trig_01Abc234/fire']) expect(looksLikeTask(good)).toBe(true)
    for (const bad of ['', null, 'sk-ant-123', 'https://claude.ai/code/routines', 'https://evil.example/?x=trig_1']) expect(looksLikeTask(bad)).toBe(false)
  })
  it('keeps the link on this device, whole or not at all', () => {
    setLink({ task: ' trig_01Abc234 ', token: ' t ' })
    expect(getLink()).toEqual({ task: 'trig_01Abc234', token: 't' })
    setLink({ task: 'trig_01Abc234', token: '' })
    expect(getLink()).toBeNull()
  })
  it('starts the task with the token in a header, never in the body or the address', async () => {
    const fetchImpl = answer(200, { session: 'https://claude.ai/code/session_1' })
    const run = await startRun({ task: 'trig_01Abc234', token: 'secret' }, fetchImpl)
    const [url, init] = fetchImpl.mock.calls[0]
    expect(init.headers['x-routine-token']).toBe('secret')
    expect(url + init.body).not.toContain('secret')
    expect(currentRun()).toEqual(run)
    expect(run.session).toMatch(/session_1/)
  })
  it('a refusal says why and leaves no run behind', async () => {
    await expect(startRun({ task: 'trig_01Abc234', token: 'x' }, answer(400, { message: 'This task is paused.' }))).rejects.toThrow('This task is paused.')
    expect(currentRun()).toBeNull()
  })
  it('a run is over after its time, or when ended', async () => {
    await startRun({ task: 'trig_01Abc234', token: 'x' }, answer(200, {}))
    expect(currentRun(Date.now() + RUN_MINUTES * 60_000)).toBeNull()
    endRun()
    expect(currentRun()).toBeNull()
  })
  it('counts only the rows that came in after it began', () => {
    const at = Date.parse('2026-12-22T20:00:00Z')
    expect(addedSince([{ addedAt: '2026-12-22T19:59:00Z' }, { addedAt: '2026-12-22T20:05:00Z' }, {}], at)).toBe(1)
  })
  it('by hand, Claude opens with the command written', () => {
    expect(decodeURIComponent(BY_HAND)).toBe('https://claude.ai/new?q=/recommend in Bucharest')
  })
})
