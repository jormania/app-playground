import { useEffect, useRef, useState, type RefObject } from 'react'

/** Drawn at first, and with each stretch of scrolling: pictures are taken from the disk as they come up. */
const STRETCH = 60
/** A long list, drawn as you come to it. It is as long again when you come back to it in this visit, so that it can be put where it was. Put `end` after it. */
export function useStretches(all: number, { recall, keepFor }: { recall: (key: string) => unknown; keepFor: (key: string, value: unknown) => void }): { many: number; end: RefObject<HTMLDivElement | null>; /** From the top: another list. */ anew: () => void } {
  const [many, setMany] = useState(() => { const n = recall('shown'); return typeof n === 'number' && n > STRETCH ? n : STRETCH })
  useEffect(() => { keepFor('shown', many) }, [many, keepFor])
  const end = useRef<HTMLDivElement>(null)
  const more = all > many
  useEffect(() => {
    if (!more || !end.current) return undefined
    if (typeof IntersectionObserver === 'undefined') { setMany(Infinity); return undefined }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setMany((n) => n + STRETCH) }, { rootMargin: '900px' })
    io.observe(end.current)
    return () => io.disconnect()
  }, [more, many])
  return { many, end, anew: () => setMany(STRETCH) }
}
