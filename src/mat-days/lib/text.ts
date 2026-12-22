/** Lower-cased and stripped of diacritics, so "flexibilité" finds "flexibilite". */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}
