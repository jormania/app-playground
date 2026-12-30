import { useEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react'
import { SlidersHorizontal, type LucideIcon } from 'lucide-react'
import { ToastStack } from '../ds'
import { GuideLink } from '../shared/GuideLink'
import type { OpenQuestion } from '../shared/useConfirm'
import { APPS, Mark, type AppId } from './apps'
import { Backlight } from './Backlight'
import { Ask } from './bits'
import { Look } from './look'

export interface Tab { screen: string; label: string; icon: LucideIcon; badge?: number }
export interface ShellProps {
  app: AppId
  /** The app's classes, from its styles/index.ts. */ styles: Record<string, string>
  /** What the first tab is about, for a screen reader: "the player". */ homeSays: string
  tabs: readonly Tab[]
  /** The tab lit. A page can belong to a tab without being it. */ tab: string
  screen: string
  /** What the page is of, where one screen has many: the focus follows when it changes. */ at?: string
  /** For reading rather than looking. */ narrow?: boolean
  /** Whether the device is plugged in. */ connected: ReactNode
  demo: boolean; showMine: () => void
  sync: { state: string; done?: number; total?: number }
  ready: boolean
  toasts: { toasts: ComponentProps<typeof ToastStack>['toasts']; dismiss: ComponentProps<typeof ToastStack>['onDismiss'] }
  question: OpenQuestion | null
  children: ReactNode
}
/** Longer than any phone takes to open what is kept on it. */
const SLOW = 5000
/**
 * What is kept here is on its way. A tab the phone put to sleep in the middle of a save still holds it, and the browser lets
 * this one wait for ever without a word. It goes on by itself once that tab is closed.
 */
function Opening({ name, styles }: { name: string; styles: Record<string, string> }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => { const t = setTimeout(() => setSlow(true), SLOW); return () => clearTimeout(t) }, [])
  return (
    <div className={styles.empty} role="status">
      {slow ? <>
        <p>This is taking too long. {name} is probably open in another tab, and that one is in the way.</p>
        <p>Close the other {name} tabs, and this one opens by itself. If it doesn’t, close the browser completely and open it again. Nothing you have here is lost.</p>
        <p><button type="button" className={styles.small} onClick={() => location.reload()}>Try again</button></p>
      </> : <p>Opening…</p>}
    </div>
  )
}
const toTop = () => window.scrollTo?.({ top: 0, behavior: 'smooth' })

/**
 * The frame round every screen: the light of the cover in front, the bar with the app's name and what it is connected to,
 * the places under the thumb (in the bar on a computer), and the way to the other app where the page ends.
 */
export function Shell({ app, styles, homeSays, tabs, tab, screen, at = screen, narrow, connected, demo, showMine, sync, ready, toasts, question, children }: ShellProps) {
  const { name, guide } = APPS[app]
  const home = `#/${tabs[0].screen}`
  // What you pressed goes away with its page. The keyboard, and a screen reader, go on from the new one, not from the top of everything.
  const page = useRef<HTMLElement>(null)
  const was = useRef(at)
  useEffect(() => {
    if (was.current === at) return
    was.current = at
    if (!document.activeElement || document.activeElement === document.body) page.current?.focus({ preventScroll: true })
  }, [at])
  return (
    <Look.Provider value={styles}>
      <div className={styles.app}>
        <Backlight />
        <header className={styles.header}>
          <div>
            <a href={home} className={styles.brand} aria-label={`${name}, to ${homeSays}`}><Mark app={app} size={26} /><span>{name}</span></a>
            {connected}
            {!ready ? null : demo ? <a href="#/settings" className={styles.tag}>Demo</a> : sync.state !== 'off' && <a href="#/settings" className={styles.tag} data-state={sync.state}>{sync.state === 'busy' ? (sync.total ? `Notion ${sync.done}/${sync.total}` : 'Notion…') : sync.state === 'failed' ? <><span className={styles.wide}>Can’t reach </span>Notion</> : 'Notion'}</a>}
            <GuideLink href={guide} className={styles.icon} />
            <a href="#/settings" className={styles.icon} aria-label="Settings" title="Settings" aria-current={screen === 'settings' ? 'page' : undefined}><SlidersHorizontal size={20} strokeWidth={1.8} aria-hidden /></a>
          </div>
        </header>
        <main ref={page} tabIndex={-1} className={styles.page} data-screen={screen} data-narrow={narrow || undefined}>
          {!ready ? <Opening name={name} styles={styles} /> : (
            <>
              {demo && screen !== 'settings' && <p className={styles.demo}>You’re looking at a demo. <button type="button" className={styles.link} onClick={() => { showMine(); location.hash = home }}>Use my own</button></p>}
              {children}
              <nav className={styles.sisters} aria-label="Your collections">
                {(Object.keys(APPS) as AppId[]).map((id) => (id === app
                  ? <span key={id} aria-current="true"><Mark app={id} size={18} /> {APPS[id].name}</span>
                  : <a key={id} href={APPS[id].href}><Mark app={id} size={18} /> {APPS[id].name}</a>))}
              </nav>
            </>
          )}
        </main>
        <nav className={styles.tabs} aria-label="Sections">
          <div style={{ '--n': tabs.length, '--i': tabs.findIndex((t) => t.screen === tab) } as CSSProperties} data-none={!tabs.some((t) => t.screen === tab) || undefined}>
            {tabs.map(({ screen: s, label, icon: Icon, badge = 0 }) => (
              <a key={s} href={`#/${s}`} aria-current={tab === s ? 'page' : undefined} onClick={(e) => { if (screen === s) { e.preventDefault(); toTop() } }}>
                <Icon size={20} strokeWidth={1.8} aria-hidden /><span>{label}</span>{badge > 0 && <b>{badge}</b>}
              </a>
            ))}
          </div>
        </nav>
        <Ask question={question} />
        {/* Several in a row would cover the page they speak of. */}
        <ToastStack toasts={toasts.toasts.slice(-2)} onDismiss={toasts.dismiss} />
      </div>
    </Look.Provider>
  )
}
