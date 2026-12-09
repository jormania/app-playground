// Pure helpers for writing only what changed. Kept out of mcp-connector.js so
// App.jsx can use them without tests that mock the connector having to mock
// them too.

// The fields of `next` whose value differs from `previous` (JSON equality).
// Used so a save writes only what the user actually changed: sending the whole
// record let a tab opened before the nightly job wrote back the old price or
// flipped a Released game back to Coming Soon.
export function changedGameFields(previous, next) {
  const out = {}
  for (const key of Object.keys(next)) {
    if (JSON.stringify(next[key]) !== JSON.stringify(previous ? previous[key] : undefined)) out[key] = next[key]
  }
  return out
}

// Only the Notion properties whose mapped value differs between the two
// records. Diffing the mapped properties (not the game objects) keeps every
// mapping rule — presence-gating, the rich-text round trip — exactly as it is.
export function diffProperties(previousProps, nextProps) {
  const out = {}
  for (const key of Object.keys(nextProps)) {
    if (JSON.stringify(nextProps[key]) !== JSON.stringify(previousProps[key])) out[key] = nextProps[key]
  }
  return out
}
