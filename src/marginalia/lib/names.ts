import { foldText } from '../../shared/text'

export const letters = (s: string) => foldText(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** A book by its title and author, whatever the capitals, the accents and the commas. */
export const nameKey = (b: { title: string; author: string }) => `${letters(b.title)}|${letters(b.author)}`
/** What stands where nobody knows the author. "Unknown" is Calibre's own word for it. */
export const nobody = (author: string) => !author.trim() || /^(unknown( author)?|anonymous|n\/?a|necunoscut|autor necunoscut)$/i.test(author.trim())
