// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { CHROME, SIDE_CHROME, applyDusk } from './theme'

describe('the listening view', () => {
  beforeEach(() => {
    const root = document.documentElement
    delete root.dataset.listening
    delete root.dataset.line
    root.dataset.theme = 'light'
    document.head.innerHTML = '<meta name="theme-color" content="">'
  })
  const chrome = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content')

  it('takes the main hall’s night, even by day, and gives the day back on leaving', () => {
    const leave = applyDusk()
    expect(document.documentElement.dataset.listening).toBe('on')
    expect(chrome()).toBe(CHROME.dark)
    leave()
    expect(document.documentElement.dataset.listening).toBeUndefined()
    expect(chrome()).toBe(CHROME.light)
  })

  it('takes the side room’s night in the side room', () => {
    document.documentElement.dataset.line = 'side'
    const leave = applyDusk()
    expect(chrome()).toBe(SIDE_CHROME.dark)
    leave()
    expect(chrome()).toBe(SIDE_CHROME.light)
  })
})
