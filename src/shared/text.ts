/**
 * Small text helpers shared by the apps that read Notion prose: Wanderlist (where they
 * started) and Journal of Delights.
 */

/**
 * Lowercased with diacritics stripped, so "carturesti" finds "Cărturești" and "sala"
 * finds "Sală" — typing Romanian diacritics on a phone keyboard is a long-press per
 * letter. For search haystacks and queries alike.
 */
export function foldText(text: unknown): string {
  return String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/** Blank-line-separated paragraphs; single line breaks stay inside a paragraph. */
export function paragraphs(body: string | null | undefined): string[] {
  return (body || '').split(/\n[ \t]*\n+/).map((p) => p.trim()).filter(Boolean)
}
