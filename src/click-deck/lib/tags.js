// The tag vocabulary: a closed list, each tag with the rule that decides who
// gets it. This file is the only place the rules are written; the Editor shows
// them as tooltips, and CLICK_DECK.md ("Tag policy") has the principles behind
// the list and what was retired, and why. The Notion `Tags` options hold the
// same names. The server's inference twin (api/_lib/clickdeckTagInference.js)
// can only write tags from this list (tagInference.test.js checks it).
//
// Order is the order tags are written in: how it plays, what it is, where it is
// set, what it is about, how it feels, how it looks.

export const TAG_MIN = 4
export const TAG_MAX = 8

// How it plays. Every game has at least one, so these alone may sit on fewer
// than three games.
export const TYPE_TAGS = {
  'Point & Click': 'You play it with a cursor: look, use, talk, combine.',
  'Text Parser': 'You type what to do.',
  'Narrative Adventure': 'A story-led adventure where you steer the character directly instead of pointing.',
  'Interactive Drama': 'A film you steer through choices and timed prompts (Quantic Dream, Telltale).',
  'Walking Simulator': 'You walk and look; there is little or nothing to solve.',
  'Interactive Fiction': 'You mostly read and choose. Visual novels go here.',
  'RPG': 'Character stats, skills or dice decide what happens.',
  'Deduction': 'The game is reasoning out what happened from evidence and committing to an answer.'
}

// The list in the groups the Editor and the filters show it in.
export const TAG_GROUPS = {
  'How it plays': {
    ...TYPE_TAGS,
    'SCUMM': 'Built by LucasArts on the SCUMM engine.',
    'SCUMM-like': 'A later game made deliberately in that mould.',
    'Puzzle-Heavy': 'The puzzles are the main thing, and they push back.',
    'Choices Matter': 'Your decisions change scenes, relationships or the ending.',
    'Text-Heavy': 'Reading is most of what you do.',
    'Episodic': 'Released, or built, as separate episodes.'
  },
  'Genre': {
    'Mystery': 'Finding out what happened drives the story.',
    'Detective': 'You investigate as a detective, or as someone doing the job.',
    'Horror': 'It sets out to frighten or disturb.',
    'Psychological Horror': 'The fear comes from the mind more than from monsters.',
    'Thriller': 'Danger and a clock push the plot.',
    'Noir': 'Crime, moral murk and the style that goes with them.',
    'Comedy': 'Being funny is one of its main aims.',
    'Satire': 'The comedy mocks something in particular: a genre, an era, an institution.',
    'Dark Humor': 'The jokes are about death, despair or cruelty.',
    'Sci-Fi': 'Speculative science or a future world.',
    'Fantasy': 'Magic or invented worlds, a hidden one inside our own included.',
    'Supernatural': 'Ghosts, spirits, curses or powers in an otherwise real world.'
  },
  'Setting': {
    'Worldbuilding': 'The world itself is a main reason to play: a place with its own history, rules and people to learn. A striking look or a famous setting isn\'t enough.',
    'Cyberpunk': 'High tech, low life, corporate rule.',
    'Dystopian': 'An oppressive society is what the story is up against.',
    'Post-Apocalyptic': 'After the collapse.',
    'Steampunk': 'Clockwork or steam technology in an alternate past.',
    'Space': 'Set in space or on another world.',
    'Historical': 'Set in a real past, or real history is what the plot is about.',
    'Medieval': 'The Middle Ages and their edge (Pentiment\'s 1500s included), or a fantasy world modelled on them.',
    'Archaeology': 'Digging up a lost past is the work of the plot.',
    'Mythology': 'Draws on a body of myth or sacred legend: Greek, Roman, Aztec, Atlantis, the Grail.',
    'Folklore': 'Draws on folk or fairy tales and rural belief: the Fae, werewolves, Robin Hood.',
    'Gothic': 'Old houses, decay, vampires and buried family sins.',
    'Southern Gothic': 'The same rot in the American South.',
    'Americana': 'American roads, small towns and myths are the subject.',
    'Lovecraftian': 'Ancient, indifferent cosmic things.',
    'Magical Realism': 'The impossible is treated as ordinary.',
    'Pirates': 'Pirates.'
  },
  'Themes': {
    'Robots & AI': 'Machines, androids or an artificial mind are central to it.',
    'Time Travel': 'Characters move through time, and it matters to the plot or puzzles.',
    'Time Loop': 'The same stretch of time repeats.',
    'Politics': 'Power, class, labour or ideology is a real subject.',
    'Philosophy': 'It argues with big questions: self, faith, free will, meaning.',
    'Psychological': 'A troubled mind is the subject, without being horror.',
    'Coming of Age': 'Someone young is growing up.',
    'Nostalgia': 'Looking back is the point, for the characters or the player.',
    'Romance': 'A love story is one of the main threads.',
    'LGBTQ+': 'Queer characters or themes are central. Set by hand, never inferred.',
    'Music': 'Music drives the play or the story.',
    'Adaptation': 'Based on an existing film, book, comic or play.'
  },
  'Tone': {
    'Surreal': 'Dream logic.',
    'Melancholy': 'Loss or loneliness sets the mood.',
    'Cozy': 'Gentle and warm, with little threat.',
    'Meta': 'It knows it is a game and plays with that.',
    'Mature': 'Explicit sex or violence you would want to know about first.'
  },
  'Look': {
    'Pixel Art': 'Pixel art chosen as a style. Not for older games that had no alternative.',
    'Hand-Drawn': 'Drawn, painted or cartoon-animated by hand.',
    'Comic Book Style': 'Looks like a comic or graphic novel.',
    'First-Person': 'Seen through the character\'s eyes.',
    'Isometric': 'Seen from above at an angle.',
    'FMV': 'Filmed live actors.'
  }
}

export const TAG_RULES = Object.assign({}, ...Object.values(TAG_GROUPS))

export const ALL_TAGS = Object.keys(TAG_RULES)

// A narrow tag never stands without the broad one it belongs to, or filtering
// by the broad one would miss the game.
export const PARENT_TAGS = {
  'Psychological Horror': 'Horror',
  'Cyberpunk': 'Sci-Fi',
  'Space': 'Sci-Fi',
  'Detective': 'Mystery',
  'Deduction': 'Mystery',
  'Satire': 'Comedy'
}
