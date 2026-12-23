import { useEffect, useState } from 'react'
import { words } from './words.js'

const QUERY = '(min-width: 1080px)'
const read = () => { try { return window.matchMedia?.(QUERY).matches ?? false } catch { return false } }

/** Room for the list and an open event side by side. The app's own box then takes `ct-two`, and its
 *  `.ct-over` becomes the right half instead of covering the list (city.css). */
export function useWide() {
  const [wide, setWide] = useState(read)
  useEffect(() => {
    let mq
    try { mq = window.matchMedia?.(QUERY) } catch { return undefined }
    const on = () => setWide(read())
    on()
    mq?.addEventListener?.('change', on)
    return () => mq?.removeEventListener?.('change', on)
  }, [])
  return wide
}

/** The right half before anything is open. */
export function NothingOpen({ lang }) {
  return <aside className="ct-over ct-over--none"><p>{words(lang)('pick')}</p></aside>
}
