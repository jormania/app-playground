// The record of the 48: how each law stands, from the answer history.
//   'named'  answered right the last time it came up
//   'missed' answered wrong the last time it came up
//   'unmet'  never answered
export function lawStanding(entry) {
  if (!entry) return 'unmet'
  return entry.lastAnsweredCorrect ? 'named' : 'missed'
}

export function standings(laws, history) {
  return laws.map((law) => ({ law, standing: lawStanding(history[law.id]) }))
}

// A law's nearest neighbours, to tell it apart from: its curated decoys of the
// same family first, then the rest of the decoys.
export function neighbours(law, laws, count = 2) {
  const decoys = law.decoyLawIds.map((id) => laws.find((l) => l.id === id)).filter(Boolean)
  return [...decoys.filter((l) => l.family === law.family), ...decoys.filter((l) => l.family !== law.family)].slice(0, count)
}
