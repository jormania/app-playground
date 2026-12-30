import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { useLibrary } from '../app/state'
import { yearWords } from '../lib/kinds'
import { ideaCover, type Idea } from '../lib/openLibrary'
import { wantIt } from '../lib/wants'
import { FirstFew } from './bits'
import { Jacket } from './Cover'
import objects from '../styles/objects.module.css'
import styles from '../styles'

/** Books you don't have, each with its picture and a way onto the list of books to find. */
export const Ideas = ({ of }: { of: readonly Idea[] }) => <FirstFew of={of} first={6}>{(some) => <ul className={styles.ideas}>{some.map((i) => <OneIdea key={i.key || i.title} i={i} />)}</ul>}</FirstFew>
function OneIdea({ i }: { i: Idea }) {
  const { lib, want, toast } = useLibrary()
  const [bare, setBare] = useState(false)
  const [picture, on] = [ideaCover(i), !!wantIt(lib, i)]
  const link = i.key ? `https://openlibrary.org${i.key}` : undefined
  const face = (
    <>
      <span className={objects.cover}>{picture && !bare ? <img src={picture} alt="" loading="lazy" draggable={false} referrerPolicy="no-referrer" onError={() => setBare(true)} /> : <Jacket author={i.author} title={i.title} />}</span>
      <b>{i.title}</b>
    </>
  )
  const about = [i.year !== undefined && yearWords(i.year), i.rating && `${i.rating} out of 5`].filter(Boolean).join(' · ')
  return (
    <li>
      {link ? <a href={link} target="_blank" rel="noopener noreferrer" title="See it on Open Library">{face}</a> : <div>{face}</div>}
      {i.why && <small>{i.why}</small>}
      {about && <small>{about}</small>}
      <button type="button" className={styles.link} disabled={on} aria-label={on ? `${i.title} is on your list` : `Add ${i.title} to your list`} onClick={() => { want({ title: i.title, author: i.author, year: i.year, link }); toast(`${i.title} is on your list of books to find`) }}>{on ? <><Check size={15} aria-hidden /> On your list</> : <><Plus size={15} aria-hidden /> Add</>}</button>
    </li>
  )
}
