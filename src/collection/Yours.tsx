import { useEffect, useRef, useState } from 'react'
import { Dictated } from '../shared/Dictated'

/** What you wrote of an album, a book or a film: kept a moment after you stop typing, and when you leave. Give it the thing's id as `key`. */
export function Yours({ id, kept, save, speak, hint, rows, className }: { /** For its label. */ id: string; kept: string; save: (text: string) => void; /** What the microphone is called. */ speak: string; hint: string; rows?: number; className?: string }) {
  const [text, setText] = useState(kept)
  const latest = useRef({ text, kept, save })
  latest.current = { text, kept, save }
  // Another device's words arrive while this box is left alone. What you are typing stays.
  const was = useRef(kept)
  useEffect(() => { const before = was.current; was.current = kept; setText((t) => (t === before ? kept : t)) }, [kept])
  useEffect(() => { if (text === latest.current.kept) return undefined; const t = setTimeout(() => latest.current.save(text), 700); return () => clearTimeout(t) }, [text])
  useEffect(() => () => { const l = latest.current; if (l.text !== l.kept) l.save(l.text) }, [])
  // The tab may be closed, or put to sleep, before that moment is over.
  useEffect(() => {
    const gone = () => { const l = latest.current; if (document.visibilityState === 'hidden' && l.text !== l.kept) l.save(l.text) }
    document.addEventListener('visibilitychange', gone)
    return () => document.removeEventListener('visibilitychange', gone)
  }, [])
  return <Dictated value={text} onChange={setText} label={speak}><textarea id={id} className={className} rows={rows ?? (text.length > 160 ? 5 : 2)} value={text} onChange={(e) => setText(e.target.value)} placeholder={hint} /></Dictated>
}
