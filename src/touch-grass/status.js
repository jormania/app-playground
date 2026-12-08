// What the Keeper says about each switch that depends on the browser. Pure, so
// every state can be tested without a browser: a switch must never look active
// when the browser is quietly refusing it.

// Calls to go out (daily / golden hour / almanac notifications).
//   permission: 'granted' | 'denied' | 'default' | 'unsupported'
// Returns { effective, tone, text, canAsk }:
//   effective — the switch reads as on
//   tone      — 'ok' | 'warn' | 'off' (styling only)
//   canAsk    — offer an "Allow notifications" button (a real gesture is needed)
export function callStatus(callOn, permission) {
  if (permission === 'unsupported') {
    return {
      effective: false, tone: 'off', canAsk: false,
      text: 'This browser can’t show notifications here. On an iPhone, add Touch Grass to the Home Screen first.',
    }
  }
  if (!callOn) {
    return { effective: false, tone: 'off', canAsk: false, text: 'Off. Nothing will reach you outside the app.' }
  }
  if (permission === 'denied') {
    return {
      effective: false, tone: 'warn', canAsk: false,
      text: 'Your browser is blocking notifications for this site. Allow them in the site settings, then come back.',
    }
  }
  if (permission === 'default') {
    return {
      effective: true, tone: 'warn', canAsk: true,
      text: 'Waiting for your browser’s permission.',
    }
  }
  return {
    effective: true, tone: 'ok', canAsk: false,
    text: 'At most three a day: two hours before sunset, before golden hour, and on almanac days.',
  }
}

// The standing reminder shown while you are out.
export function reminderStatus(reminderOn, permission) {
  if (permission === 'unsupported') return { effective: false, tone: 'off', text: 'Not available in this browser.' }
  if (!reminderOn) return { effective: false, tone: 'off', text: 'Off. Nothing is pinned while you walk.' }
  if (permission === 'denied') return { effective: false, tone: 'warn', text: 'Blocked by your browser, like the calls above.' }
  if (permission === 'default') return { effective: true, tone: 'warn', text: 'Your browser will ask when you next head outside.' }
  return { effective: true, tone: 'ok', text: 'A silent note stays while you are out; tap it to turn the card over.' }
}

// Location. `status` comes from the world provider:
//   'off' | 'locating' | 'ok' | 'denied' | 'unavailable' | 'unsupported'
export function locationStatus(enabled, status, hasCoords) {
  if (!enabled) {
    return { tone: 'off', retry: false, text: 'Off. Daylight follows the season, and there is no weather or sense of place.' }
  }
  const fallback = hasCoords ? 'Using the last place this browser saw you.' : 'Using the seasonal sky instead.'
  switch (status) {
    case 'unsupported':
      return { tone: 'warn', retry: false, text: `This browser can’t share a location. ${fallback}` }
    case 'denied':
      return { tone: 'warn', retry: false, text: `Your browser has blocked location for this site; allow it in the site settings. ${fallback}` }
    case 'unavailable':
      return { tone: 'warn', retry: true, text: `Couldn’t get a fix just now. ${fallback}` }
    case 'locating':
      return { tone: 'ok', retry: false, text: hasCoords ? 'Checking where you are… (using the last place meanwhile)' : 'Finding where you are…' }
    default:
      return { tone: 'ok', retry: false, text: 'Real sunrise and sunset, live weather and the lie of the land, from your rough position.' }
  }
}

// "sk-ant-api03-…" → "sk-ant-…9f2c": enough to recognise a key, never enough to use it
export function maskKey(key) {
  const k = (key || '').trim()
  if (!k) return ''
  if (k.length <= 12) return '•'.repeat(k.length)
  return `${k.slice(0, 7)}…${k.slice(-4)}`
}

export function looksLikeAnthropicKey(key) {
  return /^sk-ant-[A-Za-z0-9_-]{20,}$/.test((key || '').trim())
}
