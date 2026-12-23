import { useState } from 'react'
import { NotionPanel } from './NotionPanel'
import { useCopyView, type NotionCopy } from './notionCopy'
import styles from './panels.module.css'

const when = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? 'earlier' : d.toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
}

/** The choice when another device has carried on: take its copy, or keep what is here. Nothing is written before it. */
function Choice({ copy }: { copy: NotionCopy }) {
  const { held, mine, busy } = useCopyView(copy)
  const [ask, setAsk] = useState<'restore' | 'keep' | null>(null)
  const [problem, setProblem] = useState('')
  if (!held) return null
  const { title } = copy.source
  async function restore() {
    setAsk(null)
    setProblem('')
    try { await copy.restore() } catch (e) { setProblem(e instanceof Error && e.message.includes('Nothing here') ? e.message : 'The copy couldn’t be restored just now. Nothing here was changed.') }
  }
  const main = `${styles.button} ${styles.main}`
  return (
    <>
      <p>Notion has a copy of {title} from another device, saved {when(held.at)}: {held.words}. {mine ? `This device has ${mine.words}.` : 'Nothing here would be lost.'}</p>
      {ask ? (
        <div role="alertdialog" aria-label={ask === 'restore' ? 'Replace what is here?' : 'Keep what is here?'} className={styles.form}>
          <p>{ask === 'restore'
            ? <><strong>Replace what is here?</strong> The copy takes its place. What this device has goes to your downloads first.</>
            : <><strong>Keep what is here?</strong> Copies are made from this device from now on. The other one stays in Notion for some days.</>}</p>
          <div className={styles.actions}>
            <button type="button" className={main} disabled={busy} onClick={() => { if (ask === 'restore') void restore(); else { setAsk(null); void copy.sync({ takeOver: true }) } }}>{ask === 'restore' ? 'Replace' : 'Keep this one'}</button>
            <button type="button" className={styles.button} onClick={() => setAsk(null)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className={styles.actions}>
          <button type="button" className={main} disabled={busy} onClick={() => { if (mine) setAsk('restore'); else void restore() }}>{busy ? 'One moment…' : 'Restore the copy'}</button>
          {mine && <button type="button" className={styles.button} disabled={busy} onClick={() => setAsk('keep')}>Keep what is here</button>}
        </div>
      )}
      {problem && <p role="alert" data-tone="bad">{problem}</p>}
    </>
  )
}

/** For the app's front screen: says nothing unless there is something to choose. */
export function CopyNotice({ copy }: { copy: NotionCopy }) {
  const { held } = useCopyView(copy)
  return held ? <section className={`${styles.panel} ${styles.notice}`} aria-label="A newer copy in Notion"><Choice copy={copy} /></section> : null
}

/** Under a connection in Settings: how the copy stands. */
export function CopyStatus({ copy }: { copy: NotionCopy }) {
  const { connected, held, made, error, busy } = useCopyView(copy)
  if (!connected) return null
  if (held) return <Choice copy={copy} />
  return (
    <>
      <p className={styles.quiet}>{made ? `Last copy saved ${when(made)}.` : busy ? 'Looking in Notion…' : 'The first copy is saved once there is something to keep.'}</p>
      {error && <p className={styles.quiet} data-tone="bad">{error}</p>}
    </>
  )
}

/** Settings → Notion, for an app that lives on the device and keeps its copy there. */
export function NotionCopyPanel({ copy, untitled }: { copy: NotionCopy; untitled?: boolean }) {
  const { connected } = useCopyView(copy)
  const saved = copy.source.connection()
  const { title } = copy.source
  return (
    <NotionPanel
      untitled={untitled} connected={connected} saved={{ token: saved.token, page: saved.page }}
      without={`${title} is kept only on this device.`}
      links={[{ key: 'page', label: `${title} page`, hint: `Any page of yours, shared with your integration. The copy goes on a page called “Backup” inside it.` }]}
      test={(v) => copy.test({ token: v.token, page: v.page ?? '' })}
      onSave={(v) => {
        if (!copy.source.connect({ token: v.token, page: v.page ?? '' })) return 'This browser wouldn’t store that, so it wasn’t saved.'
        copy.refresh()
        void copy.sync({ look: true })
      }}
      onDisconnect={() => { copy.source.connect({ ...copy.source.connection(), token: '' }); copy.refresh() }}
    >
      {connected && <p>{title} works from this device and keeps a full copy in Notion, to restore on another one. Use one device at a time.</p>}
      <CopyStatus copy={copy} />
    </NotionPanel>
  )
}
