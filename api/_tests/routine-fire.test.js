import { afterEach, describe, expect, it, vi } from 'vitest'
import handler, { taskId } from '../routine-fire.js'

const URL = 'https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJK/fire'
const call = async (over = {}) => {
  const out = { status: 0, body: null }
  const res = { status(s) { out.status = s; return this }, json(b) { out.body = b }, setHeader() {} }
  await handler({ method: 'POST', headers: { 'x-routine-token': 'tok', 'x-forwarded-for': String(Math.random()) }, body: { task: URL }, ...over }, res)
  return out
}
afterEach(() => vi.unstubAllGlobals())

describe('routine-fire', () => {
  it('reads the Fire URL or the bare id, and nothing else', () => {
    expect(taskId(URL)).toBe('trig_01ABCDEFGHJK')
    expect(taskId(' trig_01ABCDEFGHJK ')).toBe('trig_01ABCDEFGHJK')
    for (const bad of ['', null, 'https://evil.test/trig_01ABCDEFGHJK/fire', 'trig_1/../../messages', 'https://api.anthropic.com/v1/messages']) expect(taskId(bad)).toBeNull()
  })
  it('starts that one task with the token it was sent, and gives back the run', async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ type: 'routine_fire', claude_code_session_url: 'https://claude.ai/code/s1' }) }))
    vi.stubGlobal('fetch', f)
    expect(await call()).toEqual({ status: 200, body: { session: 'https://claude.ai/code/s1' } })
    expect(f.mock.calls[0][0]).toBe(URL)
    expect(f.mock.calls[0][1].headers.Authorization).toBe('Bearer tok')
  })
  it('needs a token, a task, POST and this site', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f)
    expect((await call({ headers: {} })).status).toBe(401)
    expect((await call({ body: { task: 'https://evil.test' } })).status).toBe(400)
    expect((await call({ method: 'GET' })).status).toBe(405)
    expect((await call({ headers: { origin: 'https://evil.test', 'x-routine-token': 't' } })).status).toBe(403)
    expect(f).not.toHaveBeenCalled()
  })
  it('passes on what Claude said was wrong', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'The routine is paused.' } }) })))
    expect(await call()).toEqual({ status: 400, body: { message: 'The routine is paused.' } })
  })
})
