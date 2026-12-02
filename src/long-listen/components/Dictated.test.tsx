// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { useState } from 'react'
import { Dictated } from './Dictated'

/** A stand-in for the browser's speech recognition: each one made is kept, to be spoken into. */
class FakeRecognition {
  static made: FakeRecognition[] = []
  lang = ''
  continuous = false
  interimResults = false
  onresult: ((e: unknown) => void) | null = null
  onend: (() => void) | null = null
  onerror: ((e: { error?: string }) => void) | null = null
  running = false
  constructor() { FakeRecognition.made.push(this) }
  start() { this.running = true }
  stop() { this.running = false; this.onend?.() }
  say(text: string) { this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: true })] }) }
}

function Box({ id, start = '', disabled = false }: { id: string; start?: string; disabled?: boolean }) {
  const [v, setV] = useState(start)
  return (
    <Dictated value={v} onChange={setV} max={40} disabled={disabled} label={`Speak ${id}`}>
      <textarea id={id} value={v} onChange={(e) => setV(e.target.value)} />
    </Dictated>
  )
}

const g = globalThis as unknown as { SpeechRecognition?: unknown }
beforeEach(() => { FakeRecognition.made = []; g.SpeechRecognition = FakeRecognition })
afterEach(() => { cleanup(); delete g.SpeechRecognition })

describe('speaking into any text box (December 2026)', () => {
  it('adds what is said after what is typed, kept to the box’s length', () => {
    const r = render(<Box id="a" start="The horns" />)
    fireEvent.click(r.getByRole('button', { name: 'Speak a' }))
    expect(r.getByRole('button', { name: 'Stop speaking' }).getAttribute('aria-pressed')).toBe('true')
    act(() => FakeRecognition.made[0].say('the build-up'))
    expect((r.container.querySelector('#a') as HTMLTextAreaElement).value).toBe('The horns, the build-up')
    act(() => FakeRecognition.made[0].say('and then the long quiet close of the whole thing'))
    expect((r.container.querySelector('#a') as HTMLTextAreaElement).value).toHaveLength(40)
  })

  it('one microphone at a time: a second box’s ends the first, and the first hears nothing more', () => {
    const r = render(<><Box id="a" /><Box id="b" /></>)
    fireEvent.click(r.getByRole('button', { name: 'Speak a' }))
    fireEvent.click(r.getByRole('button', { name: 'Speak b' }))
    expect(FakeRecognition.made[0].running).toBe(false)
    expect(FakeRecognition.made[1].running).toBe(true)
    act(() => FakeRecognition.made[0].say('stray'))
    expect((r.container.querySelector('#a') as HTMLTextAreaElement).value).toBe('')
  })

  it('stops when the box is disabled (a request on its way)', () => {
    const r = render(<Box id="a" />)
    fireEvent.click(r.getByRole('button', { name: 'Speak a' }))
    r.rerender(<Box id="a" disabled />)
    expect(FakeRecognition.made[0].running).toBe(false)
  })

  it('shows no microphone where the browser cannot hear', () => {
    delete g.SpeechRecognition
    const r = render(<Box id="a" />)
    expect(r.queryByRole('button')).toBeNull()
  })
})
