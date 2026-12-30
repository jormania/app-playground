import { History as Shared } from '../../collection/Timeline'
import { useLibrary } from '../app/state'
import { WhatsNew } from '../components/WhatsNew'
import { recapOf } from '../lib/recap'
import { plural } from '../../shared/words'
import styles from '../styles'

/** Every time the Kobo was read, and what was new. */
export function History({ back, open }: { back: () => void; open: (id: string) => void }) {
  const { lib, today } = useLibrary()
  return (
    <Shared
      back={back} past={lib.past} today={today} lead="What you read, finished and marked between one reading of the Kobo and the next, newest first. It’s kept on this device and in your backup."
      one={(r) => <><p className={styles.quiet}>{plural(r.books, 'book')} and {plural(r.notes, 'note')}{r.first ? '. The first time it was read.' : '.'}</p>{!r.first && <WhatsNew of={recapOf([r])} open={open} first={4} short />}</>}
    />
  )
}
