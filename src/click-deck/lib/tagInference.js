// Client-side twin of api/_lib/clickdeckTagInference.js — used by the
// manual "Refresh Release Dates" flip path and Discovery's already-released
// add path. Deliberately duplicated rather than imported across the api/
// <-> src/ boundary (same convention as scripts/backfill-steam-ids.py
// mirroring steamMatch.js) — keep the KEYWORD_TAGS table and matching rules
// identical between the two copies if either changes. See the server
// copy's header comment for
// what is left out of inference and why.

const GENRE_PASSTHROUGH = new Set(['RPG'])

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

export function inferMatureTag(data) {
  return Number(data?.required_age) >= 17 ? 'Mature' : null
}
