const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six']

/** The bars below, said once: "Most often solved in four. Quickest: two." Nothing until
 *  there are enough wins for a habit, nor a "most often" when two are level. */
export function guessesInWords(guesses: Record<string, number>): string | null {
  const won = [1, 2, 3, 4, 5, 6].map((n) => ({ n, count: guesses[n] || 0 })).filter((g) => g.count > 0)
  if (won.reduce((sum, g) => sum + g.count, 0) < 5) return null
  const top = Math.max(...won.map((g) => g.count))
  const often = won.filter((g) => g.count === top)
  const quickest = won[0].n
  const parts = []
  if (often.length === 1) parts.push(`Most often solved in ${WORDS[often[0].n]}.`)
  if (often.length > 1 || quickest !== often[0].n) parts.push(`Quickest: ${WORDS[quickest]}.`)
  return parts.join(' ')
}
