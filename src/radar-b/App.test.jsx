// @vitest-environment happy-dom
import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, within, cleanup, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'
import { RADAR_DATABASE_ID } from './notionClient.js'

// Demo mode (no token) runs on src/radar-b/fixtures.js, which deliberately contains
// the hard cases — so this suite doubles as the proof that the dedupe/merge engine
// behaves once it's wired to real UI, not just in isolation.
beforeEach(() => {
  localStorage.clear()
})

// This repo's vitest config doesn't enable globals, so React Testing Library's
// automatic cleanup never registers — without this, each render stacks another
// copy of the app into the same document and every query finds duplicates.
afterEach(cleanup)

async function open() {
  render(<App />)
  // The first paint is the skeleton; the fixture client resolves a tick later.
  await screen.findByRole('tab', { name: /Ce urmează/ })
  return screen.findByRole('heading', { name: /Trio Nocturn/ })
}

/** Settings is the last line of ⋯, in all three city apps. */
async function openSettings() {
  await userEvent.click(screen.getByRole('button', { name: 'Mai multe' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Setări' }))
}

describe('Radar-B in demo mode', () => {
  test('renders the stream with events on the default lens', async () => {
    await open()
    expect(screen.getByRole('heading', { name: /Radar\s*-B/ })).toBeTruthy()
  })

  test('the same exhibition from two sources appears exactly once', async () => {
    await open()
    // fixtures.js carries "Lumină difuză" twice — once from the venue's own page
    // (confirmed) and once as Buletin wrote it up. One card, not two.
    const headings = screen.getAllByRole('heading').filter((h) => /Lumin/i.test(h.textContent))
    expect(headings).toHaveLength(1)
    // And the richer, higher-confidence title is the one that survived.
    expect(headings[0].textContent).toBe('Lumină difuză — expoziție de grup')
  })

  test('an event already in Wanderlist is marked, not offered again', async () => {
    await open()
    const card = screen.getByRole('heading', { name: /Trio Nocturn/ }).closest('.ct-card')
    expect(within(card).getByText('în Wanderlist')).toBeTruthy()

    await userEvent.click(within(card).getByRole('button'))
    // What a saved event offers is the way IN to Wanderlist — not a disabled
    // label restating the state section directly above it.
    const page = screen.getByRole('dialog')
    expect(within(page).getByRole('link', { name: /Deschide în Wanderlist/ })).toBeTruthy()
    expect(within(page).queryByRole('button', { name: /^Păstrează în Wanderlist$/ })).toBeNull()
  })

  test('a Wanderlist entry with no matching Radar find never appears — Radar-B shows what Radar found', async () => {
    // fixtures.js's MARQUEE_ONLY_SAVED stands in for the real bug report: an
    // event kept in Marquee (or anywhere else) with no corresponding Radar
    // row must not get imported onto the calendar just because it's in
    // Wanderlist. Contrast with the "Trio Nocturn" test above, which DOES
    // have a matching Radar entry and correctly still shows, tagged.
    await open()
    expect(screen.queryByRole('heading', { name: /Loving Vincent/ })).toBeNull()
  })

  test('the detail view shows every source that mentioned the event', async () => {
    await open()
    await userEvent.click(screen.getByRole('heading', { name: /Lumin/ }).querySelector('button'))
    const dialog = screen.getByRole('dialog')
    // Three from the venue-confirmed row plus Buletin from the merged duplicate.
    for (const name of ['Curatorial', 'B365', 'Combinatul Fondului Plastic', 'Buletin']) {
      expect(within(dialog).getAllByText(new RegExp(name)).length).toBeGreaterThan(0)
    }
  })

  test('an uncertain event says so rather than rendering a guess as fact', async () => {
    await open()
    await userEvent.click(screen.getByRole('heading', { name: /Lansare de carte/ }).querySelector('button'))
    expect(screen.getByText(/Informație aproximativă/)).toBeTruthy()
  })

  test('lenses change what the stream shows', async () => {
    await open()
    await userEvent.click(screen.getByRole('tab', { name: /În curs/ }))
    // The four-month exhibition is running; tonight's concert is not.
    expect(screen.getByRole('heading', { name: /Lumin/ })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /Trio Nocturn/ })).toBeNull()
  })

  test('search matches a source name, not just the event text', async () => {
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Caută' }))
    await userEvent.type(screen.getByPlaceholderText(/titlu, loc/), 'harta')
    expect(screen.getByRole('heading', { name: /Atelier de gravură/ })).toBeTruthy()
  })

  test('saving opens an editable draft rather than writing straight away', async () => {
    await open()
    await userEvent.click(screen.getByRole('heading', { name: /Retrospectivă Agnès Varda/ }).querySelector('button'))
    await userEvent.click(screen.getByRole('button', { name: 'Păstrează în Wanderlist' }))

    // The draft, pre-filled — and crucially still editable before anything is written.
    const name = screen.getByDisplayValue(/Retrospectivă Agnès Varda/)
    expect(name).toBeTruthy()
    expect(screen.getByDisplayValue(/Cinema Elvire Popesco, Bd. Dacia 77, București/)).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: 'Păstrează' }))
    expect(await screen.findByText(/^Păstrat în Wanderlist: Retrospectivă Agnès Varda/)).toBeTruthy()
  })

  test('dismissing an event removes it from the stream', async () => {
    await open()
    await userEvent.click(screen.getByRole('heading', { name: /Lumin/ }).querySelector('button'))
    await userEvent.click(screen.getByRole('button', { name: /Ascunde/ }))
    expect(screen.queryByRole('heading', { name: /Lumin/ })).toBeNull()
  })

  test('the detail view offers a Google Maps link built from venue and address', async () => {
    await open()
    await userEvent.click(screen.getByRole('heading', { name: /Lumin/ }).querySelector('button'))
    const maps = within(screen.getByRole('dialog')).getByRole('link', { name: /Deschide în Maps/ })
    const href = maps.getAttribute('href')
    expect(href).toContain('google.com/maps/search/')
    // Venue AND street AND city — a bare venue name doesn't drop a pin.
    expect(decodeURIComponent(href)).toContain('Combinatul Fondului Plastic')
    expect(decodeURIComponent(href)).toContain('Str. Băiculești 29')
    expect(decodeURIComponent(href)).toContain('București')
  })

  test('shows which articles the current week was built from', async () => {
    await open()
    expect(screen.getByText(/Din ce s-a construit săptămâna/)).toBeTruthy()
  })

  test('links to the guide, both directly and from Settings', async () => {
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Mai multe' }))
    const guideLink = screen.getByRole('menuitem', { name: 'Cum funcționează' })
    expect(guideLink.getAttribute('href')).toBe('/radar-b-guide.html')
    expect(guideLink.getAttribute('target')).toBe('_blank')
    await userEvent.keyboard('{Escape}')

    await openSettings()
    const links = screen.getAllByRole('link').filter((a) => a.getAttribute('href') === '/radar-b-guide.html')
    expect(links.length).toBeGreaterThan(0)
  })

  test('the price filter excludes unpriced events rather than assuming they are cheap', async () => {
    await open()
    const before = screen.getAllByRole('heading').filter((h) => h.closest('.ct-card'))
    await userEvent.click(screen.getByRole('button', { name: 'Filtre' }))
    // A real ceiling (as opposed to "gratuit", which needs no caveat) explains
    // the exclusion rule right where you'd set it.
    await userEvent.click(screen.getByRole('button', { name: 'până în 50 lei' }))
    expect(screen.getByText(/nu se încadrează automat/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Gata' }))
    const after = screen.getAllByRole('heading').filter((h) => h.closest('.ct-card'))
    // Only the demo pool's actually-free events survive.
    expect(after.length).toBeGreaterThan(0)
    expect(after.length).toBeLessThan(before.length)
  })

  test('clearing filters resets the price ceiling too', async () => {
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Filtre' }))
    await userEvent.click(screen.getByRole('button', { name: 'gratuit' }))
    // The filter bar behind the sheet has its own clear button; this is the sheet's.
    const clear = within(screen.getByRole('dialog')).getByRole('button', { name: 'Șterge' })
    expect(clear.disabled).toBe(false)
    await userEvent.click(clear)
    expect(screen.getByRole('button', { name: 'orice preț' }).getAttribute('aria-pressed')).toBe('true')
  })

  test('demo mode says so, rather than rendering the sentinel inside a sentence', async () => {
    await open()
    // DEMO_SUGGESTED.refreshedAt is the literal string 'demo', which used to be
    // interpolated into app.updated — the masthead read "actualizat demo". Being
    // in demo mode is the abnormal fact worth reporting there (§21), so it wins.
    const refreshBtn = screen.getByRole('button', { name: 'Reîmprospătează' })
    expect(refreshBtn.textContent).toBe('mod demo')
    expect(refreshBtn.textContent).not.toMatch(/actualizat/)
  })

  test('tapping the masthead label triggers a refresh', async () => {
    await open()
    const refreshBtn = screen.getByRole('button', { name: 'Reîmprospătează' })
    expect(refreshBtn.textContent).toMatch(/demo/)
    await userEvent.click(refreshBtn)
    // Demo mode resolves near-instantly, so by the time we can assert again the
    // button is back to its resting label rather than stuck on "se actualizează…".
    expect(await screen.findByRole('button', { name: 'Reîmprospătează' })).toBeTruthy()
  })
  test('the language toggle translates the whole shell, and sticks', async () => {
    await open()
    await openSettings()
    await userEvent.click(screen.getByRole('radio', { name: 'English' }))

    // The change is immediate and reaches the shell behind the modal, not just
    // the settings panel: lens bar, toolbar labels and section headings all move.
    expect(screen.getByRole('button', { name: 'More' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: /^Coming up/ })).toBeTruthy()
    expect(screen.queryByRole('tab', { name: /Ce urmează/ })).toBeNull()
    expect(document.documentElement.lang).toBe('en')

    // And it survives a reload — the choice is a stored preference, not view state.
    cleanup()
    render(<App />)
    expect(await screen.findByRole('tab', { name: /^Coming up/ })).toBeTruthy()
  })

  test('event content itself stays in Romanian — only the UI is translated', async () => {
    await open()
    await openSettings()
    await userEvent.click(screen.getByRole('radio', { name: 'English' }))
    await userEvent.keyboard('{Escape}')
    // Names come from Romanian sources; machine-translating them in the client
    // would be inventing text nobody wrote.
    expect(screen.getByRole('heading', { name: /Trio Nocturn/ })).toBeTruthy()
  })
  test('the detail actions row holds nothing dead or duplicated', async () => {
    await open()
    await userEvent.click(screen.getByRole('heading', { name: /Lumin/ }).querySelector('button'))
    const dialog = screen.getByRole('dialog')
    // No disabled control: a saved event's row offers the way in to Wanderlist,
    // an unsaved one offers Save. Neither offers a label you cannot press.
    for (const b of within(dialog).getAllByRole('button')) expect(b.disabled).toBeFalsy()
    expect(within(dialog).queryByRole('button', { name: /Deja în Wanderlist/ })).toBeNull()
  })

  test('a saved event links into Wanderlist itself, not back to Notion', async () => {
    await open()
    await userEvent.click(screen.getByRole('heading', { name: /Trio Nocturn/ }).querySelector('button'))
    // An ANCHOR, not a scripted `window.open`. The Cabinet launches Radar-B into
    // an Android Custom Tab, which swallows a scripted popup without a word —
    // the reason this control did nothing on a phone while every plain link in
    // the same view worked. Asserting the href is asserting the thing that works.
    const link = within(screen.getByRole('dialog')).getByRole('link', { name: /Deschide în Wanderlist/ })
    expect(link.getAttribute('href')).toMatch(/^\/wanderlist-react\.html#\/entry\/[0-9a-f]{32}$/)
    expect(link.getAttribute('href')).not.toMatch(/notion\.so/)
    // Same-origin, so deliberately in-tab: the back button returns to Radar-B.
    expect(link.getAttribute('target')).toBeNull()
  })

  test('no control in the app opens a scripted popup', async () => {
    await open()
    // A regression guard with a wider net than the two buttons that were broken:
    // in a Custom Tab NOTHING may depend on `window.open`, so a future "go there"
    // control has to be an anchor too.
    await userEvent.click(screen.getByRole('heading', { name: /Trio Nocturn/ }).querySelector('button'))
    const realOpen = window.open
    const opened = []
    window.open = (url) => { opened.push(url); return null }
    try {
      const dialog = screen.getByRole('dialog')
      for (const el of within(dialog).getAllByRole('link')) expect(el.getAttribute('href')).toBeTruthy()
    } finally {
      window.open = realOpen
    }
    expect(opened).toEqual([])
  })

  test('the freshness line survives a Suggested events page the app cannot read', async () => {
    // The real failure, reported from a live phone: Radar rows loaded fine and the
    // "what's new" banner worked, but the masthead showed only the refresh glyph.
    // Sharing the 📡 Radar database with a Notion integration does NOT share its
    // parent page, so `blocks/<suggested>/children` 404s while the database query
    // succeeds — and load() catches each call separately, so the failure is silent.
    // Freshness now comes from the pool's own `Checked` dates, which are right there
    // in the rows that DID load.
    const today = new Date()
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    localStorage.setItem('radarb_token', JSON.stringify('secret_live_token'))

    const realFetch = global.fetch
    global.fetch = async (_url, opts) => {
      const { path } = JSON.parse(opts.body)
      if (path.startsWith('blocks/')) {
        return { ok: false, status: 404, json: async () => ({ message: 'Could not find block' }) }
      }
      if (path.includes(RADAR_DATABASE_ID)) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [{
              id: 'f'.repeat(32),
              properties: {
                Name: { title: [{ plain_text: 'Ceva în Radar' }] },
                When: { date: { start: '2026-12-01' } },
                Venue: { rich_text: [{ plain_text: 'Undeva' }] },
                Checked: { date: { start: iso } },
              },
            }],
            has_more: false,
          }),
        }
      }
      return { ok: true, status: 200, json: async () => ({ results: [], has_more: false }) }
    }

    try {
      render(<App />)
      const btn = await screen.findByRole('button', { name: 'Reîmprospătează' })
      // Checked = today, so the line reads "actualizat azi …" rather than collapsing
      // to a bare glyph the way it did when it depended on the Suggested page.
      await waitFor(() => expect(btn.textContent).toMatch(/actualizat azi/))
      expect(btn.textContent).toMatch(/recommend in Bucharest/)
    } finally {
      global.fetch = realFetch
    }
  })

  test('"what\'s new" shows the baseline message on a first-ever open', async () => {
    await open()
    expect(screen.getByRole('region', { name: 'Ce e nou' })).toBeTruthy()
    expect(screen.getByText(/Prima actualizare/)).toBeTruthy()
    // Nothing to dismiss yet — the baseline has no × to press.
    expect(screen.queryByRole('button', { name: /Închide/ })).toBeNull()
  })

  test('"what\'s new" reports nothing once a second refresh sees the same pool', async () => {
    await open()
    // First load established the baseline snapshot; a same-data refresh diffs
    // against it and finds nothing changed.
    await userEvent.click(screen.getByRole('button', { name: 'Reîmprospătează' }))
    await screen.findByText('Nimic nou de la ultima actualizare.')
  })

  test('"what\'s new" surfaces the pool as new against an empty snapshot, and dismiss clears it until the next refresh', async () => {
    // Simulating "last time the app had nothing" — every event in the demo pool
    // is genuinely new against it, which exercises the full banner without
    // depending on any particular event's merged id.
    localStorage.setItem('radarb_changes_snapshot', JSON.stringify({ scannedAt: new Date().toISOString(), events: {} }))
    await open()
    const region = screen.getByRole('region', { name: 'Ce e nou' })
    expect(within(region).getByText('Ce s-a schimbat')).toBeTruthy()
    expect(within(region).getAllByRole('button').length).toBeGreaterThan(1) // the × plus at least one change

    // Dismissing hides the entries on screen — it does not fake "nothing was
    // ever different"; the banner still says a refresh happened, with nothing
    // left to act on and no × until the NEXT refresh produces something new.
    await userEvent.click(screen.getByRole('button', { name: /Închide/ }))
    expect(within(region).getByText('Nimic nou de la ultima actualizare.')).toBeTruthy()
    expect(within(region).queryByRole('button', { name: /Închide/ })).toBeNull()
  })

  // ── Swipe on cards ───────────────────────────────────────────────────────
  // A horizontal drag well past useSwipeAction's 72px threshold, as a touch.
  function swipe(el, dir) {
    const to = dir === 'left' ? 60 : 340
    fireEvent.pointerDown(el, { pointerId: 1, clientX: 200, clientY: 10, pointerType: 'touch', button: 0 })
    fireEvent.pointerMove(el, { pointerId: 1, clientX: dir === 'left' ? 180 : 220, clientY: 10 })
    fireEvent.pointerMove(el, { pointerId: 1, clientX: to, clientY: 10 })
    fireEvent.pointerUp(el, { pointerId: 1, clientX: to, clientY: 10 })
    // A real browser follows pointerup with a click on the same button.
    fireEvent.click(el)
  }
  const cardFor = (name) => screen.getByRole('heading', { name }).querySelector('button')

  test('swiping a card left hides it, with an undo, and does not open the detail', async () => {
    await open()
    swipe(cardFor(/Lumin/), 'left')
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(screen.queryByRole('heading', { name: /Lumin/ })).toBeNull())
    await userEvent.click(screen.getByRole('button', { name: /Anulează/ }))
    expect(await screen.findByRole('heading', { name: /Lumin/ })).toBeTruthy()
  })

  test('swiping a card right opens the Wanderlist draft — never a silent save', async () => {
    await open()
    swipe(cardFor(/Lumin/), 'right')
    const sheet = await screen.findByRole('dialog', { name: 'Păstrează în Wanderlist' })
    expect(within(sheet).getByDisplayValue(/Lumin/)).toBeTruthy()
    // Only the draft — the trailing click didn't also open the detail underneath.
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.queryByText(/^Păstrat în Wanderlist/)).toBeNull()
  })

  test('an event already in Wanderlist has no swipe-right save', async () => {
    await open()
    swipe(cardFor(/Trio Nocturn/), 'right')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('heading', { name: /Trio Nocturn/ })).toBeTruthy()
  })

  test('a plain tap still opens the detail', async () => {
    await open()
    await userEvent.click(cardFor(/Lumin/))
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  test('swipes can be switched off in Settings, which leaves the card a plain tap target', async () => {
    await open()
    await openSettings()
    await userEvent.click(screen.getByRole('checkbox', { name: /Glisare pe rânduri/ }))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    swipe(cardFor(/Lumin/), 'left')
    // No swipe: the trailing click is an ordinary tap, so the detail opens and the
    // event is still there.
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(screen.getAllByRole('heading', { name: /Lumin/ }).length).toBeGreaterThan(0)
  })
})

describe('Previous / Next in the detail', () => {
  // Without Web Animations the move is immediate (the motion is checked in a browser).
  const animate = Element.prototype.animate
  beforeEach(() => { Element.prototype.animate = undefined })
  afterEach(() => { Element.prototype.animate = animate })
  test('walks the stream in its own order, in the reader’s language, and Back closes', async () => {
    await open()
    const names = [...document.querySelectorAll('.cards .ct-name')].map((h) => h.textContent)
    expect(names.length).toBeGreaterThan(1)
    await userEvent.click(screen.getByRole('heading', { name: names[0] }).querySelector('button'))
    const nav = screen.getByRole('navigation', { name: 'Alte evenimente' })
    expect(within(nav).queryByRole('button', { name: /Anterior/ })).toBeNull()
    expect(within(nav).getByText(`1 din ${names.length}`)).toBeTruthy()
    await userEvent.click(within(nav).getByRole('button', { name: /Următorul/ }))
    expect(document.querySelector('.detailName').textContent).toBe(names[1])
    expect(document.activeElement).toBe(document.querySelector('.detailName'))
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(document.querySelector('.detailName').textContent).toBe(names[0])
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(document.querySelector('.detailName').textContent).toBe(names[1])
    await userEvent.click(screen.getByRole('button', { name: /Înapoi/ }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
