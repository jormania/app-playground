// Colours the words that carry a journal entry's mood, so the cards don't read as plain
// paragraphs. Run on every entry by the nightly job (api/clickdeck-pricing.js).
//
// Rewritten 2026-12-22. The first version knew about eighty exact words ("mystery", never
// "mysteries" or "mysterious"), took the first three it met, and treated a single coloured
// word as finished for good, so most entries stopped at one or two. Now:
//  - words match by stem, over a wider vocabulary drawn from the real collection;
//  - how many an entry gets grows with its length (targetFor), and one that is short of
//    that is topped up, whoever coloured what is there already;
//  - each pick prefers a theme the entry doesn't have yet, away from the last highlight;
//  - it settles: running it on its own output changes nothing.
// It only ever adds to a run. Existing colour, emphasis and links stay, and nothing that is
// struck through, code, a mention or an equation is touched.

// `words` are regex sources, matched whole and in any case.
export const THEMES = [
  { name: 'dread', format: { color: 'red', bold: true }, words: [
    'horrors?', 'horrif(?:ic|ying)', 'terror', 'terrifying', 'creep(?:y|ing)', 'macabre', 'murder(?:s|ed|er|ers|ous)?', 'deaths?', 'deadly', 'dying', 'blood(?:y|ied)?', 'fears?', 'scary', 'gruesome', 'grotesque', 'gr(?:im|itty)', 'tension', 'claustrophobic', 'suffocating', 'dread', 'haunt(?:ed|ing|ingly|s)?', 'eerie', 'nightmares?', 'nightmarish', 'unsettling', 'sinister', 'menacing', 'madness', 'panic', 'paranoi(?:a|d)', 'danger(?:ous)?', 'doom(?:ed)?', 'demon(?:s|ic)?', 'curse[ds]?', 'evil', 'killers?', 'killings?', 'brutal(?:ly)?', 'traged(?:y|ies)', 'tragic', 'devastating', 'grief', 'trauma', 'decay(?:ing)?', 'corruption', 'poltergeists?', 'plagues?', 'hell', 'suicides?', 'hostile', 'twisted', 'chilling', 'wicked', 'isolation', 'guilt', 'anxiety', 'depression', 'survival', 'horribly', 'desolate', 'doomsday',
  ] },
  { name: 'machine', format: { color: 'purple', italic: true }, words: [
    'cyberpunk', 'cyber(?:netic|space)', 'hack(?:ing|ers?)', 'neon', 'sci-fi', 'futuristic', 'robots?', 'robotic', 'ai', 'androids?', 'automatons?', 'dystopia[n]?', 'space(?:ship|station)?', 'synth(?:wave|etic)?', 'steampunk', 'post-apocalyptic', 'apocalypse', 'aliens?', 'time-(?:loop(?:ing|s)?|travel(?:ing|ling)?)', 'digital', 'parallel world', 'cosmic', 'psychic', 'nebula', 'clockwork',
  ] },
  { name: 'riddle', format: { color: 'blue' }, words: [
    'myster(?:y|ies)', 'detectives?', 'puzzles?', 'puzzle-solving', 'clues?', 'enigma(?:s|tic)?', 'investigat(?:ion|ions|ing|e)', '(?:neo-)?noir', 'secrets?', 'hidden', 'truth', 'conspirac(?:y|ies)', 'whodunit', 'riddles?', 'twist', 'suspects?', 'culprit', 'cover-ups?', 'cults?', 'disappear(?:s|ed|ance)', 'vanish(?:es|ed)', 'unravel(?:s|ing|ling)?', 'deducti(?:on|ve)', 's[eé]ance', 'thriller', 'infamous', 'forbidden', 'evidence',
  ] },
  { name: 'praise', format: { color: 'orange', bold: true }, words: [
    'classics?', 'masterpieces?', 'masterful', 'masterclass', 'brilliant(?:ly)?', 'beautiful(?:ly)?', 'gorgeous(?:ly)?', 'stunning(?:ly)?', 'amazing', 'incredibl[ey]', 'breathtaking', 'legendary', 'legend', 'iconic', 'epic', 'stellar', 'unparalleled', 'staggering', 'spectacular(?:ly)?', 'landmark', 'triumph(?:ant)?', 'pinnacle', 'gem', 'genius', 'pure magic', 'inventive', 'captivating', 'compelling', 'groundbreaking', 'enchanting', 'delightful(?:ly)?', 'magical', 'greatest', 'boldest', 'wonderful(?:ly)?', 'striking', 'joyful', 'dramatic(?:ally)?', 'golden age', 'pure evil',
  ] },
  { name: 'laughter', format: { color: 'green', italic: true }, words: [
    'funn(?:y|ier|iest)', 'comed(?:y|ies|ic)', 'hilarious(?:ly)?', 'humou?r(?:ous)?', 'satir(?:e|ical)', 'sarcas(?:m|tic)', 'cynical', 'laugh(?:s|ter)?', 'jokes?', 'witty', 'wisecracking', 'banter', 'parody', 'slapstick', 'quips?', 'raunchy', 'playful', 'gags?',
  ] },
  { name: 'strange', format: { color: 'gray', italic: true }, words: [
    'surreal', 'bizarre(?:ly)?', 'weird(?:ly)?', 'absurd(?:ly|ity)?', 'mysterious(?:ly)?', 'subtle', 'strange(?:r|st|ly)?', 'peculiar', 'uncanny', 'dreamscapes?', 'dreamlike', 'dream logic', 'hallucinations?', 'supernatural', 'occult', 'dreams?', 'ghosts?', 'vampires?', 'werewol(?:f|ves)', 'monsters?', 'magic', 'sorcerers?', 'meta(?:-\\w+)?',
  ] },
  { name: 'senses', format: { color: 'pink' }, words: [
    'atmosphere', 'atmospheric', 'moody?', 'soundtrack', 'music(?:al)?', 'jazz(?:-infused)?', 'pixel[- ]art', 'isometric', 'hand-(?:drawn|animated|painted)', 'handmade', 'claymation', 'painted', 'graphics', 'visuals?', 'visually', 'animation', 'melanchol(?:y|ic|ia)', 'nostalgi(?:a|c)', 'aesthetic', 'art', 'vignettes?', 'lonely', 'loneliness', 'aching', 'wilderness', 'gothic',
  ] },
  { name: 'telling', format: { color: 'yellow', underline: true }, words: [
    'story', 'stories', 'storytelling', 'narratives?', 'plot', 'writing', 'dialogue', 'choices?', 'consequences?', 'folklore', 'folk tales?', 'mytholog(?:y|ies)', 'fairy[- ]tales?', 'saga', 'voice acting', 'emotional(?:ly)?', 'coming-(?:of-age|out)', '(?:multiple|three|several) endings', '(?:semi-)?autobiographical', 'homage', 'fan ?fiction', 'debut',
  ] },
]

const matchers = THEMES.map((theme) => ({
  theme,
  re: new RegExp(`(?<![\\p{L}\\p{N}_])(?:${[...theme.words].sort((a, b) => b.length - a.length).join('|')})(?![\\p{L}\\p{N}_])`, 'giu'),
}))
const themeOfColor = new Map(THEMES.map((t) => [t.format.color, t.name]))

const MIN_GAP = 4 // characters between two highlights: "playful, and unsettling" is two accents, "creeping dread" one stripe
const words = (text) => (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length

/** How many coloured words suit a text: about one in seven, as in the entries styled by hand; six at most. */
export function targetFor(text) {
  const n = words(text)
  if (n < 12) return 1
  return Math.min(6, Math.max(3, Math.round(n / 7)))
}

const stem = (word) => word.slice(0, 5) // "suspect" and "suspects" are one idea
const isText = (rt) => (rt.type || 'text') === 'text'
const contentOf = (rt) => (isText(rt) ? rt.text?.content ?? rt.plain_text ?? '' : rt.plain_text ?? '')
const isColored = (rt) => Boolean(rt.annotations?.color && rt.annotations.color !== 'default')

// Typed Markdown and copied HTML that Notion keeps as literal characters: **word** becomes bold,
// a ** left stranded beside a run goes, and &amp; and friends become themselves.
const ENTITIES = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' }
function cleanRun(rt) {
  const text = contentOf(rt).replace(/&(?:amp|quot|#39|lt|gt|nbsp);/g, (e) => ENTITIES[e])
  return text.split(/(\*\*[^*]+\*\*)/).map((part) => {
    const bold = /^\*\*[^*]+\*\*$/.test(part)
    return { rt: bold ? { ...rt, annotations: { ...rt.annotations, bold: true } } : rt, text: part.replaceAll('**', '') }
  }).filter((p) => p.text)
}

function annotationsOf(a = {}) {
  return {
    bold: Boolean(a.bold), italic: Boolean(a.italic), strikethrough: Boolean(a.strikethrough),
    underline: Boolean(a.underline), code: Boolean(a.code), color: a.color || 'default',
  }
}
function segment(content, annotations, link) {
  return { type: 'text', text: link ? { content, link } : { content }, annotations: annotationsOf(annotations) }
}

/** "Detective Grimoire", "Officer Dooley", "New Orleans": part of a name, so left alone. */
function partOfName(text, start, end) {
  if (!/\p{Lu}/u.test(text[start])) return false
  const word = text.slice(start, end)
  if (word.length > 1 && word === word.toUpperCase()) return false // AI
  if (/^[\s-]+\p{Lu}/u.test(text.slice(end))) return true
  const before = text.slice(0, start).trimEnd()
  return before !== '' && !/[.!?…:—"“'(]$/.test(before)
}

/**
 * The entry's runs with highlights added, as segments ready to write. `highlighted` is how many
 * were added and `changed` whether there is anything to write at all.
 */
export function dramatizeRichText(richTextArray) {
  const runs = []
  let at = 0
  let cleaned = false
  for (const rt of richTextArray || []) {
    const parts = isText(rt) && !rt.annotations?.code ? cleanRun(rt) : [{ rt, text: contentOf(rt) }]
    if (parts.map((p) => p.text).join('') !== contentOf(rt)) cleaned = true
    for (const p of parts) {
      runs.push({ ...p, start: at, end: at + p.text.length })
      at += p.text.length
    }
  }
  const full = runs.map((r) => r.text).join('')

  const taken = runs.filter((r) => isColored(r.rt)).map((r) => ({ start: r.start, end: r.end, word: r.text.trim().toLowerCase(), theme: themeOfColor.get(r.rt.annotations.color) }))
  // "pixel art" coloured as two runs, or a phrase in several, is one highlight to a reader.
  const groups = taken.filter((h, i) => i === 0 || !/^[\s-]*$/.test(full.slice(taken[i - 1].end, h.start))).length

  const candidates = []
  for (const { theme, re } of matchers) {
    for (const m of full.matchAll(re)) {
      const start = m.index
      const end = start + m[0].length
      const run = runs.find((r) => start >= r.start && end <= r.end)
      if (!run || !isText(run.rt) || isColored(run.rt) || run.rt.annotations?.code || run.rt.annotations?.strikethrough) continue
      if (partOfName(full, start, end)) continue
      candidates.push({ start, end, word: m[0].toLowerCase(), theme: theme.name, format: theme.format })
    }
  }
  candidates.sort((a, b) => a.start - b.start || b.end - a.end)

  const picks = []
  const all = [...taken]
  const clear = (c) => all.every((h) => c.end + MIN_GAP <= h.start || c.start >= h.end + MIN_GAP) && all.every((h) => stem(h.word) !== stem(c.word))
  for (let left = targetFor(full) - groups; left > 0; left--) {
    const open = candidates.filter(clear)
    if (open.length === 0) break
    const used = (name) => all.filter((h) => h.theme === name).length
    const best = open.reduce((a, b) => (used(b.theme) < used(a.theme) ? b : a))
    picks.push(best)
    all.push(best)
  }
  picks.sort((a, b) => a.start - b.start)

  const segments = []
  for (const { rt, start, end } of runs) {
    if (!isText(rt)) {
      // A mention or an equation goes back as it came.
      segments.push({ type: rt.type, [rt.type]: rt[rt.type], annotations: annotationsOf(rt.annotations) })
      continue
    }
    const link = rt.text?.link
    let from = start
    for (const p of picks.filter((q) => q.start >= start && q.end <= end)) {
      if (p.start > from) segments.push(segment(full.slice(from, p.start), rt.annotations, link))
      const f = p.format
      const a = rt.annotations || {}
      segments.push(segment(full.slice(p.start, p.end), { ...a, bold: a.bold || f.bold, italic: a.italic || f.italic, underline: a.underline || f.underline, color: f.color }, link))
      from = p.end
    }
    if (from < end) segments.push(segment(full.slice(from, end), rt.annotations, link))
  }
  return { segments, highlighted: picks.length, changed: picks.length > 0 || cleaned }
}
