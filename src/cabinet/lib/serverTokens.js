// What the jobs on the server say of their own Notion tokens (api/_lib/serverTokens.js).
import { PROXY_URL } from '../../shared/notionClient'

const JOBS = {
  wanderlist: { what: 'Wanderlist’s reminder emails', variable: 'WANDERLIST_NOTION_TOKEN' },
  'click-deck': { what: 'Click Deck’s nightly prices', variable: 'CLICKDECK_NOTION_TOKEN' },
  marquee: { what: 'Marquee in the reminder emails', variable: 'MARQUEE_NOTION_TOKEN' },
}
const SAY = {
  missing: (v) => `not set up. Add ${v} on Vercel, then redeploy.`,
  refused: (v) => `Notion no longer accepts its token. Replace ${v} on Vercel, then redeploy.`,
  closed: (v) => `its token can’t open the database. Replace ${v} on Vercel with the one kept here, then redeploy.`,
  unknown: () => 'couldn’t be checked just now.',
}

/** One line a job, or null when the server couldn't be asked (offline, or running on a laptop). */
export async function serverTokenLines(token) {
  try {
    const res = await fetch(`${PROXY_URL}?mode=server-tokens`, { headers: { 'x-notion-token': token }, cache: 'no-store' })
    const { jobs } = await res.json()
    if (!res.ok || !Array.isArray(jobs)) return null
    return jobs.filter((j) => JOBS[j.id]).map(({ id, state, same }) => {
      const { what, variable } = JOBS[id]
      if (state !== 'ok') return { id, bad: state !== 'unknown', text: `${what}: ${(SAY[state] ?? SAY.unknown)(variable)}` }
      return { id, bad: false, text: same ? `${what}: working.` : `${what}: working, with another token than the one kept here. Replace ${variable} on Vercel before you delete its old integration.` }
    })
  } catch { return null }
}
