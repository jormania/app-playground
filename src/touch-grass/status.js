// What the Keeper says about each switch that depends on the browser. Pure, so
// every state can be tested without a browser: a switch must never look active
// when the browser is quietly refusing it.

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
