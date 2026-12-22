import { descriptionLead } from './practice'
import { fold } from './text'

/**
 * What a video is for, read from its title and the opening of its description.
 *
 * A title names what a practice is about, so a word there is enough. A
 * description mentions far more than it is about: "stretch, strengthen and
 * soothe", "the power of the breath", "stagnant energy". So there a goal needs
 * one phrase that plainly says so ("build strength", "calm the nervous
 * system") or two different hints. Everything read is still a guess.
 *
 * Release 13 replaced "any mention counts". `reading.test.ts` checks these
 * rules against real videos, both ways: what must be in a filter and what
 * must stay out. Add a case there before changing a pattern.
 */

export interface TitleReading {
  styles: string[]
  physicalFocus: string[]
  objectives: string[]
  timeOfDay: string[]
  experienceLevel: string[]
  /** 0 unless the video plainly says gentle or strong. */
  intensity: number
}

/** Title patterns behind each goal, shared with the "Practise for" filters. */
export const TITLE_GOALS = {
  strength: /\b(strength\w*|strong|power (yoga|flow|and balance|wake up)|core|abs|abdominal|arms|ton(e|ing)|sweat\w*|burn|conditioning|fat burning)\b/,
  flexibility: /\b(flexib\w*|stretch\w*|hamstrings?|splits|hip open\w*|deep stretch|yin)\b/,
  restore: /\b(restor\w*|recover\w*|gentle|yin|sore|tired|sooth\w*|heal|healing|slow|rest|self[ -]care|tlc|nurtur\w*|comfort|sick|hangovers?|chronic pain|post[ -](run|workout)|cool down|replenish)\b/,
  mobility: /\b(mobility|mobili[sz]\w*|joints?|spine|spinal|hips|stiff\w*|(hips?|quad|back|shoulder|neck)( \w+)? (release|relief)|yoga release)\b/,
  balance: /\b(balanc(e|ing)|stabil\w*|stable|ground(ed|ing)?|steady|root)\b/,
  energise: /\b(energ\w*|wake up|morning|start your day|sunrise|boost|vitality|uplift\w*|rise|awaken\w*|fresh|power (yoga|flow|and balance)|unmotivated)\b/,
  relax: /\b(relax\w*|calm\w*|unwind|wind down|stress\w*|anxi\w*|sleep|bedtime|yoga in bed|evening|(?<!date )night|soothe|meditat\w*|chill|pause|melt|nervous system|cortisol|panic|overstimulated|nidra)\b/,
  posture: /\b(posture|back|shoulders?|neck|desk|upper body|chest|spinal|scoliosis)\b/,
} as const

export type GoalId = keyof typeof TITLE_GOALS

/** Whole-video subjects that can't be a standing balance practice, whatever their title balances. */
const STILL = /\b(meditat\w*|breathwork|breath practice|nervous system)\b/

export function titleSuits(title: string, goal: GoalId): boolean {
  const t = clean(title)
  if (goal === 'balance' && STILL.test(t)) return false
  return TITLE_GOALS[goal].test(t)
}

/**
 * Folded, with commas and the like as spaces so patterns read as plain words. The end of a
 * sentence or clause becomes "/", so "tap into your core - work into the hips" isn't "core work".
 */
function clean(text: string): string {
  return fold(text).replace(/[’']/g, '').replace(/[.!?;:]+(?=\s|$)|\s[-–—|]+\s|\n+/g, ' / ').replace(/[^a-z0-9/-]+/g, ' ').replace(/ +/g, ' ').trim()
}

interface GoalRule {
  value: string
  /** The goal's own title pattern. */
  title: RegExp
  /** One of these in the description settles it. */
  clear: RegExp
  /** Two different ones of these do too. */
  hints: RegExp[]
  /** How many hints it takes; 2 unless set. Higher where the words are in nearly every description. */
  enough?: number
  /** A title about one of these is about something else: a description alone can't add this goal. */
  notWhenTitled?: GoalId[]
}

/** "Increase flexibility, build strength, improve posture": what yoga does in general, so only a hint of either. */
const BENEFITS_LIST_START = /^(strength (and |or |increase |improves? )*(flexibility|mobility)|flexibility (and )?(build |builds |building )?strength)\b/
const BENEFITS_LIST = /\b(strength (and |or |increase |improves? |increase mobility and )*(flexibility|mobility)|flexibility (and )?(build |builds |building )?strength)\b/g

const GOAL_RULES: GoalRule[] = [
  {
    value: 'Strength', title: TITLE_GOALS.strength, notWhenTitled: ['flexibility', 'restore', 'relax'],
    clear: /\b((build|builds|building|cultivate|cultivates|creating|increase|gain) (\w+ ){0,3}(strength|muscles?|muscle (tone|mass))(?! (and|or) flexibility)|strength[ -]building|(core|abdominal|muscle|body) strength|strengthen\w* (and|or) ton\w+|strengthens? (the|your) (core|abdomen|arms|upper body)|trim (and )?ton\w+|ton(e|es|ing) (and (build|strengthen)|the (muscles|body|legs|belly|abdom\w+|core|lower belly)|(tone )?muscles?|arms|belly)|lean muscles?|strength practice|strengthening (yoga |vinyasa |morning )?(practice|flow|vinyasa|routine|side-lying)|strong (yoga |core |integrative yoga |and spicy |\d+-minute vinyasa yoga )(practice|flow)?|strong and mindful flow|core[ -](work|power|practice|conditioning|toning|centric|strengthening)|floor core|focus on the core|devoted to the core|muscles of (your|the) core|target(s|ing)? the (core|full abdominal)|makes? you sweat|all major muscle groups|toned belly|power yoga (break|practice))\b/,
    hints: [/\bboth-benefits\b/, /\bstrengthen\w*\b/, /\b(heat|sweaty|vigorous|fiery|fierce|stamina|endurance)\b/, /\b(vinyasa|workout)\b/, /\b(abdominals?|core muscles|(fire|light) up (your|the) core|light a fire in your core|activate your core)\b/, /\b(glutes|arms and abs)\b/, /\bton(e|es|ing|ed)\b/],
  },
  {
    value: 'Flexibility', title: TITLE_GOALS.flexibility,
    clear: /\b((increas\w+|improv\w+|gain|develop\w*|build) (\w+ ){0,1}flexibility|flexibility (practice|and stability|in the)|deep stretch\w*|stretch\w* (the |your |tight |tired |sore )(and )?(\w+ )?(muscles|hamstrings|legs|back|full body|whole body|upper)|stretch (tight|tired|sore)|stretching (the |sore |tight )|(gentle|effective|targeted|variety of|these) (and effective )?stretches|(full|whole) body stretch|stretchy (yoga|sequence|\d+)|stretch through|stretches and strengthens|stretch practice|range of motion|length and release|hamstring flexibility|sequence of stretches|cool off stretch|stretch it out and cool it down|stretch (and |strengthen and )?(soothe|strengthen) the muscles)\b/,
    hints: [/\bstretch\w*\b/, /\b(flexib\w*|both-benefits)\b/, /\b(lengthen\w*|elongate)\b/, /\b((deep )?hip openers?|open (up )?(the|your) (hips|shoulders|chest))\b/, /\b(tight (hips|muscles|shoulders|hamstrings|areas)|release (tightness|muscle stiffness))\b/],
  },
  {
    value: 'Mobility', title: TITLE_GOALS.mobility,
    clear: /\b((improv\w+|increas\w+|support|enhanc\w+|creat\w+|more|find|natural|hip|shoulder) (hip |shoulder |more )?mobility|mobility (exercises|practice|session|flow)|range of motion|lubricate the joints|joint health|happy joints|reduce stiffness|release stiffness)\b/,
    hints: [/\bjoints?\b/, /\bopen (up )?(the|your) (hips|shoulders)\b/, /\bhip (release|openers?)\b/, /\b(stiff|stiffness)\b/, /\btight (hips|shoulders)\b/],
  },
  {
    value: 'Balance', title: TITLE_GOALS.balance, notWhenTitled: ['relax', 'restore'],
    clear: /\b(balance (coordination )?(and )?(joint )?(stability|coordination)|(stability|coordination) (and )?balance|(joint|core|hip) stability|strength (and )?(stability|balance)|strength and gain stability|improv\w+ (our |your )?balance|balance on one leg|(work on|training for) balance|balancing (poses?|postures|sequence)|sequence for balance|stability (in|for|on) the|(create|find|gain|cultivate) stability|proprioception|strength building and balance|strength (and )?(cultivate |invite )balance|stabiliz\w+ (and strengthening|the (joints|core)|your joints))\b/,
    hints: [/\bbalance\b/, /\b(stabil\w+|stable)\b/, /\b(grounding (practice|yoga|poses|postures)|grounded|ground and)\b/, /\b(rooted|root to)\b/, /\bsteady\b/],
  },
  {
    value: 'Posture', title: /\b(posture|desk|text neck|neck hump|scoliosis|spinal health)\b/,
    clear: /\b((improv\w+|better|good|poor|healthy|great for|overall) (your |overall |the )?posture|support(s|ing)? (healthy |better )?posture|align your posture|rounded shoulders|counteract the effects of (phone|sitting)|curve of your spine)\b/,
    hints: [],
  },
  {
    value: 'Stress reduction', title: /\b(stress\w*|anxi\w*|overwhelm\w*|cortisol|panic|nervous system|overstimulated|calm your nerves)\b/, notWhenTitled: ['strength', 'energise'],
    clear: /\b((stress|anxiety) relief|(practice|yoga|practices|medicine|perfect|great|remedy|tool) (\w+ ){0,4}for (\w+ ){0,3}(stress|anxiety)|suffering from anxiety|suffer from anxiety|(combat|handle|manage) stress|reduce (stress and anxiety|cortisol)|stress and anxiety|stress (tension )?(and |or )?anxiety|anxiety stress|relie\w+ (from )?anxiety)\b/,
    hints: [/\b(relie\w+|reduc\w+|releas\w+|shift|let go of) (\w+ ){0,2}stress\b/, /\banxi\w+\b/, /\b(calm\w*|sooth\w+ the ner\w+)\b/, /\boverwhelm\w*\b/],
  },
  {
    value: 'Energy', title: TITLE_GOALS.energise, notWhenTitled: ['relax', 'restore'],
    clear: /\b(energi[sz](e|ing) (your|the|for|practice|flow|with|sequence)|(short )?energi[sz]ing practice|boost\w* (your |of )?energy|bring\w* energy to the body|wake\w* up (the|your|with|consciously)? ?(whole |full )?(body|mind)|gently (stimulate|wake up)|invigorating|revitali[sz]ing|sense of vitality|feeling of vitality|get the juices|blood pumping|heart rate (up|going)|low on energy|flush low energy|cultivate fresh energy|start (the|your) day|get some fresh energy|get your energy|boost circulation|boost to both body and mind|pick me up)\b/,
    hints: [/\b(flow of energy|energy flow|stagnant energy|move energy|energy (and )?moving)\b/, /\b(rejuvenat\w+|recharge)\b/, /\b(uplift\w*|awaken\w*)\b/, /\b(refresh\w*|fresh energy)\b/, /\b(stimulat\w+|circulat\w+|blood flow)\b/],
  },
  {
    value: 'Relaxation', title: TITLE_GOALS.relax, notWhenTitled: ['strength', 'energise'],
    clear: /\b(calm\w* (and \w+ )?(the |your |down the )(parasympathetic )?(monkey )?(nervous system|mind|nerves|body)|nervous system to be calm\w*|bedtime routine|restorative (\w+ )?(yoga|practice|session|\d+-minute)|(wind\w*|cool\w*) (it )?down (for|before|properly|relax)|wind down|a relaxing|relaxing (\w+ )?(practice|yoga|routine|session|sequence|low|day|and)|this relaxing|deeply relax|sense of (calm|relaxation|peace)|relax and (unwind|restore|relieve)|prepare\w* (you |the body )?for (a )?(good |healthy )?(nights? )?sleep|go to sleep|sooth\w+ the ner\w+|float into calm|cooling and calming|calming (\w+ )?practice|regulat\w+ rest and digest|decompress)\b/,
    hints: [/\brelax\w*\b/, /\bcalm\w*\b/, /\b(stress|anxi\w+)\b/, /\b(rest|restful|restorative|stillness|quiet)\b/, /\b(sooth\w*|soften\w*|unwind|surrender)\b/, /\b(low to the ground|blanket|pillow|bolster)\b/],
    enough: 3,
  },
  {
    value: 'Recovery', title: TITLE_GOALS.restore, notWhenTitled: ['strength', 'energise', 'flexibility'],
    enough: 3,
    clear: /\b(restorative (\w+ )?(yoga|practice|session|sequence|\d+-minute|day|happy hips|movement)|(recovery|rest) (day|yoga|practice)|(active )?rest day|(sore|tired|achy) (\w+ )?(muscles|feet|legs|body)|healing (yoga|practice)|rest and re(new|store|covery)|post[ -]?workout|recover(y|ing)? from|great recovery|balance and restore|rejuvenate and restore|restore tired)\b/,
    hints: [/\b(self-? ?care)\b/, /\bnurtur\w*\b/, /\bgentle\b/, /\b(rejuvenat\w*|replenish\w*|restor(e|ative))\b/, /\b(slow|slower|low to the ground)\b/, /\bsooth\w*\b/, /\b(blanket|pillow|bolster)\b/, /\b(heal|healing|therapeutic)\b/],
  },
  {
    value: 'Mindfulness', title: /\b(mindful\w*|meditat\w*|stillness)\b/,
    clear: /\b(mindfulness|(guided |body scan |this |and |minute |simple )meditation(?! (as|or))|meditation (practice|that)|mindful (yoga|meditation|practice|flow|breathing)|deep listening)\b/,
    hints: [/\bmindful(ly)?\b/, /\bmeditat\w+\b/, /\b(awareness|present moment|presence|being present)\b/, /\b(conscious\w*|pranayama|breathwork)\b/],
  },
]

/** Body areas. A title may simply name one; a description has to be working on it. */
interface AreaRule { value: string; title: RegExp; description?: RegExp }

export const AREA_RULES: AreaRule[] = [
  { value: 'Hip flexors', title: /\b(hip flexors?|psoas)\b/ },
  { value: 'Hips', title: /\bhips?\b(?! dips| flexors?)/ },
  { value: 'Lower back', title: /\b(low(er)?[ -]back|sciatica)\b/ },
  { value: 'Upper back', title: /\bupper back\b/ },
  {
    value: 'Back', title: /\b(back|backaches?|spine|spinal|scoliosis)\b/,
    description: /\b(back (pain|health|body)|for the back|(strengthen|stretch|stretching and supporting|supporting) (the|your) back|(healthy|strong|happy healthy) back|(?<!base of the )(spine|spinal))\b/,
  },
  { value: 'Neck', title: /\bneck\b/ },
  { value: 'Shoulders', title: /\bshoulders?\b/, description: /(?<!(relax|drop) (your|the) )\bshoulders?\b/ },
  { value: 'Arms', title: /\barms\b/, description: /\barms\b(?! and wrists)/ },
  { value: 'Wrists', title: /\b(wrists?|hands[ -]free|carpal)\b/ },
  {
    value: 'Core', title: /\b(core|abs|abdominal)\b/,
    description: /\b(core[ -](strength\w*|work|power|practice|conditioning|muscles|stability|stabilizers|musculature|ton\w+|yoga|activation|workout|centric|centering|focused|and pranayama|punch|connection|check-in)|(floor|deep|creative|sneaky|lower|mindful|inner|hip) core|(focus on|focuses on|focusing on|target|targets|strengthens?|strengthening|tone|fire up|light up|lights up|activate|working|devoted to|engage|engaging|activate through|fire in|building|muscles of|legs and|glutes|build strength in|arms and|back and|arms legs) (on )?(the|your|my )? ?core(?! values| center)|in the core|(back|arms legs|legs arms and|upper back and) core|abdominals?|abdomen|abs|lower belly|low belly|the belly)\b/,
  },
  { value: 'Glutes', title: /\b(glutes?|booty|butt|buttocks)\b/, description: /\b(glutes?|booty|buttocks|butt and thighs)\b/ },
  { value: 'Hamstrings', title: /\bhamstrings?\b/ },
  { value: 'Quadriceps', title: /\b(quads?|quadriceps|thighs)\b/, description: /\b(quads?|quadriceps|butt and thighs)\b/ },
  { value: 'Legs', title: /\b(legs?|knees?|calves|thighs|lower body)\b/, description: /\b((the|for|tired|strengthen the|and|arms|side torso|feet) legs|leg strength|calves|lower body|for the knees)\b/ },
  { value: 'Feet', title: /\b(feet|foot)\b/, description: /(?<!on (your|their) |got our )\bfeet\b/ },
  { value: 'Ankles', title: /\bankles?\b/ },
  { value: 'Chest', title: /\b(chest|heart open(er|ers|ing))\b/ },
  {
    value: 'Full body', title: /\b(full|total|whole)[ -]body\b/,
    description: /\b((full|total|whole)[ -]body (\w+ )?(yoga|practice|flow|stretch|session|sequence|workout|work out|strength|vinyasa|experience|power|deep|warm up)|((for|move|stretch|stretch and strengthen|nurture|targets|work) (the |your )?(full|whole|total)[ -]body(?! (mental|awareness)))|full body working|head to toe|all major muscle groups)\b/,
  },
]

const STYLE_RULES: { value: string; title: RegExp; description?: RegExp | null }[] = [
  { value: 'Yin Yoga', title: /\byin\b/, description: /\byin (yoga|practice)\b/ },
  { value: 'Restorative', title: /\brestorative\b/ },
  { value: 'Power Yoga', title: /\bpower (yoga|flow)\b/, description: /(?<!not the |your )\b(power yoga (break|practice)|power flow)\b/ },
  { value: 'Vinyasa', title: /\bvinyasa\b/ },
  { value: 'Hatha', title: /\bhatha\b/ },
  {
    value: 'Gentle Yoga', title: /\bgentle\b/,
    description: /\b(gentle (?!yet|but|rigor|reminder)([\w-]+ ){0,4}(practice|yoga|session|class|flow|sequence)|(practice|session|yoga|flow) (is|that is) (\w+ )?(soft and )?gentle|slow and gentle|gentle (tool|reset|and smooth|\d+-minute)|soft and gentle)\b/,
  },
  { value: 'Slow Flow', title: /\bslow flow\b/ },
  // Morning/evening from a description is too loose ("start your day", "end of a long week").
  { value: 'Morning Yoga', title: /\b(morning|wake[ -]up|sunrise)\b/, description: null },
  { value: 'Evening Yoga', title: /\b(bedtime|evening|(?<!date )night|sleep|unwind|yoga in bed)\b/, description: null },
  {
    value: 'Meditation', title: /\bmeditat(ion|e)\b/,
    description: /\b((guided|body scan|mindful|yoga and|simple|minute) meditation|meditation (practice|that invites)|serves up a meditation|and mindful meditation|dont hate meditate|day 8 meditate)\b/,
  },
  {
    value: 'Breathwork', title: /\b(breathing|breathwork|breath work|pranayama|breath practice|balloon breath|bee breath|breath of fire|\w+ breath bhramari)\b/,
    description: /\b((focus on|guided|on) breathwork|breathwork (practice|session|continues|and)|pranayama (technique|breath practice|practice|called)|(minute|this) breath practice|(diaphragmatic|efficient|ujjayi) breathing|breath work or pranayama|breathing (exercise|techniques?)|(yoga|hatha yoga|core|tools of yoga|combination of|work with|supine|continues? to incorporate)( and| with| a)? pranayama|alternate nostril breath\w*|breath of fire)\b/,
  },
  { value: 'Yoga Nidra', title: /\bnidra\b/ },
]

function keepSpecific(focus: string[]): string[] {
  // "Lower back" already says Back; keep the specific one.
  return focus.includes('Lower back') || focus.includes('Upper back') ? focus.filter((f) => f !== 'Back') : focus
}

/** The goals a title names, by the same words the "Practise for" filters use. */
export function readTitle(title: string): TitleReading {
  const t = clean(title)
  const styles = STYLE_RULES.filter((r) => r.title.test(t)).map((r) => r.value)
  const bed = /\b(bedtime|sleep|yoga in bed)\b/.test(t)
  let intensity = 0
  if (/\b(restorative|nidra|bedtime|sleep|yin)\b/.test(t)) intensity = 1
  else if (/\b(gentle|beginners?|relax\w*)\b/.test(t)) intensity = 2
  else if (/\b(power (yoga|flow|and balance|wake up)|sweat\w*|intense|advanced|hiit|fat burning)\b/.test(t)) intensity = 4
  return {
    styles,
    physicalFocus: keepSpecific(AREA_RULES.filter((r) => r.title.test(t)).map((r) => r.value)),
    objectives: GOAL_RULES.filter((r) => r.title.test(t) && !(r.value === 'Balance' && STILL.test(t))).map((r) => r.value),
    timeOfDay: [
      ...(styles.includes('Morning Yoga') ? ['Morning'] : []),
      ...(bed ? ['Before bed'] : /\b(evening|(?<!date )night)\b/.test(t) ? ['Evening'] : []),
    ],
    experienceLevel: /\bbeginners?\b/.test(t) ? ['Beginner'] : /\badvanced\b/.test(t) ? ['Advanced'] : [],
    intensity,
  }
}

/**
 * The part of a description that talks about this video: before the channel's
 * divider, without the links to other videos ("For more videos like this, check
 * out: Yoga For Tired Legs https://…") or tomorrow's practice, and without
 * everyday phrases that sound like a goal or a body part.
 */
export function aboutThisVideo(description: string | undefined): string {
  const lead = descriptionLead(description).lead.slice(0, 450)
    .replace(/\b(for|find) more\b[^\n.!?]*(like this|check out|videos?|practi)[\s\S]*$/i, ' ')
    .split(/\n+/).filter((l) => !/https?:/i.test(l) || l.length > 160).join('\n')
    .replace(/\S*https?:\S*/g, ' ')
    .replace(/\b(tomorrow|yesterday)\b[^.!?\n]*/gi, ' ')
  return clean(lead)
    .replace(/\b(come|coming|comes|get|getting|welcome|bring|bringing|right|go|going|way|turn|guide you|peel|pull|circle|hop) back\b/g, ' ')
    .replace(/(?<!(the|your) )\bback (to|into|in|on|home|again|up|inward|pocket)\b/g, ' ')
    .replace(/\b(set|sets|setting) the tone\b|\btone (for|of)\b/g, ' ')
    .replace(/\bstrong (focus|foundation\w*|foundational|base|connect\w*|and supported|exhales|short)\b/g, ' ')
    .replace(/\binner (strength|peace)\b/g, ' ')
    .replace(/\b(home|final) stretch\b|\bstretch(y)? (pants|the possibilities|your mind)\b|\bmore than a stretch\b|\bmeasure of perfect flexible\b/g, ' ')
    .replace(/\b(work-life|life) balance\b|\bbalance it out\b/g, ' ')
    .replace(/\bbeginners? mind\b/g, ' ')
    .replace(/\bthis series (will|may)\b[^/]*/g, ' ')
    .replace(/\b(increas\w+|improv\w+|build\w*|gain|cultivat\w+) (?=(strength|flexibility)\b)/g, (m, _v, _g, at: number, all: string) => (BENEFITS_LIST_START.test(all.slice(at + m.length)) ? '' : m))
    .replace(BENEFITS_LIST, 'both-benefits')
    .replace(/\bfrom foot to crown\b|\bright foot\b|\blegs? (on leg )?day\b/g, ' ')
}

export function readDescription(description: string | undefined, title = ''): TitleReading {
  const d = aboutThisVideo(description)
  const objectives = GOAL_RULES.filter((r) => {
    if (r.notWhenTitled?.some((g) => titleSuits(title, g))) return false
    return r.clear.test(d) || r.hints.filter((h) => h.test(d)).length >= (r.enough ?? 2)
  }).map((r) => r.value)
  const styles = STYLE_RULES.filter((r) => r.description !== null && (r.description ?? r.title).test(d)).map((r) => r.value)
  let intensity = 0
  if (/\brestorative (\w+ )?(yoga|practice|session|sequence|\d+-minute|day)|slow restorative\b/.test(d) || styles.includes('Yin Yoga')) intensity = 1
  else if (styles.includes('Gentle Yoga') || /\b(a|this) (\d+-minute |\d+ minute )?relaxing\b/.test(d)) intensity = 2
  else if (styles.includes('Power Yoga') || /\b(you sweat|sweaty|vigorous|heart rate (up|going)|core power practice|killer)\b/.test(d)) intensity = 4
  return {
    styles,
    physicalFocus: keepSpecific(AREA_RULES.filter((r) => (r.description ?? r.title).test(d)).map((r) => r.value)),
    objectives,
    timeOfDay: [],
    experienceLevel: /\b(for|perfect for|great for|absolute|complete) (\w+ )?beginners?\b|\bbeginner friendly\b/.test(d) ? ['Beginner'] : [],
    intensity,
  }
}

/** Title first, description to fill the gaps: values are combined, intensity comes from the title when it has one. */
export function readVideo(title: string, description?: string): TitleReading {
  const t = readTitle(title)
  const d = readDescription(description, title)
  const union = (a: string[], b: string[]) => [...new Set([...a, ...b])]
  return {
    styles: union(t.styles, d.styles),
    physicalFocus: keepSpecific(union(t.physicalFocus, d.physicalFocus)),
    objectives: union(t.objectives, d.objectives),
    timeOfDay: t.timeOfDay,
    experienceLevel: t.experienceLevel.length ? t.experienceLevel : d.experienceLevel,
    intensity: t.intensity || d.intensity,
  }
}
