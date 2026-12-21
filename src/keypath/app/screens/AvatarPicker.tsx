import { useApp } from '../context'
import { Avatar } from '../Avatar'
import type { StringKey } from '../i18n'
import { AVATARS } from '../profiles'
import styles from '../app.module.css'

/** What each avatar is called, for a screen reader. */
const NAME: Record<(typeof AVATARS)[number], StringKey> = {
  '🐺': 'avatarWolf',
  '🦊': 'avatarFox',
  '🦉': 'avatarOwl',
  '🐱': 'avatarCat',
  '🐢': 'avatarTurtle',
  '🦄': 'avatarUnicorn',
  '🐸': 'avatarFrog',
  '🐼': 'avatarPanda',
  '🐙': 'avatarOctopus',
  '🦋': 'avatarButterfly',
}

/** The ten avatars, one chosen: for a new player, and to change your own. */
export function AvatarPicker({ value, onChange }: { value: string; onChange: (avatar: string) => void }) {
  const { t } = useApp()
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.label}>{t('pickFace')}</legend>
      <div className={styles.avatarGrid} role="radiogroup">
        {AVATARS.map((a) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={value === a}
            aria-label={t(NAME[a])}
            className={`${styles.avatarChoice} ${value === a ? styles.avatarChosen : ''}`}
            onClick={() => onChange(a)}
          >
            <Avatar of={a} />
          </button>
        ))}
      </div>
    </fieldset>
  )
}
