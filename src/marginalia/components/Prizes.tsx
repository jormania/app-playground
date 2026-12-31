import { useMemo } from 'react'
import { ArrowRight, Award } from 'lucide-react'
import { Levels } from '../../collection/Levels'
import { useLibrary } from '../app/state'
import { standings, type PrizeLook, type Standing } from '../lib/prizes'
import { Section } from './bits'
import styles from '../styles'

/** Where you stand with each prize: the bright lights are the ones you've read, the dim ones wait on the Kobo, the rest you don't have. */
export const PrizeLines = ({ all, go, on }: { all: Standing[]; go: (id: string) => void; /** The one the list below is of. */ on?: string }) => (
  <Levels
    wide go={go} on={on}
    of={all.map(({ prize, read, waiting, lacking }) => {
      const under = `${read.length} read · ${waiting.length} on your Kobo · ${lacking.length} you don’t have`
      return { id: prize.id, name: prize.name, n: read.length, part: read.length / prize.of.length, then: waiting.length / prize.of.length, shown: `${prize.of.length} winners`, under }
    })}
  />
)
/** On Next: the four prizes in short. All their books are on a page of their own (screens/Prizes.tsx). */
export function Prizes({ winners }: { winners: (look: Partial<PrizeLook>) => void }) {
  const { lib } = useLibrary()
  const all = useMemo(() => standings(lib), [lib])
  return (
    <Section title="Prize winners" icon={Award}>
      <p className={styles.quiet}>Press a prize to go through its books: the ones you’ve read, the ones on your Kobo, and the ones you don’t have yet.</p>
      <PrizeLines all={all} go={(prize) => winners({ prize })} />
      <p className={styles.after}><button type="button" className={styles.go} onClick={() => winners({})}>All the winners <ArrowRight size={16} aria-hidden /></button></p>
    </Section>
  )
}
