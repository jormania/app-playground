// The Check button: starts /recommend in Bucharest, the skill that fills the Radar database, as a Claude
// scheduled task of your own (api/routine-fire.js, RADAR_B.md §33). It runs on Claude's side for some
// minutes, app open or closed, so what is kept here is only when it was started, to know what is new.
import { readJson, removeJson, writeJson } from '../shared/storage'

const LINK_KEY = 'radarb_run_link'
const RUN_KEY = 'radarb_run'
/** After this a run that brought nothing is over: finished with nothing new, or stopped. */
export const RUN_MINUTES = 45

/** `{ task, token }`: the Fire URL and token claude.ai shows for a task with an API trigger. */
export function getLink() { const l = readJson(LINK_KEY, null); return l?.task && l?.token ? l : null }
export function setLink(link) { if (link?.task && link?.token) writeJson(LINK_KEY, { task: link.task.trim(), token: link.token.trim() }); else removeJson(LINK_KEY) }
export const looksLikeTask = (s) => /(^|\/)trig_[A-Za-z0-9]{6,64}(\/fire\/?)?$/.test(String(s ?? '').trim())

/** The run under way, or null: `{ at, session }`. */
export function currentRun(now = Date.now()) {
  const run = readJson(RUN_KEY, null)
  return run?.at && now - run.at < RUN_MINUTES * 60_000 ? run : null
}
export function endRun() { removeJson(RUN_KEY) }

export async function startRun(link = getLink(), fetchImpl = (...a) => fetch(...a)) {
  const res = await fetchImpl('/api/routine-fire', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-routine-token': link.token },
    body: JSON.stringify({ task: link.task, text: 'Started from Radar-B’s Check button.' }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data?.message || String(res.status)), { status: res.status })
  const run = { at: Date.now(), session: data.session ?? null }
  writeJson(RUN_KEY, run)
  return run
}

/** Rows that came into the database after the run began. */
export const addedSince = (events, at) => events.filter((e) => e.addedAt && Date.parse(e.addedAt) >= at).length

/** Without a link, Claude opens with the command written, to send by hand. */
export const BY_HAND = `https://claude.ai/new?q=${encodeURIComponent('/recommend in Bucharest')}`
