import { useEffect, useState } from 'react'
import { APPS, Mark, type AppId } from './apps'
import { kinOf, type Kin } from './kin'
import { useLook } from './look'

/** On the page of one thing: what goes by the same name in the other two apps, each a link that opens it there. Nothing where there is none. */
export function SameName({ title, me }: { title: string; me: AppId }) {
  const styles = useLook()
  const [found, setFound] = useState<{ title: string; kin: Kin[] }>({ title: '', kin: [] })
  useEffect(() => {
    if (typeof indexedDB === 'undefined') return undefined
    let here = true
    void kinOf(title, me).then((kin) => { if (here) setFound({ title, kin }) })
    return () => { here = false }
  }, [title, me])
  const kin = found.title === title ? found.kin : []
  if (!kin.length) return null
  return (
    <nav className={styles.kin} aria-label="By the same name">
      <span>By the same name</span>
      {kin.map((k) => <a key={`${k.app}${k.id}`} href={k.href} title={`Open it in ${APPS[k.app].name}`}><Mark app={k.app} size={18} /><span><b>{k.title}</b>{k.by && `, ${k.by}`}<small>{k.what[0].toUpperCase()}{k.what.slice(1)}</small></span></a>)}
    </nav>
  )
}
