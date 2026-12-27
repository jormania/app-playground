// The curator: builds each job's request, calls Claude from the browser with
// the listener's own key — the same way every app in the playground does
// (src/shared/anthropic.ts: BYO key, `anthropic-dangerous-direct-browser-access`,
// nothing stored anywhere but this device) — validates what comes back, and
// asks once more with the problems if needed.
//
// Plain JS with curator.d.ts beside it, like domain/identity.js: the prompts
// and validators were written for a server first and stay framework-free.
//
// Facts vs curation (LONG_LISTEN.md §5): what Claude returns here is the
// CURATORIAL layer — choices, sequencing, explanations, what to listen for, and
// a proposed recording by name. Nothing here is trusted as metadata. Each
// proposed recording is verified against Spotify before it gets a link, and
// resource URLs are only kept if they came back from a real web search in the
// same response.
import { MODEL_HAIKU, MODEL_SONNET, noThinking } from '../../shared/models.js'
import { requestAnthropic } from '../../shared/anthropic'
import { CuratorUnavailable, friendly } from '../curation/api'
import { BACK_VOICE, PROMPTS, SIDE_VOICE, VOICE } from './prompts.js'
import {
  validateThemes, validateProgramme, stripRepeats, enforceVariety, validateTaste, validateContinuity,
  validateBackground, validateExplain, validateCompare, validateResources, extractJsonObject, weekAdjusted, validateCompanion, validateTags, validateConcert, validateSeason, validateDefine, validatePrepare, validatePortrait, validateSketch, validateEvenings,
} from './validate.js'
import { sittingMaxWorks } from '../domain/sittings'

export const MODEL = MODEL_SONNET

/**
 * The curating itself — directions, programmes, a second perspective — stays on
 * Sonnet: it is what the listener is paying for. The jobs around it read and
 * summarise (taste from feedback, a thread's week, a little more context, and
 * further reading found by web search) and go to Haiku at a twentieth of the
 * price. Each job's prompt and validator are the same on either model.
 *
 * Reading a concert programme stays on Sonnet: a screenshot of a Romanian
 * hall's page, read into works Spotify can find, is a job where knowing the
 * repertoire is the point, and it comes up a few times a month (a few cents).
 * So does preparing for a concert (the same reading, and a recording to hear
 * first chosen from the repertoire). A term in the notes and a composer's
 * portrait are written once each and kept: Haiku. So are next week's sketches:
 * a title and a line per slot, redrafted on a tap, written properly on the day.
 */
const MODEL_FOR = { taste: MODEL_HAIKU, continuity: MODEL_HAIKU, explain: MODEL_HAIKU, background: MODEL_HAIKU, resources: MODEL_HAIKU, companion: MODEL_HAIKU, tags: MODEL_HAIKU, define: MODEL_HAIKU, portrait: MODEL_HAIKU, sketch: MODEL_HAIKU, evenings: MODEL_HAIKU }
export function modelFor(op) {
  return MODEL_FOR[op] ?? MODEL
}

const MAX_CONTEXT_CHARS = 150_000

/** The listener-facing framing for each job, ahead of the JSON context. */
const LEADS = {
  themes: (p) => `Today is ${p.today}, the listening week ${p.week?.label ?? p.week?.key}. ${p.rework ? 'Rework this week\'s three directions for the settings the listener changed (rework): the same three, keeping their ground.' : 'Propose this week\'s three directions.'}`,
  programme: (p) => `Build the programme for this week's chosen direction, "${p.option?.title}". ${p.thread ? `This RETURNS to the thread "${p.thread.title}" (stage ${p.thread.stage}): continue it — new route, new works, new interpretations — never restart it. Works already covered in this thread are listed under thread.covered.` : 'This is a new theme.'}`,
  taste: () => 'Here is the current understanding of the listener\'s taste and their new feedback. Return only new or changed observations.',
  continuity: (p) => `The week ${p.exploration?.weekKey} of the thread "${p.thread?.title}" has ended. Update the thread.`,
  explain: (p) => `The listener asked for more context on ${p.item?.composer} — ${p.item?.workTitle}${p.question ? `, with this question: "${p.question}"` : ''}.`,
  compare: (p) => `The listener wants a second perspective on ${p.work?.composer} — ${p.work?.title}.`,
  resources: (p) => `Find resources for this week's programme, "${p.programme?.title}".`,
  concert: (p) => (p.today
    ? `Read this concert programme. Today is ${p.today}. If it shows no year, give the date the latest year that puts it on or before today: a concert is kept once it has been heard.`
    : `Read this concert programme. If it shows no year, it is ${p.year}.`),
  season: (p) => `Write the season in review for ${p.season?.label ?? 'these weeks'}.`,
  companion: (p) => `Write the listening companion for ${p.works?.length ?? 0} recording(s) in "${p.programme?.title}": one note per movement.`,
  tags: (p) => `Say in which movement each "listen for" point happens, for ${p.works?.length ?? 0} work(s) in "${p.programme?.title}".`,
  define: (p) => `Define "${p.term}".`,
  prepare: (p) => `Prepare the listener for this concert on ${p.event?.date} at ${p.event?.venue}: "${p.event?.title}".`,
  portrait: (p) => `Write the portrait of ${p.composer}.`,
  evenings: (p) => `Pitch three evenings for tonight, ${p.minutes} minutes${p.request ? `, for this request: "${p.request}"` : ''}.`,
  sketch: (p) => (p.nudge
    ? `Redraft the ${p.nudge.sketch?.mood} sketch for the week ${p.week?.label ?? p.week?.key} the way the listener asked: "${p.nudge.words}".`
    : `Sketch next week (${p.week?.label ?? p.week?.key}): ${(p.slots ?? []).join(', ')}.`),
}

export function buildUserContent(op, payload) {
  const json = JSON.stringify(payload)
  if (json.length > MAX_CONTEXT_CHARS) throw new CuratorUnavailable('failed', 'The listening history is too large to send in one go.')
  return `${LEADS[op](payload)}\n\n<listener_context>\n${json}\n</listener_context>`
}

/**
 * The wire body for one structured job. Exported so the live API check
 * (scripts/anthropic.live.test.js) sends exactly this.
 */
export function curatorBody(op, userContent) {
  const prompt = PROMPTS[op]
  return {
    model: modelFor(op),
    max_tokens: prompt.maxTokens,
    thinking: { type: 'adaptive' },
    system: [{ type: 'text', text: prompt.system, cache_control: { type: 'ephemeral' } }],
    output_config: { effort: prompt.effort, format: { type: 'json_schema', schema: prompt.schema } },
    messages: [{ role: 'user', content: userContent }],
  }
}

/** The wire body for one turn of the resource search. Exported for the live check. */
export function resourcesBody(userContent, priorTurns = []) {
  const prompt = PROMPTS.resources
  return {
    model: modelFor('resources'),
    max_tokens: prompt.maxTokens,
    thinking: { type: 'adaptive' },
    system: [{ type: 'text', text: prompt.system, cache_control: { type: 'ephemeral' } }],
    output_config: { effort: prompt.effort },
    tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: prompt.maxSearches }],
    messages: [{ role: 'user', content: userContent }, ...priorTurns],
  }
}

/**
 * The smallest real request, for Settings → "Test the key". Exported for the
 * live check. No thinking: it only has to prove the key and the model answer.
 */
export function pingBody() {
  return {
    model: MODEL,
    // Sonnet 5.6 may think a little even at its lowest setting, and that counts here.
    max_tokens: 256,
    ...noThinking(MODEL),
    messages: [{ role: 'user', content: 'Reply with the single word: ready' }],
  }
}

/** Anthropic keys look like this; anything else is refused before it costs a call. */
export function looksLikeAnthropicKey(key) {
  return typeof key === 'string' && /^sk-ant-[A-Za-z0-9_-]{20,}$/.test(key.trim())
}

/**
 * One Messages API call with the listener's key, as a `send(body) → message`.
 * Every failure becomes a CuratorUnavailable with words a listener can read;
 * nothing from Anthropic's error body is shown.
 */
/**
 * How long one request may take before it is given up. A programme of a dozen
 * works can take a couple of minutes; a stalled connection used to leave
 * "building it…" on the screen for good, and the week's other choices locked.
 */
export const REQUEST_TIMEOUT_MS = 240_000

const TOO_LONG = 'The curator took too long to answer. Nothing was lost — try again.'

const timedOut = (e) => e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')

export function anthropicSender(apiKey, fetchImpl, timeoutMs = REQUEST_TIMEOUT_MS) {
  return async (body) => {
    const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined
    let res
    try {
      res = await requestAnthropic(apiKey, body, { ...(fetchImpl ? { fetchImpl } : {}), ...(signal ? { signal } : {}) })
    } catch (e) {
      // Given up as too slow is not offline: said as it is, and never retried by itself (it may have been paid for).
      if (timedOut(e)) throw new CuratorUnavailable('failed', TOO_LONG)
      throw new CuratorUnavailable('offline', friendly('offline'))
    }
    if (res.status === 401 || res.status === 403) throw new CuratorUnavailable('bad-key', friendly('bad-key'))
    if (res.status === 429 || res.status === 529) throw new CuratorUnavailable('busy', friendly('busy'))
    if (!res.ok) throw new CuratorUnavailable('failed', friendly('failed'))
    try {
      return await res.json()
    } catch (e) {
      throw new CuratorUnavailable(timedOut(e) ? 'failed' : 'offline', timedOut(e) ? TOO_LONG : friendly('offline'))
    }
  }
}

function textOf(message) {
  return (message.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('')
}

async function structured(send, op, userContent) {
  const message = await send(curatorBody(op, userContent))
  if (message.stop_reason === 'refusal') throw new CuratorUnavailable('declined', friendly('declined'))
  if (message.stop_reason === 'max_tokens') throw new CuratorUnavailable('failed', 'The curator ran out of room. Try again.')
  // Sonnet 5.6's own word for an answer that couldn't keep to the schema.
  if (message.stop_reason === 'schema_enforcement_failed') throw new CuratorUnavailable('failed', 'The curator returned something unreadable. Try again.')
  const text = textOf(message)
  try {
    return { output: JSON.parse(text), text }
  } catch {
    throw new CuratorUnavailable('failed', 'The curator returned something unreadable. Try again.')
  }
}

/**
 * Run one structured job, validate, and if there are problems ask once more
 * with them listed. The retry is a fresh single-turn request that carries the
 * previous answer as data, so no conversation history (or thinking block) is
 * ever replayed or edited.
 */
async function withRetry(send, op, payload, validate) {
  const userContent = buildUserContent(op, payload)
  const first = await structured(send, op, userContent)
  const checked = validate(first.output)
  // Problems the code fixes afterwards (validate's `mendable`) never cost a retry.
  const mendable = new Set(checked.mendable ?? [])
  if (checked.problems.every((p) => mendable.has(p))) return { ...checked, attempts: 1 }

  // Said to the listener: the wait is about to double, for a reason.
  send.onRetry?.()
  const correction = `${userContent}\n\n<previous_answer>\n${first.text}\n</previous_answer>\n\nYour previous answer had these problems. Return the full corrected JSON:\n- ${checked.problems.join('\n- ')}`
  const second = await structured(send, op, correction)
  return { ...validate(second.output), attempts: 2 }
}

// ── the jobs ──────────────────────────────────────────────────────────────

export async function generateThemes(send, payload) {
  const threadIds = (payload.context?.threads ?? []).map((t) => t.themeId)
  const pairs = payload.context?.preferences?.pairs !== false
  const r = await withRetry(send, 'themes', payload, (o) => validateThemes(o, { threadIds, pairs, shaped: payload.shaped }))
  if (r.value.options.length !== 3 || r.problems.some((p) => /exactly three|one immersive|title and a pitch/.test(p))) {
    throw new CuratorUnavailable('failed', 'The curator could not settle on three directions. Try again.')
  }
  return { options: r.value.options, promptVersion: PROMPTS.themes.version, model: MODEL }
}

/** The longest a side-room work may run, in minutes: an album longer is offered as a part of an hour or less, or not at all. */
export const SIDE_MAX_MINUTES = 60
/** The back room's: a CD's length, so a double album is offered as one disc of it (curator/prompts.js `BACK_VOICE`). */
export const BACK_MAX_MINUTES = 80

/** Leave out every work the curator says runs longer than `max` minutes, and any section left empty. */
export function dropTooLong(value, max) {
  const sections = value.sections
    .map((s) => ({ ...s, items: s.items.filter((i) => !(typeof i.minutes === 'number' && i.minutes > max)) }))
    .filter((s) => s.items.length)
  return { ...value, sections }
}

export async function curateProgramme(send, payload) {
  const covered = payload.thread?.covered?.works ?? []
  const returning = Boolean(payload.thread)
  // This week's mood moves the standing preferences a step for this week only.
  const preferences = weekAdjusted(payload.preferences ?? {}, payload.thisWeek)
  // "More of this theme" and a sitting for tonight are sized by themselves, not by the week's length.
  const sized = payload.extension || payload.sitting ? { ...preferences, timePerWeek: undefined } : preferences
  // "One work, two ways" is a pair by definition, whatever the standing preference says.
  if (payload.sitting?.shape === 'two-ways') sized.pairs = true
  const form = payload.option?.form ?? 'theme'
  const r = await withRetry(send, 'programme', payload, (o) => validateProgramme(o, { covered, returning, preferences: sized, form }))
  // An extension is a companion to the week, not sized by it: the variety rules
  // still hold, the length cap is the widest week's.
  // A sitting is one evening: forty-five minutes holds three works at most, an hour four, two hours six.
  const minutes = payload.sitting ? payload.sitting.minutes ?? (payload.sitting.hours === 1 ? 60 : 120) : 0
  // The side room's works are albums and four-minute cues alike: its evening is sized by minutes (about four a
  // work at the most), and its week by the curator's own sense of the time, never cut to a count of works.
  // The back room's albums are sized the same way (26 December 2026).
  const side = payload.line === 'side' || payload.line === 'back'
  const sittingMax = payload.sitting ? (side ? Math.min(16, Math.max(sittingMaxWorks(minutes), Math.ceil(minutes / 4))) : sittingMaxWorks(minutes)) : undefined
  let value = enforceVariety(r.value, preferences, sittingMax ? { maxWorks: sittingMax, form, evening: true } : payload.extension || side ? { maxWorks: 16, form } : { form })
  let removedRepeats = 0
  if (r.repeats > 0) {
    const before = value.sections.reduce((n, s) => n + s.items.length, 0)
    value = stripRepeats(value, covered)
    removedRepeats = before - value.sections.reduce((n, s) => n + s.items.length, 0)
  }
  // The side room's hour (14 December 2026, the owner's rule): a work the curator says runs longer is left out.
  if (side) value = dropTooLong(value, payload.line === 'back' ? BACK_MAX_MINUTES : SIDE_MAX_MINUTES)
  const count = value.sections.reduce((n, s) => n + s.items.length, 0)
  // A sitting may be one long work (the "one work" shape, or a side-room album); a week needs at least three.
  if (count < (payload.sitting ? 1 : 3) || !value.title) throw new CuratorUnavailable('failed', 'The curator could not assemble a programme. Try again.')
  return { programme: value, removedRepeats, promptVersion: PROMPTS.programme.version, model: MODEL }
}

export async function interpretTaste(send, payload) {
  const feedbackIds = (payload.feedback ?? []).map((f) => f.id)
  const observationIds = (payload.profile?.observations ?? []).map((o) => o.id)
  const r = await withRetry(send, 'taste', payload, (o) => validateTaste(o, { feedbackIds, observationIds }))
  return { ...r.value, promptVersion: PROMPTS.taste.version }
}

export async function planContinuity(send, payload) {
  const r = await withRetry(send, 'continuity', payload, validateContinuity)
  return { ...r.value, promptVersion: PROMPTS.continuity.version }
}

export async function explainWork(send, payload) {
  const r = await withRetry(send, 'explain', payload, validateExplain)
  if (!r.value.body) throw new CuratorUnavailable('failed', 'The curator had nothing to add this time.')
  return { ...r.value, promptVersion: PROMPTS.explain.version }
}

export async function writeBackground(send, payload) {
  const r = await withRetry(send, 'background', payload, validateBackground)
  return { ...r.value, promptVersion: PROMPTS.background.version }
}

export async function writeCompanion(send, payload) {
  const works = (payload.works ?? []).map((w) => ({ key: w.key }))
  const r = await withRetry(send, 'companion', payload, (o) => validateCompanion(o, { works }))
  if (!r.value.works.length) throw new CuratorUnavailable('failed', 'The curator had nothing to add this time.')
  return { ...r.value, promptVersion: PROMPTS.companion.version }
}

/** "Listen for" tied to movements, for a programme written before the curator was asked to (Haiku, once). */
export async function tagListenFor(send, payload) {
  const works = (payload.works ?? []).map((w) => ({ key: w.key, count: (w.listenFor ?? []).length }))
  const r = await withRetry(send, 'tags', payload, (o) => validateTags(o, { works }))
  return { ...r.value, promptVersion: PROMPTS.tags.version }
}

/**
 * A concert programme, read from a screenshot (Sonnet, image in — a few
 * cents). One attempt: the listener checks the result in a form.
 * payload: { image: { mediaType, data (base64) }, year }
 */
export async function readConcert(send, payload) {
  const { image, ...rest } = payload ?? {}
  if (!image?.data) throw new CuratorUnavailable('failed', 'There was no picture to read.')
  const content = [
    { type: 'image', source: { type: 'base64', media_type: image.mediaType || 'image/jpeg', data: image.data } },
    { type: 'text', text: LEADS.concert(rest) },
  ]
  const { output } = await structured(send, 'concert', content)
  const { value, problems } = validateConcert(output)
  if (problems.length) throw new CuratorUnavailable('failed', 'No works could be read from that picture. Try a clearer screenshot, or type it in.')
  return { ...value, promptVersion: PROMPTS.concert.version }
}

export async function compareInterpretations(send, payload) {
  const r = await withRetry(send, 'compare', payload, (o) => validateCompare(o, { current: payload.current, alreadyHeard: payload.alreadyHeard, standIn: Boolean(payload.mustBeOnSpotify) }))
  if (r.problems.length) throw new CuratorUnavailable('failed', 'The curator could not find a contrasting recording.')
  return { ...r.value, promptVersion: PROMPTS.compare.version }
}

/** Every web_search_result the model actually received, across all turns. */
export function searchResultsOf(messages) {
  const out = []
  for (const m of messages) {
    for (const block of m.content ?? []) {
      if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
        for (const r of block.content) if (r.type === 'web_search_result' && r.url) out.push({ url: r.url, title: r.title ?? '' })
      }
    }
  }
  return out
}

/**
 * Resources, found with Anthropic's own web search. A URL survives only if it
 * appeared in a search result in these very responses. (A browser can't check
 * a foreign page for a 404 — CORS — so that check went with the server.)
 */
export async function findResources(send, payload) {
  const userContent = buildUserContent('resources', payload)
  const responses = []
  let prior = []
  // A server-tool turn can pause mid-search; continuing means sending its
  // content back as the assistant turn, append-only.
  for (let turn = 0; turn < 3; turn++) {
    const message = await send(resourcesBody(userContent, prior))
    responses.push(message)
    if (message.stop_reason === 'refusal') throw new CuratorUnavailable('declined', friendly('declined'))
    if (message.stop_reason !== 'pause_turn') break
    prior = [...prior, { role: 'assistant', content: message.content }]
  }
  // Cut off (out of room, or still searching after three turns) is not "nothing trustworthy turned up":
  // said as a failure, the programme isn't marked as searched and the listener can ask again.
  const last = responses[responses.length - 1]
  if (last.stop_reason === 'max_tokens' || last.stop_reason === 'pause_turn') throw new CuratorUnavailable('failed', friendly('failed'))
  const results = searchResultsOf(responses)
  const parsed = extractJsonObject(textOf(last))
  const { value, dropped } = validateResources(parsed, results)
  return { ...value, dropped: dropped.length, promptVersion: PROMPTS.resources.version }
}

export async function ping(send) {
  const message = await send(pingBody())
  return { ok: true, model: message.model }
}

/**
 * The season in review (Sonnet: a page of prose read once every twelve
 * weeks, so the writing is worth it). One correction at most; the works it
 * offers again are kept to those the listener met.
 */
export async function writeSeason(send, payload) {
  const met = [...(payload.heard ?? []), ...(payload.started ?? [])].map((h) => ({ composer: h.composer, work: h.work }))
  const r = await withRetry(send, 'season', payload, (o) => validateSeason(o, { met }))
  if (r.problems.length) throw new CuratorUnavailable('failed', 'The curator could not write the season just now. Try again.')
  return { ...r.value, promptVersion: PROMPTS.season.version }
}

/** A term from the notes, defined once (Haiku). */
export async function defineTerm(send, payload) {
  const r = await withRetry(send, 'define', payload, validateDefine)
  if (r.problems.length) throw new CuratorUnavailable('failed', 'The curator had nothing to add this time.')
  return { ...r.value, promptVersion: PROMPTS.define.version }
}

/** Before a concert: its programme read from the hall's listing, and a short preparation (Sonnet, once per concert). */
export async function prepareConcert(send, payload) {
  const r = await withRetry(send, 'prepare', payload, validatePrepare)
  if (r.problems.length) throw new CuratorUnavailable('failed', 'The curator could not prepare this concert just now. Try again.')
  return { ...r.value, promptVersion: PROMPTS.prepare.version }
}

/** A composer's portrait, written once (Haiku). */
export async function writePortrait(send, payload) {
  const r = await withRetry(send, 'portrait', payload, validatePortrait)
  if (r.problems.length) throw new CuratorUnavailable('failed', 'The curator had nothing to add this time.')
  return { ...r.value, promptVersion: PROMPTS.portrait.version }
}

/** Next week's sketches (Haiku): one line per slot asked for, or one slot redrafted with the listener's nudge. */
export async function sketchWeek(send, payload) {
  const slots = payload.nudge ? [payload.nudge.sketch?.mood].filter(Boolean) : (payload.slots ?? [])
  const r = await withRetry(send, 'sketch', payload, (o) => validateSketch(o, { slots, avoid: payload.avoid ?? [] }))
  if (r.value.sketches.length !== slots.length) throw new CuratorUnavailable('failed', 'The curator couldn’t sketch next week just now. Try again.')
  return { ...r.value, promptVersion: PROMPTS.sketch.version }
}

/** Three evenings pitched for tonight (Haiku): a title, a line and a shape each, before one is written. */
export async function pitchEvenings(send, payload) {
  const r = await withRetry(send, 'evenings', payload, (o) => validateEvenings(o, { shape: payload.shape }))
  if (r.value.evenings.length !== 3) throw new CuratorUnavailable('failed', 'The curator couldn’t pitch three evenings just now. Try again.')
  return { ...r.value, promptVersion: PROMPTS.evenings.version }
}

export const JOBS = {
  ping,
  themes: generateThemes,
  programme: curateProgramme,
  taste: interpretTaste,
  continuity: planContinuity,
  explain: explainWork,
  background: writeBackground,
  compare: compareInterpretations,
  resources: findResources,
  companion: writeCompanion,
  tags: tagListenFor,
  concert: readConcert,
  season: writeSeason,
  define: defineTerm,
  prepare: prepareConcert,
  portrait: writePortrait,
  sketch: sketchWeek,
  evenings: pitchEvenings,
}

/**
 * The curator as the app uses it: `call(op, payload)`, with the key read
 * fresh from Settings on every call. `send` can be injected for tests.
 */
export function directCurator(getKey, { fetchImpl, send, onUsage, onProgress } = {}) {
  return {
    async call(op, payload) {
      const job = JOBS[op]
      if (!job) throw new CuratorUnavailable('failed', friendly('failed'))
      const key = (getKey() ?? '').trim()
      if (!send) {
        if (!key) throw new CuratorUnavailable('locked', friendly('locked'))
        if (!looksLikeAnthropicKey(key)) throw new CuratorUnavailable('bad-key', 'That doesn’t look like an Anthropic key — it starts with sk-ant-.')
      }
      const base = send ?? anthropicSender(key, fetchImpl)
      // Every request's usage, as Anthropic reports it, for Settings → Development.
      const metered = onUsage
        ? async (body) => {
            const message = await base(body)
            try { onUsage(op, message?.model ?? body.model, message?.usage) } catch { /* never let accounting break a job */ }
            return message
          }
        : base
      // A call from the side room (app/room.ts) is the same job under the side room's brief: its voice in place
      // of the journal's at the head of the job's prompt, everything below it shared.
      const room = payload?.line === 'side' ? inSideRoom : payload?.line === 'back' ? inBackRoom : (body) => body
      // Told as a job starts, asks again after an answer that wouldn't do, and ends: the app says so when a wait runs long.
      const told = async (body) => metered(room(body))
      told.onRetry = () => { try { onProgress?.(op, 'retry') } catch { /* never let telling break a job */ } }
      try { onProgress?.(op, 'start') } catch { /* as above */ }
      try {
        return await job(told, payload ?? {})
      } finally {
        try { onProgress?.(op, 'end') } catch { /* as above */ }
      }
    },
  }
}

/** A request's system prompt with the side room's brief where the journal's stands (curator/prompts.js `SIDE_VOICE`). */
export function inSideRoom(body) {
  return underBrief(body, SIDE_VOICE)
}
/** The same, with the back room's brief (curator/prompts.js `BACK_VOICE`). */
export function inBackRoom(body) {
  return underBrief(body, BACK_VOICE)
}
function underBrief(body, brief) {
  const system = (body.system ?? []).map((b) => (b.type === 'text' && b.text.startsWith(VOICE) ? { ...b, text: brief + b.text.slice(VOICE.length) } : b))
  return { ...body, system }
}

export { promptVersions } from './prompts.js'
export { BACK_VOICE, SIDE_VOICE, VOICE } from './prompts.js'
