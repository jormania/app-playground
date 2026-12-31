import { useState } from 'react'
import { yearWords } from '../lib/kinds'
import { ideaCover, type Idea } from '../lib/openLibrary'
import { AddWant } from './AddWant'
import { FirstFew } from './bits'
import { Jacket } from './Cover'
import objects from '../styles/objects.module.css'
import styles from '../styles'

/** Books you don't have, each with its picture and a way onto the list of books to find. */
export const Ideas = ({ of, why }: { of: readonly Idea[]; /** Kept with the ones you add. */ why?: string }) => <FirstFew of={of} first={6}>{(some) => <ul className={styles.ideas}>{some.map((i) => <OneIdea key={i.key || i.title} i={i} why={why} />)}</ul>}</FirstFew>
function OneIdea({ i, why }: { i: Idea; why?: string }) {
  const [bare, setBare] = useState(false)
  const picture = ideaCover(i)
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
<AddWant w={{ title: i.title, author: i.author, year: i.year, link, why }} />
    </li>
  )
}
