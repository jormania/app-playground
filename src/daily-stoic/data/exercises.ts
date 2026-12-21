// One small exercise for each day of the 28-day cycle: four virtue-weeks of seven.
// The wording is ours; `after` names the ancient place the exercise comes from, and
// is left out where there isn't one. They ask for something done, never something
// counted, and none of them touches food, sleep or the body.

export interface Exercise {
  title: string;
  text: string;
  after?: string;
}

export const EXERCISES: Exercise[] = [
  // Week 1 · Wisdom
  { title: 'The bare report', text: 'Take one thing that annoyed you and write it down as a clerk would: what was said, what was done, no adjectives.', after: 'Meditations, Book VIII' },
  { title: 'Wait a little', text: 'When something strikes you today, answer it silently first: let me see what you are, and what you are about.', after: 'Discourses II.18' },
  { title: 'Two columns', text: 'Pick the worry that is loudest. Split it in two: the part that is your own act, and the part that is not. Work only on the first.', after: 'Enchiridion 1' },
  { title: 'Who is the judge?', text: 'When praise or blame reaches you, look for a moment at whose it is, and whether you would take their advice on anything else.', after: 'Meditations, Book IX' },
  { title: 'Plain names', text: 'Choose something you want badly and describe it by what it is made of. See how much of the wanting survives.', after: 'Meditations, Book VI' },
  { title: 'He bathes quickly', text: 'Catch yourself saying someone did a thing badly. Say only what they did. You do not yet know why.', after: 'Enchiridion 45' },
  { title: 'The view from above', text: 'Before the evening, picture your street, then the city, then the country, from high up. Find your quarrel on that map.', after: 'Meditations, Book IX' },
  // Week 2 · Courage
  { title: 'Before the bath', text: 'Before something ordinary, name what usually goes wrong in it. Then go, having already met it once.', after: 'Enchiridion 4' },
  { title: 'The small dread first', text: 'One task has been waiting because you dislike it. Give it the first quarter of an hour you have.' },
  { title: 'What is this for?', text: 'When something gets in your way, ask which strength it calls on: patience, endurance, restraint. Then use that one.', after: 'Enchiridion 10' },
  { title: 'On loan', text: 'Hold something you would hate to lose and say that it was lent. Take better care of it for the rest of the day.', after: 'Enchiridion 11' },
  { title: 'The plain sentence', text: 'There is a true thing you have been softening. Say it today, once, kindly, without the padding.', after: 'Meditations, Book VIII' },
  { title: 'The obstacle’s use', text: 'Take today’s hindrance and find the one good act it makes possible that an easy day would not have.', after: 'Meditations, Book V' },
  { title: 'The day as a whole', text: 'Do one thing this evening as though it were the last time: no hurry, no pretence, all of your attention.', after: 'Meditations, Book II' },
  // Week 3 · Justice
  { title: 'Met in advance', text: 'Think of the person likeliest to try you today. Decide now, while you are calm, how you will treat them.', after: 'Meditations, Book II' },
  { title: 'As the vine does', text: 'Do somebody a good turn and tell no one, them included. Then go on to the next thing.', after: 'Meditations, Book V' },
  { title: 'The other handle', text: 'Someone has wronged you a little. Pick the matter up by what you share with them instead of by the wrong.', after: 'Enchiridion 43' },
  { title: 'The same fault', text: 'When a fault in someone offends you, look for its cousin in yourself before you speak.', after: 'Meditations, Book X' },
  { title: 'A debt of thanks', text: 'Write two lines to someone who taught you something, and say what it was.', after: 'Meditations, Book I' },
  { title: 'In the speaker’s mind', text: 'Have one conversation in which you only try to understand. Keep your own opinion until you are asked for it.', after: 'Meditations, Book VI' },
  { title: 'The other side', text: 'Take a disagreement and argue their half of it aloud, as well as they would.', after: 'Seneca, On Anger III.12' },
  // Week 4 · Temperance
  { title: 'The idle hand', text: 'Notice what your hand reaches for when nothing is happening. Leave it where it is for one hour.' },
  { title: 'An hour’s delay', text: 'Any heated reply waits an hour today. Read it again then, and see who wrote it.', after: 'Seneca, On Anger II.29' },
  { title: 'Let it pass', text: 'Something will be offered round today that you do not need: news, gossip, a bargain. Let it go by without reaching.', after: 'Enchiridion 15' },
  { title: 'Fewer things', text: 'Strike one item off today’s list because it was never necessary. Give its time to what is left.', after: 'Meditations, Book IV' },
  { title: 'Not feeding it', text: 'Pick the habit you would like to be weaker. You need not fight it today. Only give it nothing to live on.', after: 'Discourses II.18' },
  { title: 'Where the hour went', text: 'Choose one hour you have already lived today and account for it as you would for money.', after: 'Seneca, On the Shortness of Life 8' },
  { title: 'The lamp put out', text: 'When the light is off, go back over the whole day and hide nothing. Then forgive what you find, and mean to do better.', after: 'Seneca, On Anger III.36' },
];

/** `dayOfYear` is the app's unbounded cycle day; the exercises come round every 28. */
export function exerciseForDay(dayOfYear: number): Exercise {
  const i = (Math.max(1, Math.floor(dayOfYear)) - 1) % EXERCISES.length;
  return EXERCISES[i]!;
}
