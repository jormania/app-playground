// Steam header art for the demo seed. Same CDN pattern the Editor's "Fetch Steam"
// button and the pricing cron use, so covers render identically to live entries.
const cover = (appId) =>
  `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`

// A small, curated demo dataset used ONLY when the app runs without a Notion
// connection (the local-storage fallback the Onboarding Wizard seeds). Once a
// Notion token + database are configured the app reads canonical data straight
// from Notion and this list is never touched. App IDs are verified against the
// live collection, so their box art resolves correctly.
export const PIVOT_TITLES = [
  {
    title: 'Loom', year: 1990, developer: 'LucasArts', status: 'Playing', rating: 4,
    appId: 32340, coverUrl: cover(32340),
    tags: ['Point & Click', 'SCUMM', 'Fantasy', 'Worldbuilding', 'Music', 'Melancholy'],
    journal: "A weaver's apprentice conducts reality with a musical staff. No inventory, no dead ends — just **melody as magic**. Short, strange and quietly *devastating*."
  },
  {
    title: 'The Curse of Monkey Island', year: 1997, developer: 'LucasArts', status: 'Completed', rating: 5,
    appId: 730820, coverUrl: cover(730820),
    tags: ['Point & Click', 'SCUMM', 'Comedy', 'Pirates', 'Puzzle-Heavy', 'Hand-Drawn'],
    journal: "The **hand-drawn** high point of the series. Insult sword-fighting becomes insult *arm-wrestling*, and it somehow works. Peak LucasArts warmth."
  },
  {
    title: 'Sanitarium', year: 1998, developer: 'DreamForge Intertainment', status: 'Completed', rating: 5,
    appId: 284050, coverUrl: cover(284050),
    tags: ['Point & Click', 'Horror', 'Psychological Horror', 'Mystery', 'Surreal', 'Isometric'],
    journal: "Wake up bandaged in an asylum and it only gets *worse*. A **nightmare** in isometric — deformed children, a comet cult, and dread you can taste."
  },
  {
    title: 'Blade Runner', year: 1997, developer: 'Westwood Studios', status: 'Backlog', rating: null,
    appId: 1678420, coverUrl: cover(1678420),
    tags: ['Point & Click', 'Sci-Fi', 'Cyberpunk', 'Mystery', 'Detective', 'Noir', 'Robots & AI', 'Adaptation'],
    journal: "Real-time detective work in a rain-soaked **cyberpunk** city, with randomised replicants so no two playthroughs match. Ahead of its time by decades."
  },
  {
    title: 'Machinarium', year: 2009, developer: 'Amanita Design', status: 'Abandoned', rating: null,
    appId: 40700, coverUrl: cover(40700),
    tags: ['Point & Click', 'Sci-Fi', 'Robots & AI', 'Cozy', 'Puzzle-Heavy', 'Hand-Drawn'],
    journal: "A tiny rusted robot, a wordless world, and puzzles that occasionally cross into ~~fair~~ *moon logic*. Gorgeous, but I stalled and never returned."
  },
  {
    title: 'Broken Age', year: 2014, developer: 'Double Fine', status: 'Completed', rating: 3,
    appId: 232790, coverUrl: cover(232790),
    tags: ['Point & Click', 'Sci-Fi', 'Fantasy', 'Comedy', 'Coming of Age', 'Hand-Drawn'],
    journal: "Two teenagers, two worlds, one *gorgeous* storybook look. The first half sings; the second leans on a **tree-swap** puzzle that badly overstays its welcome."
  },
  {
    title: 'Firewatch', year: 2016, developer: 'Campo Santo', status: 'Completed', rating: 4,
    appId: 383870, coverUrl: cover(383870),
    tags: ['Walking Simulator', 'Mystery', 'Melancholy', 'Americana', 'First-Person'],
    journal: "A summer alone in a fire tower, a radio, and a voice you fall for. The mystery fizzles, but the **loneliness** lands like a punch."
  },
  {
    title: 'Oxenfree', year: 2016, developer: 'Night School Studio', status: 'Completed', rating: 5,
    appId: 433430, coverUrl: cover(433430),
    tags: ['Narrative Adventure', 'Mystery', 'Horror', 'Supernatural', 'Coming of Age', 'Time Loop', 'Choices Matter'],
    journal: "Teens, a radio, and a **haunted** island time-loop. The overlapping dialogue feels *genuinely* like being seventeen. A modern classic."
  },
  {
    title: 'The Wolf Among Us', year: 2013, developer: 'Telltale Games', status: 'Completed', rating: 4,
    appId: 250320, coverUrl: cover(250320),
    tags: ['Interactive Drama', 'Mystery', 'Detective', 'Noir', 'Folklore', 'Adaptation', 'Choices Matter', 'Episodic'],
    journal: "Fairy-tale **noir** where the Big Bad Wolf is your sheriff. Telltale at its stylish peak — before the choices stopped *mattering*."
  },
  {
    title: 'Pentiment', year: 2022, developer: 'Obsidian Entertainment', status: 'Completed', rating: 5,
    appId: 1205520, coverUrl: cover(1205520),
    tags: ['Narrative Adventure', 'Choices Matter', 'Text-Heavy', 'Mystery', 'Detective', 'Worldbuilding', 'Historical', 'Medieval'],
    journal: "A murder mystery drawn like an illuminated **manuscript**, spanning decades of a Bavarian town. Every dialect and dropped letter is *deliberate*. A masterclass."
  }
]
