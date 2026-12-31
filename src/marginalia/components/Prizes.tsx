import { useMemo } from 'react'
import { Award } from 'lucide-react'
import { Levels } from '../../collection/Levels'
import { useLibrary } from '../app/state'
import { entriesOf, standings, tally, type PrizeLook } from '../lib/prizes'
import { Section } from './bits'
import styles from '../styles'

/** On Next: where you stand with all the prizes, in one line. The bright lights are what you've read, the dim ones wait on the Kobo. The books are on a page of their own (screens/Prizes.tsx). */
export function Prizes({ winners }: { winners: (look: Partial<PrizeLook>) => void }) {
  const { lib } = useLibrary()
  const all = useMemo(() => entriesOf(standings(lib)), [lib])
  const n = tally(all)
  return (
    <Section title="Prize winners" icon={Award}>
      <p className={styles.quiet}>The Booker, the International Booker, the Women’s Prize, the Pulitzer, the Hugo and the Nebula.</p>
      <Levels go={() => winners({})} of={[{ id: 'all', name: 'See the winners', n: n.read, part: n.read / all.length, then: n.here / all.length, shown: String(all.length), under: `${n.read} read · ${n.here} on your Kobo · ${n.lacking} you don’t have` }]} />
    </Section>
  )
}
