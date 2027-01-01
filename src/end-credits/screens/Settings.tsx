import { useMemo } from 'react'
import { SettingsToggle } from '../../ds'
import { Basics, EraseAll, SyncNow, WithNotion } from '../../collection/Settings'
import { BackupPanel } from '../../shared/BackupPanel'
import type { ThemeChoice } from '../../shared/lightDark'
import { NotionPanel } from '../../shared/NotionPanel'
import { parseNotionId } from '../../shared/notionId'
import { SettingsLayout } from '../../shared/SettingsLayout'
import { plural } from '../../shared/words'
import { useDiary } from '../app/state'
import { Bringing, ChooseExport } from '../components/Bring'
import { backupSource } from '../store/backup'
import { linkTo, look } from '../store/notion'
import { connected } from '../store/settings'
import styles from '../styles'

/** Look without changing anything. */
export async function testNotion({ token, page }: Record<string, string>) {
  const found = await look(linkTo(token, parseNotionId(page)))
  return { ok: true, message: found.titles && found.diary ? 'Connected. Both databases are there.' : found.titles || found.diary ? 'Connected. The app adds the missing database when you save.' : 'Connected. The app adds its two databases when you save.' }
}
export function Settings({ theme, setTheme }: { theme: ThemeChoice; setTheme: (t: ThemeChoice) => void }) {
  const { settings, updateSettings, uncovered, showing, show, sync, syncNow, store, reload, erase, ask, toast, stremio, forgetStremio, linked, unsent } = useDiary()
  const source = useMemo(() => backupSource(store, async () => { show('mine'); await reload() }), [store, reload, show])
  const on = connected(settings)
  return (
    <div className={styles.settings}>
      <h1 className={styles.title}>Settings</h1>
      <SettingsLayout
        connected={on}
        notion={
          <section className={styles.panel}>
            <NotionPanel
              connected={on} saved={{ token: settings.notionToken, page: settings.notionPage }} without="Your diary is kept in Notion and nowhere else, so without it there’s only the demo."
              links={[{ key: 'page', label: 'End Credits page', hint: 'Any page you’ve shared with your integration. The app keeps two databases there: Titles and Diary.' }]}
              guide="/end-credits-guide.html#notion" test={testNotion}
              onSave={({ token, page }) => { updateSettings({ notionToken: token, notionPage: parseNotionId(page) }); show('mine') }}
              onDisconnect={() => updateSettings({ notionToken: '' })}
              actions={<SyncNow sync={sync} showing={showing} syncNow={syncNow} />}
            >
              {on && <WithNotion sync={sync} showing={showing} show={show} mine="Show my diary" page={settings.notionPage} />}
              {on && showing === 'mine' && uncovered > 0 && <p className={styles.quiet}>{plural(uncovered, 'poster')} still to be copied to Notion. That goes on by itself while the app is open.</p>}
              {on && !!sync.adrift && <p className={styles.warn}>{plural(sync.adrift, 'row')} in the Diary database {sync.adrift === 1 ? 'has' : 'have'} no title, so {sync.adrift === 1 ? 'it isn’t' : 'they aren’t'} shown here. Fill in the Title column in Notion.</p>}
            </NotionPanel>
          </section>
        }
        backup={<section className={styles.panel}><BackupPanel source={source} what="your diary, your notes and what you said of each title" intro="Notion already has all of it, so this file is an extra. Restoring an old one also replaces newer changes in Notion." without="your Notion token and your Stremio key" /></section>}
        erase={<EraseAll showing={showing} ask={ask} erase={erase} toast={toast} says="Removes the working copy from this device. Notion stays as it is."
          question={unsent ? `${plural(unsent, 'change')} made here ${unsent === 1 ? 'isn’t' : 'aren’t'} in Notion yet and would be lost. The rest comes back at the next sync.` : 'Your diary comes back from Notion at the next sync, unless you disconnect it first.'} />}
      >
        <Basics showing={showing} show={show} mine="My diary" demo="The demo is an invented viewer with real films and series." theme={theme} setTheme={setTheme} />
        {showing === 'mine' && linked && <section className={styles.panel}>
          <h2>Where your diary comes from</h2>
          <Bringing />
          <p className={styles.quiet}>A ZIP from Trakt, which you can add again and again: only what’s new goes in.</p>
          <ChooseExport>Add an export</ChooseExport>
          <SettingsToggle label="Look titles up" hint="Genres, countries, people, posters and days of broadcast, from Stremio’s open catalogue. It’s only asked by IMDb number, and doesn’t know who asks." checked={settings.lookUp} onChange={(e) => updateSettings({ lookUp: e.target.checked })} />
          <p className={styles.quiet}>{stremio.on ? 'Stremio is connected on this device, for reading only. What you watch there is added when you open the app.' : 'Connect Stremio, and what you watch there is added when you open the app.'} <a href="#/stremio">{stremio.on ? 'See what’s there' : 'Set it up'}</a></p>
          {stremio.on && <button type="button" className={styles.small} onClick={async () => { if (await ask({ title: 'Disconnect Stremio?', message: 'This device forgets the key. What was read stays in your diary, and nothing changes at Stremio.', yes: 'Disconnect' })) forgetStremio() }}>Disconnect Stremio</button>}
        </section>}
      </SettingsLayout>
    </div>
  )
}
