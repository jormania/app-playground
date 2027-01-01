import type { ReactNode } from 'react'

/** The apps for what you keep: the music on the player, the books on the Kobo, the films and series you watched. Each has its mark, one touch of colour in it. */
export type AppId = 'music' | 'books' | 'films'
export const APPS: Record<AppId, { name: string; href: string; guide: string; mark: ReactNode }> = {
  music: { name: 'Liner Notes', href: '/liner-notes-react.html', guide: '/liner-notes-guide.html', mark: <><path fill="currentColor" d="M2 4h3v16H2zM6.5 4H8v16H6.5zM9.5 4h4v16h-4zM15 4h1v16h-1zM20.5 4H22v16h-1.5z" /><path fill="var(--mark-music)" d="M17.5 4H19v18.5h-1.5z" /></> },
  books: { name: 'Marginalia', href: '/marginalia-react.html', guide: '/marginalia-guide.html', mark: <><path fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" d="M4 3h16v18H4z" /><path stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" d="M10.5 8h6M10.5 11.6h6M10.5 15.2h4" /><path stroke="var(--mark-books)" strokeWidth="2.2" strokeLinecap="round" fill="none" d="M7.4 7.2c-.6 2.4.5 4.8 0 9.6" /></> },
  films: { name: 'End Credits', href: '/end-credits-react.html', guide: '/end-credits-guide.html', mark: <><path fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" d="M2.5 4.5h19v15h-19z" /><path stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" d="M9 8.4h6M7.4 11.4h9.2" /><path stroke="var(--mark-films)" strokeWidth="2.2" strokeLinecap="round" d="M6.5 15.6h11" /></> },
}
export const Mark = ({ app, size }: { app: AppId; size: number }) => <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">{APPS[app].mark}</svg>
