import { describe, it, expect } from 'vitest'
import { isNotNow, describeError } from './errors.js'

describe('isNotNow', () => {
  it('waits on network failures, 429 and 5xx', () => {
    expect(isNotNow(new TypeError('Failed to fetch'))).toBe(true)
    expect(isNotNow({ status: 429 })).toBe(true)
    expect(isNotNow({ status: 503 })).toBe(true)
  })
  it('gives up on a refusal', () => {
    for (const status of [400, 401, 403, 404, 409]) expect(isNotNow({ status })).toBe(false)
  })
})

describe('describeError', () => {
  it('names what to do for the common refusals', () => {
    expect(describeError({ status: 401 })).toMatch(/token/)
    expect(describeError({ status: 403 })).toMatch(/Connections/)
    expect(describeError({ status: 404 })).toMatch(/can’t find/)
    expect(describeError({ status: 400, message: 'Day is not a date' })).toBe('Day is not a date')
  })
})

describe('isNotNow: bugs are not offline', () => {
  it('treats a tagged transport failure as not-now and a plain code error as refused', () => {
    expect(isNotNow(Object.assign(new Error('socket hang up'), { network: true }))).toBe(true)
    expect(isNotNow(new TypeError("Cannot read properties of undefined (reading 'title')"))).toBe(false)
    expect(isNotNow(new Error('nope'))).toBe(false)
  })
})
