// Share one item via the OS share sheet (which itself offers WhatsApp, email, and
// whatever else the device has — no need for an app to build its own per-channel
// buttons). Text-only by design — the name, the note, its link and its place; no
// attachments and no app metadata (dates, category, tags, attended state are the
// app's own bookkeeping, not part of the thing you're telling someone about).
//
// Promoted out of src/wanderlist/share.js when Radar-B needed the same behaviour for
// sharing an event and for handing a filtered view to /recommend in Bucharest.
// Wanderlist re-exports it (src/wanderlist/share.js), so its own share.test.js still
// covers this code and proved the move was behaviour-preserving.

export function canShare() {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function'
}

// The place + links footer. `📍`/`🔗` read fine wherever the OS sheet lands the text.
function footer(entry) {
  const foot = []
  if (entry?.place) foot.push(`📍 ${entry.place}`)
  if (entry?.placeUrl) foot.push(entry.placeUrl)
  if (entry?.link) foot.push(`🔗 ${entry.link}`)
  return foot
}

// The full blurb (name + note + footer) — the OS sheet's `text`, and the clipboard
// fallback's copied text.
export function shareText(entry) {
  const lines = [entry?.name || 'Something to see']
  if (entry?.description) lines.push('', entry.description)
  const foot = footer(entry)
  if (foot.length) lines.push('', ...foot)
  return lines.join('\n')
}

// The OS share sheet where supported (mobile + modern desktop Chromium — this is what
// surfaces WhatsApp, Telegram, etc.), else a plain-text clipboard copy.
export async function shareNative(entry, appName = 'Wanderlist') {
  const text = shareText(entry)
  if (canShare()) {
    try {
      await navigator.share({ title: entry?.name || appName, text })
      return { ok: true, shared: true }
    } catch (err) {
      if (err?.name === 'AbortError') return { ok: true, cancelled: true }
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return { ok: true, copied: true }
  } catch {
    return { ok: false }
  }
}

// A file through the OS share sheet (on Android: Drive, email, Files…), for apps that
// hand over a whole document such as a backup. Unlike shareNative this carries an
// attachment, so it reports `unsupported` where the browser can't share files and the
// caller falls back to a download.
export async function shareFile(file, title) {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function' || !navigator.canShare({ files: [file] })) {
    return { ok: false, unsupported: true }
  }
  try {
    await navigator.share({ files: [file], title })
    return { ok: true, shared: true }
  } catch (err) {
    if (err?.name === 'AbortError') return { ok: true, cancelled: true }
    return { ok: false }
  }
}

// Plain text to the clipboard: true if the browser did it.
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}
/** The same words twice, formatted and plain: what they are pasted into takes the one it can. */
export async function copyRich(plain, html) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([plain], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })])
    return true
  } catch { return copyText(plain) }
}
