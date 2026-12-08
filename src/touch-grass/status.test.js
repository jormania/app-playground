import { describe, it, expect } from 'vitest'
import { callStatus, reminderStatus, locationStatus, maskKey, looksLikeAnthropicKey } from './status.js'

describe('callStatus — the switch never looks active when the browser refuses', () => {
  it('denied reads off and warns, even though the preference is on', () => {
    const s = callStatus(true, 'denied')
    expect(s.effective).toBe(false)
    expect(s.tone).toBe('warn')
    expect(s.text).toMatch(/blocking/)
  })
  it('unsupported (iOS Safari outside a home-screen install) reads off', () => {
    expect(callStatus(true, 'unsupported').effective).toBe(false)
    expect(callStatus(true, 'unsupported').text).toMatch(/Home Screen/)
  })
  it('on but not yet asked offers the ask', () => {
    const s = callStatus(true, 'default')
    expect(s.effective).toBe(true)
    expect(s.canAsk).toBe(true)
  })
  it('on and granted is plainly on', () => {
    expect(callStatus(true, 'granted')).toMatchObject({ effective: true, tone: 'ok', canAsk: false })
  })
  it('off is off whatever the permission', () => {
    for (const p of ['granted', 'default', 'denied']) expect(callStatus(false, p).effective).toBe(false)
  })
})

describe('reminderStatus', () => {
  it('mirrors the permission like the calls', () => {
    expect(reminderStatus(true, 'denied').effective).toBe(false)
    expect(reminderStatus(true, 'granted').effective).toBe(true)
    expect(reminderStatus(false, 'granted').effective).toBe(false)
    expect(reminderStatus(true, 'default').text).toMatch(/next head outside/)
  })
})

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

describe('the key', () => {
  it('masks all but a recognisable head and tail', () => {
    expect(maskKey('sk-ant-api03-abcdefghijklmnopqrstuvwxyz-9f2c')).toBe('sk-ant-…9f2c')
    expect(maskKey('')).toBe('')
    expect(maskKey('short')).toBe('•••••')
  })
  it('recognises the shape of an Anthropic key', () => {
    expect(looksLikeAnthropicKey('sk-ant-api03-' + 'a'.repeat(40))).toBe(true)
    expect(looksLikeAnthropicKey('sk-proj-123')).toBe(false)
  })
})
