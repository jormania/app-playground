import { useEffect, useState } from 'react'

// A delight's photo as an <img> that knows Notion's links expire. A Notion-hosted file
// comes with a signed URL good for about an hour; the list cached for offline use, or a
// tab left open, keeps the old one, and the picture broke silently. On a load error this
// shows a quiet placeholder and calls `onStale` once — App refreshes the list (when
// online, throttled), which brings fresh URLs, and the new `src` loads normally.
export default function PhotoImg({ src, alt = '', onStale, className, loading }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [src])
  if (failed) {
    return (
      <span className={`photo-missing${className ? ` ${className}` : ''}`} role="img" aria-label={alt ? `${alt} — photo not available right now` : 'Photo not available right now'}>
        <span aria-hidden="true">photo</span>
      </span>
    )
  }
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading={loading}
      onError={() => { setFailed(true); onStale?.() }}
    />
  )
}
