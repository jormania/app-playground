import { Field } from '../../../ds'
import { SelectField } from '../../../ds/components/SelectField'
import { useApp } from '../context'
import { SPLIT_RANGE } from '../../engine'
import { FitChoice } from './FitChoice'
import { noteLabel } from '../i18n'
import { ratedLevel } from './level'
import { EasyPick, LevelPick, SongFacts } from './SongFacts'
import { choosePart, MAX_TITLE, type ImportDraft } from './library'
import type { ReadySong, SongChoices } from './importQueue'
import styles from './songs.module.css'

/**
 * A read file's choices before it's added: its title, which part is which hand, how it's played.
 * What adding it would produce is shown as they're made, so notes past the keyboard are offered
 * their choices while the parts are still being chosen.
 */
export function SongChoicesForm({ song: { choices, built: preview }, onChange }: { song: ReadySong; onChange: (choices: SongChoices) => void }) {
  const { t, settings } = useApp()
  const { draft, title, level } = choices
  const change = (some: Partial<SongChoices>) => onChange({ ...choices, ...some })
  const setDraft = (next: ImportDraft) => change({ draft: next })
  const choose = (hand: 'right' | 'left', key: string) => setDraft(choosePart(draft, hand, key))
  const rated = preview ? ratedLevel(preview.song) : 1

  /** A key by name and octave, middle C marked: C4 (middle C). */
  const keyName = (p: number) => `${noteLabel(p, settings.noteNames, settings.language)}${Math.floor(p / 12) - 1}${p === 60 ? ` (${t('middleCShort')})` : ''}`

  const partSelect = (hand: 'right' | 'left') => (
    <SelectField label={t(hand === 'right' ? 'rightHand' : 'leftHand')} value={draft[hand]?.key ?? ''} onChange={(e) => choose(hand, e.target.value)}>
      {hand === 'left' && <option value="">{t('noPart')}</option>}
      {draft.parts.map((p) => (
        <option key={p.key} value={p.key}>
          {p.name}
          {p.staves && p.staves > 1 ? ` · ${p.staff === 1 ? t('staffUpper') : p.staff === p.staves ? t('staffLower') : t('staffN', { n: p.staff ?? 1 })}` : ''} · {t('notesCount', { count: p.noteCount })}
        </option>
      ))}
    </SelectField>
  )

  return (
    <>
      <Field label={t('songTitle')} value={title} onChange={(e) => change({ title: e.target.value })} maxLength={MAX_TITLE} />
      <h2 className={styles.h2}>{t('whichPart')}</h2>
      {partSelect('right')}
      {partSelect('left')}
      {draft.right && !draft.left && (draft.splitSuggested !== null || (draft.right.low < 60 && draft.right.high >= 60)) && (
        <div className={styles.split}>
          <label className={styles.splitToggle}>
            <input type="checkbox" checked={draft.split !== null} onChange={(e) => setDraft({ ...draft, split: e.target.checked ? (draft.splitSuggested ?? 60) : null })} />
            <span>{t('splitHands')}</span>
          </label>
          {draft.splitSuggested !== null && <p className={styles.hint}>{t('splitHint')}</p>}
          {draft.split !== null && (
            <>
              <SelectField label={t('splitAt')} value={String(draft.split)} onChange={(e) => setDraft({ ...draft, split: Number(e.target.value) })}>
                {Array.from({ length: SPLIT_RANGE.high - SPLIT_RANGE.low + 1 }, (_, i) => SPLIT_RANGE.low + i).map((p) => (
                  <option key={p} value={p}>
                    {keyName(p)}
                  </option>
                ))}
              </SelectField>
              {preview && (
                <p className={styles.hint}>
                  {t('splitCounts', { left: preview.song.notes.filter((n) => n.hand === 'left').length, right: preview.song.notes.filter((n) => n.hand === 'right').length })}
                </p>
              )}
            </>
          )}
        </div>
      )}
      {preview && (
        <EasyPick
          easy={!!preview.song.easy}
          suggested={preview.easySuggested}
          onChange={(on) => {
            // The fit was chosen for the other notes: the best one for these, unless chosen again.
            change({ fit: null, easy: on })
          }}
        />
      )}
      {preview && preview.options.length > 0 && <FitChoice options={preview.options} value={preview.song.fit ?? preview.options[0].mode} onChange={(mode) => change({ fit: mode })} outside={preview.outside} atImport />}
      {preview && (
        <>
          <div className={styles.levelPick}>
            <span className={styles.levelPickLabel}>{t('thisSong')}</span>
            <SongFacts song={preview.song} showLevel={false} />
          </div>
          <LevelPick level={level ?? rated} rated={rated} onChange={(l) => change({ level: l })} />
        </>
      )}
    </>
  )
}
