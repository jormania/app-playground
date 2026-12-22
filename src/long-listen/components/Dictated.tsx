import type { ComponentProps } from 'react'
import { Dictated as Shared } from '../../shared/Dictated'
import s from '../styles/editorial.module.css'

/** The shared microphone (it began here), in a wrapper that carries the box's margins on this app's pages. */
export function Dictated(props: ComponentProps<typeof Shared>) {
  return <div className={s.dictated}><Shared {...props} /></div>
}
