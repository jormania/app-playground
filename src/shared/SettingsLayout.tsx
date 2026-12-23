import { useState, type ReactNode } from 'react'

interface Props {
  /** The app's own options. */
  children?: ReactNode
  reminders?: ReactNode
  notion?: ReactNode
  /** Said only by an app that is little without Notion: while it is false as Settings opens, Notion
   *  leads. Decided once, so the panel doesn't move under a finger as it connects. */
  connected?: boolean
  claude?: ReactNode
  /** Backup, or whatever way out the data has: a copy, an export. */
  backup?: ReactNode
  /** Anything that erases, or starts over. */
  erase?: ReactNode
}

/**
 * Settings in the one order every app keeps: its own options, Reminders, Notion, Claude, Backup,
 * what erases. Each slot is drawn by the app, headings and all; this adds no element and no style,
 * so an app's spacing between sections still counts them as neighbours. What comes before or after
 * (a title, a colophon, the dialogs) stays outside.
 *
 * settingsLayout.test.tsx fails on a settings screen without it, or a shared panel in another's slot.
 */
export function SettingsLayout({ children, reminders, notion, connected, claude, backup, erase }: Props) {
  const [notionLeads] = useState(connected === false)
  return (
    <>
      {notionLeads && notion}
      {children}
      {reminders}
      {!notionLeads && notion}
      {claude}
      {backup}
      {erase}
    </>
  )
}
