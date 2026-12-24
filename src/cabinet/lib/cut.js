// Where an app's block of ice is cut: the point its three facets meet at and the
// angle they are turned to (AppTile.module.css). Taken from the app's file name,
// so a block keeps its cut wherever the grid puts it.
import { hueStyle } from './appHue'

function hash(text) {
  let h = 2166136261
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  // One more stir: names here differ mostly in their first letters.
  h = Math.imul(h ^ (h >>> 15), 2246822519)
  return (h ^ (h >>> 13)) >>> 0
}

/** The app's hue and its cut, as an inline style for anything with the `ice` class. */
export function iceStyle(app) {
  const h = hash(app.file)
  return {
    ...hueStyle(app.iconBg),
    '--cut-x': `${30 + (h % 41)}%`,
    '--cut-y': `${26 + ((h >>> 8) % 37)}%`,
    // --cut itself is set in the stylesheet, so a hover there can turn it.
    '--cut-from': `${(h >>> 16) % 360}deg`,
  }
}
