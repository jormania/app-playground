import { useEffect, useMemo, useState } from 'react'
import { onLinkPreview, peekLinkPreviews, type LinkPreview } from '../lib/linkPreviewCache'

/**
 * Every cached preview for a set of URLs, kept current as cards fetch new
 * ones. Reads the device cache only — the cards decide what to fetch — so a
 * library of hundreds of links costs one IndexedDB pass, not hundreds of
 * requests.
 */
export function usePreviewMap(urls: string[]): Map<string, LinkPreview> {
  const key = useMemo(() => [...new Set(urls)].sort().join('\n'), [urls])
  const [map, setMap] = useState<Map<string, LinkPreview>>(() => new Map())

  useEffect(() => {
    let cancelled = false
    const wanted = key ? key.split('\n') : []
    peekLinkPreviews(wanted).then((found) => {
      if (!cancelled) setMap((prev) => new Map([...prev, ...found]))
    })
    const off = onLinkPreview((url, preview) => {
      if (!cancelled) setMap((prev) => new Map(prev).set(url, preview))
    })
    return () => {
      cancelled = true
      off()
    }
  }, [key])

  return map
}
