import { useEffect, useState } from 'react'
import { useServices } from '../app/services'
import { ROOM_EXAMPLES } from '../app/room'
import { keepFor } from '../app/kept'
import { CharCount, MAX_ASK, messageOf } from './common'
import { Dictated } from './Dictated'
import s from '../styles/editorial.module.css'

/**
 * A wish for next week, written where the week ends (December 2026): the same wish as the
 * Notebook's, kept in the preferences and read once when next week's directions are written.
 */
export function WishForNextWeek() {
  const { repo, bump, say, room } = useServices()
  const [wish, setWish] = useState('')
  const [kept, setKept] = useState('')
  useEffect(() => {
    let live = true
    void repo.preferences().then((p) => { if (live) { setWish(p.nextRequest ?? ''); setKept(p.nextRequest ?? '') } })
    return () => { live = false }
  }, [repo])

  async function keep() {
    try {
      await repo.savePreferences({ ...(await repo.preferences()), nextRequest: wish.trim() })
      setKept(wish.trim())
      // The Notebook's own draft of the wish is let go, so it shows this one, not an older one typed there.
      keepFor('notebook-wish', 'device', '')
      bump()
      say(wish.trim() ? 'The curator will read this when next week begins.' : 'Cleared.', 'success')
    } catch (e) {
      say(messageOf(e), 'danger')
    }
  }

  return (
    <form className={s.cardForm} onSubmit={(e) => { e.preventDefault(); void keep() }}>
      <label className={s.visuallyHidden} htmlFor="where-next-wish">Your wish for next week</label>
      <Dictated value={wish} onChange={setWish} max={MAX_ASK} label="Speak your wish for next week">
        <input id="where-next-wish" className={s.input} maxLength={MAX_ASK} value={wish} onChange={(e) => setWish(e.target.value)} placeholder={ROOM_EXAMPLES[room].wish} />
      </Dictated>
      <CharCount value={wish} />
      <button type="submit" className={s.outlineButton} disabled={wish.trim() === kept}>Keep this wish</button>
    </form>
  )
}
