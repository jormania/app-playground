/**
 * Which language a few sentences are in, by the small words every language is held together with. What the app says about
 * your books is in English, whatever the files say of themselves: a Kobo can hold a French blurb for an English book, and an
 * English book can call itself Arabic. Nothing is asked of anybody; a text it can't tell is left alone.
 */
import type { Book } from '../domain'

const SMALL: Record<string, string> = {
  en: 'the and of to is that it was with his her for as you he she they not but from have are this which by at be my we',
  nl: 'het een van en de dat niet ik zijn met voor hij ze op te aan maar er ook als naar wordt uit om heeft haar wat bij',
  fr: 'le la les des et est une un du que qui dans pas ne pour sur il elle je au avec ce se son sa ses était sont plus cette',
  ro: 'și şi să nu pe cu care din la că o un este mai al ale în lui ei sau cînd când ca va fi dar cel acest această sînt sunt prin',
  de: 'der die das und ist nicht ein eine zu den mit von sich auf ich dem für es im war er sie als auch wird',
  es: 'el los las y que una por con del se su para como es en un lo más pero fue sus la de',
  it: 'il che di e non una per con del della sono gli si un è nel alla più ma anche la le',
  pt: 'o os uma não com para do da em se que é um ao mais seu sua dos como de',
}
const SETS = Object.entries(SMALL).map(([code, words]) => [code, new Set(words.split(' '))] as const)
const SCRIPTS: [string, RegExp][] = [['ru', /\p{Script=Cyrillic}/gu], ['ar', /\p{Script=Arabic}/gu], ['el', /\p{Script=Greek}/gu], ['ja', /[\p{Script=Hiragana}\p{Script=Katakana}]/gu], ['zh', /\p{Script=Han}/gu]]

/** Its two letters, or undefined where there is too little to go by or two come close. */
export function tongueOf(text: string | undefined): string | undefined {
  const s = (text ?? '').slice(0, 1500).toLowerCase()
  const letters = s.match(/\p{L}/gu)?.length ?? 0
  const other = SCRIPTS.find(([, r]) => (s.match(r)?.length ?? 0) * 2 > letters)
  if (letters && other) return other[0]
  const words = s.match(/\p{L}+/gu) ?? []
  const [first, second] = SETS.map(([code, set]) => ({ code, n: words.filter((w) => set.has(w)).length })).sort((a, b) => b.n - a.n)
  // English shares next to none of its small words; the others share many, and which of them it is matters less.
  const en = first.code === 'en' ? second.n : words.filter((w) => SETS[0][1].has(w)).length
  return first.n >= 4 && first.n > en * 2 ? first.code : undefined
}
export const foreign = (text: string | undefined): boolean => { const t = tongueOf(text); return !!t && t !== 'en' }
/** The first of these that is in English; where none is, the first there is. */
export const englishFirst = (...texts: (string | undefined)[]): string | undefined => { const all = texts.filter((t): t is string => !!t?.trim()); return all.find((t) => !foreign(t)) ?? all[0] }

const KNOWN = new WeakMap<object, string | undefined>()
/** What a book is in: what its file says, except where its own first lines are plainly English, or it says nothing ("und"). */
export function languageOf(b: Pick<Book, 'language' | 'begins'>): string | undefined {
  if (KNOWN.has(b)) return KNOWN.get(b)
  const said = b.language?.slice(0, 2).toLowerCase()
  const tag = said && !/^(und|mul|zxx)$/i.test(b.language!.trim()) ? said : undefined
  const heard = tongueOf(b.begins)
  const is = heard === 'en' ? 'en' : tag ?? heard
  KNOWN.set(b, is)
  return is
}
export const languageName = (code?: string) => { if (!code) return ''; try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(code.replace('_', '-')) ?? code } catch { return code } }
