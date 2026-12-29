import type { CSSProperties, ReactNode } from 'react'

const UNSEEN: CSSProperties = { position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }
/**
 * A folder by the browser's plain picker, where it can't be asked for one it remembers (drive.ts); with `onPick`,
 * an ordinary button. `files` asks for files instead of a folder. The app gives it the class of its own buttons,
 * and draws `label:has(:focus-visible)`.
 */
export function FolderButton({ onFiles, onPick, files, className, children, disabled }: { onFiles: (f: FileList) => void; onPick?: () => void; files?: boolean; className: string; children: ReactNode; disabled?: boolean }) {
  if (onPick) return <button type="button" className={className} disabled={disabled} onClick={onPick}>{children}</button>
  return (
    <label className={className} data-disabled={disabled || undefined}>
      {children}
      <input type="file" style={UNSEEN} disabled={disabled} multiple {...(files ? {} : { webkitdirectory: '' })} onChange={(e) => { const f = e.target.files; if (f?.length) onFiles(f); e.target.value = '' }} />
    </label>
  )
}
