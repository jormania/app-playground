import { useId } from 'react'
import { FormField } from '../../ds/components/FormField'
import { Dictated } from '../../shared/Dictated'
import n from './SpokenNote.module.css'

/** The practice note, typed or spoken: the shared microphone inside the app's own box. */
export function SpokenNote({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const id = useId()
  return (
    <FormField label="Note (optional)" htmlFor={id}>
      <div className={n.box}>
        <Dictated value={value} onChange={onChange} label="Speak your note">
          <textarea id={id} rows={3} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
        </Dictated>
      </div>
    </FormField>
  )
}
