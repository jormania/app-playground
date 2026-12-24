import { patientFetch } from '../../shared/patient'
import { PIVOT_TITLES } from './seed-data'
import { changedGameFields, diffProperties } from './gameDiff'

const LOCAL_STORAGE_KEY = 'click_deck_mock_db'

function getToken() { return localStorage.getItem('cd_notion_token') }
function getDbId() { return localStorage.getItem('cd_notion_db') }

function getLocalDb() {
  const data = localStorage.getItem(LOCAL_STORAGE_KEY)
  return data ? JSON.parse(data) : null
}
function saveLocalDb(data) {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data))
}

function uuidv4() {
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c =>
    (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)
  );
}

// === Notion Mapping ===
const mapPageToGame = (page) => {
  const discountPercent = page.properties['Discount Percent']?.number || 0
  // The three Watchlist properties (Release Status/Released At/Release Date) only
  // exist in Notion once a user has clicked "Patch Database for Watchlist Schema".
  // Before that, page.properties simply won't contain these keys at all — so we
  // key off actual key-presence (not a value check) and leave the fields
  // `undefined` on the returned game object rather than defaulting them. This
  // matters for mapGameToProperties below: an `undefined` field is omitted from
  // every write, so editing/saving any pre-existing game never sends Notion a
  // property name it doesn't recognize yet and breaks ordinary saves for anyone
  // who hasn't patched their schema. Once patched, Notion starts returning these
  // keys (even with a null value) and the fields activate themselves naturally.
  const hasWatchlistSchema = page.properties['Release Status'] !== undefined
  return {
    id: page.id,
    title: page.properties['Title']?.title?.[0]?.plain_text || 'Unknown',
    year: page.properties['Release Year']?.number || 0,
    developer: page.properties['Developer/Studio']?.select?.name || '',
    tags: page.properties['Tags']?.multi_select?.map(t => t.name) || [],
    status: page.properties['Status']?.select?.name || 'Backlog',
    rating: page.properties['Rating']?.number || null,
    journal: page.properties['Journal/Notes']?.rich_text?.map(rt => rt.plain_text).join('') || '',
    journalRich: page.properties['Journal/Notes']?.rich_text || [],
    createdTime: page.created_time || new Date().toISOString(),
    coverUrl: page.cover?.external?.url || page.cover?.file?.url || '',
    price: page.properties['Current Price']?.number !== undefined ? page.properties['Current Price']?.number : null,
    discountPercent,
    // Drives the "% SALE" badge across the card, gallery and random views.
    isDiscounted: discountPercent > 0,
    initialPrice: page.properties['Initial Price']?.number || null,
    appId: page.properties['Steam App ID']?.number || null,
    priceUpdatedAt: page.properties['Price Updated At']?.date?.start || null,
    // Blank/missing is always treated as 'Released' everywhere the app reads
    // this field — see readReleaseStatus() below, used instead of a raw
    // fallback here so pre-schema-patch games stay `undefined` (not 'Released')
    // and therefore still get omitted from writes.
    releaseStatus: hasWatchlistSchema ? (page.properties['Release Status']?.select?.name || 'Released') : undefined,
    releasedAt: hasWatchlistSchema ? (page.properties['Released At']?.date?.start || null) : undefined,
    releaseDate: hasWatchlistSchema ? (page.properties['Release Date']?.rich_text?.map(rt => rt.plain_text).join('') || '') : undefined,
    // Same presence-gated pattern as the Watchlist fields above — 'Completed At'
    // and 'Length (hrs)' only exist in Notion once the R2 schema patch has been
    // applied, so we key off key-presence and leave these `undefined` (never
    // defaulted) until then, keeping ordinary saves safe for unpatched schemas.
    completedAt: page.properties['Completed At'] !== undefined ? (page.properties['Completed At']?.date?.start || null) : undefined,
    // Why and when a game was given up; see lib/abandonReason.js.
    abandonReason: page.properties['Abandon Reason'] !== undefined ? (page.properties['Abandon Reason']?.select?.name || null) : undefined,
    abandonedAt: page.properties['Abandoned At'] !== undefined ? (page.properties['Abandoned At']?.date?.start || null) : undefined,
    // The Play Next shortlist; see lib/playNext.js.
    playNext: page.properties['Play Next'] !== undefined ? Boolean(page.properties['Play Next']?.checkbox) : undefined,
    lengthHours: page.properties['Length (hrs)'] !== undefined ? (page.properties['Length (hrs)']?.number ?? null) : undefined,
    // Same presence-gated pattern once more — these four only exist once the
    // Steam Reviews schema patch has been applied. `reviewCheckedAt` is the
    // "did we check" signal (stamped on every successful fetch, even a
    // zero-review result); `steamReviewCount`/`steamReviewPercent` being
    // present but 0 means "checked, Steam had nothing" — genuinely different
    // from `undefined` (never checked at all). See lib/steamReviews.js.
    steamReviewPercent: page.properties['Steam Review %'] !== undefined ? (page.properties['Steam Review %']?.number ?? null) : undefined,
    steamReviewDesc: page.properties['Steam Review Desc'] !== undefined ? (page.properties['Steam Review Desc']?.rich_text?.map(rt => rt.plain_text).join('') || '') : undefined,
    steamReviewCount: page.properties['Steam Review Count'] !== undefined ? (page.properties['Steam Review Count']?.number ?? null) : undefined,
    reviewCheckedAt: page.properties['Review Checked At'] !== undefined ? (page.properties['Review Checked At']?.date?.start || null) : undefined
  }
}

// readReleaseStatus/isComingSoon live in ./releaseStatus.js, not here — see
// that file's header comment for why (App.test.jsx mocks this whole module).

// Converts a stored (read-shaped) rich_text array back into the shape
// Notion's PATCH API expects for writes, preserving the original
// bold/italic/color annotations exactly as read — used to avoid clobbering
// an entry's formatting when the plain-text journal itself hasn't changed.
const richTextArrayToNotionPatch = (richTextArray) =>
  richTextArray.map(rt => ({
    text: { content: rt.plain_text, link: rt.href ? { url: rt.href } : null },
    annotations: rt.annotations
  }))

const mapGameToProperties = (game) => {
  const props = {
    'Title': { title: [{ text: { content: game.title || 'Untitled' } }] },
    'Release Year': { number: game.year ? parseInt(game.year) : null },
    'Status': { select: { name: game.status || 'Backlog' } }
  }
  if (game.developer) props['Developer/Studio'] = { select: { name: game.developer } }
  else props['Developer/Studio'] = { select: null }
  
  if (game.tags) props['Tags'] = { multi_select: game.tags.map(t => ({ name: t })) }
  
  if (game.rating) props['Rating'] = { number: parseInt(game.rating) }
  else props['Rating'] = { number: null }
  
  // Preserve the original Notion rich-text formatting (bold/color/italic) whenever
  // the caller confirms the plain-text journal is unchanged from what was loaded —
  // otherwise a routine edit to an unrelated field (rating, status, tags) would
  // silently flatten a richly-formatted entry down to plain text on every save.
  if (game.journalRich && game.journalRich.length > 0) props['Journal/Notes'] = { rich_text: richTextArrayToNotionPatch(game.journalRich) }
  else if (game.journal) props['Journal/Notes'] = { rich_text: [{ text: { content: game.journal } }] }
  else props['Journal/Notes'] = { rich_text: [] }
  
  if (game.price !== undefined && game.price !== null) props['Current Price'] = { number: parseFloat(game.price) }
  else props['Current Price'] = { number: null }

  if (game.discountPercent !== undefined && game.discountPercent !== null) props['Discount Percent'] = { number: parseFloat(game.discountPercent) }
  else props['Discount Percent'] = { number: null }

  if (game.initialPrice !== undefined && game.initialPrice !== null) props['Initial Price'] = { number: parseFloat(game.initialPrice) }
  else props['Initial Price'] = { number: null }

  if (game.appId !== undefined && game.appId !== null) props['Steam App ID'] = { number: parseInt(game.appId) }
  else props['Steam App ID'] = { number: null }

  // Conditionally included (unlike every field above) — see the comment on
  // mapPageToGame's hasWatchlistSchema check. A game loaded before the schema
  // patch has these as `undefined`, so a routine edit never references a
  // Notion property that doesn't exist yet. A freshly-added Watchlist
  // candidate sets them explicitly (never `undefined`), so they always write.
  if (game.releaseStatus !== undefined) props['Release Status'] = { select: { name: game.releaseStatus || 'Released' } }
  if (game.releasedAt !== undefined) props['Released At'] = game.releasedAt ? { date: { start: game.releasedAt } } : { date: null }
  if (game.releaseDate !== undefined) props['Release Date'] = { rich_text: game.releaseDate ? [{ text: { content: game.releaseDate } }] : [] }
  if (game.priceUpdatedAt !== undefined) props['Price Updated At'] = game.priceUpdatedAt ? { date: { start: game.priceUpdatedAt } } : { date: null }

  // Same conditional-write pattern as the Watchlist fields — see the comment
  // on mapPageToGame's hasWatchlistSchema check. Only sent when the caller
  // has actually set the field (never `undefined`), so a pre-patch schema
  // never gets a PATCH referencing a property it doesn't recognize yet.
  if (game.completedAt !== undefined) props['Completed At'] = game.completedAt ? { date: { start: game.completedAt } } : { date: null }
  if (game.abandonReason !== undefined) props['Abandon Reason'] = { select: game.abandonReason ? { name: game.abandonReason } : null }
  if (game.abandonedAt !== undefined) props['Abandoned At'] = { date: game.abandonedAt ? { start: game.abandonedAt } : null }
  if (game.playNext !== undefined) props['Play Next'] = { checkbox: Boolean(game.playNext) }
  if (game.lengthHours !== undefined) props['Length (hrs)'] = { number: game.lengthHours !== null ? parseFloat(game.lengthHours) : null }

  // Same conditional-write pattern once more — see mapPageToGame's comment.
  if (game.steamReviewPercent !== undefined) props['Steam Review %'] = { number: game.steamReviewPercent }
  if (game.steamReviewDesc !== undefined) props['Steam Review Desc'] = { rich_text: game.steamReviewDesc ? [{ text: { content: game.steamReviewDesc } }] : [] }
  if (game.steamReviewCount !== undefined) props['Steam Review Count'] = { number: game.steamReviewCount }
  if (game.reviewCheckedAt !== undefined) props['Review Checked At'] = game.reviewCheckedAt ? { date: { start: game.reviewCheckedAt } } : { date: null }

  return props
}

async function fetchNotion(path, method = 'POST', body = null) {
  const token = getToken()
  if (!token) throw new Error('No Notion token')
  
  const payload = { path, method }
  if (body) payload.body = body

  let res
  try {
    res = await patientFetch('/api/notion', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-notion-token': token
      },
      body: JSON.stringify(payload)
    })
  } catch (cause) {
    // Never reached the proxy at all — offline, DNS, a dropped connection.
    // Tagged so the UI can say "network" rather than "check your token".
    const err = new Error(cause?.message || 'Network request failed')
    err.network = true
    if (typeof navigator !== 'undefined' && navigator.onLine === false) err.offline = true
    throw err
  }
  // A platform error page (e.g. a 504 from the host) isn't JSON; reading it
  // as JSON used to surface "Unexpected token <" as the sync failure reason.
  let data = {}
  try {
    if (typeof res.text === 'function') {
      const text = await res.text()
      data = text ? JSON.parse(text) : {}
    } else {
      data = await res.json()
    }
  } catch { data = {} }
  if (!res.ok) {
    // Status and Notion's own `code` travel with the error so
    // lib/notionErrors.js can tell a revoked token from an unshared database
    // from a rate limit. The message itself never contains the token.
    const err = new Error(data.message || `Notion request failed (${res.status})`)
    err.status = res.status
    if (data.code) err.code = data.code
    throw err
  }
  return data
}

export const McpConnector = {
  isInitialized: () => {
    return Boolean((getToken() && getDbId()) || getLocalDb() !== null)
  },
  
  initializeMockData: async () => {
    const token = getToken()
    const dbId = getDbId()

    if (token && dbId) {
      // Seed real Notion DB
      const existingGames = await McpConnector.getGames()
      const existingTitles = new Set(existingGames.map(g => g.title.toLowerCase()))

      for (const game of PIVOT_TITLES) {
        if (!existingTitles.has(game.title.toLowerCase())) {
          await fetchNotion('pages', 'POST', {
            parent: { database_id: dbId },
            properties: mapGameToProperties(game)
          })
        }
      }
      return true
    } else {
      // Seed local storage
      const existingDb = getLocalDb() || []
      const existingTitles = new Set(existingDb.map(g => g.title.toLowerCase()))
      
      const newGames = PIVOT_TITLES
        .filter(game => !existingTitles.has(game.title.toLowerCase()))
        .map(game => ({ id: uuidv4(), ...game }))
      
      if (newGames.length > 0) {
        saveLocalDb([...existingDb, ...newGames])
      }
      return [...existingDb, ...newGames]
    }
  },

  getGames: async () => {
    const token = getToken()
    const dbId = getDbId()
    
    if (token && dbId) {
      // Let a failure here propagate to the caller rather than swallowing it to
      // an empty array — an expired token or a rate-limit otherwise looked
      // indistinguishable from a genuinely empty collection.
      let results = []
      let hasMore = true
      let cursor = undefined
      while (hasMore) {
        const data = await fetchNotion(`databases/${dbId}/query`, 'POST', cursor ? { start_cursor: cursor } : {})
        if (!Array.isArray(data.results)) throw new Error('Notion returned an unreadable response.')
        results = results.concat(data.results.map(mapPageToGame))
        hasMore = data.has_more
        cursor = data.next_cursor
      }
      return results
    } else {
      await new Promise(res => setTimeout(res, 300))
      const db = getLocalDb() || []
      return db.map(g => ({ ...g, isDiscounted: (g.discountPercent || 0) > 0 }))
    }
  },

  addGame: async (gameData) => {
    const token = getToken()
    const dbId = getDbId()
    if (token && dbId) {
      const payload = {
        parent: { database_id: dbId },
        properties: mapGameToProperties(gameData)
      }
      if (gameData.coverUrl) {
        payload.cover = {
          type: 'external',
          external: { url: gameData.coverUrl }
        }
      }
      const data = await fetchNotion('pages', 'POST', payload)
      return mapPageToGame(data)
    } else {
      await new Promise(res => setTimeout(res, 300))
      const db = getLocalDb() || []
      const newGame = { id: uuidv4(), ...gameData }
      db.push(newGame)
      saveLocalDb(db)
      return newGame
    }
  },

  // completedAt: `undefined` (default) means "don't touch it" — the caller
  // (App.jsx's handleUpdateStatus) only passes a real value or `null` on an
  // observed Completed transition/exit, matching the presence-gated write
  // pattern used everywhere else in this file.
  // playNext follows the same rule: `false` takes the game off the shortlist in
  // the same write as the status, so the two can't end up contradicting.
  // abandon: { abandonReason?, abandonedAt? }, likewise only the ones to change.
  updateGameStatus: async (id, newStatus, newRating = null, completedAt = undefined, playNext = undefined, abandon = {}) => {
    const token = getToken()
    const dbId = getDbId()
    if (token && dbId) {
      const props = { 'Status': { select: { name: newStatus } } }
      if (newRating !== null) {
        props['Rating'] = { number: newRating }
      } else {
        props['Rating'] = { number: null }
      }
      if (completedAt !== undefined) props['Completed At'] = completedAt ? { date: { start: completedAt } } : { date: null }
      if (playNext !== undefined) props['Play Next'] = { checkbox: playNext }
      if (abandon.abandonReason !== undefined) props['Abandon Reason'] = { select: abandon.abandonReason ? { name: abandon.abandonReason } : null }
      if (abandon.abandonedAt !== undefined) props['Abandoned At'] = { date: abandon.abandonedAt ? { start: abandon.abandonedAt } : null }
      const data = await fetchNotion(`pages/${id}`, 'PATCH', { properties: props })
      return mapPageToGame(data)
    } else {
      await new Promise(res => setTimeout(res, 300))
      const db = getLocalDb() || []
      const index = db.findIndex(g => g.id === id)
      if (index !== -1) {
        db[index].status = newStatus
        db[index].rating = newRating // null clears it, as in Notion
        if (completedAt !== undefined) db[index].completedAt = completedAt
        if (playNext !== undefined) db[index].playNext = playNext
        Object.assign(db[index], abandon)
        saveLocalDb(db)
      }
      return db[index]
    }
  },
  updateGameCover: async (id, coverUrl) => {
    const token = getToken()
    const dbId = getDbId()
    if (token && dbId) {
      const data = await fetchNotion(`pages/${id}`, 'PATCH', {
        cover: {
          type: 'external',
          external: { url: coverUrl }
        }
      })
      return mapPageToGame(data)
    } else {
      await new Promise(res => setTimeout(res, 300))
      const db = getLocalDb() || []
      const index = db.findIndex(g => g.id === id)
      if (index !== -1) {
        db[index].coverUrl = coverUrl
        saveLocalDb(db)
      }
      return db[index]
    }
  },

  // `previous`, when given, is the record the change was made against (what
  // the editor opened with, or what a refresh read). Only properties that
  // differ from it are sent, so fields this save didn't touch keep whatever
  // Notion holds now. Without it the whole record is written, as before.
  updateGame: async (id, gameData, previous = null) => {
    const token = getToken()
    const dbId = getDbId()
    if (token && dbId) {
      let properties = mapGameToProperties(gameData)
      if (previous) {
        properties = diffProperties(mapGameToProperties(previous), properties)
        if (Object.keys(properties).length === 0) return { ...previous, ...gameData }
      }
      const data = await fetchNotion(`pages/${id}`, 'PATCH', { properties })
      return mapPageToGame(data)
    } else {
      await new Promise(res => setTimeout(res, 300))
      const db = getLocalDb() || []
      const index = db.findIndex(g => g.id === id)
      if (index !== -1) {
        db[index] = { ...db[index], ...(previous ? changedGameFields(previous, gameData) : gameData) }
        saveLocalDb(db)
      }
      return db[index]
    }
  },

  deleteGame: async (id) => {
    const token = getToken()
    const dbId = getDbId()
    if (token && dbId) {
      await fetchNotion(`pages/${id}`, 'PATCH', { archived: true })
      return { id, archived: true }
    } else {
      await new Promise(res => setTimeout(res, 300))
      let db = getLocalDb() || []
      db = db.filter(g => g.id !== id)
      saveLocalDb(db)
      return { id, archived: true }
    }
  }
}
