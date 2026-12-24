// Maps Steam signals (genres + store-page text) onto Click Deck's own tag
// vocabulary: the closed list in src/click-deck/lib/tags.js, which has each
// tag's rule. Duplicated here rather than imported, same api/<->src boundary
// convention as every other twin pair in this codebase. The client twin is
// src/click-deck/lib/tagInference.js; its test holds the two tables equal and
// every tag here to the list.
//
// Steam's genres are broad (Adventure, Indie, Casual, Action...) and only RPG
// is one of our tags, so nearly all the signal comes from scanning Steam's own
// description text for specific language (noir, psychological horror, choices
// matter). It is a first guess to correct by hand, never padded to a minimum.
//
// Deliberately NOT inferred:
//   - Mature: Steam's `required_age` is far more reliable than marketing copy,
//     see inferMatureTag below.
//   - LGBTQ+: identity isn't something to guess at from promotional text.
//   - Worldbuilding: every store page claims a rich world.
//   - SCUMM, SCUMM-like, Puzzle-Heavy, Psychological, Music: store copy names
//     them too loosely, or for too few games, to be worth a guess.

// Steam genres that are exactly one of our tags. Everything else is dropped.
const GENRE_PASSTHROUGH = new Set(['RPG'])

// [phrase(s), tag] — every phrase in the same entry maps to the same tag.
// Checked independently (not mutually exclusive / not span-consuming), so a
// description containing both "psychological horror" and "detective" adds
// both Psychological Horror and Detective — tags aren't meant to be
// exclusive genre labels. Phrases were reviewed for common false-positive
// wording ("available on Android" vs. a robot, "AI" as a common short word)
// and tightened accordingly.
export const KEYWORD_TAGS = [
  [['point-and-click', 'point & click', 'point and click'], 'Point & Click'],
  [['text parser'], 'Text Parser'],
  [['narrative adventure', 'narrative-driven adventure', 'story-driven adventure'], 'Narrative Adventure'],
  [['interactive drama'], 'Interactive Drama'],
  [['walking simulator'], 'Walking Simulator'],
  [['interactive fiction', 'visual novel'], 'Interactive Fiction'],
  [['deduction', 'deduce'], 'Deduction'],
  [['psychological horror'], 'Psychological Horror'],
  [['horror'], 'Horror'],
  [['detective'], 'Detective'],
  [['mystery', 'whodunit'], 'Mystery'],
  [['thriller'], 'Thriller'],
  [['noir'], 'Noir'],
  [['dark humor', 'dark humour', 'dark comedy'], 'Dark Humor'],
  [['satire', 'satirical', 'parody'], 'Satire'],
  [['comedy', 'comedic', 'hilarious', 'humor', 'humour', 'funny'], 'Comedy'],
  [['cyberpunk'], 'Cyberpunk'],
  [['science fiction', 'sci-fi', 'sci fi'], 'Sci-Fi'],
  [['fantasy'], 'Fantasy'],
  [['supernatural'], 'Supernatural'],
  [['dystopian', 'dystopia'], 'Dystopian'],
  [['post-apocalyptic', 'post apocalyptic', 'post-apocalypse'], 'Post-Apocalyptic'],
  [['steampunk'], 'Steampunk'],
  [['outer space', 'spaceship', 'space station'], 'Space'],
  [['historical'], 'Historical'],
  [['medieval'], 'Medieval'],
  [['archaeology', 'archaeologist'], 'Archaeology'],
  [['mythology', 'mythological'], 'Mythology'],
  [['folklore', 'folk tale', 'folktale'], 'Folklore'],
  [['southern gothic'], 'Southern Gothic'],
  [['gothic', 'vampire', 'vampires'], 'Gothic'],
  [['americana'], 'Americana'],
  [['lovecraftian', 'cosmic horror'], 'Lovecraftian'],
  [['magical realism'], 'Magical Realism'],
  [['pirates', 'pirate'], 'Pirates'],
  [['automata', 'automaton', 'robots', 'robot', 'artificial intelligence'], 'Robots & AI'],
  [['time travel', 'time-travel'], 'Time Travel'],
  [['time loop', 'time-loop', 'groundhog day'], 'Time Loop'],
  [['politics', 'political'], 'Politics'],
  [['philosophy', 'philosophical', 'existential', 'existentialism'], 'Philosophy'],
  [['coming-of-age', 'coming of age'], 'Coming of Age'],
  [['nostalgia', 'nostalgic'], 'Nostalgia'],
  [['romance', 'romantic'], 'Romance'],
  [['based on the film', 'based on the movie', 'based on the novel', 'based on the comic'], 'Adaptation'],
  [['choices matter', 'your choices', 'branching narrative', 'multiple endings'], 'Choices Matter'],
  [['text-heavy', 'text heavy'], 'Text-Heavy'],
  [['episodic'], 'Episodic'],
  [['surreal', 'surrealist', 'dreamlike'], 'Surreal'],
  [['melancholy', 'melancholic', 'bittersweet'], 'Melancholy'],
  [['cozy', 'wholesome'], 'Cozy'],
  [['fourth wall', 'fourth-wall'], 'Meta'],
  [['pixel art'], 'Pixel Art'],
  [['hand-drawn', 'hand drawn'], 'Hand-Drawn'],
  [['comic book', 'graphic novel'], 'Comic Book Style'],
  [['first-person', 'first person'], 'First-Person'],
  [['isometric'], 'Isometric'],
  [['full motion video', 'fmv'], 'FMV']
]

// Same pairs as PARENT_TAGS in src/click-deck/lib/tags.js.
export const PARENTS = {
  'Psychological Horror': 'Horror',
  'Cyberpunk': 'Sci-Fi',
  'Space': 'Sci-Fi',
  'Detective': 'Mystery',
  'Deduction': 'Mystery',
  'Satire': 'Comedy'
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const KEYWORD_PATTERNS = KEYWORD_TAGS.map(([phrases, tag]) => [
  new RegExp(`\\b(${phrases.map(escapeRegExp).join('|')})\\b`, 'i'),
  tag
])

// The collection's cap: TAG_MAX in src/click-deck/lib/tags.js.
export const MAX_TAGS = 8

// `genres` is Steam appdetails' `data.genres` (array of {description}).
// `textFields` is any mix of short_description/about_the_game/
// detailed_description — HTML is stripped before matching. Returns a
// deduped array of Click Deck tags, capped at 7 (the collection's own tag
// ceiling) — genre passthrough first (most reliable), then keyword matches
// in dictionary order. May return fewer than 5; callers should NOT pad this
// out with invented tags — Analytics' existing "TAGS: Under 5" filter is
// the intended net for entries that need a human top-up.
export function inferTagsFromSteamData(genres, textFields) {
  const tags = []
  const seen = new Set()
  const add = (tag) => {
    if (!seen.has(tag)) {
      seen.add(tag)
      tags.push(tag)
    }
  }

  for (const g of genres || []) {
    const name = g?.description
    if (name && GENRE_PASSTHROUGH.has(name)) add(name)
  }

  const combinedText = (textFields || [])
    .filter(Boolean)
    .join(' ')
    .replace(/<[^>]+>/g, ' ')

  for (const [regex, tag] of KEYWORD_PATTERNS) {
    if (tags.length >= MAX_TAGS) break
    if (!regex.test(combinedText)) continue
    // A narrow tag brings its broad one, or neither goes in.
    const parent = PARENTS[tag]
    if (parent && !seen.has(parent)) {
      if (tags.length + 2 > MAX_TAGS) continue
      add(parent)
    }
    add(tag)
  }

  return tags.slice(0, MAX_TAGS)
}

// Steam's own `required_age` is a more reliable "Mature" signal than
// guessing from marketing copy (which almost never says "mature" outright).
// Kept as a separate, tiny helper rather than folded into the keyword table
// so callers can opt in independently.
export function inferMatureTag(data) {
  return Number(data?.required_age) >= 17 ? 'Mature' : null
}
