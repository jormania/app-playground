import type { ProposedRecording } from '../domain/types'
import { orchestraTokens } from '../spotify/match'
import { fold } from '../domain/identity'
import { href } from '../app/router'
import s from '../styles/editorial.module.css'

/**
 * A performer's name that leads somewhere: their page — the recordings of
 * theirs met so far, and the evenings they were heard live. Names used to be
 * plain text everywhere, though "a performer's week" is one of the curator's forms.
 */
export function PerformerName({ name }: { name: string }) {
  return <a href={href({ name: 'performer', performer: name })} className={s.performerLink}>{name}</a>
}

/**
 * The performers on one line, each name a way to the Library ("Pierre Boulez · Gil Shaham · Chicago Symphony
 * Orchestra"). With `roles`, each name says what it does, as the programme sets it — "Nigel Kennedy *violin* ·
 * English Chamber Orchestra · Pierre Boulez *conductor*" — so a soloist and a conductor are never two bare
 * names to guess between (the listening view, December 2026).
 */
export function PerformerLine({ r, className, roles = false, bareConductor = false, composer }: {
  r: Performers
  className?: string
  /** Whose work it is: not named again as a band (`sameAs`). */
  composer?: string
  roles?: boolean
  /** The conductor without the word "conductor": Listen along only, where the line is kept short (15 December 2026, the owner's call). */
  bareConductor?: boolean
}) {
  if (roles) {
    const rows = programmeCreditRows(r, composer).map(([name, role]): [string, string] => [name, bareConductor && role === 'conductor' ? '' : role])
    if (!rows.length) return null
    return <p className={className}>{rows.map(([name, role], i) => <span key={i}>{i > 0 && ' · '}<PerformerName name={name} />{role && <> <em className={s.programmeRole}>{role}</em></>}</span>)}</p>
  }
  const rows = creditRows(r, composer)
  if (!rows.length) return null
  return <p className={className}>{rows.map(([, name], i) => <span key={i}>{i > 0 && ' · '}<PerformerName name={name} /></span>)}</p>
}

type Performers = Pick<ProposedRecording, 'conductor' | 'orchestra' | 'ensemble' | 'soloists'>

/**
 * The ensemble, unless it is the orchestra named again: a stand-in's performers come from
 * Spotify's credits, and the curator sometimes fills both fields with "Berlin Philharmonic"
 * (29 October 2026). "Berliner Philharmoniker" and "Berlin Philharmonic" are one band.
 */
function ensembleOf(r: Performers): string | undefined {
  if (!r.ensemble || isPerson(r, r.ensemble)) return undefined
  if (!r.orchestra) return r.ensemble
  return orchestraTokens(r.ensemble).join(' ') === orchestraTokens(r.orchestra).join(' ') ? undefined : r.ensemble
}

/**
 * A band that is a person already named: Spotify credits Nils Frahm's *Felt* to "Nils Frahm" as its only
 * artist, and the page said "Nils Frahm *piano*" then "Nils Frahm" (15 December 2026). Named once.
 */
function isPerson(r: Performers, band: string): boolean {
  const b = fold(band)
  return r.soloists.some((x) => fold(x.name) === b) || (r.conductor ? fold(r.conductor) === b : false)
}

function orchestraOf(r: Performers): string | undefined {
  return r.orchestra && !isPerson(r, r.orchestra) ? r.orchestra : undefined
}

/**
 * A soloist who also directs, named once (December 2026): Trevor Pinnock leads The English Concert from the
 * harpsichord, and the recording credits him as conductor and as soloist — the page said "Trevor Pinnock ·
 * Trevor Pinnock". The conductor is then the soloist's second role, not a second name.
 */
function directingSoloist(r: Performers): string | undefined {
  if (!r.conductor) return undefined
  const c = fold(r.conductor)
  return r.soloists.find((x) => fold(x.name) === c)?.name
}

/**
 * The composer named again as the one who plays (26 December 2026, the owner's ask): "Arnalds, *…And They Have
 * Escaped…* · Ólafur Arnalds". In the side room the composer often is the performer. A plain line of names leaves
 * them out; a line with roles keeps a role that says something ("Nils Frahm *piano*", "Ennio Morricone *conductor*")
 * and leaves out only a bare band credit.
 */
const sameAs = (name: string, composer?: string): boolean => Boolean(composer) && fold(name) === fold(composer!)

/** The performers in reading order — conductor, soloists, orchestra or ensemble — each with its role. */
export function creditRows(r: Performers, composer?: string): [role: string, name: string][] {
  const alone = composerAlone(r, composer)
  return creditRowsAll(r).filter(([role, name]) => !(sameAs(name, composer) && (alone || role === 'orchestra' || role === 'ensemble' || role === 'soloist')))
}

/**
 * The composer is the only one playing: an album of their own (Arnalds, Frahm), where naming them again as "piano
 * soloist" under their own name says nothing (26 December 2026). A composer at the piano with an orchestra is still
 * named, with the instrument.
 */
function composerAlone(r: Performers, composer?: string): boolean {
  if (!composer) return false
  const names = creditRowsAll(r).map(([, name]) => name)
  return names.length > 0 && names.every((n) => sameAs(n, composer))
}

function creditRowsAll(r: Performers): [role: string, name: string][] {
  const directs = directingSoloist(r)
  return [
    ...(r.conductor && !directs ? [['conductor', r.conductor] as [string, string]] : []),
    ...r.soloists.map((x): [string, string] => [
      x.name === directs ? `${x.instrument ? `${x.instrument} and ` : ''}director` : x.instrument ? `${x.instrument} soloist` : 'soloist',
      x.name,
    ]),
    ...(orchestraOf(r) ? [['orchestra', orchestraOf(r)] as [string, string]] : []),
    ...(ensembleOf(r) ? [['ensemble', ensembleOf(r)] as [string, string]] : []),
  ]
}

/** Who played, as one line of names in reading order ("Pierre Monteux · London Symphony Orchestra"): `sep` where the line sits among other dots. */
export function performerLine(r: Performers, sep = ' · ', composer?: string): string {
  return creditRowsAll(r).map(([, name]) => name).filter((name) => !sameAs(name, composer)).join(sep)
}

/**
 * Who plays, each name led by a small role mark — conductor, the soloist and
 * their instrument, orchestra — flowing on one line and wrapping only when it
 * must. As tight as the old "A · B" line, but a conductor and an orchestra
 * never read as one long name, and a concerto's soloists are always named.
 * Takes the type size of where it sits (`className`); `after` adds a trailing
 * note, such as a duration.
 */
export function Credits({ r, className, after, empty, programme, composer }: { r: Performers; className?: string; after?: React.ReactNode; empty?: string; programme?: boolean; composer?: string }) {
  if (programme) return <ProgrammeCredits r={r} className={className} empty={empty} composer={composer} />
  const rows = creditRows(r, composer)
  // The composer alone, left out: nothing to say, rather than "not named".
  if (!rows.length && creditRowsAll(r).length) empty = undefined
  if (!rows.length && !empty && !after) return null
  return (
    <p className={className ? `${s.credits} ${className}` : s.credits}>
      {rows.map(([role, name], i) => (
        <span key={i} className={s.creditItem}><span className={s.creditRole}>{role}</span> <PerformerName name={name} /></span>
      ))}
      {!rows.length && empty && <span>{empty}</span>}
      {after && <span className={s.creditAfter}>{after}</span>}
    </p>
  )
}

/**
 * The performers as a printed programme sets them: one to a line, name first
 * and the role after it in italic — soloists, then the orchestra or ensemble,
 * then the conductor ("Pierre Boulez *conductor*"). An orchestra needs no role
 * word; it is one. For the two pages that are programmes — a week's works and
 * a concert — while lists elsewhere keep the compact line above.
 */
export function programmeCreditRows(r: Performers, composer?: string): [name: string, role: string][] {
  const alone = composerAlone(r, composer)
  return programmeCreditRowsAll(r).filter(([name, role]) => !(sameAs(name, composer) && (alone || !role || role === 'soloist')))
}

function programmeCreditRowsAll(r: Performers): [name: string, role: string][] {
  const directs = directingSoloist(r)
  return [
    // "Trevor Pinnock *harpsichord and director*": one line for one person, as a printed programme sets it.
    ...r.soloists.map((x): [string, string] => [x.name, x.name === directs ? `${x.instrument ? `${x.instrument} and ` : ''}director` : x.instrument ?? 'soloist']),
    ...(orchestraOf(r) ? [[orchestraOf(r), ''] as [string, string]] : []),
    ...(ensembleOf(r) ? [[ensembleOf(r), ''] as [string, string]] : []),
    ...(r.conductor && !directs ? [[r.conductor, 'conductor'] as [string, string]] : []),
  ]
}

function ProgrammeCredits({ r, className, empty, composer }: { r: Performers; className?: string; empty?: string; composer?: string }) {
  const rows = programmeCreditRows(r, composer)
  if (!rows.length && (!empty || programmeCreditRowsAll(r).length)) return null
  return (
    <p className={className ? `${s.programmeCredits} ${className}` : s.programmeCredits}>
      {rows.map(([name, role], i) => (
        <span key={i} className={s.programmeCredit}><PerformerName name={name} />{role && <> <em className={s.programmeRole}>{role}</em></>}</span>
      ))}
      {!rows.length && empty && <span>{empty}</span>}
    </p>
  )
}

const and = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

/**
 * The curator's performers that Spotify doesn't credit on what plays, said once in plain words:
 * "The curator proposed Sarah Chang; Spotify credits Joshua Bell." Nothing when every one is credited.
 */
export function insteadLine(instead: { proposed: string; credited?: string }[]): string | undefined {
  const swapped = instead.filter((x) => x.credited)
  const left = instead.filter((x) => !x.credited).map((x) => x.proposed)
  const parts = [
    swapped.length ? `The curator proposed ${and(swapped.map((x) => x.proposed))}; Spotify credits ${and(swapped.map((x) => x.credited!))}.` : '',
    left.length ? `Spotify doesn’t credit ${and(left)} on it.` : '',
  ].filter(Boolean)
  return parts.length ? parts.join(' ') : undefined
}

/**
 * An album's facts under its name: length, release year and Spotify's ℗ line (11 December 2026). The ℗ line
 * usually opens with the same year, which read twice ("released 1982 · 1982 Decca…"); then the year is said once.
 */
export function albumFacts(minutes: string | undefined, year: string | undefined, phonographic: string | undefined): string {
  const p = phonographic ? `℗ ${phonographic}` : undefined
  const released = year && !(phonographic ?? '').startsWith(year) ? `released ${year}` : undefined
  return [minutes, released, p].filter(Boolean).join(' · ')
}

/** Labels said in full however their ℗ line spells them, so a first word never stands for them ("Deutsche"). */
const LABELS = [
  'Deutsche Grammophon', 'Harmonia Mundi', 'Sony Classical', 'Warner Classics', 'Erased Tapes', 'ECM New Series',
  'Universal', 'Decca', 'Philips', 'EMI', 'ECM', 'Erato', 'Hyperion', 'Chandos', 'BIS', 'Naxos', 'Ondine', 'Alpha',
  'Pentatone', 'RCA', 'Sony', 'Warner', 'Virgin', 'Teldec', 'Archiv', 'Nonesuch', 'Mercury', 'Supraphon', 'Melodiya',
  'Channel Classics', 'Linn', 'Signum', 'LSO Live', 'Berliner Philharmoniker Recordings', '4AD', 'Sacred Bones', 'Kranky',
  'Touch', 'Ghostly', 'Mute', 'Warp', '130701', 'FatCat', 'Mercury KX', 'Decca Gold', 'Bedroom Community',
]

/**
 * The ℗ line made short for the sleeve (15 December 2026): its year and the label's name, without the company's
 * legal form — "℗ 1994 Universal International Music B.V." → "℗ 1994 Universal". A known label is named as it is
 * known; anything else loses only its suffixes ("Ltd.", "B.V.", "GmbH", "Records", "Music"…), never its words.
 */
export function shortPhonographic(phonographic: string | undefined): string | undefined {
  const raw = (phonographic ?? '').replace(/^\s*(℗|\(P\)|P)\s*/i, '').trim()
  if (!raw) return undefined
  const m = /^((?:19|20)\d\d)\s+(.*)$/.exec(raw)
  const year = m?.[1]
  const rest = (m ? m[2] : raw).trim()
  const known = [...LABELS].sort((a, b) => b.length - a.length).find((l) => rest.toLowerCase().startsWith(l.toLowerCase()))
  const name = known ?? rest
    .replace(/[,\s]+(?:Ltd\.?|Limited|B\.V\.?|GmbH(?:\s*&\s*Co\.?\s*KG)?|Inc\.?|LLC|S\.A\.?|S\.r\.l\.?|AG|Co\.?|Corp\.?|Company)\s*$/i, '')
    .replace(/\s+(?:International\s+)?(?:Records?|Recordings|Music|Entertainment|Label)\s*$/i, '')
    .trim()
  return `℗ ${[year, name || rest].filter(Boolean).join(' ')}`
}
