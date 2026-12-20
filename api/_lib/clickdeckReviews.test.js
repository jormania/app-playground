import { describe, it, expect, vi, afterEach } from 'vitest'
import { fetchReviewSummary, reviewSummaryUrl, appIdOfReviewUrl, buildReviewPatchProperties, isReviewCheckStale, REVIEW_RECHECK_DAYS } from './clickdeckReviews.js'

const storeItems = (item) => ({ ok: true, json: async () => ({ response: { store_items: item ? [item] : [] } }) })

describe('reviewSummaryUrl', () => {
  it('asks IStoreBrowseService/GetItems for one app with reviews included', () => {
    const url = new URL(reviewSummaryUrl(1395520))
    expect(url.origin + url.pathname).toBe('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/')
    const input = JSON.parse(url.searchParams.get('input_json'))
    expect(input.ids).toEqual([{ appid: 1395520 }])
    expect(input.data_request).toEqual({ include_reviews: true })
    expect(appIdOfReviewUrl(url.toString())).toBe(1395520)
  })
})

describe('fetchReviewSummary', () => {
  afterEach(() => vi.restoreAllMocks())

  it('returns null for a missing appId (no request made)', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await fetchReviewSummary(null)).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns null when the HTTP response is not ok', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }))
    expect(await fetchReviewSummary(4582880)).toBeNull()
  })

  it('returns null when Steam reports a failed lookup or no item at all', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(storeItems({ id: 4582880, success: 15 })))
    expect(await fetchReviewSummary(4582880)).toBeNull()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(storeItems(null)))
    expect(await fetchReviewSummary(4582880)).toBeNull()
  })

  it('returns null on a network error rather than throwing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))
    expect(await fetchReviewSummary(4582880)).toBeNull()
  })

  it('returns a real zero-review result (not null) for a genuinely unreviewed/unreleased game — this is a successful check, not a failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(storeItems({
      id: 4582880, success: 1,
      reviews: { summary_filtered: { review_count: 0, percent_positive: 0, review_score: 0, review_score_label: 'No user reviews' } }
    })))
    expect(await fetchReviewSummary(4582880)).toEqual({ percent: 0, count: 0, desc: 'No user reviews' })
  })

  it('treats a found app with no reviews block as a checked zero, not a failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(storeItems({ id: 4582880, success: 1 })))
    expect(await fetchReviewSummary(4582880)).toEqual({ percent: 0, count: 0, desc: 'No user reviews' })
  })

  it('reads the all-languages summary, not the English-only one', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(storeItems({
      id: 1395520, success: 1,
      reviews: {
        summary_filtered: { review_count: 4068, percent_positive: 95, review_score: 9, review_score_label: 'Overwhelmingly Positive' },
        summary_language_specific: { review_count: 3437, percent_positive: 94, review_score: 8, review_score_label: 'Very Positive' }
      }
    })))
    expect(await fetchReviewSummary(1395520)).toEqual({ percent: 95, count: 4068, desc: 'Overwhelmingly Positive' })
  })
})

describe('buildReviewPatchProperties', () => {
  it('always stamps Review Checked At and writes all three review fields', () => {
    const now = new Date('2026-07-24T00:00:00.000Z')
    const props = buildReviewPatchProperties({ percent: 95.1, count: 9586, desc: 'Overwhelmingly Positive' }, now)
    expect(props['Review Checked At']).toEqual({ date: { start: now.toISOString() } })
    expect(props['Steam Review %']).toEqual({ number: 95.1 })
    expect(props['Steam Review Count']).toEqual({ number: 9586 })
    expect(props['Steam Review Desc']).toEqual({ rich_text: [{ text: { content: 'Overwhelmingly Positive' } }] })
  })

  it('writes an empty rich_text array for a blank desc rather than omitting the property', () => {
    const props = buildReviewPatchProperties({ percent: 0, count: 0, desc: '' })
    expect(props['Steam Review Desc']).toEqual({ rich_text: [] })
  })
})

describe('isReviewCheckStale', () => {
  const now = new Date('2026-07-24T00:00:00.000Z')

  it('is stale when never checked', () => {
    expect(isReviewCheckStale(null, now)).toBe(true)
    expect(isReviewCheckStale(undefined, now)).toBe(true)
  })

  it(`is fresh just under ${REVIEW_RECHECK_DAYS} days`, () => {
    const recent = new Date(now.getTime() - (REVIEW_RECHECK_DAYS - 1) * 24 * 60 * 60 * 1000).toISOString()
    expect(isReviewCheckStale(recent, now)).toBe(false)
  })

  it(`is stale at exactly ${REVIEW_RECHECK_DAYS} days`, () => {
    const exact = new Date(now.getTime() - REVIEW_RECHECK_DAYS * 24 * 60 * 60 * 1000).toISOString()
    expect(isReviewCheckStale(exact, now)).toBe(true)
  })
})
