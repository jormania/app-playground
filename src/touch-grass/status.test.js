import { describe, it, expect } from 'vitest'
import { locationStatus } from './status.js'

describe('locationStatus', () => {
  it('says when the browser has blocked it, and what is used instead', () => {
    expect(locationStatus(true, 'denied', false).text).toMatch(/blocked.*seasonal sky/)
    expect(locationStatus(true, 'denied', true).text).toMatch(/last place/)
  })
  it('offers a retry only for a failed fix', () => {
    expect(locationStatus(true, 'unavailable', false).retry).toBe(true)
    expect(locationStatus(true, 'denied', false).retry).toBe(false)
  })
  it('off explains what is lost', () => {
    expect(locationStatus(false, 'ok', true).text).toMatch(/season/)
  })
})
