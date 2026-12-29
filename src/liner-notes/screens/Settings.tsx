import { useMemo } from 'react'
import { SegmentedControl, SelectField, SettingsToggle } from '../../ds'
import { BackupPanel } from '../../shared/BackupPanel'
import { NotionPanel } from '../../shared/NotionPanel'
import { parseNotionId } from '../../shared/notionId'
import { SettingsLayout } from '../../shared/SettingsLayout'
import { useNotes } from '../app/state'
import { usePhone } from '../app/usePhone'
import { EveryFile } from '../components/bits'
import type { ThemeChoice } from '../app/theme'
import { backupSource } from '../store/backup'
import { linkTo, look } from '../store/notion'
import { CARDS, connected } from '../store/settings'
import styles from '../styles/ui.module.css'

/** Look without changing anything. */
export async function testNotion({ token, page }: Record<string, string>) {
  const found = await look(linkTo(token, parseNotionId(page)))
  const both = found.albums && found.todos
  return { ok: true, message: both ? 'Connected. Both databases are on the page.' : found.albums || found.todos ? 'Connected. One of the two databases is there; the other is made on saving.' : 'Connected. The page has no databases yet: the app makes its two there on saving.' }
}

export function Settings({ theme, setTheme }: { theme: ThemeChoice; setTheme: (t: ThemeChoice) => void }) {
  const { settings, updateSettings, showing, show, sync, syncNow, store, reload, erase, ask, toast, pickPlayer, readPlayer } = useNotes()
  const source = useMemo(() => backupSource(store, async () => { show('mine'); await reload() }), [store, reload, show])
  const on = connected(settings)
  // The player and the Music folder are the computer's: a phone is only asked about the card.
  const desk = !usePhone() && 'showDirectoryPicker' in globalThis
  return (
    <div className={styles.settings}>
      <h1 className={styles.title}>Settings</h1>
      <SettingsLayout
        notion={
          <section className={styles.panel}>
            <NotionPanel
              connected={on} saved={{ token: settings.notionToken, page: settings.notionPage }} without="Everything is kept on this device, and nowhere else."
              links={[{ key: 'page', label: 'Liner Notes page', hint: 'Any page you’ve shared with your integration. Albums and To do are kept there.' }]}
              guide="/liner-notes-guide.html#notion" test={testNotion}
              onSave={({ token, page }) => { updateSettings({ notionToken: token, notionPage: parseNotionId(page) }); show('mine') }}
              onDisconnect={() => updateSettings({ notionToken: '' })}
              actions={<button type="button" className={styles.small} disabled={sync.state === 'busy' || showing === 'demo'} onClick={() => void syncNow()}>{sync.state === 'busy' ? (sync.total ? `Sending ${sync.done} of ${sync.total}` : 'Syncing…') : 'Sync now'}</button>}
            >
              {on && showing === 'demo' && <p>The demo never goes to Notion. <button type="button" className={styles.link} onClick={() => show('mine')}>Show my player</button></p>}
              {on && sync.state === 'failed' && <p className={styles.warn}>{sync.error}</p>}
              {on && <p><a href={`https://www.notion.so/${settings.notionPage}`} target="_blank" rel="noopener noreferrer">Open the page in Notion</a></p>}
            </NotionPanel>
          </section>
        }
        backup={
          <section className={styles.panel}>
            <BackupPanel source={source} what="what is on your player, your notes and the list" intro={on ? 'Notion already has a full copy. A file of your own is an extra.' : undefined} without="the music, the covers and your Notion token" />
          </section>
        }
        erase={
          <section className={styles.panel}>
            <h2>{showing === 'demo' ? 'Start the demo over' : 'Erase everything on this device'}</h2>
            <p className={styles.quiet}>{showing === 'demo' ? 'Puts the demo back to how it began.' : `Clears the albums, notes and list from this device. The player${on ? ' and Notion are' : ' is'} not touched.`}</p>
            <button type="button" className={styles.small} onClick={async () => {
              if (showing === 'mine' && !(await ask({ title: 'Erase everything on this device?', message: on ? 'What’s in Notion comes back at the next sync, unless you disconnect it first.' : 'Without Notion or a backup, your notes and the list can’t be brought back. The albums can be read again.', yes: 'Erase it', danger: true }))) return
              await erase()
              toast(showing === 'demo' ? 'The demo is back to how it began' : 'Cleared')
            }}>{showing === 'demo' ? 'Reset the demo' : 'Erase it all'}</button>
          </section>
        }
      >
        <section className={styles.panel}>
          <h2>Showing</h2>
          <SegmentedControl label="Showing" value={showing} onChange={(v) => show(v as 'demo' | 'mine')} options={[{ value: 'mine', label: 'My player' }, { value: 'demo', label: 'The demo' }]} />
          <p className={styles.quiet}>The demo is a made-up collection to play with. It never mixes with yours.</p>
        </section>
        <section className={styles.panel}>
          <h2>Look</h2>
          <SegmentedControl label="Look" value={theme} onChange={(v) => setTheme(v as ThemeChoice)} options={[{ value: 'system', label: 'Like my device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </section>
        <section className={styles.panel}>
          <h2>{desk ? 'The player and your Music folder' : 'The player'}</h2>
          <SelectField label="Memory card" hint="So the app can work out how much room is left." value={settings.cardGb} onChange={(e) => updateSettings({ cardGb: Number(e.target.value) })}>
            {CARDS.map((c) => <option key={c} value={c}>{c} GB</option>)}
          </SelectField>
          {desk && <SettingsToggle label="Read it when I open the app" hint="If it’s plugged in. When Chrome asks, choose “Allow on every visit”." checked={settings.autoRead} onChange={(e) => updateSettings({ autoRead: e.target.checked })} />}
          {desk && <SettingsToggle label="Watch the Music folder" hint="While the app is open it looks there every few seconds. New music that’s good goes on your to-do list, and you see how the skill is getting on." checked={settings.watch} onChange={(e) => updateSettings({ watch: e.target.checked })} />}
          {showing === 'mine' && desk && <p className={styles.quiet}>Has the drive letter changed? <button type="button" className={styles.link} onClick={() => void pickPlayer()}>Choose the player again</button></p>}
          {showing === 'mine' && desk && <EveryFile onFiles={(f) => void readPlayer(f)}>Chrome quietly hides files with odd characters in their names. This finds those too. It may ask to “upload” them, but nothing leaves this computer.</EveryFile>}
        </section>
      </SettingsLayout>
    </div>
  )
}
