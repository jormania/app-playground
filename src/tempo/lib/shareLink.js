// Hand a link to the OS share sheet where there is one (mobile: Messages,
// WhatsApp, Notes, email…), else copy it. Resolves to 'shared' | 'copied' |
// 'cancelled' | 'failed'.
export async function shareLink(url, title) {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, url })
      return 'shared'
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled'
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    return 'copied'
  } catch {
    return 'failed'
  }
}

export const SHARE_MESSAGES = {
  shared: null,
  cancelled: null,
  copied: 'Link copied.',
  failed: 'Couldn’t share or copy the link on this browser.',
}
