import { useMemo } from 'react'
import { Field, SegmentedControl, SettingsToggle } from '../../ds'
import { BackupPanel } from '../../shared/BackupPanel'
import { canRemember } from '../../shared/drive'
import { FolderButton } from '../../shared/FolderButton'
import type { ThemeChoice } from '../../shared/lightDark'
import { NotionPanel } from '../../shared/NotionPanel'
import { parseNotionId } from '../../shared/notionId'
import { SettingsLayout } from '../../shared/SettingsLayout'
import { usePhone } from '../../shared/usePhone'
import { useLibrary } from '../app/state'
import { More } from '../components/bits'
import { backupSource } from '../store/backup'
import { linkTo, look } from '../store/notion'
import { connected } from '../store/settings'
import styles from '../styles'

/** Look without changing anything. */
export async function testNotion({ token, page }: Record<string, string>) {
  const found = await look(linkTo(token, parseNotionId(page)))
  return { ok: true, message: found.books && found.notes && found.wants ? 'Connected. All three databases are there.' : found.books || found.notes || found.wants ? 'Connected. The app adds the missing databases when you save.' : 'Connected. The app adds its three databases when you save.' }
}

export function Settings({ theme, setTheme }: { theme: ThemeChoice; setTheme: (t: ThemeChoice) => void }) {
  const { settings, updateSettings, showing, show, sync, syncNow, store, reload, erase, ask, toast, pickIt, readIt, calibre } = useLibrary()
  const source = useMemo(() => backupSource(store, async () => { show('mine'); await reload() }), [store, reload, show])
  const on = connected(settings)
  const phone = usePhone()
  return (
    <div className={styles.settings}>
      <h1 className={styles.title}>Settings</h1>
      <SettingsLayout
        notion={
          <section className={styles.panel}>
            <NotionPanel
              connected={on} saved={{ token: settings.notionToken, page: settings.notionPage }} without="Everything stays on this device and nowhere else."
              links={[{ key: 'page', label: 'Marginalia page', hint: 'Any page you’ve shared with your integration. The app keeps three databases there: Books, Notes and To find.' }]}
              guide="/marginalia-guide.html#notion" test={testNotion}
              onSave={({ token, page }) => { updateSettings({ notionToken: token, notionPage: parseNotionId(page) }); show('mine') }}
              onDisconnect={() => updateSettings({ notionToken: '' })}
              actions={<button type="button" className={styles.small} disabled={sync.state === 'busy' || showing === 'demo'} onClick={() => void syncNow()}>{sync.state === 'busy' ? (sync.total ? `Sending ${sync.done} of ${sync.total}` : 'Syncing…') : 'Sync now'}</button>}
            >
              {on && showing === 'demo' && <p>The demo never goes to Notion. <button type="button" className={styles.link} onClick={() => show('mine')}>Show my books</button></p>}
              {on && sync.state === 'failed' && <p className={styles.warn}>{sync.error}</p>}
              {on && sync.refused.length > 0 && <p className={styles.warn}>Notion wouldn’t accept {sync.refused.length === 1 ? sync.refused[0].name : `${sync.refused.length} items, including ${sync.refused[0].name}`}: {sync.refused[0].why}</p>}
              {on && <p><a href={`https://www.notion.so/${settings.notionPage}`} target="_blank" rel="noopener noreferrer">Open the page in Notion</a></p>}
            </NotionPanel>
          </section>
        }
        backup={<section className={styles.panel}><BackupPanel source={source} what="your books, your notes and what you thought of them" intro={on ? 'Notion already has a full copy, so this file is an extra. Restoring an old one also replaces newer verdicts and thoughts in Notion.' : undefined} without="the books themselves, their covers and your Notion token" /></section>}
        erase={
          <section className={styles.panel}>
            <h2>{showing === 'demo' ? 'Start the demo over' : 'Erase everything on this device'}</h2>
            <p className={styles.quiet}>{showing === 'demo' ? 'Puts the demo back to how it was.' : `Removes your books, notes and covers from this device. Your Kobo${on ? ' and Notion stay as they are' : ' stays as it is'}.`}</p>
            <button type="button" className={styles.small} onClick={async () => {
              if (showing === 'mine' && !(await ask({ title: 'Erase everything on this device?', message: on ? 'Your books come back from Notion at the next sync, unless you disconnect it first.' : 'Unless you have a backup, you’ll lose your verdicts, your thoughts and any notes no longer on the Kobo. The rest comes back when you read the Kobo again.', yes: 'Erase everything', danger: true }))) return
              await erase()
              toast(showing === 'demo' ? 'The demo is back to how it was' : 'Everything is erased')
            }}>{showing === 'demo' ? 'Reset the demo' : 'Erase everything'}</button>
          </section>
        }
      >
        <section className={styles.panel}>
          <h2>Showing</h2>
          <SegmentedControl label="Showing" value={showing} onChange={(v) => show(v as 'demo' | 'mine')} options={[{ value: 'mine', label: 'My books' }, { value: 'demo', label: 'The demo' }]} />
          <p className={styles.quiet}>The demo is an invented reader with real books. It never mixes with yours.</p>
        </section>
        <section className={styles.panel}>
          <h2>Look</h2>
          <SegmentedControl label="Look" value={theme} onChange={(v) => setTheme(v as ThemeChoice)} options={[{ value: 'system', label: 'Like my device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </section>
        <section className={styles.panel}>
          <h2>Where your books come from</h2>
          {!phone && canRemember() && <SettingsToggle label="Read the Kobo when it’s connected" hint="Works while the app is open. If the browser asks, choose “Allow on every visit”." checked={settings.autoRead} onChange={(e) => updateSettings({ autoRead: e.target.checked })} />}
          <SettingsToggle label="Look up new books on Open Library" hint="Finds out when a book was first published and what kind it is. The app sends the title, author and ISBN." checked={settings.askLibrary} onChange={(e) => updateSettings({ askLibrary: e.target.checked })} />
          {!phone && showing === 'mine' && <p className={styles.quiet}>{calibre.shelf ? `Your tags and series come from Calibre (${calibre.shelf.name}).` : 'The app can take your own tags and series straight from Calibre.'} <a href="#/calibre">{calibre.shelf ? 'See details' : 'Set it up'}</a></p>}
          {!phone && <More words="If something isn’t working" less="Hide this">
          <Field label="Name of your Calibre library" value={settings.calibre} placeholder="Calibre Library" autoComplete="off" onChange={(e) => updateSettings({ calibre: e.target.value })} hint="The name of its folder, used for the links that find a book in Calibre. Filled in when you choose the library. Leave it empty to hide the links." />
          {showing === 'mine' && canRemember() && <p className={styles.quiet}>Has the drive letter changed? <button type="button" className={styles.link} onClick={() => void pickIt()}>Choose the Kobo again</button></p>}
          {showing === 'mine' && <p className={styles.quiet}>If the drive won’t open, <FolderButton files className={styles.link} onFiles={(f) => void readIt(f)}>choose KoboReader.sqlite itself</FolderButton>, from the hidden <code>.kobo</code> folder. Bring <code>KoboReader.sqlite-wal</code> too if it’s there. You’ll get everything except covers and lengths.</p>}
          </More>}
        </section>
      </SettingsLayout>
    </div>
  )
}
