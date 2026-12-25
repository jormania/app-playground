import type { LibraryWorkEntry } from '../domain/library'
import { LibraryWorks } from './LibraryEntries'
import { MarginSection } from './MarginSection'
import { ComposerLink } from '../screens/Composer'
import { filingLetter } from '../domain/library'
import s from '../styles/editorial.module.css'

/** The composers as the card catalogue files them, a run to each guide letter, in the order given. */
export function byLetter<T extends { composer: string }>(entries: T[]): [string, T[]][] {
  const out: [string, T[]][] = []
  for (const e of entries) {
    const letter = filingLetter(e.composer)
    const last = out[out.length - 1]
    if (last && last[0] === letter) last[1].push(e)
    else out.push([letter, [e]])
  }
  return out
}

/**
 * Composers filed A to Z on the stage, each letter a margin section with its composers beside it (26 December 2026):
 * the Library's catalogue and a performer's page, drawn by one component so the two cannot drift.
 */
export function ComposerIndex({ entries, level = 'h2' }: { entries: { composer: string; works: LibraryWorkEntry[] }[]; level?: 'h2' | 'h3' }) {
  // The tag follows the page's outline; the look is the Library's either way, so the two read alike.
  const Head = level
  return (
    <>
      {byLetter(entries).map(([letter, group]) => (
        <MarginSection key={letter} numbering="letter" value={letter} label={`Composers under ${letter}`}>
          {group.map((e) => (
            <div key={e.composer} className={s.libraryComposer}>
              <Head className={s.h2}><ComposerLink name={e.composer} /></Head>
              <LibraryWorks works={e.works} />
            </div>
          ))}
        </MarginSection>
      ))}
    </>
  )
}
