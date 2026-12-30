import type { CSSProperties, ReactNode } from 'react'
import { Sticker as OneSticker } from '../../collection/Checks'
import { FolderButton } from '../../shared/FolderButton'
import type { Trouble } from '../domain'
import { TROUBLE } from '../lib/checks'
import styles from '../styles'

/** The orange sticker of one trouble. */
export const Sticker = ({ id, children }: { id: Trouble; children?: ReactNode }) => <OneSticker state={TROUBLE[id].state}>{children ?? TROUBLE[id].filter}</OneSticker>

export { Checklist } from '../../collection/Checks'
export { Panel } from '../../collection/bits'
/** A short title is set wide and a long one narrow, so that each fills its line and no word is broken. */
export function setWide(title: string): CSSProperties {
  const word = Math.max(0, ...title.split(/\s+/).map((w) => w.length))
  const by = (n: number, steps: [number, number][]) => steps.find(([most]) => n <= most)![1]
  return { fontStretch: `${Math.min(by(title.length, [[9, 125], [16, 112], [26, 96], [40, 82], [Infinity, 70]]), by(word, [[7, 125], [9, 108], [12, 88], [Infinity, 68]]))}%` }
}

export { FolderButton }

/** Chrome leaves out files whose names have broken characters. An ordinary folder picker shows them all. */
export function EveryFile({ onFiles, children }: { onFiles: (f: FileList) => void; children?: ReactNode }) {
  return <p className={styles.every}>{children ?? 'Sure a track is on there? Chrome hides files with odd characters in their names.'} <FolderButton className={styles.link} onFiles={onFiles}>Read every file</FolderButton></p>
}

export { copyText } from '../../shared/share'
