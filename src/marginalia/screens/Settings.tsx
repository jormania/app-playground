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
import { backupSource } from '../store/backup'
import { linkTo, look } from '../store/notion'
import { connected } from '../store/settings'
import styles from '../styles/ui.module.css'

/** Look without changing anything. */
export async function testNotion({ token, page }: Record<string, string>) {
  const found = await look(linkTo(token, parseNotionId(page)))
  return { ok: true, message: found.books && found.notes && found.wants ? 'Connected. All three databases are on the page.' : found.books || found.notes || found.wants ? 'Connected. Some of the three databases are there; the rest are made on saving.' : 'Connected. The page has no databases yet: the app makes its three there on saving.' }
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
          <section>
            <NotionPanel
              connected={on} saved={{ token: settings.notionToken, page: settings.notionPage }} without="Everything is kept on this device, and nowhere else."
              links={[{ key: 'page', label: 'Marginalia page', hint: 'Any page you’ve shared with your integration. Books, Notes and To find are kept there.' }]}
              guide="/marginalia-guide.html#notion" test={testNotion}
              onSave={({ token, page }) => { updateSettings({ notionToken: token, notionPage: parseNotionId(page) }); show('mine') }}
              onDisconnect={() => updateSettings({ notionToken: '' })}
              actions={<button type="button" className={styles.small} disabled={sync.state === 'busy' || showing === 'demo'} onClick={() => void syncNow()}>{sync.state === 'busy' ? (sync.total ? `Sending ${sync.done} of ${sync.total}` : 'Syncing…') : 'Sync now'}</button>}
            >
              {on && showing === 'demo' && <p>The example never goes to Notion. <button type="button" className={styles.link} onClick={() => show('mine')}>Show my books</button></p>}
              {on && sync.state === 'failed' && <p className={styles.warn}>{sync.error}</p>}
              {on && sync.refused.length > 0 && <p className={styles.warn}>Notion wouldn’t take {sync.refused.length === 1 ? sync.refused[0].name : `${sync.refused.length} of them, ${sync.refused[0].name} among them`}: {sync.refused[0].why}</p>}
              {on && <p><a href={`https://www.notion.so/${settings.notionPage}`} target="_blank" rel="noopener noreferrer">Open the page in Notion</a></p>}
            </NotionPanel>
          </section>
        }
        backup={<section><BackupPanel source={source} what="your books, your notes and what you said of them" intro={on ? 'Notion already has a full copy. A file of your own is an extra. Putting an old one back also puts its verdicts and thoughts over newer ones in Notion.' : undefined} without="the books themselves, their covers and your Notion token" /></section>}
        erase={
          <section>
            <h2>{showing === 'demo' ? 'Start the example over' : 'Erase everything on this device'}</h2>
            <p className={styles.quiet}>{showing === 'demo' ? 'Puts it back to how it began.' : `Clears the books, notes and covers from this device. The Kobo${on ? ' and Notion are' : ' is'} not touched.`}</p>
            <button type="button" className={styles.small} onClick={async () => {
              if (showing === 'mine' && !(await ask({ title: 'Erase everything on this device?', message: on ? 'What’s in Notion comes back at the next sync, unless you disconnect it first.' : 'Without Notion or a backup, your verdicts and thoughts can’t be brought back, nor notes that are gone from the Kobo. The rest can be read again.', yes: 'Erase it', danger: true }))) return
              await erase()
              toast(showing === 'demo' ? 'The example is back to how it began' : 'Cleared')
            }}>{showing === 'demo' ? 'Reset the example' : 'Erase it all'}</button>
          </section>
        }
      >
        <section>
          <h2>Showing</h2>
          <SegmentedControl label="Showing" value={showing} onChange={(v) => show(v as 'demo' | 'mine')} options={[{ value: 'mine', label: 'My books' }, { value: 'demo', label: 'The example' }]} />
          <p className={styles.quiet}>The example is a made-up reader with real books. It never mixes with yours.</p>
        </section>
        <section>
          <h2>Look</h2>
          <SegmentedControl label="Look" value={theme} onChange={(v) => setTheme(v as ThemeChoice)} options={[{ value: 'system', label: 'Like my device' }, { value: 'light', label: 'Day' }, { value: 'dark', label: 'Night' }]} />
        </section>
        <section>
          <h2>The Kobo and its books</h2>
          {!phone && canRemember() && <SettingsToggle label="Read it when it’s connected" hint="While the app is open. When the browser asks, choose “Allow on every visit”." checked={settings.autoRead} onChange={(e) => updateSettings({ autoRead: e.target.checked })} />}
          <SettingsToggle label="Look up new books in Open Library" hint="For the year a book was first published and what it’s filed under. It’s sent the title, the author and the ISBN." checked={settings.askLibrary} onChange={(e) => updateSettings({ askLibrary: e.target.checked })} />
          {!phone && showing === 'mine' && <p className={styles.quiet}>{calibre.shelf ? `Your tags and series come from Calibre’s own library, ${calibre.shelf.name}.` : 'Your own tags and series can come straight from Calibre’s library.'} <a href="#/calibre">{calibre.shelf ? 'See it' : 'Set it up'}</a></p>}
          {!phone && <Field label="Your library in Calibre" value={settings.calibre} placeholder="Calibre Library" autoComplete="off" onChange={(e) => updateSettings({ calibre: e.target.value })} hint="The name of its folder. A book’s page then has a link that finds it in Calibre. It fills itself in when you choose the library. Leave it empty for no link." />}
          {!phone && showing === 'mine' && canRemember() && <p className={styles.quiet}>Has the drive letter changed? <button type="button" className={styles.link} onClick={() => void pickIt()}>Choose the Kobo again</button></p>}
          {!phone && showing === 'mine' && <p className={styles.quiet}>If the drive won’t open, <FolderButton files className={styles.link} onFiles={(f) => void readIt(f)}>choose KoboReader.sqlite itself</FolderButton>, from the hidden <code>.kobo</code> folder. Take <code>KoboReader.sqlite-wal</code> along if it’s there. Covers and lengths need the whole drive.</p>}
        </section>
      </SettingsLayout>
    </div>
  )
}
