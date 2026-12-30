import type { ReactNode } from 'react'
import { useLook } from './look'

/**
 * The front page before there is anything on it. On a phone the device can't be read, so all of it hangs on Notion: not
 * connected, on its way, out of reach, or empty. On the computer (`children`) each app says how to begin.
 */
export function Start({ art, phone, linked, online, sync, retry, words, demo, children }: {
  art: ReactNode; phone: boolean; linked: boolean; online: boolean; sync: { state: string }; retry: () => void; demo: ReactNode; children: ReactNode
  words: { app: string; /** "albums", "books". */ things: string; /** "player", "Kobo". */ device: string; /** What a phone gets to see: "albums and to-do list". */ same: string }
}) {
  const styles = useLook()
  const on = linked || sync.state !== 'off'
  const fetching = online && on && (sync.state === 'busy' || sync.state === 'off')
  const lost = on && (!online || sync.state === 'failed')
  const { app, things, device, same } = words
  return (
    <section className={styles.start}>
      {art}
      {fetching ? <><h1>Getting your {things} from Notion…</h1><p role="status">The first time takes a little while.</p></> : phone ? <>
        <h1>{lost ? 'Notion can’t be reached just now.' : on ? 'Nothing in Notion yet.' : `Your ${device}, on your phone.`}</h1>
        <p>{lost ? `Your ${things} show up here as soon as it can.` : on ? `Open ${app} on the computer and read the ${device} there. What it finds shows up here.` : `The ${device} is read on your computer. Connect Notion here, and the same ${same} show up on this phone.`}</p>
        <div className={styles.actions}>{!on ? <a className={styles.main} href="#/settings">Connect Notion</a> : lost && online && <button type="button" className={styles.main} onClick={retry}>Try again</button>}{demo}</div>
      </> : children}
    </section>
  )
}
