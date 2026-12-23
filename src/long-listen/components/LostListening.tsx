import { useRef, useState } from 'react'
import { useLoad, useServices } from '../app/services'
import { bringBackListening, listeningSettled, mayHaveLostListening } from '../spotify/lostListening'
import s from '../styles/editorial.module.css'

/** In the Backup card, once: plays dropped by a re-check, from a backup file (spotify/lostListening.ts). */
export function LostListening() {
  const { repo, room, bump, syncNotion } = useServices()
  const { data: offer } = useLoad(async () => room === 'journal' && await mayHaveLostListening(repo), [repo, room])
  const [said, setSaid] = useState<{ ok: boolean; text: string }>()
  const file = useRef<HTMLInputElement>(null)
  if (!offer && !said?.ok) return null

  async function read(f: File) {
    try {
      let data: unknown
      try { data = JSON.parse(await f.text()) } catch { throw new Error('That file couldn’t be read. Nothing here was changed.') }
      const { plays, recordings } = await bringBackListening(repo, data)
      if (!plays) { setSaid({ ok: false, text: 'That backup has no missing plays to bring back. Nothing here was changed.' }); return }
      setSaid({ ok: true, text: `Brought back ${plays} ${plays === 1 ? 'play' : 'plays'} of ${recordings} ${recordings === 1 ? 'recording' : 'recordings'}. Nothing else changed.` })
      bump()
      void syncNotion()
    } catch (e) {
      setSaid({ ok: false, text: e instanceof Error && /Nothing here was changed/.test(e.message) ? e.message : 'The plays couldn’t be brought back just now.' })
    }
  }

  return (
    <div role="group" aria-label="Missing plays">
      {!said?.ok && (
        <>
          <p className={s.settingText}><strong>Missing plays.</strong> On 23 December the app moved some recordings to another release on Spotify and dropped the plays it had for them. A main hall backup saved before then brings them back, and changes nothing else.</p>
          <div className={s.settingsActions}>
            <button className={`${s.outlineButton} ${s.smallButton}`} onClick={() => file.current?.click()}>Choose the backup file…</button>
            <button className={`${s.outlineButton} ${s.smallButton}`} onClick={() => void listeningSettled(repo).then(bump)}>Not needed</button>
          </div>
          <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Backup file with the missing plays" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void read(f) }} />
        </>
      )}
      {said && <p className={said.ok ? s.okLine : s.settingWarn} role="status">{said.text}</p>}
    </div>
  )
}
