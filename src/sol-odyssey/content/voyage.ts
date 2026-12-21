// What the six weeks are for, and one line to steer by for each of the forty-two days.
//
// The weeks' jobs are the field guide's section 7 (public/sol-odyssey-guide.html); keep the two in
// step. The lines were written for this app. They are nobody's sayings, so they carry no name, and
// none may be swapped for a borrowed one: see CLAUDE.md, "No attribution, ever".

export interface Leg {
  week: number
  /** The leg's name. */
  name: string
  /** Its job in two or three words. */
  job: string
  line: string
  /** Height of each of the seven days on the chart, 0 (top) to 1. The same seven points draw the
   *  week's figure, so the emblem is the constellation. */
  course: readonly [number, number, number, number, number, number, number]
}

export const LEGS: readonly Leg[] = [
  { week: 1, name: 'Ignition', job: 'Just arrive', line: 'Do the tiny version, mark it, tell your buddy. Chase nothing more: you’re proving the loop turns.', course: [0.8, 0.78, 0.55, 0.7, 0.4, 0.5, 0.1] },
  { week: 2, name: 'Rhythm', job: 'Notice', line: 'Same job, plus attention. When does it flow, where’s the friction, is the anchor holding? Gather, don’t change.', course: [0.5, 0.1, 0.45, 0.9, 0.5, 0.1, 0.5] },
  { week: 3, name: 'Recalibrate', job: 'Re-size', line: 'The mid-point camp. Adjust on purpose, almost always to something smaller or better anchored.', course: [0.1, 0.3, 0.65, 0.95, 0.65, 0.3, 0.1] },
  { week: 4, name: 'Deepen', job: 'Let it grow', line: 'The floor stays tiny. On good days, let it run longer if it wants to, and owe nothing for it tomorrow.', course: [0.15, 0.4, 0.2, 0.55, 0.4, 0.85, 0.7] },
  { week: 5, name: 'Identity', job: 'Become', line: 'Listen for the change from “I’m doing this” to “I’m someone who does this.” That sentence is the cargo.', course: [0.9, 0.4, 0.12, 0.3, 0.12, 0.4, 0.9] },
  { week: 6, name: 'Summit', job: 'Harvest', line: 'Name what installed. Then keep it, grow it, or retire it, and look toward the next one.', course: [0.95, 0.85, 0.6, 0.65, 0.4, 0.3, 0.02] },
]

export function legFor(week: number): Leg {
  return LEGS[Math.min(Math.max(Math.round(week), 1), LEGS.length) - 1]!
}

/** One line a day, in order. Shown with the background notes and hidden with them. */
export const BEARINGS: readonly string[] = [
  // 1 · Ignition
  'Leave the harbour in whatever weather there is.',
  'One mark is a point. Two make a line.',
  'If it felt too easy, you sized it well.',
  'Nobody has to be impressed by this, including you.',
  'Do it before you’ve decided how you feel about it.',
  'The anchor goes first. Everything else can wait for it.',
  'Seven days out. Look back once, then ahead.',
  // 2 · Rhythm
  'Notice the minute just before you start. That’s where the week is decided.',
  'Write down what happened, not what you wish had.',
  'When it goes smoothly, ask what was already in place.',
  'Friction has an address. Find the room, the hour, the object.',
  'Keep the size. Watch the current.',
  'A dull day logged is worth more than a bright one remembered.',
  'Two weeks of notes will tell you more than any plan did.',
  // 3 · Recalibrate
  'Cut it in half and see whether you miss the other half.',
  'Move the anchor before you blame the sailor.',
  'A small correction made now carries a long way.',
  'If you’re bargaining with it each morning, it’s too big.',
  'Change one thing, then leave it alone for a week.',
  'The version you’ll do tired is the real one.',
  'Three weeks. The shore behind is as far as the shore ahead.',
  // 4 · Deepen
  'Let it run over today if it wants to. Tomorrow owes nothing.',
  'More is a visitor. The floor lives here.',
  'Do it once today without telling yourself why.',
  'Look for the thing that got easier while you weren’t watching.',
  'A long day is a good day to do the short version.',
  'Stay curious about it a little longer than is comfortable.',
  'Four weeks in. Does the start take less room than it did?',
  // 5 · Identity
  'Say it in the present tense, and see if it holds.',
  'What would you do today if this were simply yours?',
  'Someone has probably noticed. Ask your witness what they see.',
  'You keep coming back to this. Count that as evidence.',
  'On the days you’d rather not, you still know who you are.',
  'Leave room for it the way you leave room for breakfast.',
  'Five weeks. What goes without saying now?',
  // 6 · Summit
  'Begin thinking about what stays.',
  'Read an entry from the first week. You’ve travelled.',
  'Don’t speed up now. Arrive at the pace that got you here.',
  'What would you tell someone setting out on Monday?',
  'Thank your buddy, by name, today.',
  'Tomorrow you’ll choose. Today, just do it once more.',
  'Forty-two. Do the tiny version, then look at the whole sky.',
]

export function bearingFor(day: number): string {
  return BEARINGS[Math.min(Math.max(day, 1), BEARINGS.length) - 1]!
}
