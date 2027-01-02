import { useEffect, useState } from 'react'
import { APPS, Mark, type AppId } from './apps'
import { kinFrom, sistersOf, type Kin } from './kin'
import { useLook } from './look'

/** On the page of one thing: what goes by the same name in the other two apps, each a link that opens it there. Nothing where there is none. */
export function SameName({ title, me }: { title: string; me: AppId }) {
  const styles = useLook()
  const [found, setFound] = useState<{ title: string; kin: Partial<Record<AppId, Kin[]>> }>({ title: '', kin: {} })
  useEffect(() => {
    if (typeof indexedDB === 'undefined') return undefined
    let here = true
    // Each as it answers: one that another tab keeps waiting doesn't hold up the other.
    for (const app of sistersOf(me)) void kinFrom(app, title).then((kin) => { if (here) setFound((f) => ({ title, kin: { ...(f.title === title ? f.kin : {}), [app]: kin } })) })
    return () => { here = false }
  }, [title, me])
  const kin = found.title === title ? sistersOf(me).flatMap((app) => found.kin[app] ?? []) : []
  if (!kin.length) return null
  return (
    <nav className={styles.kin} aria-label="By the same name">
      <span>By the same name</span>
      {kin.map((k) => <a key={`${k.app}${k.id}`} href={k.href} title={`Open it in ${APPS[k.app].name}`}><Mark app={k.app} size={18} /><span><b>{k.title}</b>{k.by && `, ${k.by}`}<small>{k.what[0].toUpperCase()}{k.what.slice(1)}</small></span></a>)}
    </nav>
  )
}
