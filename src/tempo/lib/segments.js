let nextId = 0
function makeId(prefix) {
  nextId += 1
  return `${prefix}-${nextId}`
}

// Every session is a flat list of { id, label, seconds, kind, progress? }.
// `kind` is cosmetic only — it drives the ring/label tint and nothing about
// timing. Vocabulary: prepare | active | rest | focus | sit | walk | inhale |
// hold | exhale. `progress` (optional) is where this step sits in the
// practice's own terms ("Round 5 of 8"); the Player shows it in place of a
// bare step count.

// ── Rounds — movement intervals (a Tabata set is just its default preset). ──
//    With `sets` > 1 the whole run of rounds repeats, with a longer `setRest`
//    between sets (a plain rest if `setRest` is 0).
export function buildRoundsSegments({ work, rest, rounds, warmup = 0, restAfterLast = false, sets = 1, setRest = 0 }) {
  if (!rounds || rounds <= 0) return []
  const totalSets = Math.max(1, sets || 1)

  const segments = []
  if (warmup > 0) {
    segments.push({ id: makeId('warmup'), label: 'Warm-up', seconds: warmup, kind: 'prepare', progress: 'Warm-up' })
  }
  for (let set = 1; set <= totalSets; set += 1) {
    const setText = totalSets > 1 ? `Set ${set} of ${totalSets} · ` : ''
    const isLastSet = set === totalSets
    for (let round = 1; round <= rounds; round += 1) {
      const progress = `${setText}Round ${round} of ${rounds}`
      segments.push({ id: makeId('move'), label: 'Move', seconds: work, kind: 'active', progress })
      const isLastRound = round === rounds
      if (!isLastRound) {
        segments.push({ id: makeId('rest'), label: 'Rest', seconds: rest, kind: 'rest', progress })
      } else if (!isLastSet) {
        const between = setRest > 0 ? setRest : rest
        segments.push({
          id: makeId('setrest'),
          label: setRest > 0 ? 'Set break' : 'Rest',
          seconds: between,
          kind: 'rest',
          progress: `Set ${set} of ${totalSets} done`,
        })
      } else if (restAfterLast) {
        segments.push({ id: makeId('rest'), label: 'Rest', seconds: rest, kind: 'rest', progress })
      }
    }
  }
  return segments
}

// ── Cycles — focus/break blocks (the Pomodoro rhythm is its default preset). ─
export function buildCycleSegments({ focus, shortBreak, longBreak, cyclesBeforeLongBreak, totalCycles }) {
  if (!totalCycles || totalCycles <= 0) return []

  const segments = []
  for (let cycle = 1; cycle <= totalCycles; cycle += 1) {
    const progress = `Block ${cycle} of ${totalCycles}`
    segments.push({ id: makeId('focus'), label: 'Focus', seconds: focus, kind: 'focus', progress })
    const isLastCycle = cycle === totalCycles
    if (!isLastCycle) {
      const isLongBreak = cyclesBeforeLongBreak > 0 && cycle % cyclesBeforeLongBreak === 0
      segments.push({
        id: makeId('break'),
        label: isLongBreak ? 'Long break' : 'Break',
        seconds: isLongBreak ? longBreak : shortBreak,
        kind: 'rest',
        progress,
      })
    }
  }
  return segments
}

// ── Sit–Walk — a macro-cycle for longer sitting practice, with mindful
//    walking transitions between the seated blocks (Vipassana style). ────────
export function buildSitWalkSegments({ sit, walk, sits = 2 }) {
  if (!sits || sits <= 0) return []

  const segments = []
  for (let i = 1; i <= sits; i += 1) {
    segments.push({ id: makeId('sit'), label: 'Sit', seconds: sit, kind: 'sit', progress: `Sit ${i} of ${sits}` })
    if (i < sits) {
      segments.push({
        id: makeId('walk'),
        label: 'Walk',
        seconds: walk,
        kind: 'walk',
        progress: `Walk ${i} of ${sits - 1}`,
      })
    }
  }
  return segments
}

// ── Repeating steps — the shared engine behind the breathing protocols.
//    `steps` is the breath template; it repeats `cycles` times. 4-7-8 and Box
//    Breathing are just two different step templates over this one builder. ──
export function buildRepeatingSegments({ steps, cycles, word = 'Round' }) {
  if (!cycles || cycles <= 0 || !steps || steps.length === 0) return []

  const segments = []
  for (let c = 1; c <= cycles; c += 1) {
    const progress = `${word} ${c} of ${cycles}`
    for (const step of steps) {
      segments.push({ id: makeId(step.kind), label: step.label, seconds: step.seconds, kind: step.kind, progress })
    }
  }
  return segments
}

// 4-7-8: inhale 4 · hold 7 · exhale 8. The ratio is the protocol; `pace` is
// how long one count lasts (Weil teaches the ratio, at whatever speed is
// comfortable; a quicker count makes the hold manageable when starting out).
export function build478Segments({ cycles, pace = 1 }) {
  const count = (n) => Math.round(n * pace * 100) / 100
  return buildRepeatingSegments({
    cycles,
    word: 'Breath',
    steps: [
      { label: 'Inhale', seconds: count(4), kind: 'inhale' },
      { label: 'Hold', seconds: count(7), kind: 'hold' },
      { label: 'Exhale', seconds: count(8), kind: 'exhale' },
    ],
  })
}

// Box breathing: four equal segments (inhale · hold · exhale · hold), `side` seconds each.
export function buildBoxSegments({ side, cycles }) {
  return buildRepeatingSegments({
    cycles,
    word: 'Round',
    steps: [
      { label: 'Inhale', seconds: side, kind: 'inhale' },
      { label: 'Hold', seconds: side, kind: 'hold' },
      { label: 'Exhale', seconds: side, kind: 'exhale' },
      { label: 'Hold', seconds: side, kind: 'hold' },
    ],
  })
}

// ── Custom — a routine's steps, optionally repeated as a whole. ──────────────
export function buildCustomSegments({ steps, repeat = 1 }) {
  if (!steps || steps.length === 0) return []
  const times = Math.max(1, repeat || 1)
  const segments = []
  for (let r = 1; r <= times; r += 1) {
    steps.forEach((step, i) => {
      const stepText = `Step ${i + 1} of ${steps.length}`
      segments.push({
        id: times > 1 ? `${step.id}-r${r}` : step.id,
        label: step.label,
        seconds: step.seconds,
        kind: step.kind,
        progress: times > 1 ? `Round ${r} of ${times} · ${stepText}` : stepText,
      })
    })
  }
  return segments
}
