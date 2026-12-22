// Starts one Claude scheduled task ("routine") from a button in an app. Radar-B's Check uses it to
// run /recommend in Bucharest, which is what fills the Radar database (RADAR_B.md §33).
//
// A relay for the same reason as notion.js: the endpoint isn't meant for browsers. Stateless too:
// the token is the person's own, sent with each request and stored only in their browser. It belongs
// to one task and can do nothing but start it. Only that one Anthropic address can be reached from
// here, whatever is sent.
import { originAllowed, rateLimited, clientIp } from './_shared.js'

const TASK = /^trig_[A-Za-z0-9]{6,64}$/

/** The task's id, out of the Fire URL claude.ai shows (or the id alone), or null. */
export function taskId(raw) {
  const text = String(raw ?? '').trim()
  const id = /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/([^/?#]+)\/fire\/?$/.exec(text)?.[1] ?? text
  return TASK.test(id) ? id : null
}

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ message: 'Use POST.' }); return }
  if (!originAllowed(req.headers.origin)) { res.status(403).json({ message: 'Origin not allowed.' }); return }
  if (rateLimited(clientIp(req))) { res.status(429).json({ message: 'Too many requests — try again shortly.' }); return }

  const token = req.headers['x-routine-token']
  if (!token) { res.status(401).json({ message: 'Missing token.' }); return }
  let body = req.body || {}
  if (typeof body === 'string') { try { body = JSON.parse(body) } catch { body = {} } }
  const id = taskId(body.task)
  if (!id) { res.status(400).json({ message: 'That is not a scheduled task’s Fire URL.' }); return }

  try {
    const r = await fetch(`https://api.anthropic.com/v1/claude_code/routines/${id}/fire`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'experimental-cc-routine-2026-04-01', 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: String(body.text ?? '').slice(0, 2000) }),
    })
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { res.status(r.status).json({ message: data?.error?.message || `Claude answered ${r.status}.` }); return }
    res.status(200).json({ session: data.claude_code_session_url ?? null })
  } catch {
    res.status(502).json({ message: 'Couldn’t reach Claude.' })
  }
}
