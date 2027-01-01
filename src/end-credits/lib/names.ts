import { foldText } from '../../shared/text'
/** A name as it is compared: no capitals, accents, signs or leading article. */
export const nameKey = (s: string) => foldText(s).replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(the|a|an) (?=.)/, '')
/** An episode by its place: "1x4". */
export const epKey = (season: number, episode: number) => `${season}x${episode}`
export const epOf = (key: string): [number, number] => { const [s, e] = key.split('x').map(Number); return [s, e] }
/** As a person reads it. Season 0 is what Trakt calls the specials. */
export const epWords = (season: number, episode: number) => (season === 0 ? `Special ${episode}` : `S${season} E${episode}`)
export const keyWords = (key: string) => epWords(...epOf(key))
