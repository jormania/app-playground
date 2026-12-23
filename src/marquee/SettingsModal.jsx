import { NotionPanel } from '../shared/NotionPanel'
import { Modal } from '../ds'
import { SharedSettings, Switch } from '../city/SharedSettings.jsx'
import { getToken, setToken, clearToken, venuesDb, findingsDb, isLive, clientFor } from './store.js'
import { VENUES_DATABASE_ID } from './notionClient.js'
import { enableNotify, unregisterPeriodicSync, REMINDERS_DB } from './notify.js'
import { ReminderPanel } from '../shared/ReminderPanel'

import { SettingsLayout } from '../shared/SettingsLayout'
const NOTIFY_DIAG_KEYS = ['venues', 'prefs', 'snapshot']

/**
 * Everything that isn't a venue or a showing.
 *
 * In the order the three city apps share: what is one choice for all three, this app's own list,
 * reminders, then Notion, which is set once. Compact rows are under "Show as", beside the list.
 */
export default function SettingsModal({ open, prefs, onPrefs, counts = {}, onClose, onChanged }) {
  const set = (patch) => onPrefs({ ...prefs, ...patch })

  function toggleNotify(on) {
    set({ notifyEnabled: on })
    void (on ? enableNotify() : unregisterPeriodicSync())
  }

  // An id that can't be read never gets here: the panel refuses it beside its box, so a
  // wrong paste can't quietly fall back to the built-in database.
  function saveConnection({ token, venues, findings }) {
    setToken(token)
    if (venues) venuesDb.set(venues)
    if (findings) findingsDb.set(findings)
    onChanged()
    onClose()
  }

  function disconnect() {
    clearToken()
    onChanged()
    onClose()
  }

  // The credentials on screen, not the ones already stored — see clientFor.
  async function test({ token, venues, findings }) {
    const probe = await clientFor(token, venues, findings).probe()
    const says = (name, r) => (r.ok ? `${name}: ${r.hasRows ? 'reachable' : 'reachable, but empty'}.` : `${name}: ${r.error}`)
    return {
      ok: probe.venues.ok && probe.findings.ok,
      message: [says('Venues', probe.venues), says('Findings', probe.findings)].join(' '),
      details: probe.findings.ok ? undefined : <p>Share the Findings database with your integration in Notion (••• → Connections).</p>,
    }
  }

  return (
    <Modal open={open} title="Settings" onClose={onClose}>
      <div className="settings">
        <SettingsLayout
          reminders={(
            <section>
              <h3 className="ct-section">Reminders</h3>
              <ReminderPanel
                untitled
                what="Your venues are checked in the background, and you hear when tickets open."
                items={[
                  { id: 'tickets', label: 'Notify me when tickets open', on: Boolean(prefs.notifyEnabled), onChange: toggleNotify },
                  { id: 'all', label: 'Also notify about new listings and sold-out', on: Boolean(prefs.notifyAllKinds), onChange: (on) => set({ notifyAllKinds: on }) },
                  { id: 'quiet', label: 'Quiet hours (11pm–8am)', hint: 'What happens overnight waits for one check in the morning.', on: Boolean(prefs.notifyQuietHours), onChange: (on) => set({ notifyQuietHours: on }) },
                ]}
                sample={{ title: 'Marquee', body: 'This is how opening tickets will look.' }}
                diagnostics={{ dbName: REMINDERS_DB, keys: NOTIFY_DIAG_KEYS }}
              />
            </section>
          )}
          notion={(
            <section>
              <h3 className="ct-section">Notion</h3>
              <NotionPanel
                untitled
                guide="/marquee-guide.html"
                without="This is the demo programme."
                connected={isLive()}
                saved={{ token: getToken(), venues: isLive() ? venuesDb.get() : '', findings: isLive() ? findingsDb.get() : '' }}
                links={[
                  { key: 'venues', label: 'Watched Venues database', optional: true, hint: `Empty, the built-in one is used (${VENUES_DATABASE_ID.slice(0, 8)}…).` },
                  { key: 'findings', label: 'Wanderlist Findings database', optional: true, hint: 'Where keeping writes, and what tells you a run is already saved. Share it with your integration too.' },
                ]}
                test={test}
                onSave={saveConnection}
                onDisconnect={disconnect}
              />
            </section>
          )}
        >
          <SharedSettings theme={prefs.theme} swipe={prefs.swipeEnabled} fullscreen={prefs.fullscreen === true} onSet={(name, value) => set({ [name === 'swipe' ? 'swipeEnabled' : name]: value })} />

          <section>
            <h3 className="ct-section">Programme</h3>
            <Switch
              label="Hide sold-out productions"
              hint={counts.soldOut ? `${counts.soldOut} currently sold out` : 'Runs with no ticket left anywhere'}
              checked={prefs.hideSoldOut}
              onChange={(on) => set({ hideSoldOut: on })}
            />
            <Switch
              label="Show what you’ve hidden"
              hint={counts.ignored ? `${counts.ignored} hidden` : 'Back in the list, so you can bring them back for good'}
              checked={prefs.showIgnored}
              onChange={(on) => set({ showIgnored: on })}
            />
            <Switch
              label="Keep the day’s showings after they start"
              hint="Off by default — a 19:00 concert stops being useful at 19:30"
              checked={prefs.keepToday}
              onChange={(on) => set({ keepToday: on })}
            />
            <Switch
              label="Hide what’s already in Wanderlist"
              hint={counts.kept ? `${counts.kept} fully kept` : 'Runs where every date is already saved'}
              checked={prefs.hideKept}
              onChange={(on) => set({ hideKept: on })}
            />
          </section>
        </SettingsLayout>

      </div>
    </Modal>
  )
}
