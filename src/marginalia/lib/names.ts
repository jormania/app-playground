import { foldText } from '../../shared/text'
import { authorTimes } from '../data/authors'

export const letters = (s: string) => foldText(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** A book by its title and author, whatever the capitals, the accents and the commas. */
export const nameKey = (b: { title: string; author: string }) => `${letters(b.title)}|${letters(facing(b.author))}`
/** Known by one name, so that who comes after the comma is somebody else. The ancients are told by their time. */
const ONE_NAME = /^(voltaire|colette|stendhal|moliere|novalis|saki|multatuli|nadar|anonymous|unknown|edited|various|anthology)$/
/** "Ito, Junji" is Junji Ito, the same as on his other books. Two people stay two people. */
export function facing(author: string): string {
  const a = author.replace(/[\s,;]+$/, '').trim()
  const m = /^([^\s,]+), ([^,]+)$/.exec(a)
  if (!m || m[2].split(' ').length > 3 || ONE_NAME.test(letters(m[1]))) return a
  const [one, other] = [authorTimes(m[1]), authorTimes(m[2])]
  return (one && one[1] < 1500) || (one && other) ? a : `${m[2]} ${m[1]}`
}
/** What stands where nobody knows the author. "Unknown" is Calibre's own word for it. */
export const nobody = (author: string) => !author.trim() || /^(unknown( author)?|anonymous|n\/?a|necunoscut|autor necunoscut)$/i.test(author.trim())
