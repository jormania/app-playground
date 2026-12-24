// What to expect from a game you haven't finished, going by the ones you have: a
// line or two in amber on its Play Next row and its page. Gone once you complete
// (or abandon) it, when you know better than any comparison.
//
// A game more like one you dropped than like any you loved gets a warning. The
// comparison is the point: a long read can be Pentiment or a debate club, and the
// tag alone can't tell. Any other game is told which one you loved it is most
// like, and what it still shares with one you dropped.
import { BLAMES, abandonReasonOf } from './abandonReason'
import { rankByLikeness } from './similarGames'
import { isActiveCollectionGame } from './releaseStatus'

const AHEAD = ['Backlog', 'Playing']
const LOVED = 4

// `shared` is how many of the reason's tags both games must carry; one common
// theme says little about a story. `aside` is the milder mention when a game you
// loved is as close; a lost story has none, or half the list would be told it is a
// mystery too. Nothing for `Too slow`: no tag describes pace.
const VERDICTS = {
  'Too much text': { shared: 1, verdict: 'which was too much text for you', aside: 'was too much text for you' },
  'Too hard': { shared: 1, verdict: 'which was too hard for you', aside: 'was too hard for you' },
  'Story lost me': { shared: 2, verdict: 'whose story lost you' }
}

const list = (tags) => tags.length < 2 ? tags.join('') : `${tags.slice(0, -1).join(', ')} and ${tags[tags.length - 1]}`

// [{ isWarning, text }], the warnings alone when there are any.
export function expectationsFor(game, games) {
  if (!AHEAD.includes(game?.status) || !isActiveCollectionGame(game)) return []
  const own = new Set(game.tags || [])
  const inCommon = (other) => (other.tags || []).filter(tag => own.has(tag))
  const closest = (some) => some
    .map(g => ({ title: g.title, alike: inCommon(g).length, tags: inCommon(g) }))
    .sort((a, b) => b.alike - a.alike || a.title.localeCompare(b.title))[0]
  const pool = games.filter(isActiveCollectionGame)
  const others = pool.filter(g => g.id !== game.id)
  const loved = others.filter(g => g.status === 'Completed' && g.rating >= LOVED)

  const warnings = []
  const also = []
  for (const [reason, { shared, verdict, aside }] of Object.entries(VERDICTS)) {
    const about = (tags) => tags.filter(tag => BLAMES[reason].includes(tag))
    const dropped = closest(others.filter(g => abandonReasonOf(g) === reason && about(inCommon(g)).length >= shared))
    if (!dropped) continue
    const why = about(dropped.tags)
    const said = `${list(why.slice(0, 2))}, like ${dropped.title}, ${verdict}.`
    const rival = closest(loved.filter(g => inCommon(g).some(tag => why.includes(tag))))
    // Level counts in its favour.
    if (rival && rival.alike >= dropped.alike) {
      if (aside) also.push(`${dropped.title}, also ${list(why.slice(0, 2))}, ${aside}.`)
    } else warnings.push(rival ? `${said} Closer to that than to ${rival.title}, which you loved.` : said)
  }
  if (warnings.length > 0) return warnings.map(text => ({ isWarning: true, text }))
  if (loved.length === 0) return []

  const [best] = rankByLikeness(game, loved, pool)
  const first = best
    ? `${list(best.shared.slice(0, 3))}, like ${best.game.title}, which you loved.`
    : 'Not much like anything you loved, so new ground for you.'
  return [{ isWarning: false, text: [first, ...also].join(' ') }]
}
