// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi, beforeAll, beforeEach } from 'vitest'
import { render, cleanup, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { Settings } from './Settings'
import { loadGuesses } from '../lib/gameState'

// Curation filters the model's output through isValidGuess, which reads the on-demand
// guess list — without it every candidate word is rejected.
beforeAll(async () => { await loadGuesses() })

// Mock the child components and external dependencies
vi.mock('../../ds', () => ({
  Modal: ({ children, open }) => (open ? <div data-testid="modal">{children}</div> : null),
  // Renders the `options` it is given (value as text, since the real labels are icons), so
  // a test can see what the theme picker offers and what its onChange receives.
  SegmentedControl: ({ value, onChange, options }) => (
    <select data-testid="segmented-control" value={value} onChange={e => onChange(e.target.value)}>
      {options.map(o => <option key={o.value} value={o.value}>{o.value}</option>)}
    </select>
  ),
  Button: ({ children, onClick, disabled }) => (
    <button data-testid="button" onClick={onClick} disabled={disabled}>{children}</button>
  ),
  // Passes the *event*, like the real SettingsToggle — the previous mock handed the
  // consumer a bare boolean, so `e.target.checked` in Settings would have thrown against
  // it. The tests only passed because none of them toggled anything.
  SettingsToggle: ({ label, hint, checked, onChange, disabled }) => (
    <div data-testid="settings-toggle">
      <label>
        {label}
        <input type="checkbox" checked={checked} onChange={onChange} disabled={disabled} />
      </label>
      <span>{hint}</span>
    </div>
  )
}))

// Mock window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
})

const localStorageMock = (() => {
  let store = {}
  return {
    getItem: (key) => store[key] || null,
    setItem: (key, value) => { store[key] = value.toString() },
    removeItem: (key) => { delete store[key] },
    clear: () => { store = {} }
  }
})()
vi.stubGlobal('localStorage', localStorageMock)

describe('Settings component', () => {
  const defaultConfig = {
    theme: 'system',
    dictionary: 'standard',
    difficulty: 'normal',
    smartKeyboard: true
  }

  const mockOnConfigChange = vi.fn()
  const mockOnDictionaryChange = vi.fn()
  const mockOnDifficultyChange = vi.fn()
  const mockOnResetStats = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    // Mock fetch for Anthropic API
    global.fetch = vi.fn()
  })

  afterEach(cleanup)

  it('disables the Custom dictionary option when no custom list is in localStorage', () => {
    render(
      <Settings
        open={true}
        onClose={() => {}}
        config={defaultConfig}
        onConfigChange={mockOnConfigChange}
        onDictionaryChange={mockOnDictionaryChange}
        onDifficultyChange={mockOnDifficultyChange}
        onResetStats={mockOnResetStats}
        openToCurate={false}
      />
    )

    const select = screen.getAllByRole('combobox')[0]
    const customOption = Array.from(select.options).find(opt => opt.value === 'custom')
    expect(customOption.disabled).toBe(true)
    expect(customOption.textContent).toContain('curate one below first')
  })

  describe('theme picker', () => {
    const renderWith = (theme, updateConfig) => render(
      <Settings
        open={true}
        onClose={() => {}}
        config={{ ...defaultConfig, theme }}
        updateConfig={updateConfig}
        onDictionaryChange={mockOnDictionaryChange}
        onResetStats={mockOnResetStats}
        openToCurate={false}
      />
    )

    it('offers system, light and dark, in that order', () => {
      renderWith(null, vi.fn())
      const values = Array.from(screen.getByTestId('segmented-control').options).map(o => o.value)
      expect(values).toEqual(['system', 'light', 'dark'])
    })

    it('shows System while the stored theme is null', () => {
      renderWith(null, vi.fn())
      expect(screen.getByTestId('segmented-control').value).toBe('system')
    })

    it.each([['light', 'light'], ['dark', 'dark']])('stores %s as the string %s', (pick, stored) => {
      const updateConfig = vi.fn()
      renderWith(null, updateConfig)
      fireEvent.change(screen.getByTestId('segmented-control'), { target: { value: pick } })
      expect(updateConfig).toHaveBeenCalledWith({ theme: stored })
    })

    it('stores null, not the string "system", so the app follows the OS', () => {
      const updateConfig = vi.fn()
      renderWith('dark', updateConfig)
      fireEvent.change(screen.getByTestId('segmented-control'), { target: { value: 'system' } })
      expect(updateConfig).toHaveBeenCalledWith({ theme: null })
    })
  })

  it('handles curation deduplication correctly', async () => {
    const mockOnToast = vi.fn()
    render(
      <Settings
        open={true}
        onClose={() => {}}
        config={defaultConfig}
        onConfigChange={mockOnConfigChange}
        onDictionaryChange={mockOnDictionaryChange}
        onDifficultyChange={mockOnDifficultyChange}
        onResetStats={mockOnResetStats}
        onToast={mockOnToast}
        openToCurate={false}
      />
    )
    
    // Setup mock fetch response with duplicates and invalid length words
    const mockApiResponse = {
      content: [
        {
          type: 'text',
          text: JSON.stringify(["APPLE", "APPLE", "BERRY", "ROBOT", "TOOOOLONG", "CAT"])
        }
      ]
    }
    
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockApiResponse
    })

    // Reveal curation UI first
    const curateTabButton = screen.getByText('AI Curation')
    fireEvent.click(curateTabButton)

    // Type API key and trigger curation
    const apiKeyInput = await screen.findByPlaceholderText('sk-ant-...')
    fireEvent.change(apiKeyInput, { target: { value: 'sk-ant-test-key' } })
    
    const curateButton = screen.getByText('Start Curation')
    fireEvent.click(curateButton)
    
    expect(curateButton.textContent).toBe('Curating\u2026')
    
    await waitFor(() => {
      // Second arg is the optional toast action — absent here because there was no
      // previous list to undo back to.
      expect(mockOnToast).toHaveBeenCalledWith(expect.stringContaining('Custom list curated'), undefined)
    })
    
    // Deduplication should result in only valid 5-letter words: APPLE, BERRY, ROBOT
    // Duplicates are removed, too long / too short are removed
    const storedDict = JSON.parse(localStorage.getItem('lexi5_custom_dict'))
    expect(storedDict.sort()).toEqual(['apple', 'berry', 'robot'])
    expect(storedDict.length).toBe(3)
  })

  it('lets the Word Count field go blank instead of snapping to 0 when cleared', () => {
    render(
      <Settings
        open={true}
        onClose={() => {}}
        config={defaultConfig}
        onConfigChange={mockOnConfigChange}
        onDictionaryChange={mockOnDictionaryChange}
        onDifficultyChange={mockOnDifficultyChange}
        onResetStats={mockOnResetStats}
        openToCurate={false}
      />
    )

    fireEvent.click(screen.getByText('AI Curation'))

    const wordCountInput = screen.getByLabelText('Word Count')
    // Number('') is 0 (a finite number), not NaN — a naive `Number.isFinite` guard would
    // let that slip through and snap the field to "0" the instant it's cleared, instead
    // of letting the player actually retype a fresh count.
    fireEvent.change(wordCountInput, { target: { value: '' } })
    expect(wordCountInput.value).toBe('')

    fireEvent.change(wordCountInput, { target: { value: '250' } })
    expect(wordCountInput.value).toBe('250')
  })

  it('reports a curation timeout distinctly from a user cancel', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    try {
      render(
        <Settings
          open={true}
          onClose={() => {}}
          config={defaultConfig}
          onDictionaryChange={mockOnDictionaryChange}
          resetStats={mockOnResetStats}
          onToast={vi.fn()}
        />
      )

      // A request that never settles, so only the 30s timeout can end it.
      global.fetch.mockImplementation((_url, opts) => new Promise((_resolve, reject) => {
        opts.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      }))

      fireEvent.click(screen.getByText('AI Curation'))
      fireEvent.change(screen.getByPlaceholderText('sk-ant-...'), { target: { value: 'sk-ant-test-key' } })
      fireEvent.click(screen.getByText('Start Curation'))

      await act(async () => { vi.advanceTimersByTime(30000) })

      expect(screen.getByText('Curation timed out after 30s. Please try again.')).toBeTruthy()
      expect(localStorage.getItem('lexi5_custom_dict')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('lets the player cancel a running curation without showing it as an error', async () => {
    const mockOnToast = vi.fn()
    render(
      <Settings
        open={true}
        onClose={() => {}}
        config={defaultConfig}
        onDictionaryChange={mockOnDictionaryChange}
        resetStats={mockOnResetStats}
        onToast={mockOnToast}
      />
    )

    global.fetch.mockImplementation((_url, opts) => new Promise((_resolve, reject) => {
      opts.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
    }))

    fireEvent.click(screen.getByText('AI Curation'))
    fireEvent.change(screen.getByPlaceholderText('sk-ant-...'), { target: { value: 'sk-ant-test-key' } })
    fireEvent.click(screen.getByText('Start Curation'))

    // The Cancel button only exists while a run is in flight — that reachable abort is
    // the point of the fix; the AbortController already existed.
    fireEvent.click(await screen.findByText('Cancel'))

    await waitFor(() => {
      expect(mockOnToast).toHaveBeenCalledWith('Curation cancelled.')
    })
    // A deliberate cancel is not an error state.
    expect(screen.queryByText(/timed out/i)).toBeNull()
    expect(localStorage.getItem('lexi5_custom_dict')).toBeNull()
  })

  // ---------------------------------------------------------------------------
  // The curation parse chain.
  //
  // These shapes were documented only by `scratch/test-curation.cjs` — a harness
  // that printed three scenarios to a console and asserted nothing, so it could
  // not fail. Pinned here for real, and the harness deleted.
  //
  // The harness was not a faithful copy of the app, which is the other reason not
  // to keep trusting it: it wrapped `JSON.parse` in a try/catch that fell back to
  // the regex sweep. Settings has never done that — see the malformed-array case
  // below, where a bracketed body that isn't valid JSON is an error rather than a
  // recovery.
  // ---------------------------------------------------------------------------

  const curateWith = async (rawText, onToast = vi.fn()) => {
    render(
      <Settings
        open={true}
        onClose={() => {}}
        config={defaultConfig}
        onConfigChange={mockOnConfigChange}
        onDictionaryChange={mockOnDictionaryChange}
        onDifficultyChange={mockOnDifficultyChange}
        onResetStats={mockOnResetStats}
        onToast={onToast}
        openToCurate={false}
      />
    )
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ content: [{ type: 'text', text: rawText }] })
    })
    fireEvent.click(screen.getByText('AI Curation'))
    fireEvent.change(await screen.findByPlaceholderText('sk-ant-...'), { target: { value: 'sk-ant-test-key' } })
    fireEvent.click(screen.getByText('Start Curation'))
    return onToast
  }

  const storedDict = () => JSON.parse(localStorage.getItem('lexi5_custom_dict') || 'null')

  it('reads the text block by type when a thinking block comes first', async () => {
    const onToast = vi.fn()
    render(
      <Settings
        open={true}
        onClose={() => {}}
        config={defaultConfig}
        onConfigChange={mockOnConfigChange}
        onDictionaryChange={mockOnDictionaryChange}
        onDifficultyChange={mockOnDifficultyChange}
        onResetStats={mockOnResetStats}
        onToast={onToast}
        openToCurate={false}
      />
    )
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '["alien", "orbit"]' }] })
    })
    fireEvent.click(screen.getByText('AI Curation'))
    fireEvent.change(await screen.findByPlaceholderText('sk-ant-...'), { target: { value: 'sk-ant-test-key' } })
    fireEvent.change(screen.getByDisplayValue('Claude Haiku (Fast)'), { target: { value: 'claude-sonnet-5-5' } })
    fireEvent.click(screen.getByText('Start Curation'))

    await waitFor(() => expect(onToast).toHaveBeenCalled())
    expect(storedDict().sort()).toEqual(['alien', 'orbit'])
    // Sonnet 5.5 400s on `disabled`; its no-thinking setting is `between_tools`.
    const body = JSON.parse(global.fetch.mock.calls.at(-1)[1].body)
    expect(body.model).toBe('claude-sonnet-5-5')
    expect(body.thinking).toEqual({ type: 'between_tools' })
  })

  it('sends the curation request to the proxy with the four Anthropic headers and an abort signal', async () => {
    await curateWith('["alien"]')
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url, opts] = global.fetch.mock.calls.at(-1)
    expect(url).toBe('/api/anthropic-proxy/v1/messages')
    expect(opts.method).toBe('POST')
    expect(opts.headers).toEqual({
      'x-api-key': 'sk-ant-test-key',
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
      'content-type': 'application/json',
    })
    expect(opts.signal).toBeInstanceOf(AbortSignal)
  })

  it('turns thinking off for Haiku, which would otherwise spend max_tokens on it', async () => {
    await curateWith('["alien"]')
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const body = JSON.parse(global.fetch.mock.calls.at(-1)[1].body)
    expect(body.model).toBe('claude-haiku-5-5')
    expect(body.thinking).toEqual({ type: 'disabled' })
  })

  it('pulls the array out of a reply that wrapped it in prose', async () => {
    const onToast = await curateWith(`Here is the list you requested:
[
  "Brave", "CRAZY", "hello", "W0rld", "super", "duper"
]
I hope this helps!`)

    await waitFor(() => expect(onToast).toHaveBeenCalled())
    // The bracket span is extracted from the surrounding chatter; "W0rld" survives
    // the length check and dies on the letters-only one.
    expect(storedDict().sort()).toEqual(['brave', 'crazy', 'duper', 'hello', 'super'])
  })

  it('recovers the complete words from a reply truncated before its closing bracket', async () => {
    const onToast = await curateWith('["alien", "orbit", "stars", "moo')

    await waitFor(() => expect(onToast).toHaveBeenCalled())
    // No closing bracket means no array to parse, so the regex sweep takes over and
    // keeps what came back whole. The half-written word has no closing quote and is
    // never seen.
    expect(storedDict().sort()).toEqual(['alien', 'orbit', 'stars'])
  })

  it('counts the words it threw away in the toast', async () => {
    const onToast = await curateWith(JSON.stringify(['alien', 'orbit', 'spsce', 'galxy']))

    // "spsce" and "galxy" are five letters each and pass every format check; only
    // the guess list knows they are not words. That is the discard the player is
    // told about, and the reason the count is worth surfacing at all.
    await waitFor(() => {
      expect(onToast).toHaveBeenCalledWith(
        expect.stringContaining('(2 invalid words discarded)'),
        undefined
      )
    })
    expect(storedDict().sort()).toEqual(['alien', 'orbit'])
  })

  it('errors when nothing in the reply looks like a word list', async () => {
    await curateWith('Sorry, I am not able to help with that request.')

    expect(await screen.findByText(/Could not parse JSON array/)).toBeTruthy()
    expect(storedDict()).toBeNull()
  })

  it('errors when every word came back invalid', async () => {
    await curateWith(JSON.stringify(['spsce', 'galxy', 'zzzzz']))

    // Distinct from the case above: the reply parsed fine and the words were the
    // right shape. Nothing survived the guess list, which needs its own message.
    expect(await screen.findByText('AI did not return any valid 5-letter words.')).toBeTruthy()
    expect(storedDict()).toBeNull()
  })

  it('recovers a bracketed body that is not valid JSON instead of showing a parser message', async () => {
    const onToast = await curateWith('["brave", "crazy",]')

    // A trailing comma, which models produce. This used to reach the player as
    // whatever V8 says — *Unexpected token ']' … is not valid JSON* — against
    // LEXI5.md's promise of "a readable error inline in Settings" (R-023). The
    // sweep that already handles truncation handles this shape too.
    await waitFor(() => expect(onToast).toHaveBeenCalled())
    expect(storedDict().sort()).toEqual(['brave', 'crazy'])
    expect(screen.queryByText(/not valid JSON|Unexpected token/i)).toBeNull()
  })

  it('still errors when the bracketed body is unparseable AND holds no words', async () => {
    // The recovery is a fallback, not a way to swallow a genuinely useless
    // reply: no quoted words means the same message the no-bracket branch gives.
    await curateWith('[ 1, 2, 3, ]')

    expect(await screen.findByText(/Could not parse JSON array/)).toBeTruthy()
    expect(storedDict()).toBeNull()
  })
})
