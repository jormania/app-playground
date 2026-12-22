import { useMemo } from 'react'
import { KeepSheet } from '../city/KeepSheet.jsx'
import { toDraft } from './wanderlist.js'
import { formatWhen } from './dates.js'
import { useT } from './i18n.js'

/** Radar-B never writes to Wanderlist without showing the row first: the wanderlist skill's own rule,
 *  and the same sheet Marquee keeps with (src/city/KeepSheet.jsx). */
export function SaveSheet({ event, now, plansOn, onCancel, onConfirm, lang }) {
  const t = useT()
  const draft = useMemo(() => toDraft(event, now), [event, now])
  return <KeepSheet draft={draft} context={[formatWhen(event, now, t), event.venue].filter(Boolean).join(' · ')} plansOn={plansOn} onKeep={onConfirm} onClose={onCancel} lang={lang} />
}
