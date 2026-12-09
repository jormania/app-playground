/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { SettingsModal } from './SettingsModal'

beforeAll(() => {
  // Defined rather than assigned: since vitest 5 `window.localStorage` is a getter.
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn()
    }
  })
})

describe('SettingsModal', () => {
  afterEach(() => cleanup());
  it('renders correctly', () => {
    render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
    expect(screen.getByText('SYSTEM_SETTINGS')).toBeTruthy()
    expect(screen.getByText('NOTION INTEGRATION TOKEN')).toBeTruthy()
    expect(screen.getByText('DATABASE ID')).toBeTruthy()
  })

  it('calls onClose when close button is clicked', () => {
    const onClose = vi.fn()
    render(<SettingsModal onClose={onClose} onSaveToken={() => {}} />)
    fireEvent.click(screen.getByText('[X]'))
    expect(onClose).toHaveBeenCalled()
  })

  it('calls onClose and onSaveToken when saving settings', () => {
    const onClose = vi.fn()
    const onSave = vi.fn()
    render(<SettingsModal onClose={onClose} onSaveToken={onSave} />)
    fireEvent.click(screen.getByText('SAVE_SETTINGS'))
    expect(onClose).toHaveBeenCalled()
    expect(onSave).toHaveBeenCalled()
  })

  it('persists the token, db id and theme to localStorage on save', () => {
    render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
    fireEvent.change(screen.getByPlaceholderText('secret_... or ntn_...'), { target: { value: 'secret_abc123' } })
    fireEvent.change(screen.getByPlaceholderText('Database ID or its Notion link'), { target: { value: 'db-xyz' } })
    fireEvent.click(screen.getByText('SAVE_SETTINGS'))

    expect(window.localStorage.setItem).toHaveBeenCalledWith('cd_notion_token', 'secret_abc123')
    expect(window.localStorage.setItem).toHaveBeenCalledWith('cd_notion_db', 'db-xyz')
    expect(window.localStorage.setItem).toHaveBeenCalledWith('cd_theme', 'union')
    // 'taste' is the R2 default when nothing has been saved to Settings yet.
    expect(window.localStorage.setItem).toHaveBeenCalledWith('cd_random_weight', 'taste')
  })

  it('accepts a pasted Notion database link and stores just its id; trims the token', () => {
    render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
    fireEvent.change(screen.getByPlaceholderText('secret_... or ntn_...'), { target: { value: '  secret_abc  ' } })
    fireEvent.change(screen.getByPlaceholderText('Database ID or its Notion link'), {
      target: { value: 'https://www.notion.so/me/Click-Deck-3a3d3e6d60db81b2a8d9ca78e8100ef8?v=1111111111111111111111111111111a' }
    })
    fireEvent.click(screen.getByText('SAVE_SETTINGS'))
    expect(window.localStorage.setItem).toHaveBeenCalledWith('cd_notion_token', 'secret_abc')
    expect(window.localStorage.setItem).toHaveBeenCalledWith('cd_notion_db', '3a3d3e6d60db81b2a8d9ca78e8100ef8')
  })

  it('keeps an already-valid dashed id exactly as typed', () => {
    render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
    fireEvent.change(screen.getByPlaceholderText('Database ID or its Notion link'), { target: { value: '3a3d3e6d-60db-81b2-a8d9-ca78e8100ef8' } })
    fireEvent.click(screen.getByText('SAVE_SETTINGS'))
    expect(window.localStorage.setItem).toHaveBeenCalledWith('cd_notion_db', '3a3d3e6d-60db-81b2-a8d9-ca78e8100ef8')
  })

  it('puts the saved theme back when closed without saving a previewed one', () => {
    window.localStorage.getItem.mockImplementation((k) => (k === 'cd_theme' ? 'noir' : null))
    const onClose = vi.fn()
    render(<SettingsModal onClose={onClose} onSaveToken={() => {}} />)
    fireEvent.change(screen.getByDisplayValue('Noir (Grayscale/Gold)'), { target: { value: 'cga' } })
    expect(document.documentElement.getAttribute('data-theme')).toBe('cga')
    fireEvent.click(screen.getByText('CANCEL'))
    expect(document.documentElement.getAttribute('data-theme')).toBe('noir')
    expect(onClose).toHaveBeenCalled()
    window.localStorage.getItem.mockReset()
  })

  it('persists a changed random-pick weighting mode', () => {
    render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
    fireEvent.change(screen.getByDisplayValue('Favor your taste (tags + studio affinity)'), { target: { value: 'cheapest' } })
    fireEvent.click(screen.getByText('SAVE_SETTINGS'))
    expect(window.localStorage.setItem).toHaveBeenCalledWith('cd_random_weight', 'cheapest')
  })

  it('persists the CRT effect and banner-persistent toggles on save', () => {
    render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
    fireEvent.click(screen.getByLabelText('RETRO CRT MODE'))
    fireEvent.click(screen.getByLabelText("SALE BANNER: ALWAYS SHOW (DON'T AUTO-DISMISS)"))
    fireEvent.click(screen.getByText('SAVE_SETTINGS'))

    expect(window.localStorage.setItem).toHaveBeenCalledWith('cd_crt_effect', 'true')
    expect(window.localStorage.setItem).toHaveBeenCalledWith('cd_discount_banner_persistent', 'true')
  })

  it('"Show Sale Banner Now" clears the snooze immediately and calls onShowBannerNow, independent of Save', () => {
    const onShowBannerNow = vi.fn()
    const onClose = vi.fn()
    render(<SettingsModal onClose={onClose} onSaveToken={() => {}} onShowBannerNow={onShowBannerNow} />)

    fireEvent.click(screen.getByText('Show Sale Banner Now'))

    expect(window.localStorage.removeItem).toHaveBeenCalledWith('cd_discount_snooze_until')
    expect(onShowBannerNow).toHaveBeenCalled()
    // Doesn't require Save/Close — the point is it takes effect right away.
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByText(/Banner will show again now/)).toBeTruthy()
  })

  it('does not render any of the old developer-facing database action buttons', () => {
    render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
    expect(screen.queryByText(/Initialize New Database Schema/)).toBeNull()
    expect(screen.queryByText(/Populate Seed Data/)).toBeNull()
    expect(screen.queryByText(/Patch Database for Pricing Schema/)).toBeNull()
    expect(screen.queryByText(/Patch Database for Watchlist Schema/)).toBeNull()
    expect(screen.queryByText(/Factory Reset/)).toBeNull()
    expect(screen.queryByText(/Initialize Followed Studios Database/)).toBeNull()
  })

  describe('Last Sync panel', () => {
    afterEach(() => vi.unstubAllGlobals())

    it('loads and displays the last cron run summary on open', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          kvConfigured: true,
          lastRun: {
            ranAt: '2026-07-24T02:00:00.000Z', processed: 121, checked: 121,
            priceChanges: 3, releaseFlips: 1, flippedGames: [{ pageId: 'p1', title: 'Signet City', releaseDate: '15 Jul, 2026' }],
            reviewsChecked: 40, successfullyPatched: 121, journalsDramatized: 2
          }
        })
      }))
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)

      await waitFor(() => expect(screen.getByText(/Games checked on Steam:/)).toBeTruthy())
      expect(screen.getByText(/Signet City \(15 Jul, 2026\)/)).toBeTruthy()
    })

    it('warns when the last recorded run is older than a nightly job should be, and spells out failures', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          kvConfigured: true,
          lastRun: {
            ranAt: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(), processed: 100, checked: 95,
            priceChanges: 0, releaseFlips: 0, flippedGames: [], reviewsChecked: 0, successfullyPatched: 90, journalsDramatized: 0
          }
        })
      }))
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      await waitFor(() => expect(screen.getByText(/Older than expected/)).toBeTruthy())
      expect(screen.getByText(/5 not checked/)).toBeTruthy()
      expect(screen.getByText(/5 writes failed/)).toBeTruthy()
      expect(screen.getByText(/configured on the server, not necessarily the one connected above/)).toBeTruthy()
    })

    it('shows "No sync recorded yet" when nothing has run before', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ kvConfigured: true, lastRun: null }) }))
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      await waitFor(() => expect(screen.getByText('No sync recorded yet.')).toBeTruthy())
    })

    it('shows an error when the status check fails, without crashing', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ message: 'Origin not allowed.' }) }))
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      await waitFor(() => expect(screen.getByText(/Origin not allowed/)).toBeTruthy())
    })

    const statusWith = (extra) => vi.fn().mockResolvedValue({ ok: true, json: async () => ({ kvConfigured: true, lastRun: null, ...extra }) })
    const connectTo = (dbId) => {
      window.localStorage.getItem.mockImplementation((k) => ({ cd_notion_token: 'ntn_x', cd_notion_db: dbId }[k] ?? null))
    }
    afterEach(() => window.localStorage.getItem.mockReset())

    it('says demo data is never touched by the nightly job', async () => {
      vi.stubGlobal('fetch', statusWith({ dbFingerprint: 'beef' }))
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      await waitFor(() => expect(screen.getByText(/demo mode: the nightly job never touches demo data/)).toBeTruthy())
    })

    it('confirms when the nightly job runs on this browser\'s database', async () => {
      connectTo('0123456789abcdef0123456789abbeef')
      vi.stubGlobal('fetch', statusWith({ dbFingerprint: 'beef' }))
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      await waitFor(() => expect(screen.getByText(/Same database as this browser \(…beef\)/)).toBeTruthy())
    })

    it('warns when the nightly job runs on a different database', async () => {
      connectTo('01234567-89ab-cdef-0123-456789abcafe')
      vi.stubGlobal('fetch', statusWith({ dbFingerprint: 'beef' }))
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      await waitFor(() => expect(screen.getByText(/different database \(…beef\) from the one connected here \(…cafe\)/)).toBeTruthy())
    })

    it('flags a failed attempt newer than the last good run', async () => {
      vi.stubGlobal('fetch', statusWith({
        lastRun: { ranAt: '2026-12-01T02:04:00.000Z', processed: 1, checked: 1, priceChanges: 0, releaseFlips: 0, flippedGames: [], reviewsChecked: 0, successfullyPatched: 1, journalsDramatized: 0 },
        lastAttempt: { status: 'failed', startedAt: '2026-12-02T02:00:00.000Z', error: 'Notion query failed (401)' }
      }))
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      await waitFor(() => expect(screen.getByText(/FAILED: Notion query failed \(401\)\. The summary below is from the last run that finished/)).toBeTruthy())
    })

    it('flags an attempt that never finished, but not one still in progress', async () => {
      vi.stubGlobal('fetch', statusWith({ lastAttempt: { status: 'running', startedAt: new Date(Date.now() - 60 * 60000).toISOString() } }))
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      await waitFor(() => expect(screen.getByText(/never finished, most likely stopped at its time limit/)).toBeTruthy())
      cleanup()
      vi.stubGlobal('fetch', statusWith({ lastAttempt: { status: 'running', startedAt: new Date(Date.now() - 60000).toISOString() } }))
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      await waitFor(() => expect(screen.getByText(/A run is in progress/)).toBeTruthy())
    })

    it('says nothing about an attempt older than the last good run', async () => {
      vi.stubGlobal('fetch', statusWith({
        lastRun: { ranAt: '2026-12-02T02:04:00.000Z', processed: 1, checked: 1, priceChanges: 0, releaseFlips: 0, flippedGames: [], reviewsChecked: 0, successfullyPatched: 1, journalsDramatized: 0 },
        lastAttempt: { status: 'failed', startedAt: '2026-12-01T02:00:00.000Z', error: 'old' }
      }))
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      await waitFor(() => expect(screen.getByText(/Games checked on Steam:/)).toBeTruthy())
      expect(screen.queryByText(/FAILED/)).toBeNull()
    })

    it('REFRESH re-checks on demand', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ kvConfigured: true, lastRun: null }) })
      vi.stubGlobal('fetch', fetchMock)
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      await waitFor(() => expect(screen.getByText('No sync recorded yet.')).toBeTruthy())

      fireEvent.click(screen.getByText('REFRESH'))
      await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => url === '/api/clickdeck-pricing?status=1').length).toBeGreaterThanOrEqual(2))
    })
  })

  describe('Followed Studios database connection', () => {
    it('pasting an ID and clicking CONNECT persists it and loads the studio list', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ results: [], has_more: false, next_cursor: null })
      }))
      // This suite's shared localStorage mock always returns null from getItem,
      // so StudiosConnector reads back an empty id after "persisting" — the
      // real behavior (localStorage actually holding the value) is covered by
      // studios-connector.test.js. Here we're only confirming the button wires
      // setDbId + a reload, via the localStorage.setItem call it makes.
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      fireEvent.change(screen.getByPlaceholderText('UUID of Followed Studios DB'), { target: { value: 'studios-db-123' } })
      fireEvent.click(screen.getByText('CONNECT'))

      await waitFor(() => {
        expect(window.localStorage.setItem).toHaveBeenCalledWith('cd_studios_db_id', 'studios-db-123')
      })
      vi.unstubAllGlobals()
    })

    it('prompts for an ID when CONNECT is clicked with the field empty', () => {
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      fireEvent.click(screen.getByText('CONNECT'))
      expect(screen.getByText(/Paste a Followed Studios database ID first/)).toBeTruthy()
    })
  })

  describe('Followed Studios — Personal Value Tier & Notes', () => {
    afterEach(() => {
      window.localStorage.getItem.mockReset()
      vi.unstubAllGlobals()
    })

    it('shows a studio\'s tier as stars and its notes once the studios DB is connected', async () => {
      window.localStorage.getItem.mockImplementation(key => {
        if (key === 'cd_studios_db_id') return 'studios-db-123'
        if (key === 'cd_notion_token') return 'secret_test_token'
        return null
      })
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          results: [{
            id: 'p1',
            properties: {
              'Title': { title: [{ plain_text: 'Wadjet Eye Games' }] },
              'Personal Value Tier': { number: 3 },
              'Notes': { rich_text: [{ plain_text: 'Gold standard for point-and-click.' }] },
              'Steam Developer': { rich_text: [] }
            }
          }],
          has_more: false,
          next_cursor: null
        })
      }))
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      await waitFor(() => expect(screen.getByText('Wadjet Eye Games')).toBeTruthy())
      expect(screen.getByText('TIER 3')).toBeTruthy()
      expect(screen.queryByText(/★/)).toBeNull()
      expect(screen.getByText('Gold standard for point-and-click.')).toBeTruthy()
    })

    it('sends the tier and notes when adding a new studio', async () => {
      window.localStorage.getItem.mockImplementation(key => {
        if (key === 'cd_studios_db_id') return 'studios-db-123'
        if (key === 'cd_notion_token') return 'secret_test_token'
        return null
      })
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: 'new-page',
          properties: { Title: { title: [{ plain_text: 'New Studio' }] } }
        })
      })
      vi.stubGlobal('fetch', fetchMock)
      render(<SettingsModal onClose={() => {}} onSaveToken={() => {}} />)
      await waitFor(() => expect(screen.getByPlaceholderText('Studio name...')).toBeTruthy())

      fireEvent.change(screen.getByPlaceholderText('Studio name...'), { target: { value: 'New Studio' } })
      fireEvent.change(screen.getByPlaceholderText('Tier'), { target: { value: '2' } })
      fireEvent.change(screen.getByPlaceholderText(/Notes — why you follow/), { target: { value: 'Solid writing.' } })
      fireEvent.click(screen.getByText('+ ADD'))

      await waitFor(() => {
        // Guard against other fetch calls the component also fires (e.g. the
        // Last Sync panel's GET with no `opts` at all) showing up in the same
        // shared mock's call list.
        const call = fetchMock.mock.calls.find(([, opts]) => opts?.body && JSON.parse(opts.body).path === 'pages')
        expect(call).toBeTruthy()
        const body = JSON.parse(call[1].body).body
        expect(body.properties['Personal Value Tier']).toEqual({ number: 2 })
        expect(body.properties['Notes'].rich_text[0].text.content).toBe('Solid writing.')
      })
    })
  })
})
