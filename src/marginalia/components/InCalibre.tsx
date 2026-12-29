import type { ReactNode } from 'react'
import { usePhone } from '../../shared/usePhone'
import { useLibrary } from '../app/state'
import type { Book } from '../domain'

/** Opens Calibre at this book. Nothing on a phone, or where the library isn't known. */
export function InCalibre({ book, className, children = 'Find it in Calibre' }: { book: Pick<Book, 'title' | 'author' | 'uuid' | 'isbn'>; className: string; children?: ReactNode }) {
  const { calibreLink } = useLibrary()
  const phone = usePhone()
  const href = phone ? null : calibreLink(book)
  return href && <a className={className} href={href} aria-label={`Find ${book.title} in Calibre`}>{children}</a>
}
