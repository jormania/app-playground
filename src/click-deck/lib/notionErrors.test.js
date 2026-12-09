import { describe, it, expect, afterEach, vi } from 'vitest'
import { classifyNotionError, describeNotionError, isTransientNotionError } from './notionErrors'

const withStatus = (status, code, message = 'x') => Object.assign(new Error(message), { status, code })

describe('classifyNotionError', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('tells a revoked token, an unshared database and a rate limit apart', () => {
    expect(classifyNotionError(withStatus(401, 'unauthorized'))).toBe('auth')
    expect(classifyNotionError(withStatus(404, 'object_not_found'))).toBe('not_found')
    expect(classifyNotionError(withStatus(429, 'rate_limited'))).toBe('rate_limited')
    expect(classifyNotionError(withStatus(400, 'validation_error'))).toBe('validation')
    expect(classifyNotionError(withStatus(503, 'service_unavailable'))).toBe('server')
  })

  it('reads a network failure as network, not as a token problem', () => {
    vi.stubGlobal('navigator', { onLine: true })
    const err = Object.assign(new Error('Failed to fetch'), { network: true })
    expect(classifyNotionError(err)).toBe('network')
    expect(describeNotionError(err)).not.toMatch(/Settings/)
  })

  it('reports offline when the browser says so', () => {
    vi.stubGlobal('navigator', { onLine: false })
    expect(classifyNotionError(new Error('Failed to fetch'))).toBe('offline')
  })

  it('falls back to the raw message when there is no evidence to classify', () => {
    vi.stubGlobal('navigator', { onLine: true })
    expect(describeNotionError(new Error('Invalid token'))).toBe('Invalid token')
  })

  it('keeps Notion\'s own detail on validation errors, which name the property', () => {
    const msg = describeNotionError(withStatus(400, 'validation_error', 'Tags is not a property that exists.'))
    expect(msg).toMatch(/property/)
    expect(msg).toMatch(/Tags is not a property that exists/)
  })

  it('marks only retryable kinds as transient', () => {
    expect(isTransientNotionError(withStatus(429, 'rate_limited'))).toBe(true)
    expect(isTransientNotionError(withStatus(502))).toBe(true)
    expect(isTransientNotionError(withStatus(401, 'unauthorized'))).toBe(false)
    expect(isTransientNotionError(withStatus(404, 'object_not_found'))).toBe(false)
  })
})
