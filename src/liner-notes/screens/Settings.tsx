import { useMemo } from 'react'
import { Basics, EraseAll, SyncNow, WithNotion } from '../../collection/Settings'
import { SelectField, SettingsToggle } from '../../ds'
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
import styles from '../styles'

/** Look without changing anything. */
export async function testNotion({ token, page }: Record<string, string>) {
  const found = await look(linkTo(token, parseNotionId(page)))
  const both = found.albums && found.todos
  return { ok: true, message: both ? 'Connected. Both databases are on the page.' : found.albums || found.todos ? 'Connected. One of the two databases is there; the other is made on saving.' : 'Connected. The page has no databases yet: the app makes its two there on saving.' }
}

export function Settings({ theme, setTheme }: { theme: ThemeChoice; setTheme: (t: ThemeChoice) => void }) {
  const { settings, updateSettings, showing, show, sync, syncNow, store, unsent, reload, erase, ask, toast, pickPlayer, readPlayer } = useNotes()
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
              actions={<SyncNow sync={sync} showing={showing} syncNow={syncNow} />}
            >
              {on && <WithNotion sync={sync} showing={showing} show={show} mine="Show my player" page={settings.notionPage} />}
            </NotionPanel>
          </section>
        }
        backup={
          <section className={styles.panel}>
            <BackupPanel source={source} what="what is on your player, your notes and the list" intro={on ? 'Notion already has a full copy. A file of your own is an extra.' : undefined} without="the music, the covers and your Notion token" />
          </section>
        }
        erase={<EraseAll showing={showing} unsent={unsent} ask={ask} erase={erase} toast={toast}
          says={`Removes your albums, notes and list from this device. The player${on ? ' and Notion stay as they are' : ' stays as it is'}.`}
          question={on ? 'What’s in Notion comes back at the next sync, unless you disconnect it first.' : 'Without Notion or a backup, your notes and the list can’t be brought back. The albums can be read again.'} />}
      >
        <Basics showing={showing} show={show} mine="My player" demo="The demo is a made-up collection to play with." theme={theme} setTheme={setTheme} />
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
