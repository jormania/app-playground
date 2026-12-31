import { useState } from 'react'
import { yearWords } from '../lib/kinds'
import { ideaCover, type Idea } from '../lib/openLibrary'
import { AddWant } from './AddWant'
import { FirstFew } from './bits'
import { Jacket } from './Cover'
import objects from '../styles/objects.module.css'
import styles from '../styles'

/** Books you don't have, each with its picture and a way onto the list of books to find. */
export const Ideas = ({ of, why, by }: { of: readonly Idea[]; /** Kept with the ones you add. */ why?: string | ((i: Idea) => string); /** Whose they are is said too, where that isn't clear. */ by?: boolean }) => <FirstFew of={of} first={6}>{(some) => <ul className={styles.ideas}>{some.map((i) => <OneIdea key={i.key || i.title} i={i} by={by} why={typeof why === 'function' ? why(i) : why} />)}</ul>}</FirstFew>
/** Kept with a recent book you add: months later it says why it is on the list. */
export const whyRecent = (i: Idea) => `By an author you enjoyed, published in ${i.year}`
export function IdeaCover({ i }: { i: Idea }) {
  const [bare, setBare] = useState(false)
  const picture = ideaCover(i)
  return <span className={objects.cover}>{picture && !bare ? <img src={picture} alt="" loading="lazy" draggable={false} referrerPolicy="no-referrer" onError={() => setBare(true)} /> : <Jacket author={i.author} title={i.title} />}</span>
}
export const ideaLink = (i: Idea) => (i.key ? `https://openlibrary.org${i.key}` : undefined)
function OneIdea({ i, why, by }: { i: Idea; why?: string; by?: boolean }) {
  const link = ideaLink(i)
  const face = (
    <>
      <IdeaCover i={i} />
      <b>{i.title}</b>
      {by && <span data-by="">{i.author}</span>}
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
