import type { TitleReading } from './reading'
import { descriptionLead } from './practice'
import { fold } from './text'

/**
 * The reader Releases 8 to 12 used, frozen. It took any mention of a word as a
 * goal, so libraries on people's devices carry its guesses. `retidy`
 * (migrations.ts) needs to know exactly what it would have written, to
 * take back those guesses and nothing you added. Never edit or reuse it.
 */

const WORD_RES = new Map<string, RegExp>()
const wordRe = (w: string) => {
  let re = WORD_RES.get(w)
  if (!re) { re = new RegExp(`\\b${w}`); WORD_RES.set(w, re) }
  return re
}
const has = (text: string, words: string[]) => words.some((w) => wordRe(w).test(text))

const STYLE_RULES: [string, string[]][] = [
  ['Yin Yoga', ['yin yoga', 'yin ']],
  ['Restorative', ['restorative']],
  ['Power Yoga', ['power yoga', 'power flow']],
  ['Vinyasa', ['vinyasa']],
  ['Hatha', ['hatha']],
  ['Gentle Yoga', ['gentle']],
  ['Slow Flow', ['slow flow']],
  ['Morning Yoga', ['morning', 'wake up', 'wake-up']],
  ['Evening Yoga', ['bedtime', 'evening', 'night', 'sleep', 'unwind']],
  ['Meditation', ['meditation', 'meditate']],
  ['Breathwork', ['breathing', 'breathwork', 'breath work', 'pranayama']],
  ['Yoga Nidra', ['nidra']],
]

const FOCUS_RULES: [string, string[]][] = [
  ['Hip flexors', ['hip flexor', 'psoas']],
  ['Hips', ['hips', 'hip opening', 'hip opener', 'hip ']],
  ['Lower back', ['lower back', 'low back', 'sciatica']],
  ['Upper back', ['upper back']],
  ['Back', ['back pain', 'back care', 'for your back', 'spine', 'spinal', 'back ']],
  ['Neck', ['neck']],
  ['Shoulders', ['shoulder']],
  ['Wrists', ['wrist', 'hands free', 'carpal']],
  ['Core', ['core', 'abs ', 'abdominal']],
  ['Glutes', ['glute', 'booty']],
  ['Hamstrings', ['hamstring']],
  ['Quadriceps', ['quad']],
  ['Legs', ['legs', 'leg ', 'knee']],
  ['Feet', ['feet', 'foot']],
  ['Ankles', ['ankle']],
  ['Chest', ['chest', 'heart opener', 'heart opening']],
  ['Full body', ['full body', 'total body', 'whole body', 'full-body']],
]

const OBJECTIVE_RULES: [string, string[]][] = [
  ['Strength', ['strength', 'strong', 'tone', 'toning']],
  ['Flexibility', ['flexib', 'stretch']],
  ['Mobility', ['mobility', 'mobilize', 'mobilise']],
  ['Balance', ['balance']],
  ['Posture', ['posture']],
  ['Stress reduction', ['stress', 'anxiety', 'anxious', 'overwhelm']],
  ['Energy', ['energy', 'energiz', 'energis', 'wake up']],
  ['Relaxation', ['relax', 'calm', 'unwind', 'sleep', 'bedtime']],
  ['Recovery', ['recover', 'runners', 'after running', 'sore']],
  ['Mindfulness', ['mindful', 'meditation']],
]

function readTitle(title: string): TitleReading {
  const t = ` ${fold(title)} `
  const pickAll = (rules: [string, string[]][]) => rules.filter(([, words]) => has(t, words)).map(([v]) => v)
  const styles = pickAll(STYLE_RULES)
  let focus = pickAll(FOCUS_RULES)
  // "Lower back" already says Back; keep the specific one.
  if (focus.includes('Lower back') || focus.includes('Upper back')) focus = focus.filter((f) => f !== 'Back')
  if (focus.includes('Hip flexors') && !has(t, ['hips'])) focus = focus.filter((f) => f !== 'Hips')
  const timeOfDay = [
    ...(styles.includes('Morning Yoga') ? ['Morning'] : []),
    ...(has(t, ['bedtime', 'sleep']) ? ['Before bed'] : has(t, ['evening', 'night']) ? ['Evening'] : []),
  ]
  let intensity = 0
  if (has(t, ['restorative', 'nidra', 'bedtime', 'sleep', 'yin '])) intensity = 1
  else if (has(t, ['gentle', 'beginners', 'beginner', 'relax'])) intensity = 2
  else if (has(t, ['power', 'sweat', 'intense', 'challenge', 'advanced', 'hiit'])) intensity = 4
  return {
    styles,
    physicalFocus: focus,
    objectives: pickAll(OBJECTIVE_RULES),
    timeOfDay,
    experienceLevel: has(t, ['beginner', 'beginners']) ? ['Beginner'] : has(t, ['advanced']) ? ['Advanced'] : [],
    intensity,
  }
}

/**
 * The opening of Adriene's description says what a practice is ("a gentle
 * hip-opening practice to release the lower back"). Only the first ~450
 * characters before her divider are read: further down come links, music
 * credits and talk about the wider series. Intensity is taken only from plain
 * words (gentle, restorative, power), never from series pep talk.
 */
function readDescription(description: string | undefined): TitleReading {
  const lead = fold(descriptionLead(description).lead.slice(0, 450))
    // Everyday phrases that would read as a body area, a goal or an intensity.
    .replace(/\b(come|coming|comes|get|getting|welcome|bring|bringing|right|go|going|way|turn) back\b/g, ' ')
    .replace(/\bback (to|into|in|on|home|again)\b/g, ' ')
    .replace(/\b(set|sets|setting) the tone\b|\btone (for|of)\b/g, ' ')
    .replace(/\b(powerful|empower\w*|power of)\b/g, ' ')
    .replace(/\b(balance it out|work-life balance|life balance)\b/g, ' ')
  const r = readTitle(lead)
  // Morning/evening from a description is too loose ("start your day", "end of a long week").
  return { ...r, styles: r.styles.filter((x) => x !== 'Morning Yoga' && x !== 'Evening Yoga'), timeOfDay: [] }
}

/** Title first, description to fill the gaps: values are combined, intensity comes from the title when it has one. */
export function readVideoBefore13(title: string, description?: string): TitleReading {
  const t = readTitle(title)
  const d = readDescription(description)
  const union = (a: string[], b: string[]) => [...new Set([...a, ...b])]
  return {
    styles: union(t.styles, d.styles),
    physicalFocus: union(t.physicalFocus, d.physicalFocus),
    objectives: union(t.objectives, d.objectives),
    timeOfDay: t.timeOfDay,
    experienceLevel: t.experienceLevel.length ? t.experienceLevel : d.experienceLevel,
    intensity: t.intensity || d.intensity,
  }
}
