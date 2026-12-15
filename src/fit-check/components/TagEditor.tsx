import {
  CATEGORIES, COLOURS, STYLES, WARMTHS,
  type Category, type Colour, type Style, type Warmth,
} from '../lib/vocabulary.ts'
import { ChoiceChips } from '../../ds'
import type { SuggestedTags } from '../lib/tagging.ts'

/**
 * Review and correct the tags. Every value is a chip, because the vocabulary is
 * closed — there is nothing to type, so there is nothing to get wrong, and the
 * charter asks for taps over forms.
 *
 * Shown whether or not the AI ran. If it did, its answer arrives pre-selected
 * and this is a correction pass; if it didn't (no key, offline, a refusal) the
 * chips are simply empty and this is how tags get set. Same component, so the
 * AI is a shortcut rather than a dependency.
 */
export default function TagEditor({
  tags,
  onChange,
  disabled,
}: {
  tags: SuggestedTags
  onChange: (next: SuggestedTags) => void
  disabled?: boolean
}) {
  /** Single-choice: tapping the selected chip clears it, so a wrong guess is
   *  one tap to remove rather than a value you're stuck with. */
  function single<T extends string>(key: 'category' | 'warmth', value: T) {
    onChange({ ...tags, [key]: tags[key] === value ? null : value })
  }

  return (
    <>
      <TagRow label="What kind of thing is it?" colour="pink">
        <ChoiceChips
          mode="one"
          label="What kind of thing is it?"
          options={CATEGORIES.map((c) => ({ value: c, label: c }))}
          value={tags.category ?? ''}
          disabled={disabled}
          onChange={(c) => single<Category>('category', c as Category)}
        />
      </TagRow>

      <TagRow label="How warm is it?" colour="orange">
        <ChoiceChips
          mode="one"
          label="How warm is it?"
          options={WARMTHS.map((w) => ({ value: w, label: w }))}
          value={tags.warmth ?? ''}
          disabled={disabled}
          onChange={(w) => single<Warmth>('warmth', w as Warmth)}
        />
      </TagRow>

      <TagRow label="Colours" colour="blue">
        <ChoiceChips
          mode="many"
          label="Colours"
          options={COLOURS.map((c) => ({ value: c, label: c }))}
          value={tags.colours}
          disabled={disabled}
          onChange={(next) => onChange({ ...tags, colours: next as Colour[] })}
        />
      </TagRow>

      <TagRow label="When would you wear it?" colour="emerald">
        <ChoiceChips
          mode="many"
          label="When would you wear it?"
          options={STYLES.map((s) => ({ value: s, label: s }))}
          value={tags.styles}
          disabled={disabled}
          onChange={(next) => onChange({ ...tags, styles: next as Style[] })}
        />
      </TagRow>
    </>
  )
}

function TagRow({ label, colour, children }: { label: string; colour?: string; children: React.ReactNode }) {
  return (
    <section className="fc-tag-row">
      <h3 className="fc-modal-heading" data-colour={colour}>{label}</h3>
      {children}
    </section>
  )
}
