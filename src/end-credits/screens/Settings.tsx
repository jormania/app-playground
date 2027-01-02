import { useMemo } from 'react'
import { SettingsToggle } from '../../ds'
import { Basics, EraseAll, SyncNow, WithNotion } from '../../collection/Settings'
import { BackupPanel } from '../../shared/BackupPanel'
import type { ThemeChoice } from '../../shared/lightDark'
import { NotionPanel } from '../../shared/NotionPanel'
import { parseNotionId } from '../../shared/notionId'
import { ReminderPanel } from '../../shared/ReminderPanel'
import { SettingsLayout } from '../../shared/SettingsLayout'
import { clockWords } from '../lib/days'
import { dayWords, plural } from '../../shared/words'
import { REMINDERS, wake } from '../app/reminders'
import { useDiary } from '../app/state'
import { Bringing, ChooseExport } from '../components/Bring'
import { ConnectStremio } from '../components/ConnectStremio'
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
  const { settings, updateSettings, uncovered, showing, show, sync, syncNow, store, reload, erase, ask, toast, stremio, forgetStremio, readStremioNow, lastExport, dropped, today, online, linked, unsent } = useDiary()
  const source = useMemo(() => backupSource(store, async () => { show('mine'); await reload() }), [store, reload, show])
  const on = connected(settings)
  return (
    <div className={styles.settings}>
      <h1 className={styles.title}>Settings</h1>
      <SettingsLayout
        connected={on}
        reminders={showing === 'mine' && linked && (
          <section className={styles.panel}>
            <ReminderPanel
              what="A notification on the day a new episode of a series you follow comes out. It goes by what was announced when you last opened the app."
              items={[{ id: 'upcoming', label: 'Upcoming episodes', on: settings.remind, onChange: (remind) => { updateSettings({ remind }); wake(remind) } }]}
              sample={{ title: 'Example Series S2 E1', body: 'Out today' }} diagnostics={REMINDERS}
            />
          </section>
        )}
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
              {on && showing === 'mine' && uncovered > 0 && <p className={styles.quiet}>{plural(uncovered, 'poster')} still to copy to Notion. Keep the app open.</p>}
              {on && !!sync.adrift && <p className={styles.warn}>{plural(sync.adrift, 'row')} in the Diary database {sync.adrift === 1 ? 'has' : 'have'} no title, so {sync.adrift === 1 ? 'it isn’t' : 'they aren’t'} shown here. Fill in the Title column in Notion.</p>}
            </NotionPanel>
          </section>
        }
        backup={<section className={styles.panel}><BackupPanel source={source} what="your diary, your notes and your answers" intro="Notion already has all of it, so this file is an extra. Restoring an old one also replaces newer changes in Notion." without="your Notion token and your Stremio key" /></section>}
        erase={<EraseAll showing={showing} ask={ask} erase={erase} toast={toast} says="Removes the working copy from this device. Notion stays as it is."
          question={unsent ? `${plural(unsent, 'change')} made here ${unsent === 1 ? 'isn’t' : 'aren’t'} in Notion yet and would be lost. The rest comes back at the next sync.` : 'Your diary comes back from Notion at the next sync, unless you disconnect it first.'} />}
      >
        <Basics showing={showing} show={show} mine="My diary" demo="The demo is an invented viewer with real movies and series." theme={theme} setTheme={setTheme} />
        {showing === 'mine' && linked && <>
          <section className={styles.panel}>
            <h2>Stremio</h2>
            {stremio.on ? <>
              <p>Connected on this device, read-only. What you watch is added each time you open the app.</p>
              <p className={styles.quiet} role="status">{stremio.busy ? 'Checking Stremio…' : stremio.at ? `Updated ${clockWords(stremio.at, today)}.` : ''}</p>
              {stremio.error && <p className={styles.warn}>{stremio.error}</p>}
              <div className={styles.actions}>
                <button type="button" className={styles.small} disabled={stremio.busy || !online} onClick={() => void readStremioNow()}>Update now</button>
                <button type="button" className={styles.small} onClick={async () => { if (await ask({ title: 'Disconnect Stremio?', message: 'This device forgets your Stremio key. Your diary keeps what it has, and nothing changes in Stremio.', yes: 'Disconnect' })) forgetStremio() }}>Disconnect Stremio</button>
              </div>
            </> : <ConnectStremio />}
          </section>
          <section className={styles.panel}>
            <h2>Trakt</h2>
            <p>Optional once Stremio is connected. An export adds older history and repeat viewings, which Stremio doesn’t keep.</p>
            <Bringing />
            <p className={styles.quiet}>{lastExport ? `Last export added ${dayWords(lastExport.at.slice(0, 10), today)}, covering up to ${dayWords(lastExport.upTo, today)}. ` : ''}Only what’s new is added.</p>
            <div className={styles.actions}><ChooseExport>Add an export</ChooseExport><a className={styles.go} href="https://trakt.tv/settings/data" target="_blank" rel="noopener noreferrer">Export from Trakt</a></div>
          </section>
        </>}
        <section className={styles.panel}>
          <h2>Movies and series</h2>
          <SettingsToggle label="Hide what I’ve dropped" hint={`${dropped ? `Hides ${plural(dropped, 'title')}` : 'Hides them'} everywhere: the library, the diary, Insights and search. Nothing is deleted.`} checked={settings.hideDropped} onChange={(e) => updateSettings({ hideDropped: e.target.checked })} />
          <SettingsToggle label="Look up details" hint="Genres, cast, running times and upcoming episodes, from Stremio’s open catalogue and Wikidata. Only IMDb numbers are sent." checked={settings.lookUp} onChange={(e) => updateSettings({ lookUp: e.target.checked })} />
        </section>
      </SettingsLayout>
    </div>
  )
}
