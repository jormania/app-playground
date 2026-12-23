import { useCallback, useEffect, useRef } from 'react'
import { NOTICE_MS, useNotice, type NoticeBody } from '../../shared/notice'

export interface HeldNotice extends NoticeBody { text: string }

/**
 * A delete that is held back for as long as its Undo is on screen, and only then sent to Notion.
 * Leaving the app sends it at once: a phone may close a page in the background without a word, and
 * what was deleted would be back on the next visit.
 */
export function useHeldDelete() {
  const { notice, say, drop } = useNotice<HeldNotice>()
  const held = useRef(new Map<HeldNotice, { timer: ReturnType<typeof setTimeout>; commit: () => void }>())

  const settle = useCallback((line: HeldNotice, send: boolean) => {
    const waiting = held.current.get(line)
    if (!waiting) return
    clearTimeout(waiting.timer)
    held.current.delete(line)
    drop(line)
    if (send) waiting.commit()
  }, [drop])

  const holdDelete = useCallback(({ text, restore, commit }: { text: string; restore: () => void; commit: () => void }) => {
    const line: HeldNotice = { text, undo: () => { settle(line, false); restore() } }
    held.current.set(line, { commit, timer: setTimeout(() => settle(line, true), NOTICE_MS.undo) })
    say(line)
  }, [say, settle])

  useEffect(() => {
    const leaving = () => { if (document.visibilityState === 'hidden') for (const line of [...held.current.keys()]) settle(line, true) }
    document.addEventListener('visibilitychange', leaving)
    return () => document.removeEventListener('visibilitychange', leaving)
  }, [settle])

  return { notice, holdDelete, undoDelete: () => notice?.undo?.() }
}
