import { NotionPanel } from '../shared/NotionPanel'
import { Modal, SegmentedControl, SettingsToggle } from '../ds'
import { getToken, setToken, clearToken, venuesDb, findingsDb, isLive, clientFor } from './store.js'
import { VENUES_DATABASE_ID } from './notionClient.js'
import { enableNotify, unregisterPeriodicSync, REMINDERS_DB } from './notify.js'
import { ReminderPanel } from '../shared/ReminderPanel'

const NOTIFY_DIAG_KEYS = ['venues', 'prefs', 'snapshot']

const THEMES = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

/**
 * Everything that isn't a venue or a showing.
 *
 * Ordered by how often you'd actually come here: appearance and the view toggles
 * first because they are the ones you revisit, the Notion plumbing below them
 * because it is set once, and help last.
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
        <section>
          <h3 className="settings__head">Appearance</h3>
          <p className="settings__label" id="marquee-theme-label">Theme</p>
          <SegmentedControl options={THEMES} value={prefs.theme} onChange={(theme) => set({ theme })} />
          <p className="settings__hint">
            <strong>System</strong> follows your device, and keeps following it when it changes.
          </p>
        </section>

        <section>
          <h3 className="settings__head">Programme</h3>
          <SettingsToggle
            label="Hide sold-out productions"
            hint={counts.soldOut ? `${counts.soldOut} currently sold out` : 'Runs with no ticket left anywhere'}
            checked={prefs.hideSoldOut}
            onChange={(e) => set({ hideSoldOut: e.target.checked })}
          />
          <SettingsToggle
            label="Show what you’ve ignored"
            hint={counts.ignored ? `${counts.ignored} ignored` : 'Bring ignored productions back into the list so you can un-ignore them'}
            checked={prefs.showIgnored}
            onChange={(e) => set({ showIgnored: e.target.checked })}
          />
          <SettingsToggle
            label="Keep the day’s showings after they start"
            hint="Off by default — a 19:00 concert stops being useful at 19:30"
            checked={prefs.keepToday}
            onChange={(e) => set({ keepToday: e.target.checked })}
          />
          <SettingsToggle
            label="Hide what’s already in Wanderlist"
            hint={counts.kept ? `${counts.kept} fully kept` : 'Runs where every date is already saved'}
            checked={prefs.hideKept}
            onChange={(e) => set({ hideKept: e.target.checked })}
          />
          <SettingsToggle
            label="Swipe to Keep or Ignore"
            hint="On by default — right to Keep, left to Ignore. Turn off to use the buttons only"
            checked={prefs.swipeEnabled}
            onChange={(e) => set({ swipeEnabled: e.target.checked })}
          />
          <SettingsToggle
            label="Compact list"
            hint="Smaller cover, tighter rows — more of the programme on screen at once"
            checked={prefs.compactList}
            onChange={(e) => set({ compactList: e.target.checked })}
          />
        </section>

        <section>
          <h3 className="settings__head">Reminders</h3>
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

        <section>
          <h3 className="settings__head">Notion</h3>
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

        <section>
          <h3 className="settings__head">Help</h3>
          <p className="settings__hint">
            <a href="/marquee-guide.html" target="_blank" rel="noreferrer noopener">
              Read the guide
            </a>{' '}
            — what a check does, how to read “what changed”, and what each failure means.
          </p>
        </section>
      </div>
    </Modal>
  )
}
