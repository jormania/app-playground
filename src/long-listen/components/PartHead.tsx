import type { ReactNode } from 'react'
import s from '../styles/editorial.module.css'

/** A part of an entry on the record pages (Journal, Library, Threads, Notebook): one look, at whatever level the page needs. */
export function PartHead({ as: Tag = 'h4', children }: { as?: 'h2' | 'h3' | 'h4'; children: ReactNode }) {
  return <Tag className={s.journalPartHead}>{children}</Tag>
}
