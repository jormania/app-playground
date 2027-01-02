// End Credits' service worker, scoped to /end-credits-react.html. Caching is the shared script's (CLAUDE.md, "Service
// workers"); here is the notification on the day an episode comes out (NOTIFICATIONS.md, src/end-credits/app/reminders.ts).
importScripts('/shared-sw-core.js', '/shared-notify-idb.js')
self.sharedSwCore({ cache: 'end-credits-cache-v1', prefix: 'end-credits-' })

const DB = 'end-credits-reminders'
const APP = '/end-credits-react.html'
/** Not in the night. */
const FROM_HOUR = 9
/** The browser wakes this when it likes, so a day that went by unsaid is still said this many days later. */
const LATE = 2
const MOST_KEPT = 200
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Whole days since a "2027-01-08", by the device's own calendar. */
function daysSince(day, now) {
  const [y, m, d] = String(day).split('-').map(Number)
  return Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(y, m - 1, d)) / 86400000)
}
function outWords(day, now) {
  const n = daysSince(day, now)
  return n === 0 ? 'today' : n === 1 ? 'yesterday' : `since ${WEEKDAYS[new Date(now.getFullYear(), now.getMonth(), now.getDate() - n).getDay()]}`
}
async function sayWhatIsOut(now = new Date()) {
  const [state, kept] = await Promise.all(['state', 'sent'].map((k) => self.sharedNotifyIdb.get(DB, 'kv', k)))
  if (!state || !state.on || now.getHours() < FROM_HOUR) return
  const sent = Array.isArray(kept) ? kept : []
  const out = (state.soon || []).filter((e) => { const n = daysSince(e.day, now); return n >= 0 && n <= LATE && !sent.includes(e.id) })
  if (!out.length) return
  const one = out.length === 1 ? out[0] : null
  await self.registration.showNotification(one ? `${one.title} ${one.ep}` : 'New episodes', {
    body: one ? `Out ${outWords(one.day, now)}` : out.map((e) => `${e.title} ${e.ep}, ${outWords(e.day, now)}`).join('\n'),
    tag: 'end-credits-upcoming', icon: '/coneofcold-icon-192.png', data: { at: one ? one.at : '#/now' },
  })
  await self.sharedNotifyIdb.set(DB, 'kv', 'sent', [...sent, ...out.map((e) => e.id)].slice(-MOST_KEPT))
}

self.addEventListener('periodicsync', (e) => { if (e.tag === 'end-credits-upcoming') e.waitUntil(sayWhatIsOut().catch(() => {})) })
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
    const open = all.find((c) => c.url.includes('end-credits-react'))
    return open ? open.focus() : self.clients.openWindow(APP + ((e.notification.data && e.notification.data.at) || ''))
  }))
})
